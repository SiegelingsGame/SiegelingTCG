#!/usr/bin/env node
// @ts-check
// new-project — start a pixelcore project: copy the engine and the starter template into a folder and set the
// internal resolution. See --help.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs, runMain, UsageError } from './lib/cli.mjs';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.dirname(SCRIPTS_DIR);

/** Aspect presets -> internal size. */
export const PRESETS = {
  '16:9': [640, 360], '16:9-small': [480, 270], '16:9-tiny': [320, 180], '4:3': [480, 360], '1:1': [360, 360],
  '9:16': [360, 640], '21:9': [840, 360],
};

/**
 * A port for this project, stable per folder (8100–8899), so two projects never fight over one server port.
 * @param {string} dir
 */
export function projectPort(dir) {
  let h = 2166136261;
  for (const ch of path.resolve(dir)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return 8100 + (h % 800);
}

/**
 * Is a TCP port free on this machine right now (nothing listening on it, IPv4 or IPv6)?
 * @param {number} port @returns {Promise<boolean>}
 */
export function portFree(port) {
  const tryHost = (/** @type {string | undefined} */ host) => new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', (/** @type {any} */ e) => resolve(e && e.code === 'EADDRNOTAVAIL' ? true : false));
    srv.listen({ port, host, exclusive: true }, () => srv.close(() => resolve(true)));
  });
  return tryHost(undefined).then((a) => (a ? tryHost('127.0.0.1') : false));
}

/**
 * The project's port: its stable hash port when that is free, else the next free one (wrapping inside 8100–8899).
 * @param {string} dir @param {(port: number) => Promise<boolean>} [isFree]
 * @returns {Promise<{ port: number, stable: number, moved: boolean }>}
 */
export async function freeProjectPort(dir, isFree = portFree) {
  const stable = projectPort(dir);
  for (let i = 0; i < 800; i++) {
    const p = 8100 + ((stable - 8100 + i) % 800);
    if (await isFree(p)) return { port: p, stable, moved: p !== stable };
  }
  throw new Error('no free port in 8100-8899');
}

/** Files of the starter that are the USER's once written: --force never overwrites them. */
export const KEEP_IF_PRESENT = new Set(['DECISIONS.md']);

/** Marker that tells new-project which starter lines carry the internal size. */
export const SIZE_MARKER = 'px:size';

const HELP = `new-project — copy the pixelcore engine + starter into a new folder

  node scripts/new-project.mjs <dir> [--size 640x360] [--force]

  <dir>            target folder (created; must be empty unless --force)
  --size <s>       internal resolution: WxH (any size) or a preset:
${Object.entries(PRESETS).map(([k, v]) => `                     ${k.padEnd(11)} ${v[0]}x${v[1]}`).join('\n')}
                   (default 640x360)
  --force          write into a non-empty folder (existing files with the same names are overwritten)
  --no-engine      do not copy the engine (e.g. you keep one engine copy elsewhere)
  --assets <dir>   take engine/ and starter/ from this folder instead of the skill's assets/ (for custom templates)

Copies <skill>/assets/engine -> <dir>/engine and <skill>/assets/starter/* -> <dir>/ (index.html, main.js and
DECISIONS.md, the one-page decisions template; an existing DECISIONS.md is never overwritten). The size is written
into every starter line that carries the marker "${SIZE_MARKER}" (width: N / height: N / NxN on that line). A missing
starter is skipped with a warning (the engine is still copied). Prints the next steps with a port that is FREE now:
the folder's stable port (a hash of its path, 8100-8899), or the next free one when something already listens there.
Exit codes: 0 ok · 1 copy failed / nothing to copy · 2 bad arguments.
`;

/**
 * Parse --size: WxH or a preset name.
 * @param {string | undefined} s
 * @returns {[number, number]}
 */
export function parseProjectSize(s) {
  if (!s) return [640, 360];
  if (s in PRESETS) return /** @type {[number, number]} */ (PRESETS[/** @type {keyof typeof PRESETS} */ (s)]);
  const m = /^(\d+)\s*[xX]\s*(\d+)$/.exec(s.trim());
  if (!m) throw new UsageError(`--size expects WxH or one of ${Object.keys(PRESETS).join(', ')} (got "${s}")`);
  const w = Number(m[1]), h = Number(m[2]);
  if (w < 16 || h < 16 || w > 4096 || h > 4096) throw new UsageError('--size must be between 16 and 4096 px per side');
  return [w, h];
}

/**
 * Copy a tree (files only, skipping dot-files). Returns the number of files copied.
 * @param {string} src @param {string} dst @param {string[]} copied relative paths (pushed)
 * @param {string} relBase
 */
function copyTree(src, dst, copied, relBase) {
  let n = 0;
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const s = path.join(src, ent.name), d = path.join(dst, ent.name);
    if (!relBase && KEEP_IF_PRESENT.has(ent.name) && fs.existsSync(d)) continue;
    if (ent.isDirectory()) n += copyTree(s, d, copied, path.posix.join(relBase, ent.name));
    else if (ent.isFile()) { fs.copyFileSync(s, d); copied.push(path.posix.join(relBase, ent.name)); n++; }
  }
  return n;
}

/**
 * Rewrite the size on marked lines of a text file. Returns the number of lines changed.
 * @param {string} file @param {number} w @param {number} h
 */
export function applySize(file, w, h) {
  const src = fs.readFileSync(file, 'utf8');
  let changed = 0;
  const out = src.split('\n').map((line) => {
    if (!line.includes(SIZE_MARKER)) return line;
    const next = line
      .replace(/(\bwidth\s*[:=]\s*)\d+/g, `$1${w}`)
      .replace(/(\bheight\s*[:=]\s*)\d+/g, `$1${h}`)
      .replace(/\b\d{2,4}x\d{2,4}\b/g, `${w}x${h}`);
    if (next !== line) changed++;
    return next;
  }).join('\n');
  if (changed) fs.writeFileSync(file, out);
  return changed;
}

/**
 * Create a project. Returns a report object; throws on fatal problems.
 * @param {{ dir: string, size?: [number, number], force?: boolean, engine?: boolean, assets?: string, log?: (s: string) => void }} o
 */
export function newProject(o) {
  const log = o.log ?? console.log;
  const assets = path.resolve(o.assets ?? path.join(SKILL_DIR, 'assets'));
  const [w, h] = o.size ?? [640, 360];
  const dir = path.resolve(o.dir);
  if (fs.existsSync(dir)) {
    if (!fs.statSync(dir).isDirectory()) throw new UsageError(`${o.dir} exists and is not a folder`);
    const items = fs.readdirSync(dir).filter((n) => !n.startsWith('.'));
    if (items.length && !o.force) throw new UsageError(`${o.dir} is not empty (${items.length} item(s)); use --force to write into it`);
  }
  const report = { dir, size: [w, h], engineFiles: 0, starterFiles: 0, sizeLines: 0, warnings: /** @type {string[]} */ ([]), copied: /** @type {string[]} */ ([]) };
  const engineSrc = path.join(assets, 'engine'), starterSrc = path.join(assets, 'starter');
  if (o.engine !== false) {
    if (fs.existsSync(engineSrc)) report.engineFiles = copyTree(engineSrc, path.join(dir, 'engine'), report.copied, 'engine');
    else report.warnings.push(`no engine at ${path.relative(process.cwd(), engineSrc) || engineSrc} - skipped`);
  }
  if (fs.existsSync(starterSrc)) {
    report.starterFiles = copyTree(starterSrc, dir, report.copied, '');
    let marked = false;
    for (const rel of report.copied) {
      if (rel.startsWith('engine/')) continue;
      if (!/\.(m?js|html|json|css)$/.test(rel)) continue;
      report.sizeLines += applySize(path.join(dir, rel), w, h);
      if (!marked && fs.readFileSync(path.join(dir, rel), 'utf8').includes(SIZE_MARKER)) marked = true;
    }
    if (!marked) report.warnings.push(`the starter has no "${SIZE_MARKER}" line: set the internal size (${w}x${h}) in your createApp/createRenderer call yourself`);
  } else {
    report.warnings.push('no starter template found - skipped (only the engine was copied); write index.html + main.js yourself');
  }
  if (!report.engineFiles && !report.starterFiles) throw new Error(`nothing was copied: ${assets} has no engine/ or starter/`);
  for (const wmsg of report.warnings) log(`new-project: WARNING ${wmsg}`);
  return report;
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['force', 'engine'], known: ['size', 'assets'] });
  if (opt.help) { console.log(HELP); return 0; }
  if (!pos[0]) throw new UsageError('missing <dir>');
  const size = parseProjectSize(opt.size);
  const r = newProject({ dir: pos[0], size, force: !!opt.force, engine: opt.engine !== false, assets: opt.assets });
  const rel0 = path.relative(process.cwd(), r.dir) || '.', rel = rel0.startsWith('..') ? r.dir : rel0;
  // absolute script paths: the commands work from the project folder however far it is from the skill
  const q = (/** @type {string} */ p) => (/[^\w@%+=:,./-]/.test(p) ? `'${p.replace(/'/g, `'\\''`)}'` : p);
  const sc = (/** @type {string} */ n) => q(path.join(SCRIPTS_DIR, n));
  if (size[0] % 2 || size[1] % 2) console.log('new-project: note: odd sizes need padding for H.264 video (record.mjs pads automatically)');
  console.log(`new-project: OK ${rel} — engine ${r.engineFiles} file(s), starter ${r.starterFiles} file(s), internal ${size[0]}x${size[1]}${r.sizeLines ? ` (${r.sizeLines} size line(s) set)` : ''}`);
  const { port, stable, moved } = await freeProjectPort(r.dir);
  const why = moved ? `its stable port ${stable} is in use, so the next free one` : 'free now';
  console.log(`
next steps (this project's port is ${port}, ${why}: every script reads PX_PORT, so set it once per shell)
  1. DECISIONS.md before any code (a one-page template; your own brief file stays untouched)
  2. the plan: the input as planes, shapes, forms, materials, light and motion, then its first lit frame (translate.md)
  the starter's fore layer sits nearer than env.frame z .18 (one flat ink); framing that shows lit form: z .2–.26, or
     an unlit material in two or three ink tones (surfaces.md, materials)
  occ: only the ground and real solids block light (255); back walls, fronts seen face-on, furniture, figures take occ 0;
     a mass that keeps its own light and casts: OCC_CAST (main.js OCCLUSION comment; --view occluder: white = blocks light)
  a game: ladders, one-ways, rides, swimming and a route autopilot are in the controller (framework.md: level, ride and autopilot)
  cd ${q(r.dir)}
  export PX_PORT=${port}
  node ${sc('round.mjs')} --clock                     # the budget clock (.t0 here or up to 2 folders up); none yet: --start --budget <min>
  node ${sc('serve.mjs')} --port ${port} --detach     # serve the folder in the background (safe to run twice)
  open http://localhost:${port}/                      # or let the scripts drive it headless:
  node ${sc('refkit.mjs')} plan --template --size ${r.size ? r.size.join('x') : 'WxH'} > brief.json   # words only: fill it in; a picture: plan <img> --out plan.json --sheet shots/plan.png
  node ${sc('refkit.mjs')} plan --brief brief.json --out plan.json --sheet shots/plan.png   # then plan-check plan.json
  node ${sc('shot.mjs')} index.html --out shots/first.png --view final,albedo,normal,light --scale 2
  node ${sc('round.mjs')}                               # a look round: the frame beside its target (--anchor <your picture>: optional), clock, NEXT
  node ${sc('round.mjs')} --note "1 …" "2 …" "3 …"   # the round's 3 biggest differences into shots/LOG.md
  node ${sc('round.mjs')} --complete                 # once a complete version exists (NEXT then names the next lever)
  node ${sc('rigid.mjs')} index.html               # background light must not re-form with the camera (scrolling scenes)
  node ${sc('record.mjs')} index.html --out clips/loop.mp4 --seconds 4 --check   # loop seam while working; the final capture once, when NEXT says CAPTURE NOW`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('new-project', main);
