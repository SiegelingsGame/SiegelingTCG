#!/usr/bin/env node
// @ts-check
// round — one look round in one command: shoot the frame (final, albedo, light), sheet it beside the anchor at the
// same pixel scale with 4x crops of the busiest and the calmest places, read the budget clock (.t0) and print the
// exact next step. See --help.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs, num, parseXY, runMain, UsageError } from './lib/cli.mjs';
import { createImage, loadImage, saveImage, crop, resizeNearest, resizeBox, blit, drawText, FONT_H } from './lib/image.mjs';
import { decodePNG } from './lib/png.mjs';
import { pixelScale, decimate, prep, lookStats, lightStats, depthZ, FLAT_LIGHT, bandsFromLayers, bandsFromDepth, bandMap, planeChecks, planeHints, valueStructure, valueGate } from './look.mjs';
import { COVER, motionCoverage, coverageWhy, deadText, regionAt } from './lib/coverage.mjs';
import { camExpr, camOf, actorsExpr } from './lib/cam.mjs';
import { repetition, repetitionGate, layoutDistance, keyMotion, keyMotionGate, massMotion, farBand, midShare, figureClip, clipLine, numOf } from './lib/measure.mjs';
import { regionCompare, objectRepetition, stampedObjects, OBJECTS } from './lib/region.mjs';
import { NATIVE_SIDE } from './lib/frame.mjs';

const SKILL_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GALLERY = path.join(SKILL_DIR, 'assets', 'gallery');
const KINDS = ['source', 'made-with-engine', 'generated'];
/** Engine renders that are whole scenes: the default anchors when none is named. */
const SCENES = ['daylight-fog-layers', 'vertical-shaft-light-column', 'warm-interior-lamplight', 'cave-village-warm-windows',
  'cave-haze-hanging-lantern', 'dark-cave-single-warm-light', 'arena-creature-emitter'];

const HELP = `round — one look round in one command (process.md §9)

  node $S/scripts/round.mjs [url] [options]          url defaults to index.html (served on $PX_PORT, as shot.mjs)
  node $S/scripts/round.mjs --start --budget 40      once, at the very start: start the budget clock (.t0)
  node $S/scripts/round.mjs --clock                  only read the clock and print the NEXT block (no shot)
  node $S/scripts/round.mjs --note "…" "…" "…"       the 3 differences, written under the LATEST round in the LOG
  node $S/scripts/round.mjs --done <lever> "why"     a lever is spent: checked against the numbers (its gap closed or moved)
  node $S/scripts/round.mjs --done <lever> --na "why"   a lever does not apply to this brief
  node $S/scripts/round.mjs --complete               mark "a complete working version exists" in the LOG

What one round does (about 1 s on a live page):
  1. shoots the frame: final, albedo, light and depth views at 1x into <dir>/rounds/rNN/ (NN counts up by itself)
  2. builds <dir>/rounds/rNN/sheet.png: the anchor (and the --key image or your photo) beside the frame at the SAME
     pixel scale; albedo and light; 4x crops of the frame's 2 busiest places, its calmest lit place, its calmest dark
     place and up to 2 actor boxes, then the same places of the anchor; and vs-prev.png (the last round beside this)
  3. reads the lit frame for every actor box (characters.md §0.6), the page's engine warnings (light budget, lights
     inside a solid, back walls at occ 255), the light's range over the play band (flat light), what lives on screen
     (the page's __px.life = () => life.stats, or the stats object) and the last recording's time (record.mjs facts)
     · VALUE STRUCTURE against the reference: dark share, L p5 and edge density; outside the margin it is the top lever
     · LIGHT BY PLANE (normal, light, albedo, sun views): per depth plane the px that carry a normal and the range of
       its light; a flat plane, shade painted into the albedo and a play plane without a cast shadow are named
     · MOTION COVER (game, loop, film): --still seconds more at the same camera; the share of 16x9 screen tiles and
       of every depth plane with any change, and the static regions by name. Life = live kits AND cover
     · MOTION BY AREA: the px that ever change (a tile counts when a few px in it do), and every LARGE MASS, a plane
       over 8 % of the frame (the sea, the sky, a ground field), that barely moves or not at all, with where
     · KEY MOTION: the sun (else light) view at the start, middle and end of that sample, on px whose albedo never
       changes: a key the page reports as moving (stats.key cookie and drift) that changes under 3 % of them is named
     · REPETITION: the share of the frame's shapes (one-colour regions of the ALBEDO view, compared as silhouettes
       whatever their size; cells of a tiled material are not shapes) that are one shape 4 times or more, per depth
       plane and screen region, against the reference's own share: a field stamped from one shape is named, with the
       plane and whether it stands in rows · OBJECTS: the share of the frame that is a px-for-px copy of another
       part of it (one whole object drawn once and stamped), and with a plan the shapes of one group that are twins
     · REGIONS (with a plan): every named region against the reference's same region, by what it is made of
     · LAYOUT against the reference (the key / photo, or your own anchor image; never a gallery style anchor): the
       colour distance on a grid of ~2300 square cells (64x36 at 16:9), the worst screen regions by name and how each differs; FAR BAND: the value
       spread and the darks of the planes behind the play plane against the reference at the same px; and the mid
       value plane's share
     · FIGURES OVER THE SAMPLE: per actor box and state (the scene's inspect(): state().<name>.state), the lit check
       of every sample (the page's exact masks) and each part's colour distance to what is behind it, by share of
       the state's samples. record.mjs --game prints the same over the whole clip
  4. prints the numbers with what each means, then ONE block to read: "== NEXT … ==" (at most 5 lines: what to look
     at, what to do, the lever and the section to READ, the time to the next round and to the final capture). The
     verdict (NOT DONE / CAPTURE NOW / OVER BUDGET) is on the first line, the block and stderr. There is no "all
     levers spent" before the budget ends: when every lever is marked spent, the one with the largest measured gap
     is re-opened, with the region it is in.
  5. appends a stub to <dir>/LOG.md: "## round 07 · min 12/40 · vs <anchor> · <sheet>" and "- r07.1 ?" ... "- r07.3 ?"

Options:
  --anchor <a>     the anchor for structure, modelling and light handling: an image path or a gallery name
                   (daylight-fog-layers, source/warm-interior-lamplight ...). Remembered in <dir>/rounds/anchor.txt.
                   Without it: the remembered one, else the Anchor line of DECISIONS.md, else ref/anchor.png, else
                   the engine render closest in key and colour, as a style anchor only (printed). An anchor is
                   OPTIONAL: with words alone the frame spec and the plan are the target (SKILL.md "Pick an anchor").
                   A PHOTO or painting (many colours, not pixel art) is the reference for subject, layout and key only:
                   it takes the key slot, and the style anchor is --style or the engine render closest to it.
  --style <a>      the style anchor when --anchor is a photo (remembered in <dir>/rounds/style.txt)
  --key <k>        a second, key/mood anchor (a --key name from gallery.md §2 such as bright-day, day-interior,
                   night-snow, sheet, or any gallery name or image): the key rows (planes, luma, sat) are compared
                   with it, and it joins the sheet. Remembered in <dir>/rounds/key.txt.
  --anchors        list the gallery names, the --key names and what each teaches, then exit
  --plan <json>    the PLAN of this frame (refkit.mjs plan; world/blockout.js). Without it: the remembered one, else
                   plan.json or ref/plan.json in this folder. With a plan every round also prints one row per NAMED
                   REGION (what it is made of against the reference's same region, or against the plan itself: edge
                   direction, mark size, shade share, L, hue, with the primitive that moves the worst number), the
                   whole shapes of one plan \`group\` that came out as twins, and writes <dir>/rounds/rNN/regions.png
                   (each region whole and its middle enlarged, 4x at a frame whose shorter side is 360, beside the
                   reference's). --plan none forgets it.
  --view <x,y,w,h> the part of the scene the frame shows, in fractions of the scene (a scene wider than the frame;
                   default: from the camera the page reports, else the scene's left / top)
  --hud            keep the UI drawn by drawUi in the shots (UI screens: judge the UI, not only the scene behind it)
  --scene <name>   one of several screens or targets (a model sheet and a street, a menu and a map): adds
                   scene=<name> to the URL and uses shots/<name> as --dir, so each keeps its own rounds, anchor, LOG
  --params <q>     more URL parameters for the page, "mode=post&cast=2" (alias --extra; --env <json> a LightEnv
                   patch). Remembered per --dir with --t, --step and --cam: later rounds shoot the same moment;
                   --params "" clears them
  --budget <min>   the budget in minutes (stored in .t0 so later rounds need not repeat it)
  --start          start the clock now (writes .t0 = "<epoch seconds> <budget>"); refuses to restart a running clock.
                   A clock that ran past its budget is not running: --start starts a new one (a rework of a finished
                   scene: NEXT then names levers from the first round, with no build phase)
  --restart        start it again (only when the user gave a new budget or a new brief)
  --clock          print the clock and the NEXT block, shoot nothing (exits 2 when no clock is found)
  --dir <d>        shots folder (default shots): rounds go to <d>/rounds/, the log is <d>/LOG.md
  --frame <png>    use an existing capture instead of shooting (with optional --albedo <png> --light <png>
                   --depth <png> --normal <png> --shadow <png>: the debug VIEWS, for the flat-light and light-by-plane
                   rows; --still-frames <dir>: PNG frames of the same still camera, for the motion cover)
  --still <sec>    the still-camera sample for the motion cover (default 2 for a game, loop or film; 0 = skip): the
                   page is stepped on (or its time moved) in 0.5 s steps at this view, AFTER the round's shots
  --t <sec> --step <n> --cam <x,y> --input <file> --seed <n>   as shot.mjs (a moment of a film or game)
  --box <name>     crop only the actor box <name> (scene boxes(), shot.mjs --box); without it the 2 tallest boxes
  --calm / --dark  note for the printed numbers: compare with look.mjs --calm / --dark bands (checks.md §2)
  --force          run a round although the last one has no notes and came under 2 min ago
  --no-log         do not touch <dir>/LOG.md
  --hook <name> --gpu <mode> --timeout <ms>        as shot.mjs

The LOG (--note, --done):
  --note "a" "b" "c"            fill the "?" lines of the LATEST round (the one just run); it prints which round.
                                Fewer than 3: the empty slots are dropped. Tag a note with the lever it worked on,
                                e.g. "[plain] far haze now holds two silhouettes": NEXT counts the rounds per lever.
  --note --round 7 "…"          the same for round 7
  --note --append "…"           add a line to the round (after its notes are written)
  --note --item 2 "…"           correct line 2 of the round
  --done <lever> "why"          a lever is spent (ids: figures views timing cloth carried focal plain light framing
                                motion sound states level second). SPENT needs EVIDENCE from the rounds: the lever's
                                measured gap is closed, or it moved since it was first measured (flat %, dark share,
                                edge density, light range, plane normals, motion cover, figures). The evidence is
                                written under the SPENT line. An open gap that has not moved is refused, with the numbers.
                                A lever no number measures (sound, timing, …) is taken on the reason alone.
  --done <lever> --na "why"     the lever does not apply to this brief (a GIF has no sound): recorded as n/a, no check.
                                When every lever is spent before the budget ends, NEXT re-opens the one with the largest
                                measured gap and names the region.

The clock: .t0 in this folder, up to two folders above or one below; else, ONLY in a folder that is not a project
itself (no index.html, DECISIONS.md or engine/), the clock --start last wrote down (a pointer in the temp folder;
PX_CLOCK_POINTER=<file> moves it, =off disables it), with a loud warning. A project never reads another project's clock.
Exit codes: 0 ok · 1 failure · 2 bad arguments, no clock for --clock, or a round refused · 3 the page threw.
`;

// ---------------------------------------------------------------- clock

/**
 * Find the budget clock: .t0 in `dir` or up to two parent folders.
 * @param {string} dir @returns {string | null}
 */
export function findClock(dir) {
  let d = path.resolve(dir);
  for (let i = 0; i < 3; i++) {
    const f = path.join(d, '.t0');
    if (fs.existsSync(f)) return f;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/**
 * Every clock a command run in `dir` could read: .t0 here, up to two folders above, one folder below, and the one
 * --start wrote down last. More than one means two commands can print two different totals.
 * @param {string} dir @returns {string[]}
 */
export function clocksInReach(dir) {
  /** @type {Set<string>} */ const out = new Set();
  let d = path.resolve(dir);
  for (let i = 0; i < 3; i++) { const f = path.join(d, '.t0'); if (fs.existsSync(f)) out.add(f); const up = path.dirname(d); if (up === d) break; d = up; }
  try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules') continue; const f = path.join(dir, e.name, '.t0'); if (fs.existsSync(f)) out.add(f); } } catch { /* unreadable */ }
  return [...out];
}

/**
 * Distinct colour literals (0xRRGGBB) in a project's own sources (not engine/, not node_modules): past 256 a single
 * palette cannot hold them and the page fails when it loads. An ESTIMATE made before any page is opened: it counts
 * what is written, not what is registered (tones mixed at run time are missed, literals that never reach a palette
 * are counted). The count that decides is the page's own (round.mjs reads its registered palettes when it loads).
 * @param {string} dir @returns {{ n: number, files: number }}
 */
export function colourLiterals(dir) {
  /** @type {Set<string>} */ const seen = new Set();
  let files = 0;
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'engine' || e.name === 'shots' || e.name === 'out') continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3) walk(f, depth + 1); continue; }
      if (!/\.(js|mjs)$/.test(e.name) || files >= 200) continue;
      files++;
      let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch { continue; }
      for (const m of t.matchAll(/\b0x([0-9a-fA-F]{6})\b/g)) seen.add(m[1].toLowerCase());
    }
  };
  walk(path.resolve(dir), 0);
  return { n: seen.size, files };
}
/** The most colours one palette holds (gfx/palette.js). */
export const PALETTE_MAX = 256;
/** A palette this full gets a note (as paletteBudget's `near`). */
export const PALETTE_NEAR = 224;

/** Where --start writes down the clock it started (PX_CLOCK_POINTER overrides; "off" disables). */
export function clockPointerPath() {
  const e = process.env.PX_CLOCK_POINTER;
  if (e === 'off') return null;
  return e || path.join(os.tmpdir(), 'pixelcore-clock.json');
}

/**
 * Find the clock from wherever the command runs: .t0 here or up to two folders above ('here', 'parent'), in a folder
 * one level below ('child', the newest), else the running clock --start wrote down last ('pointer': a command run
 * from the wrong folder). A pointer whose clock ran past 1.5x its budget (or 3 h without one) is stale and ignored.
 * @param {string} dir @param {number} [nowSec]
 * @returns {{ file: string, how: 'here' | 'parent' | 'child' | 'pointer' } | null}
 */
export function findClockWide(dir, nowSec = Date.now() / 1000) {
  const near = findClock(dir);
  if (near) return { file: near, how: path.dirname(near) === path.resolve(dir) ? 'here' : 'parent' };
  let best = null, bestT = -1;
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules') continue;
      const f = path.join(dir, e.name, '.t0');
      if (fs.existsSync(f)) { const t = fs.statSync(f).mtimeMs; if (t > bestT) { best = f; bestT = t; } }
    }
  } catch { /* unreadable folder: no child clock */ }
  if (best) return { file: best, how: 'child' };
  // a folder that is a project of its own, or lies inside one (up to two folders deep, as .t0 is looked for), never
  // borrows another project's clock: the pointer is for a command run from a stray folder (a temp folder, a tools
  // folder), not for the project next door
  { let d = path.resolve(dir); for (let i = 0; i < 3; i++) { if (isProjectDir(d)) return null; const up = path.dirname(d); if (up === d) break; d = up; } }
  const ptr = clockPointerPath();
  if (!ptr || !fs.existsSync(ptr)) return null;
  try {
    const p = JSON.parse(fs.readFileSync(ptr, 'utf8'));
    if (!p.file || !fs.existsSync(p.file)) return null;
    const c = parseClock(fs.readFileSync(p.file, 'utf8'));
    const live = (nowSec - c.start) / 60 < (c.budget ? c.budget * 1.5 : 180);
    return live ? { file: p.file, how: 'pointer' } : null;
  } catch { return null; }
}

/**
 * Is this folder a project of its own (a page, its decisions or its engine copy)? Such a folder has its own clock or
 * none: it never reads the clock another project wrote down.
 * @param {string} dir
 */
export function isProjectDir(dir) {
  return ['index.html', 'DECISIONS.md', 'engine'].some((f) => fs.existsSync(path.join(dir, f)));
}

/** Write down the clock --start started, so a command run from another folder can name it. @param {string} file */
export function writeClockPointer(file) {
  const ptr = clockPointerPath();
  if (!ptr) return;
  try { fs.writeFileSync(ptr, JSON.stringify({ file: path.resolve(file) }) + '\n'); } catch { /* best effort */ }
}

/**
 * Parse a .t0 file: "<epoch seconds> [budget minutes]" (a plain `date +%s > .t0` has no budget).
 * @param {string} text @returns {{ start: number, budget: number | null }}
 */
export function parseClock(text) {
  const [a, b] = String(text).trim().split(/\s+/);
  const start = Number(a);
  if (!Number.isFinite(start) || start <= 0) throw new Error(`.t0 does not hold a start time ("${String(text).trim().slice(0, 40)}"); write it with round.mjs --start`);
  const budget = b !== undefined && Number(b) > 0 ? Number(b) : null;
  return { start, budget };
}

/**
 * The frame with every px of the EMPTY SKY band (where no layer and no kit drew: lib look.mjs bandMap) set to that
 * band's mean colour, for measures that look for THINGS: nothing stands there, whatever light crosses it. The image
 * itself when there is no band map or no such px.
 * @param {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} img @param {ArrayLike<number> | null | undefined} bmap
 * @param {{ name: string, sky?: boolean }[] | null | undefined} bands
 */
export function withoutSky(img, bmap, bands) {
  const k = bands ? bands.findIndex((b) => b.sky) : -1, N = img.width * img.height;
  if (!bmap || k < 0 || bmap.length !== N) return img;
  let n = 0, r = 0, g = 0, b = 0;
  for (let i = 0, p = 0; i < N; i++, p += 4) if (bmap[i] === k) { n++; r += img.data[p]; g += img.data[p + 1]; b += img.data[p + 2]; }
  if (!n) return img;
  const out = { ...img, data: new Uint8Array(img.data) }, R = Math.round(r / n), G = Math.round(g / n), B = Math.round(b / n);
  for (let i = 0, p = 0; i < N; i++, p += 4) if (bmap[i] === k) { out.data[p] = R; out.data[p + 1] = G; out.data[p + 2] = B; }
  return out;
}

/**
 * Milestones of a budget, in minutes (SKILL.md / process.md §1 shares).
 * @param {number} budget
 */
export function milestones(budget) {
  const r = (/** @type {number} */ x) => Math.round(x);
  return {
    read: r(budget * 0.15), firstLo: r(budget * 0.35), firstHi: r(budget * 0.45), stop: r(budget * 0.8), end: budget,
    every: Math.max(3, Math.min(8, r(budget / 10))),
  };
}

/**
 * The minute the final capture should start: the 80 % mark, earlier when the last recording says the capture needs
 * more than the last 20 % (1.5× its measured time plus 1.5 min for checks and notes), never before 60 %.
 * @param {number} budget minutes @param {number | null} [captureSec] the longest capture measured (record.mjs facts)
 */
export function captureStart(budget, captureSec) {
  const stop = milestones(budget).stop;
  if (!(Number(captureSec) > 0)) return stop;
  const need = Math.ceil((Number(captureSec) * 1.5 + 90) / 60);
  return Math.max(Math.round(budget * 0.6), Math.min(stop, budget - need));
}

/**
 * The clock verdict in a few words, printed on the round line, in the NEXT block and on stderr so no filter hides it.
 * @param {number} elapsed @param {number} budget @param {number} [captureAt] captureStart(); default the 80 % mark
 * @param {{ n: number, first?: string } | null} [open] the warnings open this round: NOT DONE then says what is open, or that
 *   nothing measured is and the minutes belong to the lever NEXT names (it is the clock that is not done, not a fault)
 */
export function verdict(elapsed, budget, captureAt, open = null) {
  const m = milestones(budget), stop = captureAt ?? m.stop, e = Math.round(elapsed), pct = Math.round((100 * elapsed) / budget);
  if (elapsed >= budget) return `OVER BUDGET (${e}/${budget} min): hand over now`;
  if (elapsed >= stop) return `CAPTURE NOW at ${pct} %: ${stop === m.stop ? `80 % reached at min ${m.stop}` : `the final capture starts at min ${stop} (it is long)`}, finish by min ${budget}`;
  const what = !open ? '' : open.n > 0 ? ` Open: ${open.n} warning(s)${open.first ? `, first: ${open.first.slice(0, 90)}` : ''}.` : ' No warning is open: the time is not used up, nothing is at fault; the minutes go to the lever NEXT names.';
  return `NOT DONE at ${pct} %: ${Math.max(1, stop - e)} min of look rounds left, stop adding at min ${stop}.${what}`.replace(/\.$/, '');
}

const ALL = ['still', 'loop', 'film', 'game', 'ui', 'character'];
/** references/life.md (the living-scene reference): the lever and the rows point at it when the skill folder holds it. */
const LIFE_DOC = fs.existsSync(path.join(SKILL_DIR, 'references', 'life.md'));
/**
 * Where to spend the time once a complete version exists (process.md, the levers). `ref` is the reference to READ
 * first, named by the PRIMITIVE the lever moves (a form, a material, a light operator, a motion operator), never by a
 * subject; `kinds` limits a lever to some deliverables.
 * @type {{ id: string, kinds: string[], title: string, how: string, ref: string }[]}
 */
export const LEVERS = [
  { id: 'figures', kinds: ALL, title: 'figures and faces', ref: 'characters.md §0, §0.6', how: 'the right body plan, chosen by the body\'s own properties (never one body with another head on it), every part standing off what is behind it at 1× on the LIT frame, 4–5 tones per part, a pose that says what it does' },
  { id: 'views', kinds: ['character'], title: 'a real silhouette per view', ref: 'characters.md (views and model sheets)', how: 'front: both eyes, both legs, symmetric; back: no face, back-mounted parts in front; three-quarter: near limbs on the near side; each view fills 60–80 % of its cell height; never a side view squeezed narrow (pose.yaw, turnaroundView, sheetEnv)' },
  { id: 'timing', kinds: ['character', 'loop', 'film', 'game'], title: 'action timing and follow-through', ref: 'motion.md (timing, follow-through)', how: 'anticipation, a held key, overshoot and settle on every action; contacts on the beat; nothing at constant speed' },
  { id: 'cloth', kinds: ['character'], title: 'soft and hanging parts', ref: 'motion.md (warp, fields, follow)', how: 'every soft part that hangs from the figure is a shape pinned at one edge and moved by a field (createWarp, a wave), one ramp step per fold, lagging the body' },
  { id: 'carried', kinds: ['character'], title: 'light the figure carries', ref: 'light.md (a light that follows; spill)', how: 'a small light that follows the carrier, weak enough that the carrier keeps its own colours; no disc on the plane behind' },
  { id: 'focal', kinds: ['still', 'loop', 'film', 'game', 'ui'], title: 'detail density at the focal area', ref: 'surfaces.md (materials, patterns, level of detail)', how: '2–3 scales of marks, the strongest value contrast and the crispest edges where the eye lands; compare the busy crops with the reference\'s, and each named region with its own (refkit.mjs regions)' },
  { id: 'plain', kinds: ['still', 'loop', 'film', 'game', 'ui'], title: 'the biggest plain area', ref: 'surfaces.md (form, material) · primitives.md (planes)', how: 'the calm crop gets 2–4 large value steps: a form (round, relief, a pitched plane) for the key to model, a far shape a step off the haze, a soft pattern in the surface\'s own u, v, or light that crosses it; dark areas keep 2–3 tones' },
  { id: 'light', kinds: ALL, title: 'the light view alone', ref: 'light.md §7, §12', how: 'pools that land on things, form inside the shade, no discs or rings (--view lightstops for pools); beams and glows from the engine, not overlays' },
  { id: 'framing', kinds: ['still', 'loop', 'film', 'game'], title: 'framing ink with structure', ref: 'surfaces.md (shape edges, unlit materials)', how: 'near shapes in front of the play plane as UNLIT surfaces in two or three ink tones, each a shape with an edge treatment and structure inside (a relief or a facet form), no outline round them; 10–20 % of the frame, out of the action; in a dark scene a lit edge from the key or a near emitter; no flat dark band' },
  { id: 'motion', kinds: ['loop', 'film', 'game', 'ui', 'character'], title: 'life: motion and reaction', ref: LIFE_DOC ? 'life.md §1' : 'motion.md (operators, fields)', how: 'one wind field through everything that hangs or grows, shapes that part and ring when an actor passes, a light that answers an event, a mover on every plane in that plane\'s own px, air in the light; a warp, a cycle or a follow on every soft or hinged part, follow-through after every key pose' },
  { id: 'sound', kinds: ['loop', 'film', 'game', 'ui'], title: 'sound', ref: 'sound.md', how: 'an ambience bed plus the events the eye sees; seamless over a loop' },
  { id: 'states', kinds: ['ui'], title: 'every UI state', ref: 'formats.md (UI screens)', how: 'hover, pressed, focus and disabled for every element, the transitions, icons that fill 60–75 % of their slot at 1×, panels the light reaches (round.mjs --hud)' },
  { id: 'level', kinds: ['game'], title: 'level length and beats', ref: 'formats.md (games)', how: 'measure the autopilot\'s clear time against the brief; add a second hazard, a gap, a ride or a set piece' },
  { id: 'second', kinds: ['still'], title: 'a second shot', ref: 'formats.md (stills)', how: 'another moment, crop or close-up of the same scene, judged in its own round (--t, --cam, --frame)' },
];

/**
 * The rank order per deliverable where it differs from the LEVERS list: a game is carried by its light and by a world
 * that moves and reacts before its detail; a loop or a film ranks light and life above the plain areas.
 * @type {Record<string, string[]>}
 */
export const LEVER_ORDER = {
  game: ['figures', 'light', 'motion', 'timing', 'focal', 'plain', 'framing', 'sound', 'level'],
  loop: ['figures', 'timing', 'focal', 'light', 'motion', 'plain', 'framing', 'sound'],
  film: ['figures', 'timing', 'focal', 'light', 'motion', 'plain', 'framing', 'sound'],
};
/** Live kits on screen under which the life lever moves up (life.stats.active; starting value). */
export const LIFE_MIN = 6;

/**
 * The levers that apply to a deliverable, in its rank order (sound only when the deliverable has sound).
 * @param {string} kind @param {boolean} [noSound]
 */
export function leversFor(kind, noSound = false) {
  const list = LEVERS.filter((L) => L.kinds.includes(kind) && !(L.id === 'sound' && noSound));
  const order = LEVER_ORDER[kind];
  if (!order) return list;
  const at = (/** @type {string} */ id) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return list.map((L, i) => ({ L, i })).sort((a, b) => at(a.L.id) - at(b.L.id) || a.i - b.i).map((x) => x.L);
}

/**
 * Why the life lever moves up, or '' (pickLever; game, loop, film). `life` is the page's __px.life (life.stats, or a function that returns it):
 * null = the page has none, undefined = not measured (a round on --frame).
 * @param {string} kind @param {{ kits: number, active: number, reactive: number, reacted: number } | null | undefined} life
 * @param {boolean} [piloted] the page was advanced before the shot (--step, --t, --input): reactions can be counted
 */
export function lifeIssue(kind, life, piloted = false) {
  if (!['game', 'loop', 'film'].includes(kind) || life === undefined) return '';
  if (life === null) return kind === 'film' ? '' : 'no life manager: the page has no __px.life (createLife, then window.__px.life = () => life.stats)';
  const ticked = life.active > 0 || piloted, act = ticked ? life.active : life.kits;
  if (act < LIFE_MIN) return `${act} live kit(s) ${ticked ? 'on screen' : 'in the scene'}, under ${LIFE_MIN}`;
  if (kind === 'game' && ticked && life.reactive === 0) return `none of the ${act} live kits on screen reacts to an actor`;
  if (kind === 'game' && piloted && life.reacted === 0) return 'nothing reacted during the run (no actor passed a reactive kit, or life.actor() is not called)';
  return '';
}

/** "flat light: 0.7 stops, floor 62 % of the key", or '' (FLAT_LIGHT, look.mjs lightStats). @param {{ range: number, share: number } | null | undefined} lt */
export function flatLight(lt) {
  if (!lt || !Number.isFinite(lt.range) || !(lt.range < FLAT_LIGHT.range || lt.share > FLAT_LIGHT.share)) return '';
  return `flat light: ${lt.range.toFixed(1)} stops, floor ${Math.round(100 * lt.share)} % of the key`;
}

/**
 * Why the life lever moves up on the still-camera motion cover, or '' (game, loop, film): under COVER.tiles % of the
 * screen tiles change, or a depth plane is static (lib/coverage.mjs coverageWhy). Life = kits + cover: lifeIssue
 * counts what is simulated, this says WHERE nothing moves. `cov` null / undefined = not measured.
 * @param {string} kind @param {Parameters<typeof coverageWhy>[0]} cov
 */
export function coverageIssue(kind, cov) {
  if (!['game', 'loop', 'film'].includes(kind) || !cov) return '';
  return coverageWhy(cov);
}

/** The value-structure items that are open, by lever: dark share and L p5 are the light's (haze, ambient, darks), edge density the focal detail's. */
const VALUE_LEVER = { dark: 'light', p5: 'light', edge: 'focal' };

/**
 * The measured gap of every lever this round, in margins: > 0 = open (how far past its limit), <= 0 = closed. The
 * evidence a SPENT needs (spentEvidence) and what is re-opened when every lever is marked spent (chooseLever).
 * Only levers something measures get an entry (sound, timing, cloth … have none).
 * @param {{ kind?: string, stats?: Record<string, any>, anchorStats?: Record<string, any>, light?: { range: number, share: number } | null,
 *   lightIssue?: string | null, value?: ReturnType<typeof valueGate> | null, planeHints?: ReturnType<typeof planeHints> | null,
 *   cover?: Parameters<typeof coverageWhy>[0], life?: any, piloted?: boolean, figures?: { name: string, ok: boolean }[],
 *   calmRegion?: string, darkRegion?: string, pilot?: string, rows?: Record<string, any> | null }} o   pilot: the route lint's line
 *   (state().pilot.issues): a standing jump, a jump over nothing: the level lever's gap in a game; rows: the measured
 *   rows of lib/measure.mjs (repetition: repetitionGate, layout: layoutDistance, farBand, mid: midShare, keyMotion:
 *   keyMotionGate, mass: massMotion, figureClip), each put on the lever that moves it
 * @returns {Record<string, { gap: number, text: string, region?: string }>}
 */
export function leverGaps(o) {
  /** @type {Record<string, { gap: number, text: string, region?: string }>} */ const g = {};
  const put = (/** @type {string} */ id, /** @type {number} */ gap, /** @type {string} */ text, /** @type {string} */ region = '') => {
    if (!Number.isFinite(gap)) return;
    if (!g[id] || gap > g[id].gap) g[id] = { gap: +gap.toFixed(3), text, ...(region ? { region } : {}) };
  };
  const kind = o.kind || 'still', st = o.stats || {}, an = o.anchorStats || {};
  if (Number.isFinite(st.flat)) put('plain', (st.flat - ((an.flat ?? 22) + 8)) / 8, `flat ${Math.round(st.flat)} % vs ${Math.round(an.flat ?? 22)} %`, o.calmRegion);
  // absolute limits, never stricter than the anchor itself (+20 %): a frame as good as its anchor has no gap
  const lfMax = Math.max(2.5, (an.largestFlat ?? 0) * 1.2), d8Max = Math.max(20, (an.dead8 ?? 0) * 1.2);
  if (Number.isFinite(st.largestFlat)) put('plain', (st.largestFlat - lfMax) / lfMax, `one flat region of ${st.largestFlat.toFixed(1)} % of the frame${Number.isFinite(an.largestFlat) ? ` (anchor ${(+an.largestFlat).toFixed(1)} %)` : ''}`, o.calmRegion);
  if (Number.isFinite(st.dead8)) put('framing', (st.dead8 - d8Max) / d8Max, `dead dark 8×8 blocks ${Math.round(st.dead8)} %${Number.isFinite(an.dead8) ? ` (anchor ${Math.round(an.dead8)} %)` : ''}`, o.darkRegion);
  if (Number.isFinite(st.contrast) && an.contrast > 0) put('focal', (0.8 * an.contrast - st.contrast) / (0.2 * an.contrast), `local contrast ${(+st.contrast).toFixed(2)} vs ${(+an.contrast).toFixed(2)}`);
  if (o.value) {
    // dark share and L p5 are one gap of the light lever (the larger), told together; edge density is the focal lever's
    const lv = o.value.items.filter((it) => VALUE_LEVER[it.id] === 'light'), open = lv.filter((it) => it.gap > 0);
    if (lv.length) put('light', Math.max(...lv.map((it) => it.gap)), (open.length ? open : lv.slice(0, 1)).map((it) => it.text).join('; '), lv[0].region);
    for (const it of o.value.items) if (VALUE_LEVER[it.id] !== 'light') put(VALUE_LEVER[it.id], it.gap, it.text, it.region);
  }
  if (o.light && Number.isFinite(o.light.range)) put('light', (FLAT_LIGHT.range - o.light.range) / FLAT_LIGHT.range, `light range ${o.light.range.toFixed(1)} stops on the play band`, 'the play band');
  if (o.lightIssue) put('light', 1, o.lightIssue);
  for (const h of o.planeHints || []) put('light', h.gap, h.text, `the ${h.plane} plane`);
  const figs = (o.figures || []).filter((f) => !(/** @type {any} */ (f).off));              // a figure off screen is not judged
  if (figs.length) { const bad = figs.filter((f) => !f.ok); put('figures', bad.length ? bad.length / figs.length : -1, bad.length ? `${bad.length} of ${figs.length} figure(s) fail the lit check (${bad.slice(0, 2).map((f) => f.name).join(', ')})` : `${figs.length} figure(s) read on the lit frame`); }
  if (kind === 'game' && o.pilot) put('level', 1, o.pilot);
  // the rows that name a place (lib/measure.mjs): each feeds the lever that moves it
  // (while the value structure is off the reference it stays the light lever's gap: these are downstream of it)
  const m = o.rows || {}, lightFree = !(o.value && o.value.off);
  if (m.repetition && m.repetition.items.length) { const it = m.repetition.items[0]; put('plain', it.gap, it.text, it.where); }
  // whole objects that are copies of one another, and the named regions of the plan (each on the lever that moves it)
  if (m.objects && Number.isFinite(m.objects.gap) && kind !== 'ui') put('plain', m.objects.gap, m.objects.text || 'no whole object is a copy of another', m.objects.where);
  if (m.regions && Array.isArray(m.regions.rows)) for (const r of m.regions.rows) put(regionLever(r), r.gap - 1, `region ${r.name}: ${r.ok ? `reads as planned (${r.worst} ${r.now ?? '-'})` : r.hint}`, `the region ${r.name}`);
  if (m.layout) {
    const w = m.layout.worst[0], id = w && /lighter|darker|bluer|yellower|redder|greener/.test(w.how) ? 'light' : 'plain';
    if (id !== 'light' || lightFree) put(id, m.layout.gap, m.layout.text, m.layout.worst.slice(0, 3).map((/** @type {any} */ r) => `the ${r.name}`).join(', '));
  }
  if (lightFree && m.farBand && m.farBand.ref) put('light', m.farBand.gap, m.farBand.text, 'the far planes');
  if (lightFree && m.mid) put('light', m.mid.gap, m.mid.text);
  if (lightFree && m.keyMotion && m.keyMotion.claimed) put('light', m.keyMotion.gap, m.keyMotion.text);
  if (m.figureClip && m.figureClip.figures.length) put('figures', m.figureClip.gap, m.figureClip.text || `${m.figureClip.figures.length} figure(s) hold their parts over ${m.figureClip.samples} samples`);
  if (m.mass && m.mass.masses.length && ['game', 'loop', 'film'].includes(kind)) put('motion', m.mass.gap, m.mass.text || `every large mass moves (${m.mass.pxShare.toFixed(0)} % of px ever change)`, m.mass.masses.filter((/** @type {any} */ x) => x.verdict !== 'moves' && x.verdict !== 'marks').map((/** @type {any} */ x) => x.name).join(', '));
  if (['game', 'loop', 'film'].includes(kind)) {
    const lw = lifeIssue(kind, o.life, o.piloted);
    if (lw) put('motion', 1, lw);
    else if (o.life) put('motion', -1, `${o.life.active || o.life.kits} live kit(s)`);
    const cov = o.cover;
    if (cov && Number.isFinite(cov.share)) {
      const nt = cov.cols * cov.rows, why = coverageWhy(cov), dead = deadText(cov.dead, 2);
      let gap = (COVER.tiles - cov.share) / COVER.tiles;
      for (const b of cov.bands) if (b.name !== 'fore' && b.tiles >= (nt * COVER.bandMin) / 100) gap = Math.max(gap, (COVER.band - b.share) / COVER.band);
      put('motion', gap, why || `${Math.round(cov.share)} % of the screen moves at a still camera`, dead.replace(/: static/g, ''));
    }
  }
  return g;
}

/**
 * The lever a region's worst number belongs to: its tone, hue or shade share is the light's; what it is made of (edge
 * direction, mark size, edge density, hairlines) is the plain lever's on a large mass (a tenth of the scene or more)
 * and the focal lever's on a small one.
 * @param {{ worst: string, box?: number[] }} r
 */
export function regionLever(r) {
  if (r.worst === 'L' || r.worst === 'hue' || r.worst === 'shadeShare') return 'light';
  return r.box && r.box[2] * r.box[3] >= 0.1 ? 'plain' : 'focal';
}

/**
 * The part of the scene a frame shows, in fractions of the scene: all of it for a scene of one frame; else a window
 * of one frame at the camera the page reports (or --view).
 * @param {any} plan @param {{ width: number, height: number }} frame @param {{ x: number, y: number } | null} [cam] world px of the frame's own size
 * @param {string | null} [given] "x,y,w,h"
 * @returns {{ box: number[], why: string }}
 */
export function planView(plan, frame, cam = null, given = null) {
  if (given) {
    const v = String(given).split(',').map(Number);
    if (v.length !== 4 || v.some((x) => !Number.isFinite(x)) || !(v[2] > 0 && v[3] > 0)) throw new UsageError('--view expects x,y,w,h as fractions of the scene');
    return { box: v, why: '--view' };
  }
  const size = Array.isArray(plan.size) ? plan.size : [frame.width, frame.height], sc = Array.isArray(plan.scene) ? plan.scene : size;
  const fw = Math.max(1, sc[0] / size[0]), fh = Math.max(1, sc[1] / size[1]);
  if (fw < 1.01 && fh < 1.01) return { box: [0, 0, 1, 1], why: 'the scene is one frame' };
  const w = 1 / fw, h = 1 / fh, cl = (/** @type {number} */ v, /** @type {number} */ hi) => Math.max(0, Math.min(hi, v));
  if (!cam) return { box: [0, 0, +w.toFixed(4), +h.toFixed(4)], why: 'no camera read: the scene\'s left and top (pass --view x,y,w,h)' };
  return { box: [+cl(cam.x / (frame.width * fw), 1 - w).toFixed(4), +cl(cam.y / (frame.height * fh), 1 - h).toFixed(4), +w.toFixed(4), +h.toFixed(4)], why: `the camera at ${Math.round(cam.x)},${Math.round(cam.y)}` };
}

/**
 * Is a lever spent, by the numbers? `hist` = its gap in every round that measured it, oldest first (gapHistory).
 * ok when the gap is closed now, or it moved by a quarter of its margin or more since its worst earlier round; a
 * lever no round measured is taken on the reason alone (measured: false). Not ok: an open gap that has not moved.
 * @param {{ round: number, gap: number, text: string, region?: string }[]} hist
 * @returns {{ ok: boolean, measured: boolean, text: string }}
 */
export function spentEvidence(hist) {
  if (!hist.length) return { ok: true, measured: false, text: 'no number measures this lever: the reason stands' };
  const now = hist[hist.length - 1], rn = (/** @type {number} */ r) => `r${String(r).padStart(2, '0')}`;
  let base = null;
  for (const h of hist.slice(0, -1)) if (!base || h.gap > base.gap) base = h;
  const was = base && base.gap > 0 && base.text !== now.text ? `; it was ${base.text} in ${rn(base.round)}` : '';
  if (now.gap <= 0) return { ok: true, measured: true, text: `gap closed in ${rn(now.round)}: ${now.text}${was}` };
  if (base && base.gap - now.gap >= 0.25) return { ok: true, measured: true, text: `moved: ${base.text} (${rn(base.round)}) -> ${now.text} (${rn(now.round)}); the gap is still open${now.region ? ` (${now.region})` : ''}` };
  return { ok: false, measured: true, text: `${now.text}${now.region ? ` — ${now.region}` : ''}: open in ${rn(now.round)}${base ? ` and not moved since ${rn(base.round)} (${base.text})` : ', the only round that measured it'}` };
}

/**
 * A lever's measured gap in every round of a rounds folder that has one (round.json `gaps`), oldest first.
 * @param {string} roundsDir @param {string} id
 * @returns {{ round: number, gap: number, text: string, region?: string }[]}
 */
export function gapHistory(roundsDir, id) {
  /** @type {{ round: number, gap: number, text: string, region?: string }[]} */ const out = [];
  let ents = [];
  try { ents = fs.readdirSync(roundsDir); } catch { return out; }
  for (const e of ents.sort()) {
    const m = /^r(\d+)$/.exec(e);
    if (!m) continue;
    const j = readJson(path.join(roundsDir, e, 'round.json')), g = j && j.gaps && j.gaps[id];
    if (g && Number.isFinite(g.gap)) out.push({ round: Number(m[1]), gap: g.gap, text: String(g.text || ''), ...(g.region ? { region: String(g.region) } : {}) });
  }
  return out.sort((a, b) => a.round - b.round);
}

/**
 * Rank the open levers: the list order, moved up by what the round measured, down by the rounds already spent on each.
 * @param {{ kind?: string, noSound?: boolean, boxes?: { h: number }[], frameH?: number, stats?: Record<string, any>,
 *   anchorStats?: Record<string, any>, figures?: { name: string, ok: boolean, problems: string[] }[],
 *   spent?: Set<string> | string[], worked?: Record<string, number>, shown?: string[], lightIssue?: string | null,
 *   light?: { range: number, share: number } | null, life?: { kits: number, active: number, reactive: number, reacted: number } | null,
 *   piloted?: boolean, cover?: Parameters<typeof coverageWhy>[0], value?: ReturnType<typeof valueGate> | null,
 *   planeHints?: ReturnType<typeof planeHints> | null }} o
 *   lightIssue: an engine light warning this round (a light faded by the budget, a light inside a solid);
 *   light: lightStats of the light view (flat light moves the light lever up); life, piloted: see lifeIssue;
 *   cover: the still-camera motion cover (coverageIssue: life = kits + cover); value: the value-structure gate against
 *   the reference (off = the TOP lever: light for dark share / L p5, focal for edge density alone); planeHints: flat
 *   planes, painted shade, no cast shadow (look.mjs planeHints)
 * @returns {{ id: string, title: string, how: string, ref: string, why: string } | null} null: every lever is spent
 */
export function pickLever(o) {
  const kind = o.kind || 'still', boxes = o.boxes || [], H = o.frameH || 360, st = o.stats || {}, an = o.anchorStats || {};
  const spent = new Set(o.spent || []), worked = o.worked || {}, shown = o.shown || [], figs = (o.figures || []).filter((f) => !(/** @type {any} */ (f).off));
  const gaps = /** @type {Record<string, { gap: number, text: string, region?: string }>} */ (/** @type {any} */ (o).gaps || {});
  let best = null, bestScore = Infinity;
  const vOpen = o.value && o.value.off ? o.value.items.filter((it) => it.gap > 0) : [];
  const vLight = vOpen.filter((it) => VALUE_LEVER[it.id] === 'light'), vEdge = vOpen.filter((it) => it.id === 'edge');
  leversFor(kind, o.noSound).forEach((L, i) => {
    if (spent.has(L.id)) return;
    let score = i, why = '';
    if (L.id === 'figures') {
      const bad = figs.filter((f) => !f.ok), small = boxes.filter((b) => b.h < H * 0.065).length;
      if (bad.length) { score -= 20; why = `${bad.length} of ${figs.length} figure(s) fail the lit check: ${bad.slice(0, 2).map((f) => `${f.name} ${f.problems.map((p) => p.split(':')[0]).join('+')}`).join(', ')}`; }
      else if (small) { score -= 20; why = `${small} actor box(es) under 6.5 % of H`; }
      else if (boxes.length) { score -= 2; why = `${boxes.length} actor box(es) reported`; }
      else { score += 3; why = 'if the work has people, animals or vehicles'; }
    }
    if (L.id === 'plain' && (st.flat > (an.flat ?? 22) + 8 || st.largestFlat > 2.5)) { score -= 3; why = `flat ${Math.round(st.flat)} % vs ${Math.round(an.flat ?? 22)} %${st.largestFlat > 2.5 ? `, one flat region ${st.largestFlat.toFixed(1)} %` : ''}`; }
    if (L.id === 'framing' && st.dead8 > 20) { score -= 4; why = `dead dark 8×8 blocks ${Math.round(st.dead8)} %`; }
    if (L.id === 'light') {
      const flat = flatLight(o.light), ph = (o.planeHints || []).slice(0, 2).map((h) => h.text);
      if (o.lightIssue || flat) { score -= 20; why = [o.lightIssue, flat].filter(Boolean).join('; '); }
      else if (ph.length) { score -= 8; }
      if (ph.length) why = [why, ...ph].filter(Boolean).join('; ');
      // the value structure is off the reference: the top lever, above failing figures
      if (vLight.length) { score = Math.min(score, i) - 25; why = [`value structure off the reference${/** @type {any} */ (o.value).washed ? ' (washed: haze and ambient over everything, no darks)' : ''}: ${vLight.map((it) => it.text).join('; ')}`, why].filter(Boolean).join('; '); }
    }
    if (L.id === 'focal' && vEdge.length) { score -= vLight.length ? 4 : 25; why = `value structure off the reference: ${vEdge[0].text}`; }
    if (L.id === 'motion') {
      const lw = lifeIssue(kind, o.life, o.piloted), cw = coverageIssue(kind, o.cover);
      if (lw || cw) { score -= lw && cw ? 8 : 6; why = [lw, cw].filter(Boolean).join('; '); }
    }
    // a measured gap that is open and that no rule above named (repetition, layout, far band, a mass that does not
    // move, a part lost over the clip): its lever moves up with the gap's own text
    const g = gaps[L.id];
    if (g && g.gap > 0 && score > i - 3) { score = i - 6 - Math.min(4, 2 * g.gap); why = `${g.text}${g.region ? ` — ${g.region}` : ''}`; }
    if (L.id === 'timing' && !boxes.length && kind !== 'character') score += 6;   // no actors reported: little to time
    if (L.id === 'states' || L.id === 'level' || L.id === 'views') score -= 5;     // the format's own lever ranks high
    score += 6 * (worked[L.id] || 0) + 2 * shown.filter((s) => s === L.id).length;
    if (score < bestScore) { bestScore = score; best = { id: L.id, title: L.title, how: L.how, ref: L.ref, why }; }
  });
  return best;
}

/**
 * This round's lever: the previous round's lever stays until notes tagged [id] show it was worked in 2 rounds (or it
 * was named 4 rounds running); a lever is spent by --done or after 3 worked rounds; then the next one by rank.
 * @param {Parameters<typeof pickLever>[0] & { current?: string | null, run?: number, gaps?: Record<string, { gap: number, text: string, region?: string }> | null,
 *   reopen?: boolean, na?: Iterable<string> | null }} o
 *   current: the lever the last round named; run: how many rounds in a row it was named; gaps: leverGaps() of the
 *   round (3 worked rounds spend a lever only when its gap is not open); reopen: the budget is not over, so when
 *   every lever is spent the one with the largest measured gap is opened again (never "all spent"); na: levers marked
 *   n/a (--done --na), re-opened only when nothing else is left
 * @returns {{ lever: { id: string, title: string, how: string, ref: string, why: string } | null, open: string[], spent: string[], kept: boolean, reopened?: string }}
 */
export function chooseLever(o) {
  const worked = o.worked || {}, spent = new Set(o.spent || []), gaps = o.gaps || {};
  for (const [id, n] of Object.entries(worked)) if (n >= 3 && !(gaps[id] && gaps[id].gap > 0)) spent.add(id);
  const avail = leversFor(o.kind || 'still', o.noSound), open = avail.filter((L) => !spent.has(L.id)).map((L) => L.id);
  const spentHere = avail.filter((L) => spent.has(L.id)).map((L) => L.id);
  if (!open.length && o.reopen && avail.length) {
    const na = new Set(o.na || []);
    let L = null;
    for (const x of avail) if (gaps[x.id] && gaps[x.id].gap > 0 && (!L || gaps[x.id].gap > gaps[L.id].gap)) L = x;
    const g = L ? gaps[L.id] : null;
    let near = null;
    if (!L) {
      // no gap is open: the lever whose number sits nearest its limit (the largest REMAINING difference), and not the
      // one the last rounds already named (each naming in the last 8 rounds costs half a margin): never one lever by
      // rank round after round
      const pool = avail.filter((x) => !na.has(x.id)), shown = o.shown || [];
      const scoreOf = (/** @type {typeof LEVERS[number]} */ x) => (gaps[x.id] ? Math.max(-1.5, gaps[x.id].gap) : -1.5) - 0.5 * shown.filter((s) => s === x.id).length;
      for (const x of pool.length ? pool : avail) if (!L || scoreOf(x) > scoreOf(L)) L = x;
      L = L || avail[0];
      near = gaps[L.id] || null;
    }
    const why = g ? `RE-OPENED: every lever was marked spent and the budget is not over; the largest measured gap left is ${g.text}${g.region ? ` — look at ${g.region}` : ''}`
      : near ? `RE-OPENED: every lever was marked spent and the budget is not over; no measured gap is open, so the largest remaining difference: ${near.text}${near.region ? ` — look at ${near.region}` : ''}`
        : 'RE-OPENED: every lever was marked spent and the budget is not over; no measured gap is open and no number measures this lever: find its biggest difference on the sheet';
    return { lever: { id: L.id, title: L.title, how: L.how, ref: L.ref, why }, open: [L.id], spent: spentHere.filter((id) => id !== /** @type {any} */ (L).id), kept: false, reopened: L.id };
  }
  if (!open.length) return { lever: null, open, spent: spentHere, kept: false };
  const cur = o.current && open.includes(o.current) && (worked[o.current] || 0) < 2 && (o.run || 0) < 4 ? o.current : null;
  if (cur) {
    const L = /** @type {typeof LEVERS[number]} */ (LEVERS.find((x) => x.id === cur));
    const ranked = pickLever({ ...o, spent });
    const why = ranked && ranked.id === cur ? ranked.why : '';
    return { lever: { id: L.id, title: L.title, how: L.how, ref: L.ref, why: `${why ? why + '; ' : ''}worked in ${worked[cur] || 0} of 2 rounds` }, open, spent: spentHere, kept: true };
  }
  return { lever: pickLever({ ...o, spent }), open, spent: spentHere, kept: false };
}

/**
 * The phase of the work and the NEXT block: at most 5 short lines that say what to look at, what to do, which section
 * to READ for the lever, and when the next round and the final capture are. Nothing in it says "wait".
 * @param {{ elapsed: number, budget: number, round: number, sheet?: string, logPath?: string, anchor?: string,
 *   complete?: string | null, converged?: string | null, lever?: { id?: string, title: string, how: string, ref: string, why?: string } | null,
 *   allSpent?: string[] | null, repeat?: { word: string, rounds: number[], text: string } | null, captureAt?: number, rework?: string | null,
 *   capture?: { sec: number | null, file?: string, fresh?: boolean | null, motion?: boolean }, open?: { n: number, first?: string } | null, clockNote?: string,
 *   regions?: { sheet: string, n: number, off: number, names: string[] } | null }} s   regions: the plan's named regions this round (the 4x sheet,
 *   how many are off): they are looked at before the capture
 *   elapsed and budget in minutes; round = this round's number (0 = clock only); complete = why a complete version
 *   is known to exist (null: not known); converged = why the rounds look converged; lever = chooseLever().lever;
 *   allSpent = the spent levers when none is open (the rounds go on: there is no "all levers spent" verdict); repeat = repeatedDiff(); captureAt = captureStart();
 *   rework = reworkReason(): the clock was started on something already complete, so the build advice is skipped;
 *   capture.sec = the longest recording measured (capture.estimate: only a --dry-estimate), capture.fresh = out/ holds a capture newer than the code
 * @returns {{ phase: string, pct: number, next: string, block: string[], nextRoundAt: number | null, verdict: string }}
 */
export function nextStep(s) {
  const m = milestones(s.budget), stop = s.captureAt ?? m.stop, pct = Math.round((100 * s.elapsed) / s.budget), e = Math.round(s.elapsed);
  const log = s.logPath || 'shots/LOG.md', cap = s.capture || { sec: null };
  const capTime = cap.sec ? (cap.estimate ? `the capture is estimated at ${Math.round(cap.sec)} s` : `the last recording took ${Math.round(cap.sec)} s`) : 'time it once: record.mjs … --dry-estimate';
  // a rework starts from a complete version: no build phase, the levers from minute 0
  const done = !!s.rework || (!!s.complete && s.elapsed >= m.firstLo) || s.elapsed >= m.firstHi;
  // every lever marked spent is never a reason to stop before the budget ends: the rounds go on (chooseLever re-opens one)
  const all = done && s.allSpent && s.allSpent.length && !s.lever;
  const v = verdict(s.elapsed, s.budget, stop);
  /** @type {string[]} */ const block = [];
  /** @type {string} */ let phase;
  if (s.elapsed >= s.budget) {
    phase = 'over';
    block.push('HAND OVER now: the deliverables you have, the checks you ran (checks.md §1) and NOTES with what falls short.');
  } else if (s.elapsed >= stop) {
    phase = 'capture';
    if (s.regions && s.regions.n) block.push(s.regions.off
      ? `REGIONS FIRST: ${s.regions.off} of ${s.regions.n} named region(s) do not read as planned (${s.regions.names.slice(0, 4).join(', ')}). Open ${s.regions.sheet} (each at 4x beside its reference) before the capture: fix the worst, or say in NOTES why it stays.`
      : `REGIONS: all ${s.regions.n} named region(s) read as planned; look at ${s.regions.sheet} at 4x once before the capture.`);
    block.push(cap.fresh
      ? 'CAPTURE: out/ already holds a capture of the current code. Keep it; re-capture only if the code changes.'
      : `CAPTURE the deliverables once now (formats.md §8–10; ${capTime}). Then the checks (checks.md §1).`);
    block.push(`NOTES last: what was made, the numbers, what falls short. Finish by min ${s.budget}.`);
  } else {
    phase = done ? 'rounds' : 'build';
    if (s.round) block.push(`LOOK at ${s.sheet || 'the sheet'}${s.regions && s.regions.n ? ` and ${s.regions.sheet} (the plan's regions at 4x${s.regions.off ? `, ${s.regions.off} off` : ''})` : ''}, then: round.mjs --note "…" "…" "…" (the 3 biggest differences from the anchor, biggest first, each with where and its lever; they go under round ${s.round} in ${log})`);
    else block.push('LOOK: run a round (round.mjs) after every 2–3 changes.');
    if (!done) block.push(s.elapsed < m.firstLo
      ? `DO: big shapes and light first (process.md §4–5). First working version by min ${m.firstLo}–${m.firstHi}; then round.mjs --complete.`
      : `DO: finish the first working version (due by min ${m.firstHi}; a game plays end to end, a sheet has every view); then round.mjs --complete.`);
    else if (s.repeat) block.push(`DO: "${s.repeat.word}" keeps coming back in your notes (r${s.repeat.rounds.join(', r')}): it is the biggest difference left. Fix it now, even if you set it out of scope ("${s.repeat.text.slice(0, 70)}").`);
    else block.push(`DO: fix difference 1 in 1–3 changes.${s.converged ? ` CONVERGED (${s.converged}): change lever, not done.` : ' A difference that survives two rounds needs a different lever.'}`);
    if (done && s.lever) block.push(`LEVER: READ ${s.lever.ref} — ${s.lever.title}${s.lever.why ? ` (${s.lever.why})` : ''}: ${s.lever.how}. Tag notes [${s.lever.id ?? 'id'}]; round.mjs --done ${s.lever.id ?? 'id'} "why" when spent.`);
    else if (all) block.push(`LEVER: every lever is marked spent (${/** @type {string[]} */ (s.allSpent).join(', ')}), and ${Math.max(1, stop - e)} min of look rounds remain: that is not a reason to stop. Work the biggest difference on the sheet; the next round re-opens the lever with the largest measured gap.`);
    const openText = !s.open ? '' : s.open.n > 0 ? ` OPEN: ${s.open.n} warning(s) this round${s.open.first ? `, first: ${s.open.first.slice(0, 110)}` : ''}.` : ' OPEN: no warning is open; NOT DONE means only that the clock is not used up, nothing measured is at fault.';
    const at = Math.min(stop, e + m.every);
    block.push(`TIME: next round ~min ${at}; final capture from min ${stop} (${capTime}${cap.fresh ? '; out/ has a capture of this code' : ''}). Never wait for the clock: spare minutes go to the lever.${openText}${s.clockNote ? ` ${s.clockNote}` : ''}`);
    return { phase, pct, nextRoundAt: at, verdict: v, block, next: block.join('\n') };
  }
  return { phase, pct, nextRoundAt: null, verdict: v, block, next: block.join('\n') };
}

/**
 * Why a complete version is known to exist, or null: files in out/, a COMPLETE line in the LOG (round.mjs
 * --complete), or six rounds or more. nextStep still keeps the build advice until 35 % of the budget.
 * @param {{ cwd: string, round: number, logText?: string }} o
 */
export function completeReason(o) {
  const out = path.join(o.cwd, 'out');
  try { if (fs.existsSync(out) && fs.readdirSync(out).some((f) => !f.startsWith('.'))) return 'out/ has files'; } catch { /* none */ }
  if (/^COMPLETE\b/m.test(o.logText || '')) return 'marked COMPLETE in the LOG';
  if (o.round >= 6) return `round ${o.round}`;
  return null;
}

/**
 * Share (%) of px whose colour differs by more than 6 in any channel between two frames of the same size (NaN if not).
 * @param {{ width: number, height: number, data: Uint8Array }} a @param {{ width: number, height: number, data: Uint8Array }} b
 */
export function frameChange(a, b) {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return NaN;
  let n = 0;
  const N = a.width * a.height, A = a.data, B = b.data;
  for (let i = 0, p = 0; i < N; i++, p += 4) if (Math.abs(A[p] - B[p]) > 6 || Math.abs(A[p + 1] - B[p + 1]) > 6 || Math.abs(A[p + 2] - B[p + 2]) > 6) n++;
  return (100 * n) / N;
}

/**
 * Why the rounds look converged, or null: the last two rounds each changed under 0.3 % of the frame; this frame is
 * back to the one two rounds ago (a revert); or the LOG's last two rounds say "revert".
 * @param {{ change: number, prevChange?: number | null, vsTwoBack?: number | null, logText?: string, round: number }} o
 */
export function convergedReason(o) {
  if (Number.isFinite(o.change) && o.prevChange != null && Number.isFinite(o.prevChange) && o.change < 0.3 && o.prevChange < 0.3) return `the last 2 rounds changed ${o.prevChange.toFixed(2)} % and ${o.change.toFixed(2)} % of the frame`;
  if (o.vsTwoBack != null && Number.isFinite(o.vsTwoBack) && o.vsTwoBack < 0.05 && o.change > 0.05) return `this frame is back to round ${o.round - 2}: a revert`;
  const secs = splitRounds(o.logText || '').filter((r) => r.round >= o.round - 2 && r.round < o.round);
  if (secs.length >= 2 && secs.every((r) => /revert/i.test(r.body))) return 'the LOG\'s last 2 rounds were reverts';
  return null;
}

/** The Deliverable line of DECISIONS.md in lower case ('' while it is the template). @param {string} [decisions] */
function deliverableLine(decisions) {
  const line = String(decisions || '').split('\n').find((l) => /^\s*[-*]?\s*(\*\*)?deliverable/i.test(l)) || '';
  return isTemplate(decisions || '') ? '' : line.toLowerCase();
}

/**
 * The deliverable kind for the lever list: from the Deliverable line of DECISIONS.md, else the flags. A model sheet,
 * turnaround or animated character is 'character'.
 * @param {{ decisions?: string, hud?: boolean, input?: boolean }} o
 * @returns {'ui' | 'game' | 'film' | 'loop' | 'still' | 'character'}
 */
export function kindOf(o) {
  const d = deliverableLine(o.decisions);
  if (/turnaround|model sheet|character sheet|design sheet|pose sheet|character design|animated character|character animation/.test(d)) return 'character';
  // "3 screens wide", "two screens tall", "full screen", "screenshot" measure or name a frame: they are not a UI brief
  const u = d.replace(/(\d+(\.\d+)?|one|two|three|four|five|six|a few|several|half a)\s*-?\s*screens?(\s*(wide|tall|high|long|across|deep))?|screens?\s*(wide|tall|high|long|across)|full[- ]?screen|screen[- ]?(shot|space|size|shake)s?|on[- ]screen|off[- ]screen/g, ' ');
  const game = /game|platformer|playable|level/.test(u);
  if (/\bui\b|menu|inventory|\bhud\b/.test(u) || (/screen/.test(u) && !game)) return 'ui';
  if (/game|platformer|playable|level/.test(d)) return 'game';
  if (/film|video|mp4|clip/.test(d)) return 'film';
  if (/loop|gif|animation|animated/.test(d)) return 'loop';
  if (/still|poster|wallpaper|png|picture/.test(d)) return 'still';
  if (o.hud) return 'ui';
  if (o.input) return 'game';
  return 'still';
}

/** True when the Deliverable line names only silent formats (GIF, PNG) and no video, game or sound. @param {string} [decisions] */
export function noSoundOf(decisions) {
  const d = deliverableLine(decisions);
  return /\bgif|\bpng|sheet|still|poster/.test(d) && !/mp4|video|film|game|sound|audio|music|score/.test(d);
}

/** True when DECISIONS.md is still the starter's template (two or more of its prompts left in). @param {string} text */
export function isTemplate(text) {
  const t = String(text);
  return ['format (game, still, poster', 'in one sentence.', 'where the key light comes from', 'the ramps (dark → light)', 'what moves, loop length']
    .filter((p) => t.includes(p)).length >= 2;
}

// ---------------------------------------------------------------- anchor

/**
 * Resolve an anchor given as a path or a gallery name. Returns an absolute path or null.
 * @param {string} a @param {string} [cwd]
 */
export function resolveAnchor(a, cwd = process.cwd()) {
  if (!a) return null;
  const s = String(a).trim().replace(/^[`'"]+|[`'".,;:)]+$/g, '');
  if (!s) return null;
  const p = path.resolve(cwd, s);
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  const name = s.replace(/^.*assets\/gallery\//, '').replace(/\.png$/i, '');
  const tries = name.includes('/') ? [name] : KINDS.map((k) => `${k}/${name}`);
  for (const t of tries) {
    const f = path.join(GALLERY, `${t}.png`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

/**
 * The anchor line of DECISIONS.md: the first token on it that resolves to an image or a gallery name.
 * @param {string} text @param {string} [cwd]
 */
export function anchorFromDecisions(text, cwd = process.cwd()) {
  const line = String(text).split('\n').find((l) => /^\s*[-*]?\s*(\*\*)?anchor\b/i.test(l));
  if (!line) return null;
  for (const tok of line.replace(/^\s*[-*]?\s*(\*\*)?anchor(\*\*)?:?(\*\*)?/i, '').split(/[\s,()]+/)) {
    if (!tok || tok.startsWith('<')) continue;
    const f = resolveAnchor(tok, cwd);
    if (f) return f;
  }
  return null;
}

/** Gallery names with their "teaches" line, from references/gallery.md §1. */
export function galleryList() {
  const md = fs.readFileSync(path.join(SKILL_DIR, 'references', 'gallery.md'), 'utf8');
  const out = [];
  for (const m of md.matchAll(/^\| `([\w-]+\/[\w-]+)\.png`[^|]*\|[^|]*\|[^|]*\| ([^|]+) \|$/gm)) out.push({ name: m[1], teaches: m[2].trim() });
  return out;
}

/**
 * The --key names: rows of the "Key anchors" table in references/gallery.md §2
 * ("| mood | `name` | `kind/file` | sets | does not set |").
 * @returns {{ name: string, file: string, mood: string, sets: string }[]}
 */
export function galleryKeys() {
  const md = fs.readFileSync(path.join(SKILL_DIR, 'references', 'gallery.md'), 'utf8');
  const out = [];
  for (const m of md.matchAll(/^\| ([^|`]+) \| `([\w-]+)` \| `((?:source|generated|made-with-engine)\/[\w-]+)` \| ([^|]+) \|/gm)) {
    out.push({ mood: m[1].trim(), name: m[2], file: m[3], sets: m[4].trim() });
  }
  return out;
}

/**
 * Resolve a --key: a key name from gallery.md §2, else anything --anchor takes. Absolute path or null.
 * @param {string} k @param {string} [cwd]
 */
export function resolveKey(k, cwd = process.cwd()) {
  const s = String(k || '').trim();
  if (!s) return null;
  const hit = galleryKeys().find((g) => g.name === s);
  return hit ? resolveAnchor(hit.file, cwd) : resolveAnchor(s, cwd);
}

/**
 * Key and colour of a frame, for picking the closest anchor: luma p50, sat p50, dark-plane share, mean hue.
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function mood(img) {
  const I = prep(img), st = lookStats(I);
  let hx = 0, hy = 0;
  for (let i = 0; i < I.N; i += 3) if (I.S[i] > 0.15 && I.V[i] > 0.12) { const a = (I.Hue[i] * Math.PI) / 180; hx += Math.cos(a) * I.S[i]; hy += Math.sin(a) * I.S[i]; }
  return { lum: st.lumP50, sat: st.satP50, dark: st.planeDark / 100, hx: hx / (I.N / 3), hy: hy / (I.N / 3) };
}

/**
 * The engine render whose key and colour are closest to the frame.
 * @param {{ width: number, height: number, data: Uint8Array }} frame
 * @returns {{ file: string, name: string, dist: number }}
 */
export function pickAnchor(frame) {
  const f = mood(frame);
  let best = { file: '', name: '', dist: Infinity };
  for (const n of SCENES) {
    const file = path.join(GALLERY, 'source', `${n}.png`);
    if (!fs.existsSync(file)) continue;
    const g = mood(loadImage(file));
    const dist = 2 * Math.abs(f.lum - g.lum) + Math.abs(f.sat - g.sat) + Math.abs(f.dark - g.dark) + Math.hypot(f.hx - g.hx, f.hy - g.hy);
    if (dist < best.dist) best = { file, name: `source/${n}`, dist };
  }
  return best;
}

/**
 * Bring an anchor to the frame's pixel scale: a whole-number upscale is reduced to its native px; a picture that is
 * still LARGE after that (a photo, a painting: wider than 960 px, or over 540 px on its shorter side, which no
 * pixel-art frame is) is box-resized to the frame's scale: to the frame's width, or, when the frame's height is given,
 * to the smallest size that covers the frame both ways (so an upright picture beside an upright frame is not left at
 * photo size). A native pixel-art anchor stays 1:1, so one art px is one art px in both.
 * @param {{ width: number, height: number, data: Uint8Array }} img @param {number} frameW @param {number} [frameH]
 * @returns {{ img: { width: number, height: number, data: Uint8Array }, how: string }}
 */
export function anchorAtScale(img, frameW, frameH) {
  const k = pixelScale(img);
  let a = decimate(img, k), how = k > 1 ? `reduced ${k}x to native px` : 'native px';
  const large = a.width > 960 || Math.min(a.width, a.height) > NATIVE_SIDE;
  const f = frameH ? Math.max(frameW / a.width, frameH / a.height) : frameW / a.width;
  if (large && f < 1) {
    const w = Math.max(1, Math.round(a.width * f)), h = Math.max(1, Math.round(a.height * f));
    a = resizeBox(a, w, h);
    how += frameH && w !== frameW ? `, box-resized to the frame's scale (${w}x${h})` : `, box-resized to the frame width ${frameW}`;
  }
  return { img: a, how };
}

// ---------------------------------------------------------------- where to look

/**
 * Edge density per tile: the share of px whose luma differs from the right or lower neighbour by more than 0.03.
 * Tiles are cw×ch on a half-tile grid. Returns tiles with their mean luma and their shares of dark-plane px
 * (L < 0.135) and of black px (L < 0.045).
 * @param {{ width: number, height: number, data: Uint8Array }} img @param {number} cw @param {number} ch
 */
export function tileScores(img, cw, ch) {
  const W = img.width, Hh = img.height, d = img.data, L = new Float32Array(W * Hh), E = new Uint8Array(W * Hh);
  for (let i = 0; i < W * Hh; i++) L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if ((x < W - 1 && Math.abs(L[i] - L[i + 1]) > 0.03) || (y < Hh - 1 && Math.abs(L[i] - L[i + W]) > 0.03)) E[i] = 1;
  }
  // a dither or speckle px (its 4 neighbours alike, itself different) is not structure: drop it and its edge
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, n = L[i - 1];
    if (L[i + 1] === n && L[i - W] === n && L[i + W] === n && L[i] !== n) { E[i] = 0; E[i - 1] = 0; E[i - W] = 0; }
  }
  const out = [], sx = Math.max(1, cw >> 1), sy = Math.max(1, ch >> 1);
  for (let y = 0; y + ch <= Hh; y += sy) for (let x = 0; x + cw <= W; x += sx) {
    let e = 0, l = 0, dk = 0, bk = 0;
    for (let yy = y; yy < y + ch; yy++) for (let xx = x; xx < x + cw; xx++) { const i = yy * W + xx; e += E[i]; l += L[i]; if (L[i] < 0.135) dk++; if (L[i] < 0.045) bk++; }
    const n = cw * ch;
    out.push({ x, y, w: cw, h: ch, edges: e / n, lum: l / n, dark: dk / n, black: bk / n });
  }
  return out;
}

/**
 * The n busiest tiles that do not overlap (dither and speckle do not count as busy); the calmest other tile in the
 * mid and light planes (≤ 20 % dark px; else the calmest that is not black); and the calmest mostly dark tile
 * (≥ 80 % dark px, at most half of them black: not framing ink), or null: big calm areas, lit or dark, are where
 * flat fills show.
 * @param {{ width: number, height: number, data: Uint8Array }} img @param {number} cw @param {number} ch @param {number} [n]
 */
export function placesToLook(img, cw, ch, n = 2) {
  const t = tileScores(img, cw, ch);
  const hit = (/** @type {any} */ a, /** @type {any} */ b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const busy = [];
  for (const c of [...t].sort((a, b) => b.edges - a.edges)) { if (busy.length >= n) break; if (!busy.some((b) => hit(b, c))) busy.push(c); }
  const free = t.filter((c) => !busy.some((b) => hit(b, c)));
  const least = (/** @type {typeof t} */ p) => p.reduce((a, b) => (b.edges < a.edges ? b : a), p[0]);
  const lit = free.filter((c) => c.dark <= 0.2), notInk = free.filter((c) => c.lum >= 0.045);
  const calm = least(lit.length ? lit : notInk.length ? notInk : free.length ? free : t);
  const darks = free.filter((c) => c.dark >= 0.8 && c.black <= 0.5 && !hit(c, calm));
  return { busy, calm, dark: darks.length ? least(darks) : null };
}

// ---------------------------------------------------------------- the sheet

/**
 * Compose the round sheet. Rows: [anchor | frame] at zoom k; [albedo | light] at zoom k (when given); the frame's
 * crops at zoom z; the anchor's crops at zoom z. Every image is enlarged by whole numbers only.
 * A key image (`key`, the --key anchor) joins the first row at the same zoom.
 * @param {{ anchor: any, frame: any, key?: any, keyLabel?: string, albedo?: any, light?: any, crops: { img: any, label: string }[], anchorCrops: { img: any, label: string }[],
 *   k: number, z: number, title: string, labels: [string, string] }} o
 */
export function composeSheet(o) {
  const pad = 6, lh = FONT_H + 3, up = (/** @type {any} */ im, /** @type {number} */ s) => (s > 1 ? resizeNearest(im, im.width * s, im.height * s) : im);
  /** @type {{ img: any, label: string }[][]} */
  const rows = [[{ img: up(o.anchor, o.k), label: o.labels[0] }, { img: up(o.frame, o.k), label: o.labels[1] }]];
  if (o.key) rows[0].push({ img: up(o.key, o.k), label: o.keyLabel || 'key' });
  if (o.albedo || o.light) rows.push([o.albedo ? { img: up(o.albedo, o.k), label: 'albedo (now)' } : null, o.light ? { img: up(o.light, o.k), label: 'light (now)' } : null].filter((x) => !!x));
  rows.push(o.crops.map((c) => ({ img: up(c.img, o.z), label: c.label })));
  rows.push(o.anchorCrops.map((c) => ({ img: up(c.img, o.z), label: c.label })));
  const rowW = rows.map((r) => r.reduce((s, c) => s + c.img.width + pad, pad));
  const rowH = rows.map((r) => Math.max(...r.map((c) => c.img.height)) + lh + pad);
  const W = Math.max(...rowW), Hh = pad + lh + rowH.reduce((s, h) => s + h, 0);
  const sheet = createImage(W, Hh, [17, 17, 17, 255]);
  drawText(sheet, pad, pad, o.title, [230, 230, 230, 255]);
  let y = pad + lh;
  rows.forEach((r, ri) => {
    let x = pad;
    for (const c of r) {
      blit(sheet, c.img, x, y);
      drawText(sheet, x, y + c.img.height + 2, c.label.slice(0, Math.max(8, Math.floor(c.img.width / 6))), [200, 200, 200, 255]);
      x += c.img.width + pad;
    }
    y += rowH[ri];
  });
  return sheet;
}

// ---------------------------------------------------------------- the log

const ROUND_HEAD = /^(?:#{1,4}\s*)?round (\d+)\b/i;
/** A difference line: "- r07.2 …" (this stub), or a hand-written "2. …". Group 1 = the item's number, 2 = its text. */
const ITEM = /^(?:[-*]\s*)?(?:r\d+\.(\d+)|(\d+)\.)\s*(.*)$/;
/** An item still open: "?" (a look round's stub) or the capture round's "(capture round …)" line. */
const OPEN = /^(?:\?|\(capture round[^)]*\))\s*$/;
/** A note that says nothing ("-", "—", "?", "…"): refused, it would hide an open slot. */
const EMPTY_NOTE = /^[\s\-—–?.…]*$/;

/** @param {string} line @returns {{ k: number, text: string } | null} */
function itemOf(line) {
  const m = ITEM.exec(line.trim());
  return m ? { k: Number(m[1] ?? m[2]), text: m[3] } : null;
}

/**
 * The LOG cut into rounds: each round's number, its heading line index and the text under it.
 * @param {string} text @returns {{ round: number, at: number, body: string }[]}
 */
export function splitRounds(text) {
  const lines = String(text).split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = ROUND_HEAD.exec(lines[i].trim());
    if (!m) continue;
    let j = i + 1;
    while (j < lines.length && !ROUND_HEAD.test(lines[j].trim())) j++;
    out.push({ round: Number(m[1]), at: i, body: lines.slice(i + 1, j).join('\n') });
  }
  return out;
}

/**
 * The stub round.mjs appends for a round: a heading with the round number, and three numbered "?" lines that carry
 * the round number too, so a difference written under the wrong round shows at once. A capture round (at or after the
 * capture mark) gets one optional line instead, so the LOG never ends on open "?" slots.
 * @param {number} n @param {string} meta "min 12/40 · vs <anchor> · <sheet>" @param {boolean} [capture]
 */
export function logStub(n, meta, capture = false) {
  const r = `r${String(n).padStart(2, '0')}`;
  if (capture) return `## round ${String(n).padStart(2, '0')} · ${meta}\n- ${r}.1 (capture round: what still falls short, optional)\n`;
  return `## round ${String(n).padStart(2, '0')} · ${meta}\n- ${r}.1 ?\n- ${r}.2 ?\n- ${r}.3 ?\n`;
}

/**
 * State of the round log: the highest round number written, and whether a round still has a "?" difference.
 * Reads both stub formats ("## round 07 …" / "- r07.1 ?" and a plain "round 7 …" / "1. ?").
 * @param {string} text @param {number} round the round to check
 */
export function logStatus(text, round) {
  const secs = splitRounds(text);
  const last = secs.reduce((a, r) => Math.max(a, r.round), 0);
  const sec = secs.find((r) => r.round === round);
  if (!sec) return { last, written: false, open: 0 };
  let open = 0, filled = 0;
  for (const raw of sec.body.split('\n')) {
    const it = itemOf(raw);
    if (!it) continue;
    if (/^\?\s*$/.test(it.text)) open++; else if (!OPEN.test(it.text) && it.text.trim()) filled++;
  }
  return { last, written: filled > 0, open };
}

/**
 * A note as written: "r07.2 …" and a leading slot number ("2 …", "2. …") are dropped when they repeat the slot.
 * @param {string} note @param {number} slot
 */
function cleanNote(note, slot) {
  let t = String(note).trim().replace(/^r\d+\.\d+\s*/, '');
  const m = /^(\d+)[.):]?\s+/.exec(t);
  if (m && Number(m[1]) === slot) t = t.slice(m[0].length);
  if (EMPTY_NOTE.test(t)) throw new UsageError(`note ${slot} says nothing ("${String(note).trim()}"): write a difference, or give fewer notes`);
  return t.trim();
}

/**
 * Write differences into a round of the LOG. The round is `o.round`, else the LATEST round (the one just run).
 * Default: fill its open slots in order; notes beyond them are added as more lines; open slots left over are dropped,
 * so a round with notes never keeps a "?". `o.append`: add lines after its notes. `o.item`: replace line K.
 * @param {string} text the LOG @param {string[]} notes
 * @param {number | { round?: number, append?: boolean, item?: number }} [o] (a number = the round)
 * @returns {{ text: string, round: number, filled: number, added: number, dropped: number, heading: string }}
 */
export function fillNotes(text, notes, o = {}) {
  const opt = typeof o === 'number' ? { round: o } : o;
  const secs = splitRounds(text);
  if (!secs.length) throw new UsageError('no round in the LOG yet: run a round first (round.mjs)');
  const sec = opt.round ? secs.find((r) => r.round === opt.round) : secs.reduce((a, r) => (r.round >= a.round ? r : a), secs[0]);
  if (!sec) throw new UsageError(`no round ${opt.round} in the LOG (rounds: ${secs.map((r) => r.round).join(', ')})`);
  const lines = String(text).split('\n');
  let end = sec.at + 1;
  while (end < lines.length && !ROUND_HEAD.test(lines[end].trim())) end++;
  /** @type {number[]} */ const items = [];
  for (let i = sec.at + 1; i < end; i++) if (itemOf(lines[i])) items.push(i);
  const tag = `r${String(sec.round).padStart(2, '0')}`;
  const heading = lines[sec.at].trim();
  if (opt.item) {
    const at = items.find((i) => /** @type {any} */ (itemOf(lines[i])).k === opt.item);
    if (at === undefined) throw new UsageError(`round ${sec.round} has no line ${opt.item} (it has ${items.length})`);
    if (notes.length !== 1) throw new UsageError('--item K takes one note');
    lines[at] = `- ${tag}.${opt.item} ${cleanNote(notes[0], opt.item)}`;
    return { text: lines.join('\n'), round: sec.round, filled: 1, added: 0, dropped: 0, heading };
  }
  const open = items.filter((i) => OPEN.test(/** @type {any} */ (itemOf(lines[i])).text));
  if (!open.length && !opt.append) throw new UsageError(`round ${sec.round} already has its notes: add a line with --note --append "…", correct one with --note --item K "…"`);
  let filled = 0, k = 0;
  if (!opt.append) for (const i of open) { if (k >= notes.length) break; const slot = /** @type {any} */ (itemOf(lines[i])).k; lines[i] = `- ${tag}.${slot} ${cleanNote(notes[k++], slot)}`; filled++; }
  const dropAt = opt.append ? [] : open.slice(filled);
  const kept = items.filter((i) => !dropAt.includes(i));
  let maxK = 0;
  for (const i of kept) maxK = Math.max(maxK, /** @type {any} */ (itemOf(lines[i])).k);
  const extra = notes.slice(k).map((n, j) => `- ${tag}.${maxK + j + 1} ${cleanNote(n, maxK + j + 1)}`);
  const insertAt = (kept.length ? kept[kept.length - 1] : sec.at) + 1;
  lines.splice(insertAt, 0, ...extra);
  for (const i of [...dropAt].sort((a, b) => b - a)) lines.splice(i >= insertAt ? i + extra.length : i, 1);
  return { text: lines.join('\n'), round: sec.round, filled, added: extra.length, dropped: dropAt.length, heading };
}

/**
 * What the LOG says about the levers: SPENT lines (round.mjs --done) and the rounds whose notes carry a [lever] tag.
 * @param {string} text
 * @returns {{ spent: Map<string, string>, worked: Record<string, number>, na: Set<string> }} na: spent as "does not
 *   apply" (--done --na)
 */
export function leverLog(text) {
  /** @type {Map<string, string>} */ const spent = new Map();
  /** @type {Set<string>} */ const na = new Set();
  for (const m of String(text).matchAll(/^SPENT ([\w-]+)([^:\n]*):?\s*(.*)$/gm)) { spent.set(m[1], m[3].trim()); if (/\bn\/a\b/.test(m[2])) na.add(m[1]); else na.delete(m[1]); }
  /** @type {Record<string, number>} */ const worked = {};
  const ids = new Set(LEVERS.map((L) => L.id));
  for (const r of splitRounds(text)) {
    const seen = new Set();
    for (const raw of r.body.split('\n')) {
      const it = itemOf(raw);
      if (!it) continue;
      for (const m of it.text.matchAll(/\[([a-z]+)\]/g)) if (ids.has(m[1])) seen.add(m[1]);
    }
    for (const id of seen) worked[id] = (worked[id] || 0) + 1;
  }
  return { spent, worked, na };
}

const STOP = new Set(('about after again against anchor anchors areas better bigger biggest change changed changes choice close closer ' +
  'colour colours could converged converging capture darker decision every final first frame frames level lever levers light ' +
  'lighter little looks match matches maybe might other reads remain remaining remains revert reverted round rounds scope ' +
  'should since slightly small still there these thing things those under value which while would added adding kept keeps ' +
  'accepted attempted number numbers needs right shows sheet crops issue fixed lacks missing stays photo image reference compare ' +
  'figure figures lower upper focal plain framing motion sound states second views timing cloth carried').split(' '));
const DEFER = /out of scope|by decision|by choice|accepted|not attempted|remains?|still|for this budget|spent/i;
/** A clause that says a thing was DONE: a fix note, not a difference ("heaps replaced by broad billows", "seams removed"). "now" alone is not one: "the sea now reads as stripes" is a difference. */
const FIXED = /\b(fixed|replaced|solved|resolved|closed|done|gone|removed|no longer|added|rebuilt|repainted|repaired|reworked|redone|redrawn|swapped|instead of)\b/i;
/** …unless the same clause says it is not: "not fixed", "still", "not yet". */
const NOT_FIXED = /\b(not|never|still|remains?|yet|barely|hardly|too)\b/i;

/**
 * A note cut into clauses, each a DIFFERENCE (something that falls short) or a FIX (something that was done about it).
 * Clauses end at ; . : and at "but" / "though" / "->": "heaps replaced by billows, but the crests are still even" is
 * one fix and one difference.
 * @param {string} text @returns {{ text: string, fix: boolean }[]}
 */
export function noteClauses(text) {
  return String(text).split(/[;.:]\s+|\s+->\s+|\s*\((?=[^)]*\))|\)\s*|,?\s+\b(?:but|though|however|yet)\b\s+/i).map((c) => c.trim()).filter(Boolean)
    .map((c) => ({ text: c, fix: FIXED.test(c) && !NOT_FIXED.test(c) }));
}

/**
 * A difference that keeps coming back in the notes: a content word (5+ letters, first 7 kept) in the notes of 3 or
 * more of the last 8 rounds, or of 2 when one of them deferred it ("out of scope", "by choice", "still", "remains").
 * The biggest difference left is usually the one the notes keep naming. Only DIFFERENCES count: a clause that says a
 * thing was done ("replaced by …", "removed", "fixed": noteClauses) names nothing that is left, and it clears the
 * words it uses: rounds up to that fix no longer count for them, so a solved thing is never "coming back".
 * @param {string} text the LOG @param {number} [upTo] only rounds below this number
 * @returns {{ word: string, rounds: number[], text: string } | null}
 */
export function repeatedDiff(text, upTo = Infinity) {
  const secs = splitRounds(text).filter((r) => r.round < upTo).slice(-8);
  /** @type {Map<string, { rounds: Set<number>, defer: boolean, text: string, word: string }>} */ const seen = new Map();
  for (const r of secs) {
    for (const raw of r.body.split('\n')) {
      const it = itemOf(raw);
      if (!it || OPEN.test(it.text) || !it.text.trim()) continue;
      const plain = it.text.toLowerCase().replace(/\[[a-z]+\]|lever:?\s*[\w-]+|\(?[a-z]+\.md[^),;]*\)?/g, ' ');
      for (const cl of noteClauses(plain)) {
        const words = new Set((cl.text.match(/[a-z]{5,}/g) || []).filter((w) => !STOP.has(w)));
        for (const w of words) {
          const k = w.slice(0, 7);
          if (STOP.has(k) || FIXED.test(w)) continue;
          if (cl.fix) { seen.delete(k); continue; }                              // solved here: earlier rounds no longer count
          const e = seen.get(k) || { rounds: new Set(), defer: false, text: '', word: w };
          e.rounds.add(r.round); e.text = it.text.trim(); if (DEFER.test(it.text)) e.defer = true;
          seen.set(k, e);
        }
      }
    }
  }
  const recent = secs.slice(-3).map((r) => r.round);
  let best = null, bestScore = -1;
  for (const e of seen.values()) {
    const n = e.rounds.size;
    if (n < 2 || (n < 3 && !e.defer) || !recent.some((r) => e.rounds.has(r))) continue;
    const score = n + (e.defer ? 2 : 0) + Math.max(...e.rounds) / 1000;
    if (score > bestScore) { bestScore = score; best = { word: e.word, rounds: [...e.rounds].sort((a, b) => a - b), text: e.text }; }
  }
  return best;
}

// ---------------------------------------------------------------- capture facts

/**
 * The longest recording measured in this project: record.mjs writes <out>.json facts with captureMs (twice: × 2);
 * a file with estimateMs (a projected capture) counts too. Looks in out/ and shots/ (two folders deep).
 * `seam`: the seam verdict of the newest facts file that has one (record --motion / --check).
 * @param {string} cwd @returns {{ sec: number, file: string, frames: number, estimate: boolean, seam: { verdict: string, why: string, file: string, check?: boolean, game?: boolean, mtime?: number } | null } | null}
 *   seam.check: the facts came from --check; seam.game: from --game (no seam verdict asked); seam.mtime: the file's time (seamWarning)
 */
export function captureFacts(cwd) {
  /** @type {{ sec: number, file: string, frames: number, estimate: boolean, seam: any } | null} */ let best = null;
  let seam = null, seamT = -1;
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 2 && e.name !== 'rounds' && !e.name.startsWith('.')) walk(p, depth + 1); continue; }
      if (!e.name.endsWith('.json') || e.name === 'round.json') continue;
      try {
        if (fs.statSync(p).size > 4e6) continue;
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        const sv = j && j.motion && j.motion.seam;
        if (sv && sv.verdict) { const t = fs.statSync(p).mtimeMs; if (t > seamT) { seamT = t; seam = { verdict: String(sv.verdict), why: String(sv.why || ''), file: p, check: !!j.check, game: !!j.motion.game, mtime: t }; } }
        const ms = j && (j.captureMs > 0 ? j.captureMs : j.estimateMs > 0 ? j.estimateMs : 0);   // a run, or a dry estimate
        if (!(ms > 0 && j.frames > 0)) continue;
        const sec = (ms / 1000) * (j.twice ? 2 : 1);
        if (!best || sec > best.sec) best = { sec, file: p, frames: j.frames, estimate: !(j.captureMs > 0), seam: null };
      } catch { /* not a facts file */ }
    }
  };
  for (const sub of ['out', 'shots']) walk(path.join(cwd, sub), 0);
  if (best) best.seam = seam;
  return best;
}

/**
 * Is there a capture in out/ newer than the newest code? true / false, or null without a capture.
 * Code: .js .mjs .html .css files of the project, outside engine/, out/, shots/, dist/, approved/, ref/, refs/.
 * @param {string} cwd
 */
export function captureFresh(cwd) {
  let media = 0, code = 0;
  try {
    for (const f of fs.readdirSync(path.join(cwd, 'out'))) if (/\.(mp4|gif|png|webm|wav)$/i.test(f)) media = Math.max(media, fs.statSync(path.join(cwd, 'out', f)).mtimeMs);
  } catch { return null; }
  if (!media) return null;
  const skip = new Set(['engine', 'out', 'shots', 'dist', 'approved', 'ref', 'refs', 'node_modules']);
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3 && !skip.has(e.name)) walk(p, depth + 1); }
      else if (/\.(m?js|html|css)$/.test(e.name)) code = Math.max(code, fs.statSync(p).mtimeMs);
    }
  };
  walk(cwd, 0);
  return media > code;
}

/**
 * True when an image is a photo or painting rather than pixel art: more than 2048 colours at its native px.
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function isPhotoLike(img) {
  const seen = new Set(), d = img.data;
  for (let i = 0; i < d.length; i += 4) { seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); if (seen.size > 2048) return true; }
  return false;
}

/**
 * The SEAM warning of the last loop check (record.mjs --motion / --check facts), or ''. A seam is a loop's business:
 * a game, a still, a UI screen or a character sheet has no loop point, so an old --check file never warns there; a
 * film only when the facts came from --check (someone asked for the loop check). A check older than the code is said
 * to be stale: it judged another build.
 * @param {string} kind the deliverable (kindOf) @param {{ verdict: string, why: string, file: string, check?: boolean, game?: boolean, mtime?: number } | null | undefined} seam
 * @param {{ cwd?: string, codeTime?: number | null }} [o] codeTime: the newest code file's mtime (ms)
 */
export function seamWarning(kind, seam, o = {}) {
  if (!seam || seam.verdict === 'OK' || seam.game) return '';
  if (kind !== 'loop' && !(kind === 'film' && seam.check)) return '';
  const stale = o.codeTime && seam.mtime && seam.mtime < o.codeTime;
  return `the last loop check says SEAM ${seam.verdict} (${o.cwd ? path.relative(o.cwd, seam.file) : seam.file}${stale ? '; OLDER than the code: it judged an earlier build, run record.mjs --check again' : ''}): ${seam.why.slice(0, 200)}`;
}

/** The newest mtime (ms) of the project's code (.js .mjs .html .css outside engine/, out/, shots/ …), 0 without any. @param {string} cwd */
export function codeTime(cwd) {
  let code = 0;
  const skip = new Set(['engine', 'out', 'shots', 'dist', 'approved', 'ref', 'refs', 'node_modules']);
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3 && !skip.has(e.name)) walk(p, depth + 1); }
      else if (/\.(m?js|html|css)$/.test(e.name)) code = Math.max(code, fs.statSync(p).mtimeMs);
    }
  };
  walk(cwd, 0);
  return code;
}

/**
 * Is this clock a REWORK of something already complete? Why, or null: a round, a COMPLETE mark or a capture in out/
 * that is older than the clock's start. Then the build phase is over at minute 0: NEXT names levers from the first
 * round, and --complete is never "early".
 * @param {{ cwd: string, roundsDir: string, start: number, logText?: string }} o start: the clock's start, epoch seconds
 */
export function reworkReason(o) {
  let rounds = 0;
  try {
    for (const e of fs.readdirSync(o.roundsDir)) {
      if (!/^r\d+$/.test(e)) continue;
      const j = readJson(path.join(o.roundsDir, e, 'round.json'));
      if (j && Number(j.at) > 0 && Number(j.at) < o.start) rounds++;
    }
  } catch { /* no rounds yet */ }
  if (rounds >= 3) return `${rounds} rounds were run before this clock started`;
  try {
    const out = path.join(o.cwd, 'out');
    for (const f of fs.readdirSync(out)) if (/\.(mp4|gif|png|webm)$/i.test(f) && fs.statSync(path.join(out, f)).mtimeMs / 1000 < o.start) return `out/${f} is older than this clock`;
  } catch { /* no out/ */ }
  return null;
}

/**
 * The page's figure rows (__px.figures(): the lit-frame check with exact masks) made safe to print and count. The
 * page contract sends a NaN as the string "NaN" (an actor off screen has no px, so its sep and luma are NaN): every
 * number is read with numOf, and a figure with no px in the frame is marked `off` (not judged, not counted as failing).
 * @param {any[] | null | undefined} list @param {{ width: number, height: number }} [frame] @param {any[]} [boxes] boxes() rows (view px), to tell "off screen"
 * @returns {{ name: string, ok: boolean, off: boolean, problems: string[], edge: number, sep: number, range: number, px: number, parts?: Record<string, any> }[]}
 */
export function figureRows(list, frame, boxes = []) {
  if (!Array.isArray(list)) return [];
  return list.filter((f) => f && typeof f === 'object').map((f) => {
    const px = numOf(f.px), b = boxes.find((x) => x && x.name === f.name);
    const outside = !!(b && frame && ((b.vx ?? b.x) + b.w <= 0 || (b.vy ?? b.y) + b.h <= 0 || (b.vx ?? b.x) >= frame.width || (b.vy ?? b.y) >= frame.height));
    const off = outside || px === 0;
    return { ...f, name: String(f.name ?? '?'), ok: off ? true : !!f.ok, off, problems: off ? [] : Array.isArray(f.problems) ? f.problems.map(String) : [],
      edge: numOf(f.edge), sep: numOf(f.sep), range: numOf(f.range), px: Number.isFinite(px) ? px : 0 };
  });
}

/** One printed line for a figure row: "hero: reads (edge 90 %, sep 0.23)", "keeper: off screen (not judged)". @param {ReturnType<typeof figureRows>[number]} f */
export function figureLine(f) {
  if (f.off) return `${f.name}: off screen (not judged)`;
  const nums = [Number.isFinite(f.edge) ? `edge ${Math.round(100 * f.edge)} %` : '', Number.isFinite(f.sep) ? `sep ${f.sep.toFixed(2)}` : ''].filter(Boolean).join(', ');
  return `${f.name}: ${f.ok ? 'reads' : f.problems.map((p) => p.split('(')[0].trim()).join(' · ') || 'fails the lit check'}${nums ? ` (${nums})` : ''}`;
}

/** Next round number from the round folders. @param {string} dir */
export function nextRound(dir) {
  if (!fs.existsSync(dir)) return 1;
  let n = 0;
  for (const e of fs.readdirSync(dir)) { const m = /^r(\d+)$/.exec(e); if (m) n = Math.max(n, Number(m[1])); }
  return n + 1;
}

// ---------------------------------------------------------------- main

/** The numbers on every round: label, lookStats id, what it measures → the lever that moves it. */
const ROWS = [
  ['flat %', 'flat', 'non-dark px in flat 9×9 areas → plain: a form for the key to model, a pattern in the surface\'s own u, v, a far shape off the haze (surfaces.md)'],
  ['local contrast', 'contrast', 'median 9×9 luma range → material at 2–3 scales, lit forms (surfaces.md, light.md)'],
  ['colours', 'palette', 'distinct colours → mix ramps per light × material (light.md)'],
  ['dark plane %', 'planeDark', 'px with luma < .135 → framing ink, dark tones, less ambient'],
  ['mid plane %', 'planeMid', 'px with luma .135 to .36 → half-tones: shade that is neither ink nor lit (cast shade, form tones)'],
  ['light plane %', 'planeLight', 'px with luma ≥ .36 → key strength, pools, emitters'],
  ['luma p50', 'lumP50', 'median luma: the key'],
  ['sat p50', 'satP50', 'median saturation: grade and ramps'],
];

/**
 * The still-camera sample for the motion cover: `seconds` more at the view just shot, in 0.5 s steps. A page posed
 * at a time (`t`: a film or loop moment) is moved by time(); any other page is stepped (step()). The camera the page
 * reports is read at every sample, so a camera that follows something is taken out later (motionCoverage).
 * @param {{ eval: (expr: string, o?: any) => Promise<any>, capture: (view: string, file?: string, scale?: number) => Promise<Uint8Array> }} page
 * @param {string} h the page contract global as an expression (px.mjs H)
 * @param {{ frame: any, seconds: number, t?: number, views?: string[], first?: Record<string, any>, boxes?: boolean }} o
 *   frame: the round's own `final` shot, the first sample; views: debug views to shoot as well at the middle and the
 *   last sample (albedo, sun, light: the key's motion), with `first` = those views as the round already shot them;
 *   boxes: read the actor boxes and states at every sample (figures over the clip)
 * @returns {Promise<{ frames: any[], cams: ({ x: number, y: number } | null)[], mode: 'time' | 'step', views: Record<string, any[]>,
 *   actors: { boxes: any[], states: Record<string, string>, figs: any[] | null }[], camWhy: string[] } | null>} null: the page has neither
 *   step() nor time(). cams: a camera reported as a plain number is x (lib/cam.mjs readCam); camWhy: why a reported
 *   camera could not be read. views[v][k]: the view at sample k or null
 */
export async function stillSample(page, h, o) {
  const can = await page.eval(`(() => { const x = ${h}; return { step: typeof x.step === 'function', time: typeof x.time === 'function' } })()`);
  const byTime = o.t !== undefined && !!can.time;
  if (!byTime && !can.step) return null;
  const readCam = camExpr(h);
  /** @type {string[]} */ const camWhy = [];
  const cam = async () => { const c = camOf(await page.eval(readCam)); if (c.why && !camWhy.includes(c.why)) camWhy.push(c.why); return c.cam; };
  // the actors of each sample: their boxes and, when the scene's inspect() tells, the state each is in
  // (state().<name>.state, state().actors.<name>.state; for the hero or a lone actor also state().hero.state / .hstate / .state)
  const readActors = actorsExpr(h);
  const actorsNow = async () => { const a = await page.eval(readActors); return a && Array.isArray(a.boxes) ? { boxes: a.boxes, states: a.states || {}, figs: Array.isArray(a.figs) ? a.figs : null } : { boxes: [], states: {}, figs: null }; };
  const frames = [o.frame], cams = [await cam()];
  const n = Math.max(2, Math.round(o.seconds * 2)), want = o.views || [], mid = n >> 1;
  /** @type {Record<string, any[]>} */ const views = {};
  for (const v of want) views[v] = [o.first ? o.first[v] ?? null : null];
  /** @type {{ boxes: any[], states: Record<string, string>, figs: any[] | null }[]} */ const actors = o.boxes ? [await actorsNow()] : [];
  for (let k = 1; k <= n; k++) {
    await page.eval(byTime ? `${h}.time(${+(/** @type {number} */ (o.t) + (k * o.seconds) / n).toFixed(4)})` : `${h}.step(${Math.max(1, Math.round((60 * o.seconds) / n))})`, { timeout: 60000 });
    frames.push(decodePNG(await page.capture('final', undefined, 1)));
    cams.push(await cam());
    if (o.boxes) actors.push(await actorsNow());
    // the debug views for the key's motion: the middle and the last sample (the first is the round's own shot)
    for (const v of want) { let im = null; if (k === mid || k === n) { try { im = decodePNG(await page.capture(v, undefined, 1)); } catch { im = null; } } views[v].push(im); }
  }
  return { frames, cams, mode: byTime ? 'time' : 'step', views, actors, camWhy };
}

/** Read a JSON file or return null. @param {string} f */
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

/**
 * The lit-frame check on every actor box, in Node (figureCheckLit on the captured frame, no mask): the page's own
 * check (__px.figures, exact masks) wins when the page has one.
 * @param {any} frame @param {any[]} boxes
 */
async function figuresOnFrame(frame, boxes) {
  const usable = boxes.filter((b) => b.w >= 4 && b.h >= 8);
  if (!usable.length) return [];
  const { figureCheckLit } = await import(pathToFileURL(path.join(SKILL_DIR, 'assets', 'engine', 'anim', 'readable.js')).href);
  return usable.map((b) => {
    const r = figureCheckLit(frame, { x: b.vx ?? b.x, y: b.vy ?? b.y, w: b.w, h: b.h }, b.role ? { role: b.role } : {});   // boxes() row { role: 'hero' }: the face test too
    return { name: b.name, ok: r.ok, problems: r.problems, edge: r.edge, sep: r.sep, range: r.range, h: b.h };
  });
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), {
    bools: ['start', 'restart', 'clock', 'anchors', 'calm', 'dark', 'no-log', 'hud', 'note', 'complete', 'append', 'force', 'na'],
    known: ['anchor', 'style', 'key', 'budget', 'dir', 'scene', 'frame', 'albedo', 'light', 'depth', 'normal', 'sun', 'shadow', 'still', 'still-frames', 't', 'step', 'cam', 'input', 'extra', 'params', 'env',
      'seed', 'box', 'hook', 'gpu', 'timeout', 'zoom', 'round', 'item', 'done', 'plan', 'view'],
  });
  if (opt.help) { console.log(HELP); return 0; }
  if (opt.anchors) {
    console.log('gallery names for --anchor (pick by need: gallery.md §2; engine renders under source/ set the bar):');
    for (const g of galleryList()) console.log(`  ${g.name.padEnd(42)} ${g.teaches}`);
    console.log('\n--key names (a second anchor for key and mood only: gallery.md §2 "Key anchors"):');
    for (const g of galleryKeys()) console.log(`  ${g.name.padEnd(16)} ${g.mood}: ${g.sets} (${g.file})`);
    return 0;
  }
  const t0 = Date.now();
  const cwd = process.cwd();
  const budgetOpt = opt.budget !== undefined ? num(opt.budget, 'budget') : null;
  if (budgetOpt !== null && !(budgetOpt > 0)) throw new UsageError('--budget must be > 0 minutes');
  const scene = opt.scene ? String(opt.scene) : '';
  if (scene && !/^[\w-]+$/.test(scene)) throw new UsageError('--scene takes a plain name (letters, digits, - and _)');
  const dir = path.resolve(cwd, opt.dir || (scene ? path.join('shots', scene) : 'shots'));
  const logPath = path.join(dir, 'LOG.md');
  const logRel = path.relative(cwd, logPath) || logPath;
  const decisionsPath = path.join(cwd, 'DECISIONS.md');
  const decisions = fs.existsSync(decisionsPath) ? fs.readFileSync(decisionsPath, 'utf8') : '';
  const kind = kindOf({ decisions, hud: !!opt.hud, input: !!(opt.input || opt.step) });
  const noSound = noSoundOf(decisions);
  const clockNow = () => { const c = findClockWide(cwd), cl = c ? parseClock(fs.readFileSync(c.file, 'utf8')) : null; return cl ? { e: (Date.now() / 1000 - cl.start) / 60, b: cl.budget ?? 45 } : null; };

  // the LOG only: --note, --done, --complete
  if (opt.note || opt.complete || opt.done !== undefined) {
    const text = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
    if (opt.note) {
      if (!pos.length) throw new UsageError('--note takes the differences as arguments: --note "…" "…" "…"');
      const r = fillNotes(text, pos, { round: opt.round !== undefined ? Math.round(num(opt.round, 'round')) : undefined, append: !!opt.append, item: opt.item !== undefined ? Math.round(num(opt.item, 'item')) : undefined });
      fs.writeFileSync(logPath, r.text);
      const what = opt.item ? `corrected line ${opt.item}` : `wrote ${r.filled + r.added} difference(s)`;
      console.log(`round: ${what} under round ${r.round} in ${logRel} (${r.heading.replace(/^#+\s*/, '')})${r.dropped ? `; ${r.dropped} empty slot(s) dropped` : ''}`);
      if (!r.filled && !r.added && !opt.item) console.log('round: nothing written');
      const open = splitRounds(r.text).filter((x) => x.round < r.round && logStatus(r.text, x.round).open);
      if (open.length) console.log(`round: round(s) ${open.map((x) => x.round).join(', ')} still have "?" (--note --round N "…")`);
      return 0;
    }
    fs.mkdirSync(dir, { recursive: true });
    const c = clockNow();
    if (opt.done !== undefined) {
      const ids = String(opt.done).split(',').map((x) => x.trim()).filter(Boolean);
      const known = new Set(LEVERS.map((L) => L.id));
      const bad = ids.filter((x) => !known.has(x));
      if (!ids.length || bad.length) throw new UsageError(`--done takes lever ids (${[...known].join(' ')})${bad.length ? `; unknown: ${bad.join(', ')}` : ''}`);
      if (!pos.length) throw new UsageError('--done <lever> "why": say why the lever is spent or does not apply (it goes in the LOG)');
      const why = pos.join(' ');
      const at = c ? ` (min ${Math.round(c.e)}/${c.b})` : '';
      // SPENT cites evidence: the lever's measured gap closed or moved (the rounds' round.json); --na = does not apply
      const ev = ids.map((id) => {
        const e = spentEvidence(gapHistory(path.join(dir, 'rounds'), id));
        // --na is taken on the reason, but a gap the rounds measure as open is written down with it (and re-opened first)
        return { id, ...(opt.na ? { ok: true, measured: e.measured, text: `n/a: does not apply to this brief (not checked)${e.measured && !e.ok ? `; NOTE the rounds measure it and its gap is open: ${e.text}` : ''}` } : e) };
      });
      const refused = ev.filter((x) => !x.ok);
      if (refused.length) {
        for (const x of refused) {
          const L = /** @type {typeof LEVERS[number]} */ (LEVERS.find((y) => y.id === x.id));
          console.error(`round: refused: ${x.id} is not spent — ${x.text}. A spent lever cites a number that moved or a gap that closed: work it (READ ${L.ref}), run a round, then --done. When it does not apply to this brief at all: round.mjs --done ${x.id} --na "why".`);
        }
        return 2;
      }
      fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}${ev.map((x) => `SPENT ${x.id}${at}${opt.na ? ' n/a' : ''}: ${why}\n  evidence: ${x.text}\n`).join('')}`);
      const ll = leverLog(fs.readFileSync(logPath, 'utf8'));
      const open = leversFor(kind, noSound).filter((L) => !ll.spent.has(L.id) && (ll.worked[L.id] || 0) < 3).map((L) => L.id);
      console.log(`round: marked ${ids.join(', ')} spent in ${logRel}. Open levers for a ${kind}: ${open.join(', ') || 'none — the rounds go on until the budget ends: the next round re-opens the lever with the largest measured gap'}`);
      for (const x of ev) console.log(`  ${x.id}: evidence: ${x.text}`);
      return 0;
    }
    const m = c ? milestones(c.b) : null;
    fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}\nCOMPLETE${c ? ` (min ${Math.round(c.e)}/${c.b})` : ''}: a complete working version exists. From here every round spends the time on the biggest difference or the next lever (process.md §9.1).\n`);
    console.log(`round: marked COMPLETE in ${logRel}; NEXT names a lever each round (process.md §9.1)`);
    const cf = findClockWide(cwd), rw = cf ? reworkReason({ cwd, roundsDir: path.join(dir, 'rounds'), start: parseClock(fs.readFileSync(cf.file, 'utf8')).start }) : null;
    if (rw) console.log(`round: a rework (${rw}): NEXT names a lever from this round on, no build phase.`);
    else if (c && m && c.e < m.firstLo) console.log(`WARNING: COMPLETE at ${Math.round((100 * c.e) / c.b)} % is early. Complete means every element of the brief at its place and lit, a game that plays start to end, every view of a sheet, a film with every beat — not a first blockout. NEXT keeps the build advice until min ${m.firstLo}.`);
    return 0;
  }

  // the clock
  let found = findClockWide(cwd);
  let clockFile = found && found.how !== 'pointer' ? found.file : null;
  if (opt.start || opt.restart) {
    const here = findClock(cwd);
    const old = here && opt.start && !opt.restart ? parseClock(fs.readFileSync(here, 'utf8')) : null;
    const ranOut = !!old && (Date.now() / 1000 - old.start) / 60 >= (old.budget ?? 45);
    if (ranOut && old) console.log(`round: the old clock ran out (${here}: started ${Math.round((Date.now() / 1000 - old.start) / 60)} min ago, budget ${old.budget ?? 45} min): a new one starts. The earlier rounds stay in the LOG; when a complete version is already there this is a REWORK and NEXT names levers from the first round.`);
    if (here && opt.start && !opt.restart && !ranOut) {
      const c = parseClock(fs.readFileSync(here, 'utf8'));
      const b = budgetOpt ?? c.budget;
      if (budgetOpt !== null && budgetOpt !== c.budget) fs.writeFileSync(here, `${c.start} ${budgetOpt}\n`);
      writeClockPointer(here);
      console.log(`round: the clock already runs (${here}, started ${Math.round((Date.now() / 1000 - c.start) / 60)} min ago${b ? `, budget ${b} min` : ''}); --restart only for a new brief or budget`);
      return 0;
    }
    const b = budgetOpt ?? 45;
    clockFile = path.join(cwd, '.t0');
    fs.writeFileSync(clockFile, `${Math.floor(Date.now() / 1000)} ${b}\n`);
    writeClockPointer(clockFile);
    const m = milestones(b);
    console.log(`round: clock started (${clockFile}), budget ${b} min${budgetOpt === null ? ' (none given: 45; pass --budget)' : ''}`);
    console.log(`  read, decompose, spec, plan         by min ${m.read}`);
    console.log(`  first working version (a blockout)  by min ${m.firstLo}–${m.firstHi}`);
    console.log(`  look rounds (round.mjs every ~${m.every} min) until min ${m.stop}; each round's NEXT names the lever and where to read about it`);
    console.log(`  capture, checks, notes              min ${m.stop}–${b} (earlier when the recording is long: NEXT says when)`);
    console.log(`  never wait for the clock: spare minutes go to the next lever; run every round.mjs from this folder (${cwd})`);
    return 0;
  }
  /** @type {string[]} */ const clockWarn = [];
  const lits = colourLiterals(cwd);
  // an ESTIMATE made before any page is opened (colours written as literals; ramps mixed at run time are not counted,
  // and literals that never reach a palette are): the count that decides is read from the page itself, below
  if (lits.n > PALETTE_MAX) clockWarn.push(`PALETTE (estimate) — about ${lits.n} distinct colour literals in this project's ${lits.files} source file(s); one palette holds ${PALETTE_MAX} and the page fails when it loads past that. A count of what is written, not of what is registered: when the page loads, the palette row gives the real number; when it does not, count the spec in Node (paletteBudget in engine/gfx/palette.js). Build tones from a few ramps (mix per light and material) instead of listing colours.`);
  let started = false;
  if (found?.how === 'pointer') {
    clockFile = found.file;
    clockWarn.push(`no .t0 in ${cwd}, two folders up or one down. Using the running clock ${clockFile}. Run round.mjs from the project folder (the one with index.html: ${path.dirname(clockFile)} or a folder just below it): shots and the LOG go to the folder you run it in.`);
  } else if (found?.how === 'child') {
    clockWarn.push(`the clock is in a subfolder (${path.relative(cwd, found.file)}): run round.mjs from ${path.dirname(found.file)}.`);
  }
  if (!clockFile) {
    if (opt.clock) {
      console.error(`round: no clock found: no .t0 in ${cwd}, two folders up or one down, and no running clock written down by --start. Run round.mjs --clock from the project folder, or start the clock there: round.mjs --start --budget <min>.`);
      return 2;
    }
    clockFile = path.join(cwd, '.t0');
    fs.writeFileSync(clockFile, `${Math.floor(Date.now() / 1000)}${budgetOpt ? ' ' + budgetOpt : ''}\n`);
    // not written down as "the running clock": only --start does that (a clock a stray round started by itself must
    // not become the clock other folders read)
    started = true;
    clockWarn.push(`no .t0 found here, two folders up or one down: the clock starts NOW in ${cwd}. If the job started earlier, it ran from another folder: stop and run round.mjs from there.`);
  }
  const clock = parseClock(fs.readFileSync(clockFile, 'utf8'));
  if (budgetOpt !== null && budgetOpt !== clock.budget) { fs.writeFileSync(clockFile, `${clock.start} ${budgetOpt}\n`); clock.budget = budgetOpt; }
  const budget = clock.budget ?? 45;
  const elapsed = Math.max(0, (Date.now() / 1000 - clock.start) / 60);
  const hhmm = (/** @type {number} */ sec) => { const d = new Date(sec * 1000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const others = clocksInReach(cwd).filter((f) => path.resolve(f) !== path.resolve(/** @type {string} */ (clockFile)));
  if (others.length) clockWarn.push(`MORE THAN ONE CLOCK: this run reads ${clockFile} (started ${hhmm(clock.start)}, budget ${budget} min); also in reach: ${others.map((f) => { try { const c = parseClock(fs.readFileSync(f, 'utf8')); return `${f} (started ${hhmm(c.start)}, budget ${c.budget ?? '?'} min)`; } catch { return f; } }).join(', ')}. Two clocks print two totals: delete the stale .t0, or run every command from the folder of the one you mean.`);
  const clockLine = `clock: ${Math.round(elapsed)} of ${budget} min (${Math.round((100 * elapsed) / budget)} %), ${Math.max(0, Math.round(budget - elapsed))} min left`
    + `${clock.budget ? '' : ' [no budget in .t0: 45 assumed; pass --budget M]'}${started ? ' [no .t0 found: the clock starts NOW; start it at the beginning next time]' : ''}`;
  const logText0 = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
  const facts = captureFacts(cwd), captureAt = captureStart(budget, facts?.sec), fresh = captureFresh(cwd);
  const capture = { sec: facts ? facts.sec : null, estimate: !!(facts && facts.estimate), fresh };
  const ll = leverLog(logText0);
  const roundsDir = path.join(dir, 'rounds');
  const n = nextRound(roundsDir), tag = `r${String(n).padStart(2, '0')}`, rdir = path.join(roundsDir, tag);
  const rf = (/** @type {number} */ i) => path.join(roundsDir, `r${String(i).padStart(2, '0')}`);
  /** @type {string[]} */ const shown = [];
  let prevChange = null, prevAt = null;
  for (let i = Math.max(1, n - 8); i < n; i++) {
    const j = readJson(path.join(rf(i), 'round.json'));
    if (!j) continue;
    if (j.lever?.id) shown.push(j.lever.id);
    if (i === n - 1) { prevChange = j.change ?? null; prevAt = j.at ?? null; }
  }
  /** the gaps the last round measured (--clock, and the levers' evidence) @type {Record<string, any> | null} */
  const lastGaps = (readJson(path.join(rf(n - 1), 'round.json')) || {}).gaps || null;
  const current = shown.length ? shown[shown.length - 1] : null;
  let run = 0;
  for (let i = shown.length - 1; i >= 0 && shown[i] === current; i--) run++;
  const complete = completeReason({ cwd, round: opt.clock ? 0 : n, logText: logText0 });
  /** a clock started on something already complete: no build phase */
  const rework = reworkReason({ cwd, roundsDir, start: clock.start });

  if (opt.clock) {
    const ch = chooseLever({ kind, noSound, spent: [...ll.spent.keys()], worked: ll.worked, current, run, shown, gaps: lastGaps, reopen: true, na: ll.na });
    const ns = nextStep({ elapsed, budget, round: 0, logPath: logRel, complete, lever: ch.lever, allSpent: ch.lever ? null : ch.spent, captureAt, capture,
      repeat: repeatedDiff(logText0), rework });
    for (const w of clockWarn) console.log(`WARNING: ${w}`);
    console.log(`round: ${clockLine} — ${ns.verdict}`);
    console.log(`== NEXT (${ns.verdict}) ==\n${ns.block.join('\n')}`);
    return 0;
  }

  // a round straight after an un-noted one is a screenshot, not a look
  if (n > 1 && !opt.force && !opt['no-log'] && elapsed < captureAt && prevAt && Date.now() / 1000 - prevAt < 120) {
    const st = logStatus(logText0, n - 1);
    if (st.open >= 3) {
      console.error(`round: refused: round ${n - 1} came ${Math.round(Date.now() / 1000 - prevAt)} s ago and has no notes. A round is a look: open ${path.relative(cwd, path.join(rf(n - 1), 'sheet.png'))}, write its differences (round.mjs --note "…" "…" "…"), then change 1–3 things. For a quick check use shot.mjs. --force runs it anyway.`);
      return 2;
    }
  }

  // the plan (refkit.mjs plan): --plan, else the remembered one, else plan.json / ref/plan.json here
  const planTxt = path.join(roundsDir, 'plan.txt');
  /** @type {string | null} */ let planFile = null;
  if (opt.plan !== undefined) {
    if (opt.plan === '' || opt.plan === 'none') { try { fs.rmSync(planTxt, { force: true }); } catch { /* none */ } planFile = '';
    } else {
      planFile = path.resolve(cwd, String(opt.plan));
      if (!fs.existsSync(planFile)) throw new UsageError(`--plan ${opt.plan}: no such file (write one with refkit.mjs plan <picture | --brief file> --out plan.json)`);
    }
  } else if (fs.existsSync(planTxt) && fs.existsSync(fs.readFileSync(planTxt, 'utf8').trim())) planFile = fs.readFileSync(planTxt, 'utf8').trim();
  else planFile = ['plan.json', path.join('ref', 'plan.json')].map((f) => path.join(cwd, f)).find((f) => fs.existsSync(f)) || null;

  // the frame
  fs.mkdirSync(rdir, { recursive: true });
  if (planFile) fs.writeFileSync(planTxt, planFile + '\n');
  /** @type {any} */ let frame, albedo = null, light = null, depth = null, normal = null, sun = null, shadowView = null, boxes = [], code = 0, pageFigs = null, pstats = null;
  /** the page's layer table (depth bands) and the still-camera sample for the motion cover @type {any} */ let pageLayers = null;
  /** @type {any[] | null} */ let stillFrames = null;
  /** @type {any[] | null} */ let stillCams = null;
  /** the camera at the round's own shot (the plan's view of a scene wider than the frame) @type {{ x: number, y: number } | null} */ let shotCam = null;
  /** the page's registered palettes (name, colour count), read from its own palette module; null = not read @type {{ name: string, count: number }[] | null} */ let pagePalettes = null;
  /** the still sample's debug views (key motion) and actors per sample (figures over the clip) @type {any} */ let stillMore = null;
  const stillOpt = opt.still !== undefined ? Math.max(0, Math.min(12, num(opt.still, 'still'))) : null;
  const stillSec = stillOpt ?? (['game', 'loop', 'film'].includes(kind) ? 2 : 0);
  /** the page's __px.life (life.stats): undefined = not measured, null = the page has none @type {any} */ let lifeSt = undefined;
  let piloted = false;
  /** the autopilot's route lint (state().pilot.issues), as one line; '' = clean or not reported */ let pilotWhy = '';
  /** @type {string[]} */ const warn = [...clockWarn];
  /** @type {string[]} */ const notes = [];
  /** @type {string[]} */ const pageWarn = [];
  let pageLine = '';
  if (opt.frame) {
    const nat = (/** @type {string} */ f) => { const im = loadImage(path.resolve(cwd, f)); return decimate(im, pixelScale(im)); };
    frame = nat(String(opt.frame));
    if (opt.albedo) albedo = nat(String(opt.albedo));
    if (opt.light) light = nat(String(opt.light));
    if (opt.depth) depth = nat(String(opt.depth));
    if (opt.normal) normal = nat(String(opt.normal));
    if (opt.sun) sun = nat(String(opt.sun));
    if (opt.shadow) shadowView = nat(String(opt.shadow));
    if (opt['still-frames']) {
      const sd = path.resolve(cwd, String(opt['still-frames']));
      let names = [];
      try { names = fs.readdirSync(sd).filter((f) => /\.png$/i.test(f)).sort(); } catch { throw new UsageError(`--still-frames ${opt['still-frames']}: not a folder of PNG frames`); }
      stillFrames = names.map((f) => nat(path.join(sd, f))).filter((im) => im.width === frame.width && im.height === frame.height);
      if (stillFrames.length < 2) throw new UsageError(`--still-frames ${opt['still-frames']}: needs 2 or more PNG frames of the frame's size (${frame.width}x${frame.height})`);
    }
  } else {
    const { openPx, withParams, pageParams, H, pageProblems, loadTimeline } = await import('./lib/px.mjs');
    const { DEFAULT_HOOK } = await import('./harness.mjs');
    const hook = opt.hook || DEFAULT_HOOK, h = H(hook);
    let url = pos[0] || 'index.html';
    if (scene && !/[?&]scene=/.test(url)) url = withParams(url, { scene });
    const pageTxt = path.join(roundsDir, 'page.txt');
    if (fs.existsSync(pageTxt)) {
      const was = fs.readFileSync(pageTxt, 'utf8').trim();
      if (was && was !== url) warn.push(`this folder's rounds were of ${was}; now ${url}. A second screen gets its own rounds, anchor and LOG: --scene <name> (or --dir).`);
    }
    fs.writeFileSync(pageTxt, url + '\n');
    // the moment: --params / --t / --step / --cam are remembered per folder, so every round shoots the same thing
    const momentFile = path.join(roundsDir, 'moment.json');
    const was = readJson(momentFile) || {};
    const given = opt.extra !== undefined || opt.params !== undefined || opt.env !== undefined;
    const moment = {
      params: given ? pageParams(opt) : (was.params || {}),
      t: opt.t !== undefined ? num(opt.t, 't') : was.t,
      step: opt.step !== undefined ? Math.max(0, Math.round(num(opt.step, 'step'))) : was.step,
      cam: opt.cam !== undefined ? String(opt.cam) : was.cam,
    };
    fs.writeFileSync(momentFile, JSON.stringify(moment) + '\n');
    const remembered = Object.entries({ params: !given && Object.keys(moment.params).length, t: opt.t === undefined && moment.t !== undefined, step: opt.step === undefined && moment.step, cam: opt.cam === undefined && moment.cam })
      .filter(([, v]) => v).map(([k]) => k);
    const cam = moment.cam ? parseXY(moment.cam) : undefined;
    const t = moment.t, steps = moment.step || 0;
    const timeline = opt.input ? loadTimeline(String(opt.input)) : null;
    const full = withParams(url, { paused: 1, nohud: opt.hud ? undefined : 1, mute: 1, t, cam: cam ? `${cam.x},${cam.y}` : undefined, seed: opt.seed, ...moment.params });
    pageLine = `page: ${withParams(url, moment.params)}${t !== undefined ? ` t=${t}` : ''}${steps ? ` step=${steps}` : ''}${cam ? ` cam=${cam.x},${cam.y}` : ''}${remembered.length ? ` (${remembered.join(', ')} remembered; --params "" clears)` : ''}`;
    const page = await openPx(full, { hook, gpu: opt.gpu, timeout: num(opt.timeout, 'timeout', 30000) });
    try {
      if (cam) await page.eval(`${h}.set && ${h}.set({ cam: ${JSON.stringify(cam)} })`);
      if (t !== undefined) await page.eval(`${h}.time && ${h}.time(${t})`);
      if (timeline) await page.eval(`${h}.input && ${h}.input.timeline && ${h}.input.timeline(${JSON.stringify(timeline)})`);
      if (steps) await page.eval(`${h}.step && ${h}.step(${steps})`);
      const shoot = async (/** @type {string} */ v) => { const buf = await page.capture(v, path.join(rdir, `${v}.png`), 1); return decodePNG(buf); };
      frame = await shoot('final');
      albedo = await shoot('albedo');
      light = await shoot('light');
      depth = await shoot('depth');
      // the light-by-plane views (a page whose engine lacks one: the rows are then left out)
      try { normal = await shoot('normal'); } catch { normal = null; }
      try { sun = await shoot('sun'); } catch { sun = null; }
      // the shadow term alone. A page whose engine lacks the view shows `final` for it: that is not a shadow view
      try { shadowView = await shoot('shadow'); if (Buffer.compare(Buffer.from(shadowView.data.buffer), Buffer.from(frame.data.buffer)) === 0) shadowView = null; } catch { shadowView = null; }
      pageLayers = await page.eval(`(() => { try { return typeof ${h}.layers === 'function' ? ${h}.layers() : null } catch (e) { return null } })()`).catch(() => null);
      try { shotCam = camOf(await page.eval(camExpr(h))).cam; } catch { shotCam = null; }
      // the palettes the page registered, counted in the page (its own gfx/palette.js module, found among its loaded scripts)
      pagePalettes = await page.eval(`(async () => { try { const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\\/gfx\\/palette\\.js(\\?|$)/.test(n)); if (!u) return null; const m = await import(u); return m.paletteNames().map((n) => ({ name: String(n), count: (m.getPalette(n) || []).length })) } catch (e) { return null } })()`).catch(() => null);
      piloted = steps > 0 || !!timeline || (t !== undefined && t > 0);
      lifeSt = await page.eval(`(() => { try { const L = ${h}.life, s = typeof L === 'function' ? L() : L; if (!s || typeof s !== 'object') return null; const o = {}; for (const k of ['kits', 'active', 'reactive', 'lights', 'particles', 'moved', 'reacted']) o[k] = +s[k] || 0; return o } catch (e) { return null } })()`);
      boxes = (await page.eval(`(() => { try { return ${h}.boxes ? ${h}.boxes() : [] } catch (e) { return [] } })()`)) || [];
      pageFigs = await page.eval(`(() => { try { return typeof ${h}.figures === 'function' ? ${h}.figures() : null } catch (e) { return null } })()`);
      pstats = await page.eval(`(() => { try { const s = ${h}.stats ? ${h}.stats() : {}; const b = s.lightBudget || null; return { dropped: b ? b.dropped : 0, candidates: b ? b.candidates : 0, budget: b ? b.budget : 0, inSolid: s.lightsInSolid || 0, ceiling: +s.ambientCeiling || 0, cookie: s.key && isFinite(s.key.cookie) ? +s.key.cookie : null, drift: s.key && isFinite(s.key.drift) ? +s.key.drift : null } } catch (e) { return null } })()`);
      // the autopilot's route lint, when the scene returns pilot.report() from inspect() (framework.md §10.5)
      const pilotIssues = await page.eval(`(() => { try { const s = ${h}.state ? ${h}.state() : null, i = s && s.pilot && s.pilot.issues; return Array.isArray(i) ? i.slice(0, 3).map((x) => String((x && (x.text || x.kind)) || x)) : null } catch (e) { return null } })()`);
      if (Array.isArray(pilotIssues) && pilotIssues.length) {
        pilotWhy = `${pilotIssues.length} issue(s) on the autopilot's route: ${pilotIssues[0]}`;
        warn.push(`PILOT ROUTE — ${pilotWhy}. A jump must cross a gap or an obstacle with a run-up; fix the route step (framework.md, the autopilot).`);
      }
      const seenW = new Set();
      for (const c of page.console) {
        if (c.type !== 'warning' && c.type !== 'warn') continue;
        const tx = String(c.text).replace(/\s+/g, ' ').trim();
        if (!tx || seenW.has(tx)) continue;
        seenW.add(tx);
        if (pageWarn.length < 4) pageWarn.push(tx.length > 220 ? tx.slice(0, 217) + '…' : tx);
      }
      // the still-camera sample for the motion cover: LAST, it moves the page on (0.5 s steps at this view)
      if (stillSec > 0) {
        const keyView = sun ? 'sun' : 'light';
        const ss = await stillSample(page, h, { frame, seconds: stillSec, t: !steps && !timeline ? t : undefined, views: ['albedo', keyView], first: { albedo, [keyView]: sun || light }, boxes: boxes.length > 0 });
        if (ss) {
          stillFrames = ss.frames; stillCams = ss.cams; stillMore = { views: ss.views, actors: ss.actors, keyView };
          for (const w of ss.camWhy) warn.push(`CAMERA NOT READ: state().cam is ${w}; the motion cover takes the camera as still. Return cam as { x, y } (or a plain number for x) from the scene's inspect().`);
        }
        else notes.push('motion cover not measured: the page has neither step() nor time() (createApp gives both).');
      }
      if (pageProblems(page, 'round')) code = 3;
    } finally { await page.close(); }
  }
  if (opt.frame) saveImage(path.join(rdir, 'final.png'), frame);

  // the anchor (a photo goes to the key slot; the style anchor is an engine render)
  const anchorTxt = path.join(roundsDir, 'anchor.txt'), styleTxt = path.join(roundsDir, 'style.txt');
  let anchorFile = null, anchorWhy = '';
  if (opt.anchor) {
    anchorFile = resolveAnchor(String(opt.anchor), cwd);
    if (!anchorFile) throw new UsageError(`--anchor ${opt.anchor}: no such file or gallery name (round.mjs --anchors lists them)`);
    anchorWhy = 'from --anchor';
  } else if (fs.existsSync(anchorTxt) && fs.existsSync(fs.readFileSync(anchorTxt, 'utf8').trim())) {
    anchorFile = fs.readFileSync(anchorTxt, 'utf8').trim(); anchorWhy = 'remembered from an earlier round';
  } else if (decisions && (anchorFile = anchorFromDecisions(decisions, cwd))) {
    anchorWhy = 'from the Anchor line of DECISIONS.md';
  } else if (fs.existsSync(path.join(cwd, 'ref', 'anchor.png'))) {
    anchorFile = path.join(cwd, 'ref', 'anchor.png'); anchorWhy = 'ref/anchor.png';
  } else {
    const p = pickAnchor(frame);
    anchorFile = p.file;
    anchorWhy = `none named: picked ${p.name}, the engine render closest in key and colour, as a STYLE anchor only (an anchor is optional: with a reference of your own pass --anchor <picture>; with words alone the frame spec and the plan are the target)`;
  }
  fs.writeFileSync(anchorTxt, anchorFile + '\n');
  const nameOf = (/** @type {string} */ f) => (f.startsWith(GALLERY) ? path.relative(GALLERY, f).replace(/\.png$/, '') : path.relative(cwd, f));
  let A = anchorAtScale(loadImage(anchorFile), frame.width, frame.height);
  /** @type {string | null} */ let photoFile = null;
  if (isPhotoLike(A.img)) {
    photoFile = anchorFile;
    let styleFile = null, styleWhy = '';
    if (opt.style) {
      styleFile = resolveAnchor(String(opt.style), cwd);
      if (!styleFile) throw new UsageError(`--style ${opt.style}: no such file or gallery name (round.mjs --anchors lists them)`);
      styleWhy = 'from --style';
    } else if (fs.existsSync(styleTxt) && fs.existsSync(fs.readFileSync(styleTxt, 'utf8').trim())) {
      styleFile = fs.readFileSync(styleTxt, 'utf8').trim(); styleWhy = 'remembered';
    } else {
      const p = pickAnchor(A.img);
      styleFile = p.file; styleWhy = `the engine render closest to the photo's key; --style <name> picks another`;
      notes.push(`the anchor is a photo: it is the reference for subject, layout and key (it takes the key slot), not for pixel handling. Measure it once: node $S/scripts/refkit.mjs palette ${path.relative(cwd, photoFile)} --n 24 --swatch ref/palette.png and refkit.mjs stats on it (references.md §1–2); read it into a plan with refkit.mjs plan (translate.md). A room or street seen in perspective: scenes.md §8.27.`);
    }
    fs.writeFileSync(styleTxt, styleFile + '\n');
    anchorWhy = `style anchor for your photo (${styleWhy}); the photo ${nameOf(photoFile)} sets subject, layout and key`;
    anchorFile = styleFile;
    A = anchorAtScale(loadImage(anchorFile), frame.width, frame.height);
  }
  const anchorName = nameOf(anchorFile);
  saveImage(path.join(rdir, 'anchor.png'), A.img);
  // the key anchor (optional; the photo when the anchor is one)
  const keyTxt = path.join(roundsDir, 'key.txt');
  /** @type {string | null} */ let keyFile = null;
  if (photoFile) {
    keyFile = photoFile;
    if (opt.key) warn.push(`--key ${opt.key} ignored: your photo takes the key slot (it sets layout and key)`);
  } else if (opt.key) {
    keyFile = resolveKey(String(opt.key), cwd);
    if (!keyFile) throw new UsageError(`--key ${opt.key}: no such key name, gallery name or file (round.mjs --anchors lists them)`);
    fs.writeFileSync(keyTxt, keyFile + '\n');
  } else if (fs.existsSync(keyTxt) && fs.existsSync(fs.readFileSync(keyTxt, 'utf8').trim())) keyFile = fs.readFileSync(keyTxt, 'utf8').trim();
  const keyLabel = keyFile ? `${photoFile ? 'photo' : 'key'} ${nameOf(keyFile)}` : '';
  let K = null, Kn = null;
  if (keyFile) {
    K = Kn = anchorAtScale(loadImage(keyFile), frame.width, frame.height).img;
    const kk = Math.max(1, Math.floor(Math.min(frame.width / K.width, frame.height / K.height)));
    if (kk > 1) K = resizeNearest(K, K.width * kk, K.height * kk);
  }

  // where to look
  const cw = Math.max(40, Math.min(96, Math.round(Math.max(frame.width, frame.height) / 8))), ch = Math.round((cw * 9) / 16);
  const z = opt.zoom ? Math.max(2, Math.round(num(opt.zoom, 'zoom'))) : 4;
  const crops = [], anchorCrops = [];
  const fp = placesToLook(frame, cw, ch), ap = placesToLook(A.img, Math.min(cw, A.img.width), Math.min(ch, A.img.height));
  fp.busy.forEach((b, i) => crops.push({ img: crop(frame, b.x, b.y, b.w, b.h), label: `now busy ${i + 1} @${b.x},${b.y}`, at: b }));
  crops.push({ img: crop(frame, fp.calm.x, fp.calm.y, fp.calm.w, fp.calm.h), label: `now calm @${fp.calm.x},${fp.calm.y}`, at: fp.calm });
  if (fp.dark) crops.push({ img: crop(frame, fp.dark.x, fp.dark.y, fp.dark.w, fp.dark.h), label: `now dark @${fp.dark.x},${fp.dark.y}`, at: fp.dark });
  ap.busy.forEach((b, i) => anchorCrops.push({ img: crop(A.img, b.x, b.y, b.w, b.h), label: `anchor busy ${i + 1}`, at: b }));
  anchorCrops.push({ img: crop(A.img, ap.calm.x, ap.calm.y, ap.calm.w, ap.calm.h), label: 'anchor calm', at: ap.calm });
  if (ap.dark) anchorCrops.push({ img: crop(A.img, ap.dark.x, ap.dark.y, ap.dark.w, ap.dark.h), label: 'anchor dark', at: ap.dark });
  /** @type {string[]} */ const figureNotes = [];
  for (const b of boxes) {
    // a figure's size is judged against the frame's SHORTER side (the unit every size scales by: core/scale.js), so a
    // portrait or square frame does not call a hero small because the frame is tall
    const side = Math.min(frame.width, frame.height), pctH = (100 * b.h) / side;
    figureNotes.push(`  box ${b.name}: ${Math.round(b.w)}x${Math.round(b.h)} px = ${pctH.toFixed(0)} % of ${side === frame.height ? 'H' : 'the shorter side (W)'}${pctH < 6.5 ? '  <- small: a game hero is 24–32 px at 360 (7–9 % of H), a scene\'s subject 11–18 % of H (characters.md §1)' : ''}`);
  }
  // the lit-frame check of every figure (the page's own check with exact masks when it has one)
  /** @type {ReturnType<typeof figureRows>} */
  let figs = [];
  try { figs = figureRows(Array.isArray(pageFigs) ? pageFigs : await figuresOnFrame(frame, boxes), frame, boxes); } catch (e) { figureNotes.push(`  figure check skipped: ${/** @type {any} */ (e).message}`); }
  if (figs.length) {
    figureNotes.push(`  figures on the lit frame (characters.md §0.6${Array.isArray(pageFigs) ? ', exact masks' : ', no masks: a hint'}):`);
    for (const f of figs.slice(0, 6)) figureNotes.push(`    ${figureLine(f)}`);
  } else if (boxes.length) figureNotes.push('  figures: a body plan (characters.md §0), checked at 1× on the lit frame (§0.6); the box crops are on the sheet');
  const want = opt.box ? boxes.find((/** @type {any} */ b) => b.name === opt.box) : null;
  if (opt.box && !want) figureNotes.push(`  --box ${opt.box}: no such box (scene boxes(): ${boxes.map((/** @type {any} */ b) => b.name).join(', ') || 'none'})`);
  const boxCrops = want ? [want] : opt.box ? [] : [...boxes].filter((/** @type {any} */ b) => b.w > 0 && b.h > 0).sort((/** @type {any} */ a, /** @type {any} */ b) => b.h - a.h).slice(0, 2);
  for (const bx of boxCrops) {
    const bxX = bx.vx ?? bx.x, bxY = bx.vy ?? bx.y;
    const w = Math.max(cw, Math.ceil(bx.w) + 8), h = Math.max(ch, Math.ceil(bx.h) + 8);
    const c = crop(frame, Math.round(bxX + bx.w / 2 - w / 2), Math.round(bxY + bx.h / 2 - h / 2), w, h);
    crops.push({ img: c, label: `now ${bx.name}`, at: { x: bxX, y: bxY, w: bx.w, h: bx.h } });
  }
  const seamW = seamWarning(kind, facts?.seam, { cwd, codeTime: codeTime(cwd) });
  if (seamW) warn.push(seamW);
  const palTop = Array.isArray(pagePalettes) && pagePalettes.length ? pagePalettes.reduce((a, b) => (b.count > a.count ? b : a)) : null;
  if (palTop && palTop.count > PALETTE_MAX) warn.push(`PALETTE — the page's palette "${palTop.name}" holds ${palTop.count} colours; ${PALETTE_MAX} fit: the ones past that are dropped and their tones snap to a neighbour. Merge ramps or drop steps (paletteBudget in engine/gfx/palette.js says what each ramp adds).`);
  else if (palTop && palTop.count > PALETTE_NEAR) notes.push(`palette "${palTop.name}": ${palTop.count} of ${PALETTE_MAX} colours, ${PALETTE_MAX - palTop.count} left (read from the page). Past ${PALETTE_MAX} the page fails when it loads.`);
  if (pstats && pstats.dropped > 0) warn.push(`the light budget faded ${pstats.dropped} of ${pstats.candidates} lights this frame (budget ${pstats.budget}; the console line names them). Mark the key light addLight({ important: true, name }), merge small lights (light.md).`);
  if (pstats && pstats.ceiling > 0) warn.push(`the fill is ${Math.round(100 * pstats.ceiling)} % of the key (ambient.near against the sun + the strongest light; past 50 % lit and shaded sides sit under a stop apart): lower ambient.near or raise the key (light.md, flat light).`);
  if (pstats && pstats.inSolid > 0) warn.push(`${pstats.inSolid} light(s) sit inside a play-plane occluder: back walls, building fronts and furniture take occ 0, only ground and real solids occ 255: in a material, cast 'none' for what a light stands in front of and 'slab' for what must block it (light.md).`);

  // numbers that point at the usual gaps (look.mjs has the full set)
  const fs1 = lookStats(prep(frame)), as1 = lookStats(prep(A.img)), ks1 = K ? lookStats(prep(K)) : null;
  const k = Math.max(1, Math.floor(Math.min((K ? 1000 : 700) / Math.max(frame.width, A.img.width), 520 / Math.max(frame.height, A.img.height))));
  const elapsedR = Math.round(elapsed);
  const title = `round ${n}  min ${elapsedR}/${budget}  anchor ${anchorName}${keyFile ? `  ${keyLabel}` : ''}  (${k}x, crops ${z}x)`;
  const sheet = composeSheet({ anchor: A.img, frame, key: K, keyLabel, albedo, light, crops, anchorCrops, k, z, title, labels: [`anchor ${anchorName}`, `now ${tag}`] });
  const sheetPath = path.join(rdir, 'sheet.png');
  saveImage(sheetPath, sheet);
  let prevNote = '';
  const prevFinal = path.join(rf(n - 1), 'final.png');
  let change = NaN, vsTwoBack = null;
  if (n > 1 && fs.existsSync(prevFinal)) {
    const pv = decodePNG(fs.readFileSync(prevFinal));
    change = frameChange(pv, frame);
    const vs = createImage(pv.width * k + frame.width * k + 18, Math.max(pv.height, frame.height) * k + FONT_H + 15, [17, 17, 17, 255]);
    blit(vs, k > 1 ? resizeNearest(pv, pv.width * k, pv.height * k) : pv, 6, 6);
    blit(vs, k > 1 ? resizeNearest(frame, frame.width * k, frame.height * k) : frame, 12 + pv.width * k, 6);
    drawText(vs, 6, 9 + pv.height * k, `r${String(n - 1).padStart(2, '0')} (before)`, [200, 200, 200, 255]);
    drawText(vs, 12 + pv.width * k, 9 + frame.height * k, `${tag} (now)`, [200, 200, 200, 255]);
    saveImage(path.join(rdir, 'vs-prev.png'), vs);
    prevNote = path.relative(cwd, path.join(rdir, 'vs-prev.png'));
    const two = path.join(rf(n - 2), 'final.png');
    if (n > 2 && fs.existsSync(two)) vsTwoBack = frameChange(decodePNG(fs.readFileSync(two)), frame);
  }

  // the log
  const sheetRel = path.relative(cwd, sheetPath);
  const m = milestones(budget);
  if (!opt['no-log']) {
    if (n > 1) {
      const st = logStatus(logText0, n - 1);
      if (st.open) warn.push(`round ${n - 1} in ${logRel} still has ${st.open} empty difference(s) ("?"). Write them now: round.mjs --note --round ${n - 1} "…" "…" "…" (from r${String(n - 1).padStart(2, '0')}/sheet.png and this sheet).`);
      else if (!st.written && st.last < n - 1) warn.push(`${logRel} has no differences for round ${n - 1}. Every round writes its 3 biggest differences.`);
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(logPath, `${logText0 && !logText0.endsWith('\n') ? '\n' : ''}\n${logStub(n, `min ${elapsedR}/${budget} · vs ${anchorName}${opt.hud ? ' · hud' : ''} · ${sheetRel}`, elapsed >= captureAt)}`);
  }
  if (decisions && isTemplate(decisions)) warn.push('DECISIONS.md is still the template. Write it now, before more code: frame, planes, shapes, forms, materials, light, motion (SKILL.md "The frame spec"; process.md §2).');
  if (elapsed < captureAt) {
    const notesFile = ['out/NOTES.md', 'NOTES.md'].map((f) => path.join(cwd, f)).find((f) => fs.existsSync(f));
    if (notesFile) warn.push(`${path.relative(cwd, notesFile)} exists at ${Math.round((100 * elapsed) / budget)} %: notes come last. Keep working on the lever NEXT names.`);
  }
  if (prevAt && Date.now() / 1000 - prevAt < 60) notes.push(`this round came ${Math.round(Date.now() / 1000 - prevAt)} s after the last: make a bigger change between rounds (one lever, 1–3 changes), not a tweak per round; shot.mjs is the quick check.`);
  const keyOff = Math.abs(fs1.lumP50 - as1.lumP50) > 0.12 || Math.abs(fs1.satP50 - as1.satP50) > 0.15;
  if (!K && keyOff) notes.push(`the frame's key differs from the anchor's (luma ${f2(fs1.lumP50)} vs ${f2(as1.lumP50)}, sat ${f2(fs1.satP50)} vs ${f2(as1.satP50)}). When the brief sets that mood, judge structure, density, modelling and light handling against the anchor, not key or saturation; for key numbers add a mood anchor: --key <name> (round.mjs --anchors).`);
  if (kind === 'character' && !boxes.length && !opt.frame) notes.push('a character deliverable with no actor boxes: report them from the scene (boxes(), characters.md §19) so each figure is cropped and checked on the lit frame.');

  const converged = n > 2 ? convergedReason({ change, prevChange, vsTwoBack, logText: logText0, round: n }) : null;
  const lightIssue = pstats && (pstats.dropped > 0 || pstats.inSolid > 0)
    ? [pstats.inSolid ? `${pstats.inSolid} light(s) inside a solid` : '', pstats.dropped ? `${pstats.dropped} light(s) faded by the budget` : ''].filter(Boolean).join(', ') : null;
  // the light's range over the play band (flat light) and what lives on screen
  const sameSize = (/** @type {any} */ im) => !!im && im.width === frame.width && im.height === frame.height;
  const lrange = sameSize(light) ? lightStats(prep(light), { z: sameSize(depth) ? depthZ(depth) : null }) : null;
  const flat = flatLight(lrange);
  if (flat) warn.push(`${flat} (play-band light p10 ${f2(/** @type {any} */ (lrange).p10)}, p90 ${f2(/** @type {any} */ (lrange).p90)}): the ambient does the key's job. Lower the ambient, raise the key or add a pool, until the light view alone shows the picture (light.md).`);
  const lifeWhy = lifeIssue(kind, lifeSt, piloted);
  // the value structure against the reference: the key / photo when there is one, else the anchor (a gallery anchor
  // of another key is a style anchor only: its darks are not the brief's)
  const vsNow = valueStructure(frame), vsAnchor = valueStructure(A.img), vsKey = Kn ? valueStructure(Kn) : null;
  // a photo's edges may be soft: its detail counts only when it is finer than the style anchor's
  const vsRef = vsKey ? (photoFile && vsKey.edge < vsAnchor.edge ? { ...vsKey, edge: vsAnchor.edge, edgeBy: vsAnchor.edgeBy } : vsKey) : vsAnchor;
  const shortName = (/** @type {string} */ f) => { const nm = nameOf(f); return nm.startsWith('..') ? path.basename(f) : nm; };
  const vsLabel = keyFile ? `the ${photoFile ? 'photo' : 'key'} ${shortName(keyFile)}` : `the anchor ${shortName(anchorFile)}`;
  const vsGated = !!Kn || !anchorFile.startsWith(GALLERY) || !keyOff;
  const value = vsGated ? valueGate(vsNow, vsRef) : null;
  if (value && value.off) warn.push(`VALUE STRUCTURE off ${vsLabel}: ${value.text}.${value.washed ? ' The frame is washed out: cut the haze and air light on the far planes, lower the ambient, and give the near frame and the darkest materials real darks (light.md).' : ''} It is the top lever until it closes.`);
  // light by depth plane: normals, light range, albedo range, cast shadow
  const dz = sameSize(depth) ? depthZ(depth) : null;
  const bands = Array.isArray(pageLayers) && pageLayers.length ? bandsFromLayers(pageLayers) : dz ? bandsFromDepth(dz) : bandsFromLayers(null);
  const bmap = dz ? bandMap(dz, bands) : null;
  const planes = bmap && (sameSize(normal) || sameSize(light)) ? planeChecks({ band: bmap, bands, normal: sameSize(normal) ? normal : null, light: sameSize(light) ? light : null,
    albedo: sameSize(albedo) ? albedo : null, sun: sameSize(sun) ? sun : null, shadow: sameSize(shadowView) ? shadowView : null,
    cookie: pstats && Number.isFinite(pstats.cookie) ? pstats.cookie : null }) : null;
  // only a sun view with a cloud cookie on (or unknown): the cast shadow cannot be read from it (shadow × cookie)
  if (planes && sameSize(sun) && !sameSize(shadowView) && planes.some((p) => p.name === 'play' && !Number.isFinite(p.shadow))) notes.push("cast shadow not measured: only the sun view (shadow × the cloud cookie) is at hand and the cookie is on or unknown; pass --shadow <png> (the 'shadow' view).");
  const hints = planes ? planeHints(planes, { daylight: fs1.planeLight > 35 }) : [];
  for (const hn of hints.slice(0, 3)) {
    warn.push(hn.id === 'normals' ? `FLAT PLANE — ${hn.text}. Give every surface on it a FORM (a pitched or yawed plane, a round, a ridged or facet modifier: formPlane, formRound, formRidged) so each px carries a normal and the key models it (surfaces.md, light.md).`
      : hn.id === 'painted' ? `PAINTED SHADE? — ${hn.text}. Keep the local colour in the albedo and let the form's normals, the key and cast shade make the dark side (light.md).`
        : `NO CAST SHADOW — ${hn.text}. Surfaces that should cast take material cast 'slab' (occ 255) or 'form'; set the key with keyLight so its direction, length and cast distance agree (light.md).`);
  }
  // the still-camera motion cover: where anything moves at all
  /** @type {any} */ let cover = null;
  /** @type {ReturnType<typeof massMotion> | null} */ let mass = null;
  if (stillFrames && stillFrames.length > 1) {
    const c = motionCoverage(stillFrames, { cams: stillCams, band: bmap, bandNames: bands.map((b) => b.name) });
    // a sample pair whose camera moved past a quarter of the frame cannot be registered: it is left out and said;
    // with none left the cover is NOT measured (never "nothing is static")
    if (!c.pairs) notes.push(`motion cover not measured: the camera moved more than a quarter of the frame between every sample (${c.skipped} pair(s)). Shoot it at a view where the camera holds, or pass --still-frames from a still camera.`);
    else cover = { share: +c.share.toFixed(1), pxShare: +c.pxShare.toFixed(2), cols: c.cols, rows: c.rows, bands: c.bands.map((b) => ({ ...b, share: +b.share.toFixed(1) })),
      regions: c.regions.map((r) => ({ ...r, share: +r.share.toFixed(1) })), dead: c.dead, alive: Array.from(c.alive), frames: c.frames, seconds: opt.frame ? null : stillSec, moved: c.moved, meanChangedPx: Math.round(c.mean),
      pairs: c.pairs, skipped: c.skipped, unknownPct: +c.unknownPct.toFixed(1), maxMove: c.maxMove };
    // by area, and per large mass (a plane that fills 8 % of the frame): does it move at all
    if (c.pairs) mass = massMotion(c.heat, frame.width, frame.height, { band: bmap, bandNames: bands.map((b) => b.name), frames: c.moved ? null : stillFrames });
  }
  const coverWhy = coverageIssue(kind, cover);
  if (coverWhy) warn.push(`LIFE: ${coverWhy}. Kits count what is simulated; this is WHERE nothing moves: give every static plane something that moves in its own layer px (a drift, a bob, a turn, a sway)${LIFE_DOC ? ' (life.md §1)' : ''}.`);
  if (mass && mass.text && ['game', 'loop', 'film'].includes(kind)) warn.push(`STILL MASS — ${mass.text}. Tile cover counts a tile when a few px in it change; a mass moves when its own surface does: slow drift between its rows or bands, marks that travel over it, light that crosses it, all in its own layer px${LIFE_DOC ? ' (life.md §1)' : ''}.`);
  // ---- the rows that name a place (lib/measure.mjs)
  // the picture this frame is meant to match in layout: the key / photo, or the user's own anchor (never a gallery style anchor)
  const layoutRef = Kn || (!anchorFile.startsWith(GALLERY) ? A.img : null);
  // shapes are read on the ALBEDO view when there is one: on the lit frame the bands of a light are one-colour regions too
  const repOnAlbedo = sameSize(albedo);
  const repNow = repetition(repOnAlbedo ? albedo : frame, { band: bmap, bandNames: bands.map((b) => b.name) }), repRef = repetition(layoutRef || A.img);
  const rep = repetitionGate(repNow, repRef);
  if (rep.gap > 0) warn.push(`REPETITION — ${rep.text}. A field stamped from one shape reads as mechanical: vary the size widely (1 : 4 and more), break and overlap the outlines, merge neighbours, and take the shapes off shared baselines; draw what recurs from one recipe with a seed per instance (stampSet, fieldOn), silhouette first (surfaces.md).`);
  // whole objects: areas of the frame that are a px-for-px copy of another part of it (lib/region.mjs)
  // (px where nothing was drawn — the empty sky band of the depth view — hold no object: the streaks of a shaft or
  // the steps of a glow over them are light, and light repeats without anything being stamped. They are levelled
  // to one tone before the measure.)
  const stampNow = stampedObjects(withoutSky(frame, bmap, bands)), stampRef = layoutRef ? stampedObjects(layoutRef) : null;
  const stampOpen = stampNow.flagged && kind !== 'ui' && stampNow.share > (stampRef ? stampRef.share * 1.5 + 1 : 0);
  const stampTop = stampNow.sets[0];
  /** @type {{ share: number, ref: number | null, offsets: number, copies: number, flagged: boolean, gap: number, text: string, where: string, groups: any[] }} */
  const objects = { share: stampNow.share, ref: stampRef ? stampRef.share : null, offsets: stampNow.sets.length, copies: stampNow.copies, flagged: stampOpen,
    gap: stampOpen ? +Math.max(0.1, (stampNow.share - OBJECTS.copyShare) / OBJECTS.share100).toFixed(3) : -1, text: stampOpen ? stampNow.text : '',
    where: stampOpen && stampTop ? `the ${regionAt((stampTop.box[0] + stampTop.box[2] / 2) * frame.width, (stampTop.box[1] + stampTop.box[3] / 2) * frame.height, frame.width, frame.height)}` : '', groups: [] };
  if (stampOpen) warn.push(`OBJECTS — ${stampNow.text} (surfaces.md, recipes).`);
  // ---- the plan: every named region by what it is made of, and the whole shapes of one group
  /** @type {any} */ let regions = null;
  if (planFile) {
    const planRel = path.relative(cwd, planFile) || planFile;
    /** @type {any} */ let plan = null;
    try { plan = JSON.parse(fs.readFileSync(planFile, 'utf8')); } catch (e) { warn.push(`PLAN — ${planRel} cannot be read (${/** @type {any} */ (e).message}): no region rows this round. Write it again: refkit.mjs plan <picture | --brief file> --out ${planRel}.`); }
    if (plan && typeof plan === 'object') {
      const { validatePlan } = await import(pathToFileURL(path.join(SKILL_DIR, 'assets', 'engine', 'world', 'blockout.js')).href);
      const problems = validatePlan(plan);
      if (problems.length) warn.push(`PLAN — ${planRel} has ${problems.length} problem(s), the first: ${problems[0]}. All of them: refkit.mjs plan-check ${planRel}.`);
      const pv = planView(plan, frame, shotCam, opt.view !== undefined ? String(opt.view) : null);
      // the reference shows the same view as the frame, unless its shape is the whole scene's
      const sc = Array.isArray(plan.scene) && Array.isArray(plan.size) ? plan.scene[0] / plan.scene[1] : frame.width / frame.height, fa = frame.width / frame.height;
      const refView = layoutRef && pv.box[2] < 0.99 && Math.abs(Math.log(layoutRef.width / layoutRef.height / sc)) < Math.abs(Math.log(layoutRef.width / layoutRef.height / fa)) ? [0, 0, 1, 1] : pv.box;
      const rr = regionCompare(frame, layoutRef, plan, { view: pv.box, refView });
      const og = objectRepetition(frame, plan, { view: pv.box });
      objects.groups = og.groups;
      if (og.text) { warn.push(`OBJECTS — ${og.text} (surfaces.md, recipes).`); objects.flagged = true; if (!(objects.gap > 1)) { objects.gap = 1; objects.text = og.text; objects.where = `group ${og.groups.find((g) => g.flagged)?.group ?? ''}`; } }
      const against = layoutRef ? vsLabel : `the plan ${planRel} (no reference picture: tone and pattern size only)`;
      /** @type {string | null} */ let regSheet = null;
      if (rr.length) {
        const { regionSheet } = await import('./refkit.mjs');
        regSheet = path.join(rdir, 'regions.png');
        saveImage(regSheet, regionSheet(frame, layoutRef, rr, pv.box, refView));
      }
      const off = rr.filter((r) => !r.ok);
      regions = { plan: planFile, against, view: pv.box, viewWhy: pv.why, n: rr.length, off: off.length, sheet: regSheet,
        rows: rr.map((r) => ({ name: r.name, shape: r.shape, ok: r.ok, worst: r.worst, gap: r.gap, now: r.now, ref: r.ref, hint: r.hint, box: r.box })) };
      if (off.length) warn.push(`REGIONS — ${off.length} of ${rr.length} named region(s) do not read as ${layoutRef ? 'the reference\'s' : 'planned'}: ${off.slice(0, 3).map((r) => `${r.name} (${r.hint})`).join('; ')}. A region can pass every whole-frame number and still be the wrong material: open ${path.relative(cwd, /** @type {string} */ (regSheet))} (each at 4x${layoutRef ? ' beside the reference\'s' : ''}), say what each is made of, fix the worst first.`);
      else if (!rr.length) notes.push(`the plan ${planRel} names no region the frame shows (regions: [{ name, box, shape }]; view ${pv.box.join(',')}: ${pv.why}).`);
    }
  }
  const layout = layoutRef ? layoutDistance(frame, layoutRef) : null;
  if (layout && layout.gap > 0) warn.push(`LAYOUT off ${vsLabel}: ${layout.text}. The value structure can match while a region is the wrong colour: open the sheet at the regions named and repaint the largest field there toward the reference's colour and shapes.`);
  const far = bmap ? farBand(frame, layoutRef, bmap, bands) : null;
  if (far && far.gap > 0) warn.push(`FAR BAND — ${far.text}. Haze lifts the far planes' darks: keep openings, undersides and the shade side of every form as real darks there (a deeper body step, baked occlusion or key shade on the far layers, a lower haze share), and one or two lit accents (light.md).`);
  const midRef = ks1 || (vsGated ? as1 : null), midRow = midRef ? midShare(fs1.planeMid, midRef.planeMid) : null;
  // the key's motion: the sun (or light) view over the still sample, on px whose albedo never changed
  /** @type {ReturnType<typeof keyMotion> | null} */ let km = null;
  /** @type {(ReturnType<typeof keyMotionGate> & { view: string }) | null} */ let keyRow = null;
  if (stillMore && stillMore.views) {
    const kv = stillMore.views[stillMore.keyView] || [], av = stillMore.views.albedo || [];
    const idx = kv.map((/** @type {any} */ im, /** @type {number} */ i) => (sameSize(im) && sameSize(av[i]) ? i : -1)).filter((/** @type {number} */ i) => i >= 0);
    if (idx.length >= 2) {
      km = keyMotion(idx.map((/** @type {number} */ i) => kv[i]), { albedos: idx.map((/** @type {number} */ i) => av[i]) });
      keyRow = { ...keyMotionGate(km, pstats ? { cookie: pstats.cookie, drift: pstats.drift } : null, { view: stillMore.keyView, seconds: stillSec }), view: stillMore.keyView };
      if (keyRow.claimed && keyRow.gap > 0) warn.push(`KEY STILL — ${keyRow.text}. What stats.key reports is what the env asks for, not what is seen: raise the cookie's contrast, let its shade cross the play plane, and give the planes behind a cookie placed in their own layer px (rigid) until the light view changes (light.md).`);
    }
  }
  // figures over the still sample, per state and part (the whole clip: record.mjs --game)
  /** @type {ReturnType<typeof figureClip> | null} */ let fclip = null;
  if (stillMore && stillFrames && stillMore.actors && stillMore.actors.length === stillFrames.length) {
    try {
      const rd = await import(pathToFileURL(path.join(SKILL_DIR, 'assets', 'engine', 'anim', 'readable.js')).href);
      fclip = figureClip(stillFrames.map((f, i) => ({ frame: f, boxes: stillMore.actors[i].boxes, states: stillMore.actors[i].states, page: stillMore.actors[i].figs, t: i })), rd);
      for (const p of fclip.problems.slice(0, 3)) warn.push(`FIGURE OVER THE SAMPLE — ${p}. A figure is judged in every state it shows, not at one moment: step a lost part's ramp off what it passes (a lighter tone on the part, a hue its surroundings do not have: contrastRamp(color, against)) and keep local lights under the level that washes it out (characters.md).`);
    } catch (e) { notes.push(`figures over the sample not checked: ${/** @type {any} */ (e).message}`); }
  }
  const rows = { repetition: rep, objects, regions, layout, farBand: far, mid: midRow, keyMotion: keyRow, mass, figureClip: fclip };
  const regionsFor = regions && regions.n ? { sheet: path.relative(cwd, regions.sheet), n: regions.n, off: regions.off, names: regions.rows.filter((/** @type {any} */ r) => !r.ok).map((/** @type {any} */ r) => r.name) } : null;
  const mid = (/** @type {any} */ b) => (b ? regionAt(b.x + b.w / 2, b.y + b.h / 2, frame.width, frame.height) : '');
  const gaps = leverGaps({ kind, stats: fs1, anchorStats: as1, light: lrange, lightIssue, value, planeHints: hints, cover, life: lifeSt, piloted, figures: figs, pilot: pilotWhy, rows,
    calmRegion: mid(fp.calm) && `the calm crop, ${mid(fp.calm)}`, darkRegion: mid(fp.dark) && `the dark crop, ${mid(fp.dark)}` });
  const ch1 = chooseLever({ kind, noSound, boxes, frameH: Math.min(frame.width, frame.height), stats: fs1, anchorStats: as1, figures: figs, spent: [...ll.spent.keys()], worked: ll.worked,
    current: lightIssue || (value && value.off) ? null : current, run, shown, lightIssue,
    light: lrange, life: lifeSt, piloted, cover, value, planeHints: hints, gaps, reopen: true, na: ll.na });
  const repeat = repeatedDiff(logText0, n);
  const ns = nextStep({ elapsed, budget, round: n, sheet: sheetRel, logPath: logRel, anchor: anchorName, complete, converged, lever: ch1.lever, open: { n: warn.length, first: warn[0] }, clockNote: `CLOCK: started ${hhmm(clock.start)}, read from ${clockFile}.`, regions: regionsFor,
    allSpent: ch1.lever ? null : ch1.spent, repeat, captureAt, capture, rework });
  const keyRows = new Set(['planeDark', 'planeMid', 'planeLight', 'lumP50', 'satP50']);
  const json = {
    round: n, at: Math.floor(Date.now() / 1000), elapsedMin: +elapsed.toFixed(2), budgetMin: budget, pct: ns.pct, phase: ns.phase, verdict: ns.verdict, nextRoundAt: ns.nextRoundAt, clock: clockFile,
    kind, complete, converged, change: Number.isFinite(change) ? +change.toFixed(3) : null, lever: ns.phase === 'rounds' ? ch1.lever : null, levers: { open: ch1.open, spent: ch1.spent, worked: ll.worked, kept: ch1.kept, reopened: ch1.reopened ?? null },
    gaps, value: { now: vs(vsNow), ref: vs(vsRef), against: vsLabel, gated: vsGated, off: !!(value && value.off), washed: !!(value && value.washed), items: value ? value.items : [] },
    planes, planeHints: hints, cover,
    palettes: pagePalettes,
    rows: { repetition: { on: repOnAlbedo ? 'albedo' : 'final', cells: repNow.cells, share: repNow.share, shapes: repNow.shapes, rows: repNow.rows, ref: repRef.share, limit: rep.limit, gap: rep.gap, planes: repNow.planes, byRegion: repNow.byRegion, items: rep.items.slice(0, 4) },
      objects, regions,
      layout: layout ? { dE: layout.dE, offShare: layout.offShare, gap: layout.gap, regions: layout.regions } : null, farBand: far, mid: midRow,
      keyMotion: km && keyRow ? { ...km, gap: keyRow.gap, claimed: keyRow.claimed, view: keyRow.view, text: keyRow.text } : null, mass,
      figureClip: fclip ? { samples: fclip.samples, gap: fclip.gap, figures: fclip.figures, problems: fclip.problems } : null },
    repeat, captureAt, capture: { ...capture, file: facts?.file ?? null }, hud: !!opt.hud,
    anchor: { file: anchorFile, name: anchorName, why: anchorWhy, scale: A.how, width: A.img.width, height: A.img.height }, photo: photoFile,
    key: keyFile ? { file: keyFile, name: nameOf(keyFile) } : null,
    frame: { width: frame.width, height: frame.height }, zoom: { sheet: k, crops: z },
    crops: crops.map((c) => ({ label: c.label, ...c.at })), anchorCrops: anchorCrops.map((c) => ({ label: c.label, ...c.at })),
    boxes, figures: figs, lightStats: pstats, lightRange: lrange, life: lifeSt ?? null, piloted, pageWarnings: pageWarn,
    numbers: Object.fromEntries(ROWS.map(([, id]) => [id, { now: fs1[id], anchor: as1[id], ...(ks1 ? { key: ks1[id] } : {}) }])), sheet: sheetPath, warnings: warn, notes, next: ns.block,
  };
  fs.writeFileSync(path.join(rdir, 'round.json'), JSON.stringify(json, null, 2));

  console.log(`round ${n} — ${clockLine} — ${ns.verdict}`);
  if (pageLine) console.log(pageLine);
  console.log(`anchor: ${anchorName} (${anchorWhy}; ${A.how})${keyFile && !photoFile ? `; key: ${nameOf(keyFile)}` : ''}`);
  console.log(`numbers (now | anchor${ks1 ? ` | ${photoFile ? 'photo' : 'key'}` : ''}${opt.calm || opt.dark ? `; look.mjs ${[opt.dark ? '--dark' : '', opt.calm ? '--calm' : ''].filter(Boolean).join(' ')} bands` : ''}):`);
  for (const [label, id, what] of ROWS) console.log(`  ${label.padEnd(15)} ${f2(fs1[id]).padStart(5)} | ${f2(as1[id]).padStart(5)}${ks1 ? ` | ${keyRows.has(id) ? f2(ks1[id]).padStart(5) : '    –'}` : ''}   ${what}`);
  if (ks1) console.log(`  structure rows (flat, contrast, colours): judge against the anchor; key rows (planes, luma, sat): against the ${photoFile ? 'photo' : 'key'}`);
  if (lrange && Number.isFinite(lrange.range)) {
    console.log(`  ${'light range'.padEnd(15)} ${f2(lrange.range).padStart(5)} stops   log2(p90 / p10) of the light on the play band${sameSize(depth) ? '' : ' (no depth view: every px)'} → under ${FLAT_LIGHT.range} reads flat: less ambient, a stronger key${lrange.clipped > 10 ? `; ${Math.round(lrange.clipped)} % at light 2+, so at least this` : ''} (light.md §10)`);
    console.log(`  ${'ambient share'.padEnd(15)} ${String(Math.round(100 * lrange.share)).padStart(5)} %       the light's floor (p10) as a share of its key (p90) → over ${Math.round(100 * FLAT_LIGHT.share)} % the ambient is the key`);
  }
  console.log(`  ${'dark share %'.padEnd(15)} ${f2(vsNow.dark).padStart(5)} | ${f2(vsRef.dark).padStart(5)}   px with Oklab L < .2, against ${vsLabel}${vsGated ? '' : ' (not gated: a gallery anchor of another key)'} → the VALUE STRUCTURE: real darks near, less haze and ambient (light.md §10)`);
  console.log(`  ${'L p5'.padEnd(15)} ${f2(vsNow.p5).padStart(5)} | ${f2(vsRef.p5).padStart(5)}   the floor of the values (x100) → a floor far above the reference's is a wash`);
  console.log(`  ${'edge density'.padEnd(15)} ${f2(vsNow.edge).padStart(5)} | ${f2(vsRef.edge).padStart(5)}   mean Sobel of L at a shorter side of 360 px (x100) → marks at 2–3 scales, lit forms, crisp silhouettes`);
  if (planes) {
    const pl = planes.filter((r) => !r.sky && r.share >= 1), cast = planes.find((r) => r.name === 'play' && Number.isFinite(r.shadow));
    console.log(`  ${'light by plane'.padEnd(15)} ${pl.map((r) => `${r.name} ${Number.isFinite(r.normals) ? `${Math.round(r.normals)} % normals` : 'normals –'} · ${f2(r.light)} stops`).join(' | ')}   px that carry a normal and the light's range, per depth plane → a flat plane takes one light value (light.md §12)${cast ? `; ${cast.shadow.toFixed(1)} % of the play plane in the key's cast shadow` : ''}`);
  }
  if (cover) {
    const dead = deadText(cover.dead, 3);
    console.log(`  ${'motion cover'.padEnd(15)} ${String(Math.round(cover.share)).padStart(5)} % of ${cover.cols}x${cover.rows} screen tiles change${cover.seconds ? ` over ${cover.seconds} s` : ` over ${cover.frames} frames`} at a still camera${cover.moved ? ` (the camera moved up to ${cover.maxMove} px a sample: taken out per tile${cover.unknownPct >= 1 ? `; ${cover.unknownPct} % of the frame came into view and is not judged` : ''}${cover.skipped ? `; ${cover.skipped} sample pair(s) NOT measured, the camera moved over a quarter of the frame` : ''})` : ''}${cover.bands.length ? ` (${cover.bands.map((/** @type {any} */ b) => `${b.name} ${Math.round(b.share)} %`).join(', ')})` : ''}${dead ? ` · ${dead}` : ''}   → ${COVER.tiles} %+ and no static plane: life = kits + cover`);
  }
  if (mass && cover) console.log(`  ${'motion by area'.padEnd(15)} ${f2(mass.pxShare).padStart(5)} % of px ever change (tiles count a tile when a few px in it do)${mass.masses.length ? ` · large masses: ${mass.masses.map((x) => `${x.name} ${x.moved.toFixed(1)} %${x.verdict === 'moves' ? '' : x.verdict === 'marks' ? ' (marks pass over it)' : x.verdict === 'static' ? ' STATIC' : x.verdict === 'flicker' ? ' FLICKER' : ' barely'}`).join(', ')}${mass.masses.some((x) => Number.isFinite(x.soft)) ? ` · cells that shift in tone: ${mass.masses.map((x) => `${x.name} ${Number.isFinite(x.soft) ? x.soft.toFixed(0) : '-'} %`).join(', ')}` : ''}` : ''}   → every mass over 8 % of the frame moves: 6 %+ of its px change, or 15 %+ of its cells shift in tone (slow soft motion); px that change with no tone travelling are marks passing over it (sparse: fine) or a boil (noise)`);
  if (keyRow && km) console.log(`  ${'key motion'.padEnd(15)} ${f2(km.changed).padStart(5)} % of the static px change in the ${keyRow.view} view over ${stillSec} s${km.region ? ` (most in the ${km.region})` : ''}${keyRow.claimed ? `; the page reports a cookie of ${f2(pstats.cookie)} drifting ${f2(pstats.drift)} px/s` : ''}   → a key that is said to move changes 3 %+ of them`);
  console.log(`  ${'repetition %'.padEnd(15)} ${f2(repNow.share).padStart(5)} | ${f2(repRef.share).padStart(5)}   shapes that are one silhouette 4 times or more, of ${repNow.shapes}${rep.items[0] ? `; most in ${rep.items[0].where}: ${f2(rep.items[0].share)} %` : ''}${repNow.rows >= 40 && repNow.repeated >= 8 ? `, ${repNow.rows} % of them in rows` : ''} → over ${f2(rep.limit)} % a field reads as stamped${repOnAlbedo ? ' (read on the albedo view: the bands of a light are not shapes' : ' (read on the lit frame: pass --albedo, bands of light count as shapes here'}${repNow.cells ? `; ${repNow.cells} cell(s) of tiled materials left out` : ''})`);
  console.log(`  ${'objects %'.padEnd(15)} ${f2(objects.share).padStart(5)}${objects.ref != null ? ` | ${f2(objects.ref).padStart(5)}` : '        '}   of the frame is a px-for-px copy of another part of it${objects.offsets ? ` (${objects.offsets} offset(s), the largest area at ${objects.copies} places)` : ''} → whole objects stamped: over ${OBJECTS.share100} %, or one area at ${OBJECTS.copies}+ places${objects.groups.length ? ` · plan groups: ${objects.groups.map((/** @type {any} */ g) => `${g.group} ${g.twins} of ${g.n} twins${g.flagged ? ' OFF' : ''}`).join(', ')}` : ''}`);
  if (regions && regions.n) {
    console.log(`  ${'regions'.padEnd(15)} ${String(regions.off).padStart(5)} of ${regions.n} named region(s) off ${regions.against}; view ${regions.view.join(',')} (${regions.viewWhy})   → a gap over 1 is seen; the hint names the primitive that moves the worst number (translate.md)`);
    for (const r of regions.rows) console.log(`    ${r.ok ? 'ok ' : 'OFF'} ${String(r.name).padEnd(12)} ${String(r.worst).padEnd(11)} ${String(r.now ?? '-').padStart(6)} ${r.ref != null ? `ref ${String(r.ref).padStart(6)}` : ''.padStart(10)}  gap ${Number(r.gap).toFixed(2)}${r.ok ? '' : `  ${r.hint}`}`);
  }
  if (palTop) console.log(`  ${'palette'.padEnd(15)} ${String(palTop.count).padStart(5)} of ${PALETTE_MAX} colours in the page's palette "${palTop.name}" (read from the page)`);
  if (layout) console.log(`  ${'layout dE'.padEnd(15)} ${f2(layout.dE).padStart(5)}         mean colour distance to ${vsLabel} on a ${layout.grid.join('x')} grid; ${Math.round(layout.offShare)} % of the frame off${layout.worst.length ? ` · worst: ${layout.worst.slice(0, 3).map((r) => `${r.name} ${r.dE.toFixed(0)}`).join(', ')}` : ''}   → the regions named are the wrong colour or the wrong shapes`);
  if (far && far.now) console.log(`  ${'far band'.padEnd(15)} ${f2(far.now.spread).padStart(5)}${far.ref ? ` | ${f2(far.ref.spread).padStart(5)}` : '        '}   L spread (p95 - p5) of the planes behind the play plane${far.ref ? `; its darks at L ${f2(far.now.p10)} | ${f2(far.ref.p10)}` : `; its darks at L ${f2(far.now.p10)}`} → a far band without darks is haze over everything`);
  if (fclip && fclip.figures.length) console.log(`  ${'figures / clip'.padEnd(15)} ${fclip.figures.map(clipLine).join(' | ')}   the lit check and each part's colour distance to what is behind it, per state over ${fclip.samples} samples → no problem in over a third of a state's samples, parts 0.12+`);
  if (lifeSt) console.log(`  ${'life'.padEnd(15)} ${String(lifeSt.active).padStart(5)} on screen (${lifeSt.reactive} reactive) of ${lifeSt.kits} kits · ${lifeSt.lights} lights · ${lifeSt.particles} particles · moved ${f2(lifeSt.moved)} px · reacted ${lifeSt.reacted}${lifeSt.active === 0 && lifeSt.kits > 0 && !piloted ? '   (the page has not ticked: --step 60 counts what is on screen)' : ''}   → ${LIFE_MIN}+ live kits on screen, some reactive${LIFE_DOC ? ' (life.md §1)' : ''}`);
  else if (lifeWhy) console.log(`  ${'life'.padEnd(15)}     –   ${lifeWhy}`);
  for (const l of figureNotes) console.log(l);
  for (const w of pageWarn) console.log(`page warns: ${w}`);
  for (const w of warn) console.log(`WARNING: ${w}`);
  for (const x of notes) console.log(`NOTE: ${x}`);
  if (prevNote) console.log(`before/after: ${prevNote}${Number.isFinite(change) ? ` (${change.toFixed(2)} % of px changed)` : ''}`);
  if (regions && regions.sheet) console.log(`REGIONS (open it and LOOK, each region at 4x): ${path.relative(cwd, regions.sheet)}`);
  console.log(`SHEET (open it and LOOK): ${sheetRel}   [round took ${((Date.now() - t0) / 1000).toFixed(1)} s]`);
  console.log(`== NEXT (${ns.verdict}) ==\n${ns.block.join('\n')}`);
  console.error(`round ${n} STATUS: ${ns.verdict}${ns.phase === 'rounds' && ch1.lever ? `; lever: READ ${ch1.lever.ref} — ${ch1.lever.title}` : ''}`);
  return code;
}

/** The plain numbers of a valueStructure result (no typed arrays). @param {ReturnType<typeof valueStructure>} v */
function vs(v) { return { dark: +v.dark.toFixed(2), p5: v.p5, p50: v.p50, p95: v.p95, edge: +v.edge.toFixed(2) }; }

/** @param {number} v */
function f2(v) { return Number.isFinite(v) ? (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2)) : '–'; }

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('round', main);
