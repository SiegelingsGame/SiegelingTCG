// @ts-check
// Find ffmpeg / ffprobe even when they are not on PATH. A shell started without a login profile often misses the
// package-manager folders (Homebrew on Apple silicon installs to /opt/homebrew/bin), so every script that encodes
// video or reads non-PNG images asks here instead of spawning the bare name.
//
//   const ff = findTool('ffmpeg');       // { path: '/opt/homebrew/bin/ffmpeg' | null, looked: [...] }
//   if (ff.path) spawnSync(ff.path, args);
//
// Order: $PX_FFMPEG / $PX_FFPROBE (a full path), PATH, then the usual install folders. PX_NO_FFMPEG=1 hides both
// (forces the PNG-sequence path). Results are cached per process.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/** Folders tried after PATH, in order (Homebrew on Apple silicon, Homebrew on Intel / manual installs, MacPorts,
 *  Linux packages, snaps). */
export const TOOL_DIRS = Object.freeze(['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin', '/usr/bin', '/snap/bin']);

/** @type {Map<string, { path: string | null, looked: string[] }>} */
const cache = new Map();

/**
 * Does running `bin -version` succeed?
 * @param {string} bin
 */
function runs(bin) {
  const r = spawnSync(bin, ['-hide_banner', '-version'], { stdio: 'ignore' });
  return r.status === 0;
}

/**
 * Locate ffmpeg or ffprobe.
 * @param {'ffmpeg' | 'ffprobe'} name
 * @param {{ env?: NodeJS.ProcessEnv, dirs?: readonly string[], fresh?: boolean, skipPath?: boolean }} [o]  env / dirs / skipPath:
 *   overrides for a caller that needs a controlled lookup
 * @returns {{ path: string | null, looked: string[] }}
 */
export function findTool(name, o = {}) {
  const env = o.env ?? process.env;
  const key = `${name}|${o.skipPath ? 'nopath' : ''}|${o.dirs ? o.dirs.join(':') : ''}|${env.PX_NO_FFMPEG ? 1 : 0}|${env.PX_FFMPEG || ''}|${env.PX_FFPROBE || ''}`;
  if (!o.fresh && cache.has(key)) return /** @type {any} */ (cache.get(key));
  /** @type {string[]} */ const looked = [];
  const done = (/** @type {string | null} */ p) => { const r = { path: p, looked }; cache.set(key, r); return r; };
  if (env.PX_NO_FFMPEG) { looked.push('PX_NO_FFMPEG is set'); return done(null); }
  const override = name === 'ffmpeg' ? env.PX_FFMPEG : env.PX_FFPROBE || (env.PX_FFMPEG ? path.join(path.dirname(env.PX_FFMPEG), 'ffprobe') : '');
  if (override) {
    looked.push(override);
    if (fs.existsSync(override) && runs(override)) return done(override);
  }
  if (!o.skipPath) {
    looked.push('PATH');
    if (runs(name)) return done(name);
  }
  for (const d of o.dirs ?? TOOL_DIRS) {
    const p = path.join(d, name);
    looked.push(p);
    if (fs.existsSync(p) && runs(p)) return done(p);
  }
  return done(null);
}

/** ffmpeg to spawn (a full path when it is off PATH), or null. */
export function ffmpegBin() { return findTool('ffmpeg').path; }

/** ffprobe to spawn, or null. */
export function ffprobeBin() { return findTool('ffprobe').path; }

/**
 * One line for a missing tool: where it looked and how to fix it.
 * @param {'ffmpeg' | 'ffprobe'} name
 */
export function missingNote(name) {
  const r = findTool(name);
  if (r.path) return '';
  return `${name} not found (looked in: ${r.looked.join(', ')}). Install it, or point at it: PX_${name.toUpperCase()}=/full/path/to/${name}`;
}
