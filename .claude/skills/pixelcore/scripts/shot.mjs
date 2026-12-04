#!/usr/bin/env node
// @ts-check
// shot — settled capture of a pixelcore page through the page contract (window.__px).
// See --help.

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs, num, parseSize, parseXY, runMain, UsageError, fmtBytes } from './lib/cli.mjs';
import { openPx, withParams, parseExtra, pageParams, H, sibling, ensureDirFor, pageProblems, loadTimeline } from './lib/px.mjs';
import { DEFAULT_HOOK, BASE_NOTE } from './harness.mjs';
import { decodePNG } from './lib/png.mjs';
import { makeSheet, SHEET_MARK } from './refkit.mjs';
import { saveImage, crop, resizeNearest } from './lib/image.mjs';
import { figureRead } from './lib/region.mjs';
import { unitOfSize } from './lib/frame.mjs';

const HELP = `shot — settled PNG capture(s) of a page that implements the pixelcore page contract

  node scripts/shot.mjs <url> --out shot.png [options]

  <url>            page URL; relative URLs resolve against ${BASE_NOTE}
                   (serve.mjs is started for the current directory if nothing listens there)
  --out <png>      output file (required). One view: written to --out exactly. Several views: 'final' goes to --out,
                   every other view to <out>_<view>.png (shot_depth.png, shot_light.png ...)
  --view <v,...>   renderer views, comma separated (default final): final prelut albedo depth normal emissive light ...
  --vary <l=v>     a VARIANT (repeatable): label=<JSON LightEnv patch> (sent as env=<json>, see app.js) or
                   label=<extra URL params> ("a=1&b=2"); an empty value = the page as it is. Each variant is shot on
                   a fresh page to <out>_<label>.png (+ its views), and --out becomes a labelled SHEET of all of them.
                   Example: --vary base= --vary 'k2={"lights":{"k":2}}' --vary 'dim={"sun":{"intensity":0.6}}'
                   An env patch reaches the renderer's env, NOT palettes your main.js built at load from env values
                   (mixRamps / litRamp from the key colour): build those from withUrlEnv(ENV) and the sweep shows the
                   real colours; otherwise colour sweeps under-report and you must edit the code to judge them.
  --cols <n>       sheet columns with --vary (default: up to 3)
  --t <sec>        set scene time with <hook>.time(t) before capturing (films, stills)
  --step <n>       advance n fixed ticks with <hook>.step(n) before capturing (games: the state after n ticks of play;
                   --t on a scene without time() replays ticks with NO input)
  --input <file>   scripted input timeline (JSON, as record.mjs --input) applied before --step: a menu state, a hover,
                   the actor mid-jump
  --at <l=n>       several moments of ONE run (repeatable): label=ticks after load (with --input: the same timeline).
                   Each goes to <out>_<label>.png and --out becomes a labelled sheet. One page, stepped forward in
                   order: much faster than one shot per state. --at idle=10 --at hover=40 --at press=52 --at open=90
                   THE FIGURE CHECK PER STATE: when the scene reports actor boxes (boxes()), every moment's lit frame
                   is read for each of them (the --box names, else up to 6): does the figure, of ANY body plan, stand
                   off what is behind it part by part (the box cut in three along its longer side; refkit.mjs
                   figure)? One line per figure and state, then the states each figure fails in. A look, not a
                   gate: the exit code does not change. --json writes the rows beside --out (not the page's stats()).
                   In an --at run only the first --view is captured, and --wait, --page and the --bake report do
                   not apply.
  --cam <x,y>      camera position via <hook>.set({ cam })
  --scale <n>      integer nearest-neighbour upscale of the internal frame (default 1)
  --seed <n>       seed URL param
  --hud            keep the HUD / UI drawn by drawUi (default: nohud=1 is added to the URL)
  --live           do not add paused=1 (let the page run in real time until the capture)
  --page           also write the presented page screenshot (<out>_page.png, viewport size)
  --viewport <WxH> browser viewport (default 960x540)
  --json           also write the page's stats() and the capture facts as JSON beside --out (a.png -> a.json)
  --params <q>     the app's URL params, e.g. "demo=1&level=2" (--extra is the same option; node-run uses --params)
  --env <json>     a LightEnv patch for this shot, sent as env=<json> (one unlabelled --vary)
  --box <name>     also crop the first view to the actor box <name> from the scene's boxes() (__px.boxes(); margin
                   --box-margin px, default 12 at a frame whose shorter side is 360, scaled with the frame) and write <out>_box-<name>.png, enlarged to >= 192 px tall (repeatable).
                   With --at: one crop per moment, <out>_<label>_box-<name>.png (the box as it is at that tick)
  --bake           add baketime=1 and print the scene's enter time and per-stage bake ms (__px.bake())
  --wait <ms>      wait after ready before the capture (default 0)
  --hook <name>    page contract global (default ${DEFAULT_HOOK})
  --gpu <mode>     auto|hardware|swiftshader|... (see harness.mjs --help)
  --timeout <ms>   load / ready timeout (default 30000)

URL params added: paused=1 (unless --live), nohud=1 (unless --hud), mute=1, t=<sec>, cam=x,y, seed=<n>.
Exit codes: 0 ok · 1 failure (no contract, capture failed) · 2 bad arguments · 3 the page threw uncaught exceptions.
`;

/**
 * The crop rect of an actor box in a captured image: the box (view px) grown by `margin`, times `scale`, clamped to
 * the image. null when it lies outside.
 * @param {{ vx: number, vy: number, w: number, h: number }} b @param {number} margin @param {number} scale
 * @param {number} W @param {number} H the image's size @returns {[number, number, number, number] | null} x, y, w, h
 */
export function boxRect(b, margin, scale, W, H) {
  const x0 = Math.max(0, Math.floor((b.vx - margin) * scale)), y0 = Math.max(0, Math.floor((b.vy - margin) * scale));
  const x1 = Math.min(W, Math.ceil((b.vx + b.w + margin) * scale)), y1 = Math.min(H, Math.ceil((b.vy + b.h + margin) * scale));
  return x1 <= x0 || y1 <= y0 ? null : [x0, y0, x1 - x0, y1 - y0];
}

/**
 * Write the --box crops of one captured image: <out>_box-<name>.png per box name, enlarged to 192 px tall or more.
 * Used by a single shot and by every --at moment (the crop then carries the moment's label: <out>_<label>_box-<name>.png).
 * @param {any[]} boxes the page's boxes() at this moment @param {string[]} names @param {string} imageFile the capture to cut
 * @param {string} out the file the crops are named after @param {{ margin?: number, scale: number, tag?: string }} o
 *   margin: view px round the box (default: 12 at a shorter side of 360, scaled with the frame, at least 4)
 * @returns {{ files: string[], missing: number }} missing: names without a box or outside the view
 */
export function writeBoxCrops(boxes, names, imageFile, out, o) {
  const img = decodePNG(fs.readFileSync(imageFile));
  /** @type {string[]} */ const files = [];
  let missing = 0;
  const margin = Number.isFinite(o.margin) ? /** @type {number} */ (o.margin) : Math.max(4, Math.round(12 * unitOfSize(img.width / o.scale, img.height / o.scale)));
  for (const name of names) {
    const b = (boxes || []).find((/** @type {any} */ x) => x.name === name);
    if (!b) { console.error(`shot: --box ${name}: no such box${o.tag ? ` at ${o.tag}` : ''} (scene boxes(): ${(boxes || []).map((/** @type {any} */ x) => x.name).join(', ') || 'none — add a boxes(app) member to the scene'})`); missing++; continue; }
    const r = boxRect(b, margin, o.scale, img.width, img.height);
    if (!r) { console.error(`shot: --box ${name} is outside the view${o.tag ? ` at ${o.tag}` : ''} (view px ${b.vx},${b.vy})`); missing++; continue; }
    let c = crop(img, r[0], r[1], r[2], r[3]);
    const k = Math.max(1, Math.ceil(192 / c.height));
    if (k > 1) c = resizeNearest(c, c.width * k, c.height * k);
    const file = sibling(out, `_box-${name.replace(/[^\w.-]/g, '_')}`, 'png');
    saveImage(file, c);
    files.push(file);
    console.log(`shot: box ${name}${o.tag ? ` ${o.tag}` : ''} -> ${file} (${c.width}x${c.height}, x${k * o.scale} of view px ${b.vx},${b.vy} ${Math.round(b.w)}x${Math.round(b.h)})`);
  }
  return { files, missing };
}

/**
 * The lit-frame figure check of one moment: every actor box (the named ones, else up to 6, tallest first) read with
 * figureRead on the captured frame. A box outside the frame is `off` (not judged).
 * @param {{ width: number, height: number, data: Uint8Array }} img the captured lit frame @param {any[]} boxes the page's boxes() (view px)
 * @param {string[]} names the --box names ([] = all) @param {number} scale the capture's upscale @param {string} state the moment's label
 * @returns {{ name: string, ok: boolean, off?: boolean, worst?: string, parts?: any[], text: string }[]}
 */
export function figuresAt(img, boxes, names, scale, state) {
  const all = (boxes || []).filter((/** @type {any} */ b) => b && b.name && b.w > 0 && b.h > 0);
  const pick = names && names.length ? all.filter((/** @type {any} */ b) => names.includes(b.name)) : [...all].sort((/** @type {any} */ a, /** @type {any} */ b) => b.h * b.w - a.h * a.w).slice(0, 6);
  return pick.map((/** @type {any} */ b) => {
    const x = (b.vx ?? b.x) * scale, y = (b.vy ?? b.y) * scale, w = b.w * scale, h = b.h * scale;
    if (x + w <= 0 || y + h <= 0 || x >= img.width || y >= img.height) return { name: String(b.name), ok: true, off: true, text: 'off screen' };
    const r = figureRead(img, [x, y, w, h], { state });
    return { name: String(b.name), ok: r.ok, worst: r.worst, parts: r.parts, text: r.text.startsWith(`${state}: `) ? r.text.slice(state.length + 2) : r.text };
  });
}

/**
 * The closing lines of the per-state figure check: per figure, in how many of its states it reads and which fail.
 * @param {{ name: string, label: string, ok: boolean, off?: boolean, worst?: string }[]} rows @returns {string[]}
 */
export function figureSummary(rows) {
  /** @type {string[]} */ const out = [];
  for (const name of [...new Set(rows.map((r) => r.name))]) {
    const mine = rows.filter((r) => r.name === name && !r.off), bad = mine.filter((r) => !r.ok);
    if (!mine.length) { out.push(`figure ${name}: off screen at every moment (not judged)`); continue; }
    out.push(bad.length ? `figure ${name}: DOES NOT READ in ${bad.length} of ${mine.length} state(s): ${bad.map((r) => `${r.label} (${r.worst})`).join(', ')} — a figure is judged in every state it shows (characters.md)`
      : `figure ${name}: reads in all ${mine.length} state(s)`);
  }
  return out;
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['hud', 'live', 'page', 'json', 'bake'], multi: ['vary', 'box', 'at'],
    known: ['out', 'view', 't', 'step', 'cam', 'scale', 'seed', 'viewport', 'extra', 'params', 'env', 'wait', 'hook', 'gpu', 'timeout', 'cols', 'input', 'box-margin'] });
  if (opt.help) { console.log(HELP); return 0; }
  const url = pos[0];
  if (!url) throw new UsageError('missing <url>');
  if (!opt.out) throw new UsageError('missing --out <png>');
  const hook = opt.hook || DEFAULT_HOOK;
  const views = String(opt.view || 'final').split(',').map((s) => s.trim()).filter(Boolean);
  const scale = Math.max(1, Math.round(num(opt.scale, 'scale', 1)));
  const t = opt.t !== undefined ? num(opt.t, 't') : undefined;
  const steps = opt.step !== undefined ? Math.max(0, Math.round(num(opt.step, 'step'))) : undefined;
  const cam = opt.cam ? parseXY(opt.cam) : undefined;
  const timeline = opt.input ? loadTimeline(String(opt.input)) : null;
  const [vw, vh] = opt.viewport ? parseSize(opt.viewport, 'viewport') : [960, 540];
  const baseParams = {
    paused: !opt.live, nohud: !opt.hud, mute: 1, t, cam: cam ? `${cam.x},${cam.y}` : undefined,
    seed: opt.seed, baketime: opt.bake ? 1 : undefined, ...pageParams(opt),
  };
  const boxMargin = opt['box-margin'] !== undefined ? num(opt['box-margin'], 'box-margin') : undefined;
  const t0 = Date.now();
  /** --at label=ticks, in tick order */
  const ats = opt.at.map((/** @type {string} */ a) => {
    const eq = a.indexOf('=');
    const label = a.slice(0, eq), n = Number(a.slice(eq + 1));
    if (eq <= 0 || !/^[\w.-]+$/.test(label) || !(n >= 0)) throw new UsageError(`--at expects label=ticks (label: letters, digits, . _ -), got "${a}"`);
    return { label, n: Math.round(n) };
  }).sort((/** @type {any} */ a, /** @type {any} */ b) => a.n - b.n);
  if (ats.length && (opt.vary.length || steps !== undefined || t !== undefined)) throw new UsageError('--at is its own run: leave out --vary, --step and --t');
  if (ats.length) {
    const page = await openPx(withParams(url, baseParams), { hook, width: vw, height: vh, gpu: opt.gpu, timeout: num(opt.timeout, 'timeout', 30000) });
    /** @type {{ path: string, label: string }[]} */ const items = [];
    /** the figure check of every moment: one row per actor box and state */
    /** @type {{ name: string, label: string, tick: number, ok: boolean, off?: boolean, worst?: string, parts?: any[], text: string }[]} */ const figures = [];
    let code = 0;
    try {
      const h = H(hook);
      if (cam) await page.eval(`${h}.set && ${h}.set({ cam: ${JSON.stringify(cam)} })`);
      if (timeline) await page.eval(`${h}.input.timeline(${JSON.stringify(timeline)})`);
      let at = 0;
      for (const a of ats) {
        if (a.n > at) { await page.eval(`${h}.step(${a.n - at})`); at = a.n; }
        const file = sibling(opt.out, `_${a.label}`, 'png');
        ensureDirFor(file);
        const buf = await page.capture(views[0], file, scale);
        const img = decodePNG(buf);
        console.log(`shot: ${a.label} (tick ${a.n}) -> ${file} (${img.width}x${img.height})`);
        items.push({ path: file, label: `${a.label} @${a.n}` });
        // --box: the actor's crop of THIS moment, <out>_<label>_box-<name>.png (the box moves with the actor)
        if (opt.box.length) {
          const boxes = await page.eval(`${h}.boxes ? ${h}.boxes() : []`);
          if (writeBoxCrops(boxes, opt.box, file, file, { margin: boxMargin, scale, tag: `(${a.label})` }).missing) code = Math.max(code, 1);
        }
        // the figure check of THIS state, on the lit frame: any body plan, part by part (lib/region.mjs figureRead)
        if (views[0] === 'final') {
          const actors = (await page.eval(`(() => { try { return ${h}.boxes ? ${h}.boxes() : [] } catch (e) { return [] } })()`)) || [];
          for (const r of figuresAt(img, actors, opt.box, scale, a.label)) {
            figures.push({ ...r, label: a.label, tick: a.n });
            console.log(`shot: figure ${r.name} [${a.label}] ${r.off ? 'off screen (not judged)' : `${r.ok ? 'reads' : 'DOES NOT READ'} — ${r.text}`}`);
          }
        }
      }
      if (pageProblems(page, 'shot')) code = 3;
    } finally { await page.close(); }
    const first = decodePNG(fs.readFileSync(items[0].path));
    const cols = opt.cols ? Math.max(1, Math.round(num(opt.cols, 'cols'))) : Math.min(3, items.length);
    ensureDirFor(opt.out);
    saveImage(opt.out, makeSheet(items.map((it) => ({ ...it, dims: false })), { cols, cell: [first.width, first.height], labels: true }), { text: SHEET_MARK });
    for (const line of figureSummary(figures)) console.log(`shot: ${line}`);
    if (opt.json) {
      const jf = sibling(opt.out, '', 'json');
      fs.writeFileSync(jf, JSON.stringify({ url, at: ats, views, scale, cam, files: items.map((it) => it.path), figures }, null, 2));
      console.log(`shot: figure rows -> ${jf}`);
    }
    console.log(`shot: ${code ? 'DONE WITH PAGE ERRORS' : 'OK'} ${items.length} moment(s), sheet -> ${opt.out} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return code;
  }
  if (opt.vary.length) {
    /** @type {{ label: string, params: Record<string, string> }[]} */
    const variants = opt.vary.map((/** @type {string} */ v) => {
      const eq = v.indexOf('=');
      if (eq <= 0) throw new UsageError(`--vary expects label=<json or params>, got "${v}"`);
      const label = v.slice(0, eq), val = v.slice(eq + 1).trim();
      if (!/^[\w.-]+$/.test(label)) throw new UsageError(`--vary label "${label}" must be letters, digits, . _ -`);
      if (val.startsWith('{')) { try { JSON.parse(val); } catch (e) { throw new UsageError(`--vary ${label}: bad JSON (${/** @type {any} */ (e).message})`); } return { label, params: { env: val } }; }
      return { label, params: parseExtra(val) };
    });
    let code = 0;
    /** @type {{ path: string, label: string }[]} */ const items = [];
    for (const v of variants) {
      const file = sibling(opt.out, `_${v.label}`, 'png');
      const c = await shootOne(withParams(url, { ...baseParams, ...v.params }), file, v.label);
      code = Math.max(code, c.code);
      items.push({ path: c.first, label: v.label });
    }
    const first = decodePNG(fs.readFileSync(items[0].path));
    const cols = opt.cols ? Math.max(1, Math.round(num(opt.cols, 'cols'))) : Math.min(3, items.length);
    ensureDirFor(opt.out);
    saveImage(opt.out, makeSheet(items.map((it) => ({ ...it, dims: false })), { cols, cell: [first.width, first.height], labels: true }), { text: SHEET_MARK });
    console.log(`shot: ${code ? 'DONE WITH PAGE ERRORS' : 'OK'} sheet of ${items.length} variant(s) -> ${opt.out} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return code;
  }
  const r = await shootOne(withParams(url, baseParams), opt.out, '');
  console.log(`shot: ${r.code ? 'DONE WITH PAGE ERRORS' : 'OK'} ${r.files} file(s) in ${((Date.now() - t0) / 1000).toFixed(1)}s  [${r.hw ? 'hardware' : 'software'} WebGL2]`);
  return r.code;

  /**
   * Open one page, apply cam / t / step, capture every view.
   * @param {string} full @param {string} out @param {string} tag
   */
  async function shootOne(full, out, tag) {
  const page = await openPx(full, { hook, width: vw, height: vh, gpu: opt.gpu, timeout: num(opt.timeout, 'timeout', 30000) });
  let code = 0, firstFile = out;
  try {
    const h = H(hook);
    if (cam) await page.eval(`${h}.set && ${h}.set({ cam: ${JSON.stringify(cam)} })`);
    if (t !== undefined) await page.eval(`${h}.time ? ${h}.time(${t}) : (() => { throw new Error('${hook}.time() is missing') })()`);
    if (timeline) await page.eval(`${h}.input && ${h}.input.timeline ? ${h}.input.timeline(${JSON.stringify(timeline)}) : (() => { throw new Error('${hook}.input.timeline() is missing') })()`);
    if (steps) await page.eval(`${h}.step ? ${h}.step(${steps}) : (() => { throw new Error('${hook}.step() is missing') })()`);
    if (opt.wait) await page.wait(num(opt.wait, 'wait'));
    /** @type {any[]} */ const files = [];
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      // one view → --out exactly; several → 'final' at --out and every other view at <out>_<view>.png
      const file = views.length === 1 || v === 'final' ? out : sibling(out, `_${v}`, 'png');
      if (i === 0) firstFile = file;
      ensureDirFor(file);
      const buf = await page.capture(v, file, scale);
      const img = decodePNG(buf);
      files.push({ view: v, file, width: img.width, height: img.height, bytes: buf.length });
      console.log(`shot: ${tag ? tag + ' ' : ''}${v} -> ${file} (${img.width}x${img.height}, ${fmtBytes(buf.length)})`);
    }
    if (opt.bake) {
      const b = await page.eval(`${h}.bake ? ${h}.bake() : null`);
      if (!b) console.log('shot: bake: no scene entry timed (is this page built with createApp?)');
      else {
        console.log(`shot: bake: scene "${b.scene}" enter ${b.enterMs} ms${b.stages.length ? `, bake ${b.totalMs} ms (${b.msPerScreen} ms per screen)` : ' (per-stage times need app.setLayers(baked) with the whole bakeScene result)'}`);
        for (const st of b.stages) console.log(`  ${st.name.padEnd(18)} ${String(st.ms).padStart(8)} ms`);
        for (const w of b.warnings) console.log(`  warning: ${w}`);
      }
    }
    if (opt.box.length) {
      const boxes = await page.eval(`${h}.boxes ? ${h}.boxes() : []`);
      if (writeBoxCrops(boxes, opt.box, firstFile, out, { margin: boxMargin, scale }).missing) code = Math.max(code, 1);
    }
    if (opt.page) {
      const file = sibling(out, '_page', 'png');
      await page.shot(file);
      files.push({ view: 'page', file, width: vw, height: vh });
      console.log(`shot: page -> ${file} (${vw}x${vh})`);
    }
    if (opt.json) {
      const stats = await page.eval(`(() => { try { return ${h}.stats ? ${h}.stats() : null } catch (e) { return { error: String(e) } } })()`);
      const jf = sibling(out, '', 'json');
      fs.writeFileSync(jf, JSON.stringify({ url: full, views, scale, t, step: steps, cam, files, stats, gpu: page.gpu, errors: page.errors }, null, 2));
      console.log(`shot: stats -> ${jf}`);
    }
    if (pageProblems(page, 'shot')) code = 3;
    return { code, files: files.length, first: firstFile, hw: !!page.gpu?.hardware };
  } finally {
    await page.close();
  }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('shot', main);
