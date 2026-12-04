// @ts-check
// coverage — WHERE a picture moves. Two pieces, both pure (typed arrays in, numbers out):
//   registeredDiff   the px that changed between two frames AFTER taking out the camera: every small tile of the later
//                    frame is compared with the earlier one at each shift a plane can have for that camera move
//                    (every whole px from parallax 0 to 1.5 of the move) and keeps the shift that explains it best; a
//                    px its tile's shift does not explain may still belong to a neighbouring tile's plane or one of
//                    the frame's main planes. What is left moved in its own plane. Px the move brought into view that
//                    nothing explains are UNKNOWN (reported apart). With a still camera it is the plain difference.
//   pairLimit / seamDelta   when a camera move is too large to take out (a cut, a loop's wrap), and what to do then
//   tileCoverage     the share of screen tiles (16 x 9 by default), of every depth band and of the nine screen
//                    regions with any change, and the regions with none, by name ("upper third (sky): static").
// round.mjs (the `motion cover` row) and record.mjs (--motion, --game) use them.

/**
 * Starting limits (round.mjs coverageIssue): under `tiles` % of the screen tiles moving the picture is mostly static;
 * a depth band that holds at least `bandMin` % of the tiles with under `band` % of them moving is a static plane; a
 * screen region with under `region` % of its tiles moving is named as static. A tile counts as moving when at least
 * `minShare` of its px (and 2 px) changed at any time in the sample.
 */
export const COVER = Object.freeze({ cols: 16, rows: 9, tiles: 45, band: 20, bandMin: 5, region: 10, minShare: 0.004 });

const REGION_ROWS = ['upper', 'middle', 'lower'], REGION_COLS = ['left', 'centre', 'right'];

/**
 * The name of one of the nine screen regions (3 x 3): "upper-left" … "centre" … "lower-right".
 * @param {number} rx 0..2 (left to right) @param {number} ry 0..2 (top to bottom)
 */
export function regionName(rx, ry) {
  if (rx === 1 && ry === 1) return 'centre';
  return `${REGION_ROWS[ry]}-${REGION_COLS[rx]}`;
}

/**
 * The region a point lies in. @param {number} x @param {number} y @param {number} W @param {number} H
 */
export function regionAt(x, y, W, H) {
  return regionName(Math.max(0, Math.min(2, Math.floor((3 * x) / W))), Math.max(0, Math.min(2, Math.floor((3 * y) / H))));
}

/** most shift pairs registeredDiff tries per tile (shiftCandidates' default `max`) */
export const MAX_SHIFTS = 1024;
/** a camera move over this share of the frame's width or height between two frames is not registered (see pairLimit) */
export const MOVE_LIMIT = 0.25;

/**
 * Can the camera move (dx, dy) between two frames of W x H be taken out? Past a quarter of the frame most px have no
 * partner in the other frame (and a jump that large is a cut or a loop's wrap, not a move): callers skip the pair and
 * say "not measured", or compare it without the camera (a seam).
 * @param {number} dx @param {number} dy @param {number} W @param {number} H
 */
export function pairLimit(dx, dy, W, H) {
  return Math.abs(dx) <= W * MOVE_LIMIT && Math.abs(dy) <= H * MOVE_LIMIT;
}

/**
 * The camera delta to register a loop's SEAM with (last frame -> first frame). A panning loop's camera wraps there:
 * the raw delta is about minus the whole span, which is no shift of any plane. Then the seam is one more step of the
 * pan: the delta of the step before it (`last`), or none when that is unknown.
 * @param {number} dx @param {number} dy the raw delta cam[0] - cam[last] @param {[number, number] | null} last the
 *   delta of the clip's last step @param {number} W @param {number} H
 * @returns {{ dx: number, dy: number, wrapped: boolean }}
 */
export function seamDelta(dx, dy, last, W, H) {
  if (pairLimit(dx, dy, W, H)) return { dx, dy, wrapped: false };
  const ok = !!last && pairLimit(last[0], last[1], W, H);
  return { dx: ok ? /** @type {[number, number]} */ (last)[0] : 0, dy: ok ? /** @type {[number, number]} */ (last)[1] : 0, wrapped: true };
}

/**
 * The screen shifts a plane can show for a camera move of (dx, dy) px: every whole px between none (parallax 0) and
 * 1.5 x the move (a near frame), per axis. EVERY whole px along the longer move is always kept (a plane's shift can
 * be any of them, so thinning them would make a static scene read as moving).
 * Only when the pairs pass `max` is the SHORTER axis thinned (0, its move and its end kept), and the pairs on the
 * line a plane with one parallax for both axes follows (and 1 px either side) are added.
 * @param {number} dx @param {number} dy @param {number} [max]
 * @returns {Int16Array} sx0, sy0, sx1, sy1, …
 */
export function shiftCandidates(dx, dy, max = MAX_SHIFTS) {
  const X = Math.round(dx), Y = Math.round(dy);
  const axis = (/** @type {number} */ d) => {
    const end = Math.sign(d) * Math.ceil(Math.abs(d) * 1.5), out = [];
    for (let s = 0; Math.abs(s) <= Math.abs(end); s += Math.sign(d) || 1) { out.push(s); if (!d) break; }
    return out;
  };
  let xs = axis(X), ys = axis(Y);
  /** @type {number[]} */ const extra = [];
  if (xs.length * ys.length > max) {
    const xMajor = xs.length >= ys.length, major = xMajor ? xs : ys, minor = xMajor ? ys : xs, dMaj = xMajor ? X : Y, dMin = xMajor ? Y : X;
    const keep = Math.max(3, Math.floor(max / major.length)), set = new Set([0, dMin, minor[minor.length - 1]]);
    for (let i = 0; i < keep; i++) set.add(minor[Math.round((i * (minor.length - 1)) / Math.max(1, keep - 1))]);
    const thin = minor.filter((v) => set.has(v)), lo = Math.min(0, minor[minor.length - 1]), hi = Math.max(0, minor[minor.length - 1]);
    for (const s of major) for (let k = -1; k <= 1; k++) {
      const m = Math.round((s * dMin) / dMaj) + k;
      if (m < lo || m > hi || set.has(m)) continue;
      if (xMajor) extra.push(s, m); else extra.push(m, s);
    }
    if (xMajor) ys = thin; else xs = thin;
  }
  const out = new Int16Array(xs.length * ys.length * 2 + extra.length);
  let k = 0;
  for (const sy of ys) for (const sx of xs) { out[k++] = sx; out[k++] = sy; }
  out.set(extra, k);
  return out;
}

/**
 * Px of frame `b` that differ from frame `a` once the camera move between them is taken out. Px (x, y) of `b` is
 * compared with px (x + sx, y + sy) of `a`; (sx, sy) is chosen per tile among shiftCandidates(dx, dy), and a px that
 * still differs is tried at the shifts of the eight tiles around it and of the four planes most tiles agree on.
 * With dx = dy = 0 this is the plain difference of the two frames. An object that moves exactly like a plane
 * (parallax 0 … 1.5 of the camera move) cannot be told from one.
 * UNKNOWN px. A px in the strip the move brought into view (within 1.5 x the move of the leading edge) may show
 * content that was outside frame `a`: when no shift with a partner INSIDE `a` explains it, it is counted as unknown
 * (o.out.unknown), apart from both "changed" and "unchanged" — never silently as unchanged. A tile's shift is chosen
 * among shifts that keep at least half of the tile inside `a`, a px without a partner costs as much as a px that
 * differs, and of two equal shifts the one with more partners wins: a shift that points out of the frame cannot
 * "explain" a tile whose content really changed. A move past pairLimit leaves most of the frame unknown:
 * callers skip such a pair (motionCoverage) or compare it without the camera (a wrapped seam: seamDelta).
 * @param {{ width: number, height: number, data: Uint8Array }} a the earlier frame
 * @param {{ width: number, height: number, data: Uint8Array }} b the later frame (same size)
 * @param {number} dx camera move in whole px, floor(camB.x) - floor(camA.x) @param {number} dy
 * @param {{ eps?: number, tile?: number, heat?: Uint32Array | null, maxCand?: number, out?: { unknown: number } | null }} [o]
 *   eps: per-channel difference that counts (default 0: any); tile: registration tile px (20); heat: per-px counter,
 *   +1 per changed px; out: receives `unknown`, the px that could not be judged
 * @returns {number} changed px
 */
export function registeredDiff(a, b, dx, dy, o = {}) {
  const W = b.width, H = b.height, A = a.data, B = b.data, eps = o.eps ?? 0, heat = o.heat ?? null;
  let total = 0, unknown = 0;
  if (o.out) o.out.unknown = 0;
  if (!Math.round(dx) && !Math.round(dy)) {
    for (let i = 0, p = 0, N = W * H; i < N; i++, p += 4) {
      if (Math.abs(A[p] - B[p]) > eps || Math.abs(A[p + 1] - B[p + 1]) > eps || Math.abs(A[p + 2] - B[p + 2]) > eps) { total++; if (heat) heat[i]++; }
    }
    return total;
  }
  const T = Math.max(4, o.tile ?? 20), cand = shiftCandidates(dx, dy, o.maxCand ?? MAX_SHIFTS), nc = cand.length >> 1;
  const tw = Math.ceil(W / T), th = Math.ceil(H / T), bestOf = new Int16Array(tw * th), votes = new Uint32Array(nc);
  const differs = (/** @type {number} */ p, /** @type {number} */ q) => Math.abs(A[q] - B[p]) > eps || Math.abs(A[q + 1] - B[p + 1]) > eps || Math.abs(A[q + 2] - B[p + 2]) > eps;
  // the strip the move brought into view: a px there may have no partner in `a` at its plane's true shift
  const ex = Math.sign(Math.round(dx)) * Math.ceil(Math.abs(Math.round(dx)) * 1.5), ey = Math.sign(Math.round(dy)) * Math.ceil(Math.abs(Math.round(dy)) * 1.5);
  const inStrip = (/** @type {number} */ x, /** @type {number} */ y) => x + ex < 0 || x + ex >= W || y + ey < 0 || y + ey >= H;
  // pass 1: the shift that explains each tile best, among those that keep half of the tile inside `a` (a px whose
  // partner is outside costs a whole px; of two equal scores the shift with more partners wins)
  for (let j = 0; j < th; j++) {
    const ty = j * T, y1 = Math.min(H, ty + T);
    for (let i = 0; i < tw; i++) {
      const tx = i * T, x1 = Math.min(W, tx + T), area = (x1 - tx) * (y1 - ty);
      let best = Infinity, bs = 0, bin = -1;
      for (let c = 0; c < nc; c++) {
        const sx = cand[c * 2], sy = cand[c * 2 + 1];
        const inX = Math.max(0, Math.min(x1, W - sx) - Math.max(tx, -sx)), inY = Math.max(0, Math.min(y1, H - sy) - Math.max(ty, -sy)), inside = inX * inY;
        if ((sx || sy) && inside * 2 < area) continue;
        let score = area - inside;
        if (score > best) continue;
        const ya = Math.max(ty, -sy), yb = Math.min(y1, H - sy), xa = Math.max(tx, -sx), xb = Math.min(x1, W - sx);
        for (let y = ya; y < yb && score <= best; y++) {
          const row = y * W, row2 = (y + sy) * W + sx;
          for (let x = xa; x < xb; x++) if (differs((row + x) * 4, (row2 + x) * 4)) score++;
        }
        if (score < best || (score === best && inside > bin)) { best = score; bs = c; bin = inside; if (!score) break; }
      }
      bestOf[j * tw + i] = bs;
      votes[bs]++;
    }
  }
  // the shifts most tiles settled on: the planes of the frame (a tile that straddles two planes borrows them)
  const top = [0, 1, 2, 3].map(() => -1);
  for (let k = 0; k < top.length; k++) {
    let bc = -1, bv = 0;
    for (let c = 0; c < nc; c++) if (votes[c] > bv && !top.includes(c)) { bv = votes[c]; bc = c; }
    top[k] = bc;
  }
  // pass 2: a px is explained when its tile's shift, a neighbouring tile's or one of the frame's main plane shifts
  // finds the same px inside `a`. Unexplained: unknown inside the entering strip, changed everywhere else
  const tryC = (/** @type {number} */ c, /** @type {number} */ x, /** @type {number} */ y) => {
    if (c < 0) return 1;
    const xx = x + cand[c * 2], yy = y + cand[c * 2 + 1];
    if (xx < 0 || xx >= W || yy < 0 || yy >= H) return -1;                       // no partner at this shift
    return differs((y * W + x) * 4, (yy * W + xx) * 4) ? 1 : 0;
  };
  for (let j = 0; j < th; j++) {
    const ty = j * T, y1 = Math.min(H, ty + T);
    for (let i = 0; i < tw; i++) {
      const tx = i * T, x1 = Math.min(W, tx + T), own = bestOf[j * tw + i];
      for (let y = ty; y < y1; y++) {
        for (let x = tx; x < x1; x++) {
          if (tryC(own, x, y) === 0) continue;
          let explained = false;
          for (let nj = Math.max(0, j - 1); nj <= Math.min(th - 1, j + 1) && !explained; nj++) {
            for (let ni = Math.max(0, i - 1); ni <= Math.min(tw - 1, i + 1); ni++) {
              const c = bestOf[nj * tw + ni];
              if (c !== own && tryC(c, x, y) === 0) { explained = true; break; }
            }
          }
          for (let k = 0; k < top.length && !explained; k++) if (top[k] >= 0 && top[k] !== own && tryC(top[k], x, y) === 0) explained = true;
          if (explained) continue;
          if (inStrip(x, y)) unknown++;
          else { total++; if (heat) heat[y * W + x]++; }
        }
      }
    }
  }
  if (o.out) o.out.unknown = unknown;
  return total;
}

/**
 * The camera move between two frames when the page reports none: the LARGEST whole-px shift (within ±`max`) that
 * explains a real share of the frame's textured px (a peak: no neighbouring shift explains more). The nearest plane moves most, so that is the play plane's move:
 * { dx, dy } in the sense registeredDiff takes (b(x, y) = a(x + dx, y + dy)), `same` = the share of textured grid px
 * it explains. { 0, 0 } when nothing but "no move" explains the frame (or the frame has no texture).
 * @param {{ width: number, height: number, data: Uint8Array }} a @param {{ width: number, height: number, data: Uint8Array }} b
 * @param {number} [max] @param {number} [stride]
 */
export function estimateShift(a, b, max = 12, stride = 3) {
  const W = b.width, H = b.height, A = a.data, B = b.data;
  // grid px of b that sit on an edge (flat areas match at every shift and say nothing)
  /** @type {number[]} */ const pts = [];
  for (let y = max; y < H - max; y += stride) for (let x = max; x < W - max; x += stride) {
    const p = (y * W + x) * 4, r = p + 4, d = p + W * 4;
    if (B[p] !== B[r] || B[p + 1] !== B[r + 1] || B[p + 2] !== B[r + 2] || B[p] !== B[d] || B[p + 1] !== B[d + 1] || B[p + 2] !== B[d + 2]) pts.push(p);
  }
  if (pts.length < 32) return { dx: 0, dy: 0, same: 1 };
  const score = (/** @type {number} */ sx, /** @type {number} */ sy) => {
    const off = (sy * W + sx) * 4;
    let same = 0;
    for (let k = 0; k < pts.length; k++) { const p = pts[k], q = p + off; if (A[q] === B[p] && A[q + 1] === B[p + 1] && A[q + 2] === B[p + 2]) same++; }
    return same / pts.length;
  };
  const pick = (/** @type {{ sx: number, sy: number, v: number }[]} */ list) => {
    const sorted = list.map((e) => e.v).sort((p, q) => p - q), thr = Math.max(0.15, 2 * sorted[sorted.length >> 1]);
    // only peaks count: next to the true shift a blocky texture still matches by half
    const at = new Map(list.map((e) => [`${e.sx},${e.sy}`, e.v]));
    const peak = (/** @type {{ sx: number, sy: number, v: number }} */ e) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (at.get(`${e.sx + dx},${e.sy + dy}`) ?? 0) > e.v) return false; return true; };
    let best = null;
    for (const e of list) if (e.v >= thr && peak(e) && (!best || Math.abs(e.sx) + Math.abs(e.sy) > Math.abs(best.sx) + Math.abs(best.sy) || (Math.abs(e.sx) + Math.abs(e.sy) === Math.abs(best.sx) + Math.abs(best.sy) && e.v > best.v))) best = e;
    return best;
  };
  const s0 = score(0, 0);
  // along x first (a side-scroller); the full window only when neither a move along x nor "no move" explains the frame
  /** @type {{ sx: number, sy: number, v: number }[]} */ let list = [];
  for (let sx = -max; sx <= max; sx++) list.push({ sx, sy: 0, v: sx ? score(sx, 0) : s0 });
  let best = pick(list);
  if ((!best || (!best.sx && !best.sy)) && s0 < 0.5) {
    list = [];
    for (let sy = -max; sy <= max; sy++) for (let sx = -max; sx <= max; sx++) list.push({ sx, sy, v: sx || sy ? score(sx, sy) : s0 });
    best = pick(list);
  }
  return best ? { dx: best.sx, dy: best.sy, same: best.v } : { dx: 0, dy: 0, same: s0 };
}

/**
 * Coverage of a change map: which screen tiles, depth bands and screen regions moved at all.
 * @param {ArrayLike<number>} heat per-px change count (0 = never changed) @param {number} W @param {number} H
 * @param {{ cols?: number, rows?: number, minShare?: number, band?: ArrayLike<number> | null, bandNames?: string[],
 *   region?: number }} [o] band: a band index per px (look.mjs bandMap) with its names; region: the % of a
 *   region's tiles under which it is named as static (COVER.region)
 * @returns {{ cols: number, rows: number, alive: Uint8Array, changed: Uint32Array, tileBand: Int16Array, share: number,
 *   pxShare: number, bands: { name: string, tiles: number, alive: number, share: number }[],
 *   regions: { name: string, tiles: number, alive: number, share: number, band: string }[],
 *   dead: { name: string, band: string, share: number }[] }}
 *   share: % of tiles that moved; pxShare: % of px that changed at least once; dead: static regions, whole thirds merged
 */
export function tileCoverage(heat, W, H, o = {}) {
  const cols = Math.max(1, Math.min(W, o.cols ?? COVER.cols)), rows = Math.max(1, Math.min(H, o.rows ?? COVER.rows));
  const minShare = o.minShare ?? COVER.minShare, band = o.band ?? null, names = o.bandNames ?? [];
  const nt = cols * rows, changed = new Uint32Array(nt), size = new Uint32Array(nt), alive = new Uint8Array(nt);
  const nb = names.length, votes = band && nb ? new Uint32Array(nt * nb) : null, tileBand = new Int16Array(nt).fill(-1);
  let px = 0;
  for (let y = 0; y < H; y++) {
    const ty = Math.min(rows - 1, Math.floor((y * rows) / H));
    for (let x = 0; x < W; x++) {
      const i = y * W + x, t = ty * cols + Math.min(cols - 1, Math.floor((x * cols) / W));
      size[t]++;
      if (heat[i]) { changed[t]++; px++; }
      if (votes) { const k = /** @type {ArrayLike<number>} */ (band)[i]; if (k >= 0 && k < nb) votes[t * nb + k]++; }
    }
  }
  let live = 0;
  for (let t = 0; t < nt; t++) {
    if (changed[t] >= Math.max(2, Math.ceil(size[t] * minShare))) { alive[t] = 1; live++; }
    if (votes) { let bk = -1, bv = 0; for (let k = 0; k < nb; k++) if (votes[t * nb + k] > bv) { bv = votes[t * nb + k]; bk = k; } tileBand[t] = bk; }
  }
  const bands = names.map((name, k) => {
    let n = 0, a = 0;
    for (let t = 0; t < nt; t++) if (tileBand[t] === k) { n++; a += alive[t]; }
    return { name, tiles: n, alive: a, share: n ? (100 * a) / n : NaN };
  }).filter((b) => b.tiles > 0);
  /** @type {{ name: string, tiles: number, alive: number, share: number, band: string }[]} */ const regions = [];
  for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) {
    let n = 0, a = 0;
    const bv = new Uint32Array(Math.max(1, nb));
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
      if (Math.min(2, Math.floor((3 * (tx + 0.5)) / cols)) !== rx || Math.min(2, Math.floor((3 * (ty + 0.5)) / rows)) !== ry) continue;
      const t = ty * cols + tx;
      n++; a += alive[t];
      if (tileBand[t] >= 0) bv[tileBand[t]]++;
    }
    const top = [...bv.keys()].filter((k) => nb && bv[k] >= Math.max(1, n * 0.25)).sort((p, q) => bv[q] - bv[p]).slice(0, 2).map((k) => names[k]);
    regions.push({ name: regionName(rx, ry), tiles: n, alive: a, share: n ? (100 * a) / n : NaN, band: top.join(', ') });
  }
  return { cols, rows, alive, changed, tileBand, share: (100 * live) / nt, pxShare: (100 * px) / Math.max(1, W * H), bands, regions,
    dead: deadRegions(regions, o.region ?? COVER.region) };
}

/**
 * The static regions of a coverage result, whole rows of the frame merged: "upper third", "upper two thirds",
 * "the whole frame"; else the single regions.
 * @param {{ name: string, tiles: number, share: number, band: string }[]} regions nine, row by row
 * @param {number} limit % of a region's tiles under which it is static
 * @returns {{ name: string, band: string, share: number }[]}
 */
export function deadRegions(regions, limit) {
  const dead = regions.map((r) => r.tiles > 0 && r.share < limit);
  const rowDead = [0, 1, 2].map((ry) => dead[ry * 3] && dead[ry * 3 + 1] && dead[ry * 3 + 2]);
  const bandsOf = (/** @type {number[]} */ idx) => [...new Set(idx.flatMap((i) => regions[i].band.split(', ').filter(Boolean)))].slice(0, 3).join(', ');
  const shareOf = (/** @type {number[]} */ idx) => { let n = 0, a = 0; for (const i of idx) { n += regions[i].tiles; a += (regions[i].share * regions[i].tiles) / 100; } return n ? (100 * a) / n : 0; };
  const row = (/** @type {number} */ ry) => [ry * 3, ry * 3 + 1, ry * 3 + 2];
  /** @type {{ name: string, band: string, share: number }[]} */ const out = [];
  const add = (/** @type {string} */ name, /** @type {number[]} */ idx) => out.push({ name, band: bandsOf(idx), share: shareOf(idx) });
  if (rowDead[0] && rowDead[1] && rowDead[2]) { add('the whole frame', [0, 1, 2, 3, 4, 5, 6, 7, 8]); return out; }
  const used = new Set();
  if (rowDead[0] && rowDead[1]) { add('upper two thirds', [...row(0), ...row(1)]); row(0).concat(row(1)).forEach((i) => used.add(i)); }
  else if (rowDead[1] && rowDead[2]) { add('lower two thirds', [...row(1), ...row(2)]); row(1).concat(row(2)).forEach((i) => used.add(i)); }
  for (let ry = 0; ry < 3; ry++) if (rowDead[ry] && !used.has(ry * 3)) { add(`${REGION_ROWS[ry]} third`, row(ry)); row(ry).forEach((i) => used.add(i)); }
  for (let i = 0; i < 9; i++) if (dead[i] && !used.has(i)) add(regions[i].name, [i]);
  return out;
}

/**
 * "upper third (sky, bg3): static; lower-left (play): static", or '' when nothing is static.
 * @param {{ name: string, band: string }[]} dead @param {number} [max]
 */
export function deadText(dead, max = 4) {
  return dead.slice(0, max).map((d) => `${d.name}${d.band ? ` (${d.band})` : ''}: static`).join('; ') + (dead.length > max ? `; +${dead.length - max} more` : '');
}

/**
 * Coverage of a run of frames: frame-to-frame changes (camera taken out when `cams` says it moved) summed into a
 * heat map, then tileCoverage.
 * @param {{ width: number, height: number, data: Uint8Array }[]} frames in time order, one size
 * @param {Parameters<typeof tileCoverage>[3] & { cams?: ({ x: number, y: number } | null)[] | null, eps?: number, tile?: number }} [o]
 *   cams: the camera of each frame (world px); null entries or no list = a still camera
 * @returns {ReturnType<typeof tileCoverage> & { heat: Uint32Array, mean: number, max: number, frames: number, moved: boolean,
 *   pairs: number, skipped: number, unknownPct: number, maxMove: number }}
 *   mean / max: changed px per frame step; moved: the camera moved during the sample; pairs: frame pairs compared;
 *   skipped: pairs NOT measured because the camera moved past pairLimit between them (a cut, or a sample step too
 *   long for the camera's speed); unknownPct: mean % of the frame per compared pair that could not be judged (the
 *   strip the move brought into view); maxMove: the largest camera move between two compared frames, px
 */
export function motionCoverage(frames, o = {}) {
  if (!frames.length) throw new Error('motionCoverage: no frames');
  const W = frames[0].width, H = frames[0].height, heat = new Uint32Array(W * H), cams = o.cams ?? null;
  let sum = 0, max = 0, moved = false, pairs = 0, skipped = 0, unk = 0, maxMove = 0;
  const out = { unknown: 0 };
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].width !== W || frames[i].height !== H) throw new Error('motionCoverage: frames differ in size');
    const c0 = cams ? cams[i - 1] : null, c1 = cams ? cams[i] : null;
    const dx = c0 && c1 ? Math.floor(c1.x) - Math.floor(c0.x) : 0, dy = c0 && c1 ? Math.floor(c1.y) - Math.floor(c0.y) : 0;
    if (dx || dy) moved = true;
    if (!pairLimit(dx, dy, W, H)) { skipped++; continue; }      // not measurable: said, never read as "nothing moved"
    const n = registeredDiff(frames[i - 1], frames[i], dx, dy, { heat, eps: o.eps, tile: o.tile, out });
    pairs++; unk += out.unknown; maxMove = Math.max(maxMove, Math.abs(dx), Math.abs(dy));
    sum += n; if (n > max) max = n;
  }
  return { ...tileCoverage(heat, W, H, o), heat, mean: pairs ? sum / pairs : 0, max, frames: frames.length, moved,
    pairs, skipped, unknownPct: pairs ? (100 * unk) / (pairs * W * H) : 0, maxMove };
}

/**
 * Why the motion lever moves up on coverage, or '': under COVER.tiles % of the screen moves, or a depth plane that
 * holds COVER.bandMin % of the tiles or more is static (the near frame is reported, not judged).
 * @param {{ share: number, bands: { name: string, tiles: number, share: number }[], dead: { name: string, band: string }[],
 *   cols: number, rows: number } | null | undefined} cov @param {typeof COVER} [lim]
 */
export function coverageWhy(cov, lim = COVER) {
  if (!cov || !Number.isFinite(cov.share)) return '';
  const nt = cov.cols * cov.rows;
  const planes = cov.bands.filter((b) => b.name !== 'fore' && b.tiles >= (nt * lim.bandMin) / 100 && b.share < lim.band);
  if (!(cov.share < lim.tiles) && !planes.length) return '';
  const parts = [`${Math.round(cov.share)} % of the screen moves at a still camera${cov.share < lim.tiles ? ` (under ${lim.tiles} %)` : ''}`];
  if (planes.length) parts.push(`static plane(s): ${planes.map((b) => `${b.name} ${Math.round(b.share)} % of ${b.tiles} tiles`).join(', ')}`);
  const dt = deadText(cov.dead, 3);
  if (dt) parts.push(dt);
  return parts.join('; ');
}
