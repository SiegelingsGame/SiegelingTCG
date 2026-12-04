// @ts-check
// measure — rows that say WHERE a picture falls short, each pure (images and typed arrays in, numbers and one line of
// text out). round.mjs prints them and feeds their gaps to the levers; record.mjs uses the motion ones.
//   repetition       per plane and screen region: silhouettes that are one shape over and over (a stamped field)
//   layoutDistance   per screen region: colour and value distance to the reference, the worst regions by name
//   keyMotion        the light (or sun) view over time on px where nothing else moves: does the key move at all
//   massMotion       the area-weighted motion share, and whether each large mass (a plane) moves
//   farBand          contrast and darks of the planes behind the play plane, against the reference at the same px
//   midShare         the mid value plane's share against the reference
//   figureParts / figureClip   a figure's parts against the local background, per state over a whole clip

import { imageToOklab, oklabToRgb, resizeBox, toHex } from './image.mjs';
import { regionName } from './coverage.mjs';
import { gridFor } from './frame.mjs';

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} Img */

/** linear-ish luma 0..1 per px (Rec. 709 on the sRGB bytes, as look.mjs) @param {Img} img */
function lumaOf(img) {
  const N = img.width * img.height, d = img.data, L = new Float32Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) L[i] = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255;
  return L;
}

/** @param {number} x @param {number} y @param {number} W @param {number} H */
const nineAt = (x, y, W, H) => Math.min(2, Math.floor((3 * y) / H)) * 3 + Math.min(2, Math.floor((3 * x) / W));
/** @param {number} k 0..8, row by row */
const nineName = (k) => regionName(k % 3, Math.floor(k / 3));

// ---------------------------------------------------------------- repetition

/**
 * Limits of the repetition row (starting values; a hand-drawn reference measures 0 %, engine scenes built from kits
 * 3 to 12 %, a field of one stamped shape 60 % and more).
 * grid: a silhouette is compared on a grid x grid occupancy map of its own box, so size does not count · tol: mean
 * occupancy difference under which two silhouettes are the same shape · aspect: their width / height may differ by this
 * (log) · scale: their linear size by this factor · twins: twins a shape needs to count as repeated (4 instances) ·
 * minArea, minW, minH: px a region needs to be a shape · maxFill: a fuller box is a plank or a brick (built parts
 * repeat by design) · maxFrame: a region over this share of the frame is a field, not a shape · minShapes: shapes a
 * plane or region needs to be judged · minShare: % of the frame a plane must hold · share: % of the shapes that may
 * repeat · margin: points the reference's own share may be passed by.
 * cell, joint, like: a region is a CELL OF A TILED MATERIAL, not a shape, when its box is no longer than `cell` of the
 * frame's shorter side and regions of like size (box sides within e^like) lie edge to edge with it (a gap of `joint`
 * of its shorter box side or 2 px) on both axes, or three or more of them: bricks, tiles, boards, scales. Things that
 * recur with space between them (heads of a row of trees, caps of a field of mounds) stay shapes at any size.
 */
export const REPEAT = Object.freeze({ grid: 8, tol: 0.16, aspect: 0.3, scale: 2.5, fill: 0.12, twins: 3, minArea: 30, minW: 6, minH: 5, maxFill: 0.88, minFill: 0.15,
  maxFrame: 0.05, minShapes: 12, minShare: 5, share: 14, margin: 10, row: 2, cell: 0.08, joint: 0.2, like: 0.4 });

/**
 * The px floors of the repetition row for a W x H frame: REPEAT.minW / minH / minArea / row are the smallest
 * silhouette that can be compared at all, so they hold as whole px up to a shorter side of 360 and grow with the
 * frame past it (a 6 x 5 px region of a 960 x 540 frame is a mark, not a shape).
 * @param {number} W @param {number} H
 */
export function repeatFloors(W, H) {
  const k = Math.max(1, Math.min(W, H) / 360);
  return { minW: Math.round(REPEAT.minW * k), minH: Math.round(REPEAT.minH * k), minArea: Math.round(REPEAT.minArea * k * k), row: Math.round(REPEAT.row * k),
    cell: Math.max(REPEAT.minW * 2, Math.round(REPEAT.cell * Math.min(W, H))) };
}

/**
 * Mechanical regularity: how many of a picture's shapes are the same silhouette over and over. A shape is a
 * 4-connected region of one colour (pixel art: a tone step of a form, a cap, a foot, a patch); its silhouette is its
 * occupancy on an 8x8 grid of its own box, so two domes of different size are still the same shape. A shape with
 * REPEAT.twins twins or more anywhere in the frame is REPEATED (the twins may sit on other planes: one painter
 * stamped on four planes is one pattern). Rows of equal domes, a tiled scallop and heaps of equal balls repeat most
 * of their shapes; drawn heaps repeat none. Planks, bricks and thin lines (full boxes) are left out, and so is every
 * cell of a tiled material, whatever its outline (a chipped brick among bricks): REPEAT.cell.
 * Give it the ALBEDO view when there is one: on the lit frame the bands of a light (a shaft, a pool's steps) are
 * one-colour regions too, and they are light, not shapes.
 * @param {Img} img the frame at native px (the albedo view when at hand)
 * @param {{ band?: ArrayLike<number> | null, bandNames?: string[], marks?: Uint8Array | null }} [o] band: a plane index per px (look.mjs bandMap)
 *   with the planes' names: the row is then given per plane too · marks: a W x H array to fill for a picture of what
 *   was judged (1 a shape, 2 a repeated shape, 3 a cell of a tiled material, 0 nothing)
 * @returns {{ shapes: number, repeated: number, share: number, rows: number, region: string, cells: number,
 *   byRegion: { name: string, shapes: number, repeated: number, share: number }[],
 *   planes: { name: string, frame: number, shapes: number, repeated: number, share: number, rows: number, region: string }[] }}
 *   cells: regions left out as cells of a tiled material ·
 *   shapes: silhouettes judged · repeated: those with REPEAT.twins twins or more · share: repeated / shapes in % ·
 *   rows: % of the repeated shapes that stand on a baseline two or more others share (rows of them) · region: the
 *   screen region with most repeated shapes · planes: the same per plane (frame = % of the frame it holds)
 */
export function repetition(img, o = {}) {
  const W = img.width, H = img.height, N = W * H, d = img.data, R = REPEAT, G = R.grid, GG = G * G;
  const band = o.band && o.band.length === N ? o.band : null, names = o.bandNames ?? [];
  const key = new Int32Array(N), lab = new Int32Array(N).fill(-1), stack = new Int32Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) key[i] = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
  // one-colour regions: px count and box
  /** @type {number[]} */ const rn = [], rx0 = [], ry0 = [], rx1 = [], ry1 = [], rs = [];
  for (let s0 = 0; s0 < N; s0++) {
    if (lab[s0] >= 0) continue;
    const id = rn.length, k = key[s0];
    let sp = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
    stack[sp++] = s0; lab[s0] = id;
    while (sp) {
      const i = stack[--sp], x = i % W, y = (i - x) / W;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && lab[i - 1] < 0 && key[i - 1] === k) { lab[i - 1] = id; stack[sp++] = i - 1; }
      if (x < W - 1 && lab[i + 1] < 0 && key[i + 1] === k) { lab[i + 1] = id; stack[sp++] = i + 1; }
      if (y > 0 && lab[i - W] < 0 && key[i - W] === k) { lab[i - W] = id; stack[sp++] = i - W; }
      if (y < H - 1 && lab[i + W] < 0 && key[i + W] === k) { lab[i + W] = id; stack[sp++] = i + W; }
    }
    rn.push(n); rx0.push(x0); ry0.push(y0); rx1.push(x1); ry1.push(y1); rs.push(s0);
  }
  // the shapes: big enough, not a full box, not a field, not a cell of a tiled material
  const slot = new Int32Array(rn.length).fill(-1), F = repeatFloors(W, H);
  /** @type {number[]} */ const ids = [];
  // every region that could be a cell or a cell's neighbour (small boxes), bucketed by place
  const bs = Math.max(8, F.cell), bw = Math.ceil(W / bs), bh = Math.ceil(H / bs);
  /** @type {number[][]} */ const bucket = Array.from({ length: bw * bh }, () => []);
  for (let r = 0; r < rn.length; r++) {
    const w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    if (w < 3 || h < 2 || Math.max(w, h) > F.cell * 1.5 || rn[r] < w * h * 0.4) continue;
    bucket[Math.min(bh - 1, Math.floor(((ry0[r] + ry1[r]) >> 1) / bs)) * bw + Math.min(bw - 1, Math.floor(((rx0[r] + rx1[r]) >> 1) / bs))].push(r);
  }
  const isCell = (/** @type {number} */ r) => {
    const w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    if (Math.max(w, h) > F.cell) return false;
    const g = Math.max(2, Math.round(R.joint * Math.min(w, h))), cx = (rx0[r] + rx1[r]) / 2, cy = (ry0[r] + ry1[r]) / 2;
    const bx = Math.floor(cx / bs), by = Math.floor(cy / bs);
    let n = 0, hor = 0, ver = 0;
    for (let yy = Math.max(0, by - 2); yy <= Math.min(bh - 1, by + 2); yy++) for (let xx = Math.max(0, bx - 2); xx <= Math.min(bw - 1, bx + 2); xx++) for (const q of bucket[yy * bw + xx]) {
      if (q === r) continue;
      const qw = rx1[q] - rx0[q] + 1, qh = ry1[q] - ry0[q] + 1;
      // of like size; the region itself may be a FRAGMENT of a cell (cut by the frame's edge or by what stands in
      // front), so its neighbours may be up to three times its size, never much smaller
      const lw = Math.log(qw / w), lh = Math.log(qh / h);
      if (lw < -R.like || lh < -R.like || lw > 1.1 || lh > 1.1) continue;
      // edge to edge: the boxes come within a joint of each other and overlap along the other axis
      const gx = Math.max(rx0[q] - rx1[r], rx0[r] - rx1[q]) - 1, gy = Math.max(ry0[q] - ry1[r], ry0[r] - ry1[q]) - 1;
      if (gx > g || gy > g || (gx > 0 && gy > 0)) continue;
      n++;
      if (gx >= gy) hor++; else ver++;
    }
    return n >= 3 || (hor > 0 && ver > 0);
  };
  let cells = 0;
  for (let r = 0; r < rn.length; r++) {
    const w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1, fill = rn[r] / (w * h);
    if (rn[r] < F.minArea || w < F.minW || h < F.minH || rn[r] > N * R.maxFrame || fill > R.maxFill || fill < R.minFill) continue;
    if (isCell(r)) { cells++; slot[r] = -2; continue; }
    slot[r] = ids.length; ids.push(r);
  }
  const S = ids.length, occ = new Float32Array(S * GG), cnt = new Float32Array(GG);
  for (let i = 0; i < N; i++) {
    const s = slot[lab[i]];
    if (s < 0) continue;
    const r = ids[s], x = (i % W) - rx0[r], y = Math.floor(i / W) - ry0[r], w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    occ[s * GG + Math.floor((y * G) / h) * G + Math.floor((x * G) / w)]++;
  }
  const asp = new Float32Array(S), fill = new Float32Array(S), size = new Float32Array(S);
  for (let s = 0; s < S; s++) {
    const r = ids[s], w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    cnt.fill(0);
    for (let y = 0; y < h; y++) { const gy = Math.floor((y * G) / h) * G; for (let x = 0; x < w; x++) cnt[gy + Math.floor((x * G) / w)]++; }
    for (let k = 0; k < GG; k++) occ[s * GG + k] = cnt[k] ? occ[s * GG + k] / cnt[k] : 0;
    asp[s] = Math.log(w / h); fill[s] = rn[r] / (w * h); size[s] = Math.sqrt(rn[r]);
  }
  const twins = new Uint16Array(S), lim = R.tol * GG;
  for (let a = 0; a < S; a++) {
    const oa = a * GG;
    for (let b = a + 1; b < S; b++) {
      if (Math.abs(asp[a] - asp[b]) > R.aspect || Math.abs(fill[a] - fill[b]) > R.fill) continue;
      const sc = size[a] / size[b];
      if (sc > R.scale || sc * R.scale < 1) continue;
      let dsum = 0;
      const ob = b * GG;
      for (let k = 0; k < GG && dsum <= lim; k++) dsum += Math.abs(occ[oa + k] - occ[ob + k]);
      if (dsum <= lim) { twins[a]++; twins[b]++; }
    }
  }
  // where they are: screen regions and planes; rows = repeated shapes on a shared baseline
  const nb = band ? names.length : 0, regS = new Uint32Array(9), regR = new Uint32Array(9);
  const plS = new Uint32Array(Math.max(1, nb)), plR = new Uint32Array(Math.max(1, nb)), plRow = new Uint32Array(Math.max(1, nb)), plReg = new Uint32Array(Math.max(1, nb) * 9), plPx = new Uint32Array(Math.max(1, nb));
  if (band) for (let i = 0; i < N; i++) { const k = band[i]; if (k >= 0 && k < nb) plPx[k]++; }
  const base = new Uint16Array(H + 3);
  for (let s = 0; s < S; s++) if (twins[s] >= R.twins) base[ry1[ids[s]]]++;
  let repeated = 0, inRows = 0;
  for (let s = 0; s < S; s++) {
    const r = ids[s], cx = (rx0[r] + rx1[r]) >> 1, cy = (ry0[r] + ry1[r]) >> 1, g = nineAt(cx, cy, W, H), rep = twins[s] >= R.twins;
    const k = band ? band[rs[r]] : -1;
    regS[g]++;
    if (k >= 0 && k < nb) plS[k]++;
    if (!rep) continue;
    repeated++; regR[g]++;
    let mates = -1;
    for (let y = Math.max(0, ry1[r] - F.row); y <= Math.min(H - 1, ry1[r] + F.row); y++) mates += base[y];
    if (mates >= 2) inRows++;
    if (k >= 0 && k < nb) { plR[k]++; plReg[k * 9 + g]++; if (mates >= 2) plRow[k]++; }
  }
  if (o.marks && o.marks.length === N) for (let i = 0; i < N; i++) { const s = slot[lab[i]]; o.marks[i] = s === -2 ? 3 : s < 0 ? 0 : twins[s] >= R.twins ? 2 : 1; }
  const topOf = (/** @type {ArrayLike<number>} */ a, /** @type {number} */ off) => { let k = 0; for (let r = 1; r < 9; r++) if (a[off + r] > a[off + k]) k = r; return a[off + k] ? nineName(k) : ''; };
  const pc = (/** @type {number} */ a, /** @type {number} */ b) => (b ? +((100 * a) / b).toFixed(1) : 0);
  const planes = [];
  for (let k = 0; k < nb; k++) if (plPx[k]) planes.push({ name: names[k], frame: pc(plPx[k], N), shapes: plS[k], repeated: plR[k], share: pc(plR[k], plS[k]), rows: Math.round(pc(plRow[k], plR[k])), region: topOf(plReg, k * 9) });
  const byRegion = [];
  for (let g = 0; g < 9; g++) byRegion.push({ name: nineName(g), shapes: regS[g], repeated: regR[g], share: pc(regR[g], regS[g]) });
  return { shapes: S, repeated, share: pc(repeated, S), rows: Math.round(pc(inRows, repeated)), region: topOf(regR, 0), cells, byRegion, planes };
}

/**
 * The repetition row's verdict. Judged: the whole frame, every screen region and every plane that holds
 * REPEAT.minShare % of the frame, each with REPEAT.minShapes shapes or more. Open when one repeats more of its shapes
 * than REPEAT.share % AND than the reference's own worst (its frame or its most repetitive screen region) plus the
 * margin: a reference built from repeated parts repeats too. Worst first; the text names the plane or region.
 * @param {ReturnType<typeof repetition>} now @param {ReturnType<typeof repetition> | null} [ref]
 * @returns {{ gap: number, limit: number, items: { where: string, share: number, shapes: number, rows: number, gap: number, text: string }[], text: string }}
 *   gap: the worst row's, in margins (> 0 = open)
 */
export function repetitionGate(now, ref = null) {
  const R = REPEAT;
  // the reference's own worst: its frame, or its most repetitive screen region (a frame as good as its reference has no gap)
  let refMax = ref ? ref.share : 0;
  if (ref) for (const g of ref.byRegion) if (g.shapes >= R.minShapes && g.share > refMax) refMax = g.share;
  const limit = Math.max(R.share, refMax + R.margin);
  /** @type {{ where: string, share: number, shapes: number, rows: number, kind: string }[]} */
  const rows = [{ where: 'the frame', share: now.share, shapes: now.shapes, rows: now.rows, kind: 'frame' }];
  for (const p of now.planes) if (p.frame >= R.minShare && p.name !== 'fore') rows.push({ where: `the ${p.name} plane${p.region ? ` (${p.region})` : ''}`, share: p.share, shapes: p.shapes, rows: p.rows, kind: 'plane' });
  for (const g of now.byRegion) rows.push({ where: `the ${g.name}`, share: g.share, shapes: g.shapes, rows: now.rows, kind: 'region' });
  // ONE family (a silhouette seen R.twins + 1 times) is the smallest thing the row can find: in a region or a plane
  // of a few dozen shapes it is already over the limit by itself, so there it takes two families' worth of shapes
  const few = (/** @type {typeof rows[number]} */ p) => p.kind !== 'frame' && Math.round((p.share * p.shapes) / 100) < 2 * (R.twins + 1);
  const items = rows.filter((p) => p.shapes >= R.minShapes && !few(p)).map((p) => ({
    where: p.where, share: p.share, shapes: p.shapes, rows: p.rows, gap: +((p.share - limit) / R.margin).toFixed(3),
    text: `${p.where}: ${Math.round(p.share)} % of its ${p.shapes} shapes are one silhouette repeated ${R.twins + 1} times or more${p.rows >= 40 ? `, ${p.rows} % of them in rows on a shared baseline` : ''}${ref ? ` (reference ${Math.round(ref.share)} %)` : ''}`,
  })).sort((a, b) => b.gap - a.gap);
  const open = items.filter((i) => i.gap > 0);
  return { gap: items.length ? items[0].gap : -1, limit, items, text: open.slice(0, 3).map((i) => i.text).join('; ') };
}

// ---------------------------------------------------------------- layout against the reference

/**
 * Limits of the layout row: the picture is compared with the reference on a grid of cols x rows SQUARE cells in the
 * frame's own aspect (64x36 at 16:9; lib/frame.mjs gridFor) of mean Oklab colours (refkit
 * compare's layout dE: 100 x the distance). A cell is OFF at `cell` or more; a screen region is named when its mean
 * distance reaches `region`; the row is open when `share` % of the frame or more is off.
 */
export const LAYOUT = Object.freeze({ cols: 64, rows: 36, cell: 14, region: 13, share: 22 });

/**
 * Colour and value distance to the reference, per screen region. Both images are box-reduced to the layout grid (so a
 * figure a few px off does not count, a wrong-coloured field does); per region (the nine of the screen, row by row):
 * the mean distance, how much lighter or darker and which way the hue is off, with both mean colours.
 * @param {Img} now @param {Img} ref any sizes (the reference is stretched to the frame's shape)
 * @returns {{ dE: number, offShare: number, grid: number[], regions: { name: string, dE: number, dL: number, dC: number, off: number, now: string, ref: string, how: string }[],
 *   worst: { name: string, dE: number, dL: number, dC: number, off: number, now: string, ref: string, how: string }[], gap: number, text: string }}
 *   dE: the mean over the grid (refkit's layout dE) · offShare: % of the grid at LAYOUT.cell or more · dL: mean L
 *   difference x 100 (+ = lighter than the reference) · dC: mean chroma-plane distance x 100 · worst: the regions at
 *   LAYOUT.region or more, worst first · gap: in margins (> 0 = open)
 */
export function layoutDistance(now, ref) {
  // the grid keeps the frame's aspect: 64 x 36 at 16:9, 36 x 64 upright, 48 x 48 square (about the same count of square cells)
  const [gc, gr] = gridFor(now.width, now.height, LAYOUT.cols * LAYOUT.rows), G = { ...LAYOUT, cols: gc, rows: gr };
  const a = imageToOklab(resizeBox(/** @type {any} */ (now), G.cols, G.rows)), b = imageToOklab(resizeBox(/** @type {any} */ (ref), G.cols, G.rows));
  const sum = new Float64Array(9 * 12), cnt = new Uint32Array(9);
  let total = 0, off = 0;
  for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
    const i = (y * G.cols + x) * 3, r = nineAt(x, y, G.cols, G.rows), o = r * 12;
    const dl = a[i] - b[i], da = a[i + 1] - b[i + 1], db = a[i + 2] - b[i + 2], d = 100 * Math.hypot(dl, da, db);
    total += d; cnt[r]++;
    sum[o] += d; sum[o + 1] += dl; sum[o + 2] += da; sum[o + 3] += db; sum[o + 4] += Math.abs(dl); sum[o + 5] += Math.hypot(da, db);
    for (let k = 0; k < 3; k++) { sum[o + 6 + k] += a[i + k]; sum[o + 9 + k] += b[i + k]; }
    if (d >= G.cell) off++;
    if (d >= G.cell) cnt[r] += 1 << 16;                                             // off cells in the high half
  }
  const hexOf = (/** @type {number} */ L, /** @type {number} */ A, /** @type {number} */ B) => { const c = oklabToRgb(L, A, B); return toHex(c[0], c[1], c[2]); };
  const regions = [];
  for (let r = 0; r < 9; r++) {
    const o = r * 12, n = Math.max(1, cnt[r] & 0xffff), offN = cnt[r] >>> 16;
    const dL = (100 * sum[o + 1]) / n, da = (100 * sum[o + 2]) / n, db = (100 * sum[o + 3]) / n, aL = (100 * sum[o + 4]) / n, aC = (100 * sum[o + 5]) / n;
    // the mean shift when there is one; else the cells differ both ways (other shapes, stripes where a field should be)
    /** @type {string[]} */ const how = [];
    if (Math.abs(dL) >= 3) how.push(`${dL > 0 ? 'lighter' : 'darker'} by ${Math.abs(dL).toFixed(0)}`);
    if (Math.hypot(da, db) >= 2) how.push(Math.abs(db) >= Math.abs(da) ? (db < 0 ? 'bluer' : 'yellower') : (da > 0 ? 'redder' : 'greener'));
    if (!how.length) how.push(aL >= aC ? `values off by ${aL.toFixed(0)} both ways (other shapes, or bands where the reference has a field)` : `colours off by ${aC.toFixed(0)} both ways`);
    regions.push({ name: nineName(r), dE: +(sum[o] / n).toFixed(1), dL: +dL.toFixed(1), dC: +Math.hypot(da, db).toFixed(1), off: Math.round((100 * offN) / n),
      now: hexOf(sum[o + 6] / n, sum[o + 7] / n, sum[o + 8] / n), ref: hexOf(sum[o + 9] / n, sum[o + 10] / n, sum[o + 11] / n), how: how.join(', ') });
  }
  const worst = regions.filter((r) => r.dE >= G.region).sort((p, q) => q.dE - p.dE);
  const offShare = (100 * off) / (G.cols * G.rows);
  const text = `layout dE ${(total / (G.cols * G.rows)).toFixed(1)}, ${Math.round(offShare)} % of the frame off the reference's colour`
    + (worst.length ? `: ${worst.slice(0, 3).map((r) => `${r.name} dE ${r.dE.toFixed(0)} (${r.how}; ${r.now} vs ${r.ref})`).join('; ')}` : '');
  return { dE: +(total / (G.cols * G.rows)).toFixed(2), offShare: +offShare.toFixed(1), grid: [G.cols, G.rows], regions, worst, gap: +((offShare - G.share) / G.share).toFixed(3), text };
}

// ---------------------------------------------------------------- key motion

/**
 * Limits of the key-motion row: a light px has changed when a channel moved more than `eps` (of 255); the key moves
 * visibly when `moving` % or more of the static px changed over the sample; under `still` % it does not move at all.
 */
export const KEY_MOTION = Object.freeze({ eps: 6, moving: 3, still: 0.5 });

/**
 * Does the key move? The light view (or the sun view: the key's own term) at two or more moments of a still camera,
 * compared on STATIC px only: px whose albedo is the same in every sample (nothing moved there), so a mover or its
 * drawing does not count as light.
 * @param {Img[]} lights the `sun` or `light` view per sample, one size, in time order (2 or more)
 * @param {{ albedos?: Img[] | null, finals?: Img[] | null, eps?: number }} [o] albedos: the albedo view per sample
 *   (same count): static = unchanged in all of them; without them `finals`, read loosely: static = the px of the lit
 *   frame that never change by more than 24 (then light that changes the frame hides itself: a lower bound)
 * @returns {{ samples: number, staticPx: number, staticShare: number, changed: number, mean: number, region: string, byRegion: number[], verdict: 'moves' | 'faint' | 'still' | 'n/a' }}
 *   staticShare: % of the frame that is static · changed: % of the static px whose light changed between the first
 *   sample and any later one · mean: the mean change of those px, in 1/255 · region: where most of it is · byRegion:
 *   changed % per screen region (nine)
 */
export function keyMotion(lights, o = {}) {
  const n = lights.length;
  if (n < 2) return { samples: n, staticPx: 0, staticShare: 0, changed: NaN, mean: NaN, region: '', byRegion: [], verdict: 'n/a' };
  const W = lights[0].width, H = lights[0].height, N = W * H, eps = o.eps ?? KEY_MOTION.eps;
  const stat = new Uint8Array(N).fill(1);
  const src = o.albedos && o.albedos.length === n ? o.albedos : o.finals && o.finals.length === n ? o.finals : null, tol = o.albedos && o.albedos.length === n ? 2 : 24;
  if (src) {
    const a = src[0].data;
    for (let k = 1; k < n; k++) {
      const b = src[k].data;
      for (let i = 0, p = 0; i < N; i++, p += 4) if (stat[i] && (Math.abs(a[p] - b[p]) > tol || Math.abs(a[p + 1] - b[p + 1]) > tol || Math.abs(a[p + 2] - b[p + 2]) > tol)) stat[i] = 0;
    }
  }
  const ch = new Uint8Array(N), mag = new Float32Array(N), a = lights[0].data;
  for (let k = 1; k < n; k++) {
    const b = lights[k].data;
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      if (!stat[i]) continue;
      const d = Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2]));
      if (d > eps) { ch[i] = 1; if (d > mag[i]) mag[i] = d; }
    }
  }
  const rN = new Uint32Array(9), rC = new Uint32Array(9);
  let sp = 0, cp = 0, ms = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!stat[i]) continue;
    const r = nineAt(x, y, W, H);
    sp++; rN[r]++;
    if (ch[i]) { cp++; rC[r]++; ms += mag[i]; }
  }
  let top = 0;
  const byRegion = [];
  for (let r = 0; r < 9; r++) { byRegion.push(rN[r] ? +((100 * rC[r]) / rN[r]).toFixed(2) : 0); if (rC[r] > rC[top]) top = r; }
  const changed = sp ? (100 * cp) / sp : NaN;
  const verdict = !sp ? 'n/a' : changed >= KEY_MOTION.moving ? 'moves' : changed >= KEY_MOTION.still ? 'faint' : 'still';
  return { samples: n, staticPx: sp, staticShare: +((100 * sp) / N).toFixed(1), changed: Number.isFinite(changed) ? +changed.toFixed(2) : NaN, mean: cp ? +(ms / cp).toFixed(1) : 0,
    region: cp ? nineName(top) : '', byRegion, verdict: /** @type {'moves' | 'faint' | 'still' | 'n/a'} */ (verdict) };
}

/**
 * The key-motion row as text and gap. `claims`: what the page says of its key (renderer stats.key: cookie contrast,
 * drift px/s): a key reported as moving that does not change the light view is the open case; a key that makes no
 * such claim is reported, not gated.
 * @param {ReturnType<typeof keyMotion>} km @param {{ cookie?: number | null, drift?: number | null } | null} [claims]
 * @param {{ view?: string, seconds?: number | null }} [o]
 * @returns {{ gap: number, claimed: boolean, text: string }}
 */
export function keyMotionGate(km, claims = null, o = {}) {
  const claimed = !!claims && Number(claims.cookie) > 0 && Number(claims.drift) > 0;
  if (km.verdict === 'n/a') return { gap: -1, claimed, text: 'key motion not measured' };
  const over = o.seconds ? ` over ${o.seconds} s` : '', said = claimed ? `the page reports a cloud cookie of ${Number(/** @type {any} */ (claims).cookie).toFixed(2)} drifting ${Number(/** @type {any} */ (claims).drift).toFixed(0)} px/s` : '';
  const what = `${km.changed.toFixed(1)} % of the static px change in the ${o.view || 'light'} view${over}${km.region && km.changed > 0 ? ` (most in the ${km.region})` : ''}`;
  if (km.verdict === 'moves') return { gap: -1, claimed, text: `the key moves: ${what}` };
  const gap = claimed ? (KEY_MOTION.moving - km.changed) / KEY_MOTION.moving : -0.01;
  return { gap: +gap.toFixed(3), claimed, text: claimed ? `the key does NOT visibly move: ${what}, although ${said}` : `the key is ${km.verdict === 'still' ? 'still' : 'nearly still'}: ${what}` };
}

// ---------------------------------------------------------------- motion by area and by mass

/**
 * Limits of the mass rows: a mass is a depth plane that holds `minShare` % of the frame or more; it is STATIC when
 * under `still` % of its px ever change during the sample and BARELY moves under `barely` %. Px that change while
 * under `flicker` % of its cells shift in tone are MARKS passing over a steady mass when under `sparse` % of its px
 * are away from their usual tone (by `away` levels of 255) at any one sample, and FLICKER (a boil) when more are.
 */
export const MASS = Object.freeze({ minShare: 8, still: 1, barely: 6, cell: 16, tone: 1.5, coherent: 0.75, soft: 15, flicker: 5, travel: 0.5, sparse: 12, away: 10 });

/**
 * How much of each mass is AWAY from its own usual tone at one sample, on average (%). A px's usual tone is the end of
 * its own value range it sits at most often. Marks that pass over a steady mass (falling or drifting specks, sparks)
 * leave nearly every px at home at any one moment, however many px they touch over the whole sample; a surface that
 * boils has a large share of its px away from home in every frame.
 * @param {{ width: number, height: number, data: ArrayLike<number> }[]} frames one size, a still camera @param {ArrayLike<number> | null} band @param {number} nb
 * @returns {Float32Array} per band (or per third of the frame), in %
 */
export function awayShare(frames, band, nb) {
  const W = frames[0].width, H = frames[0].height, F = frames.length, out = new Float32Array(nb), cnt = new Uint32Array(nb), eps = MASS.away;
  const v = new Float32Array(F);
  for (let y = 0; y < H; y++) {
    const third = Math.min(2, Math.floor((3 * y) / H));
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = band ? band[i] : third;
      if (k < 0 || k >= nb) continue;
      let lo = Infinity, hi = -Infinity;
      for (let f = 0; f < F; f++) { const d = frames[f].data, p = i * 4, l = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]; v[f] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
      cnt[k]++;
      if (hi - lo <= eps) continue;
      let nLo = 0, nHi = 0;
      for (let f = 0; f < F; f++) { if (v[f] - lo <= eps) nLo++; if (hi - v[f] <= eps) nHi++; }
      out[k] += (F - Math.max(nLo, nHi)) / F;
    }
  }
  for (let k = 0; k < nb; k++) out[k] = cnt[k] ? (100 * out[k]) / cnt[k] : 0;
  return out;
}

/**
 * Motion as TONE THAT TRAVELS, not px that change. Each frame is reduced to the mean value of cells (MASS.cell units
 * on a side); a cell MOVES when its mean shifts by MASS.tone levels (of 255) or more over the sample AND the shift is
 * coherent (range / path ≥ MASS.coherent: a drift goes one way, noise goes back and forth). A slow soft drift changes
 * no px past the px threshold and still moves most cells; fast single-px noise changes many px and moves none.
 * @param {{ width: number, height: number, data: ArrayLike<number> }[]} frames one size, a still camera @param {ArrayLike<number> | null} band @param {number} nb
 * TRAVEL: the first frame against the last, per mass: when the mass's px match far better at a whole-px shift than in
 * place (the residual falls to MASS.travel of it or less), the mass travelled that far — a slow slide of flat bands
 * changes only the px at their edges, a few per cent, and is still motion.
 * @returns {{ cells: Uint32Array, soft: Uint32Array, travel: Float32Array }} per band (or per third): cells counted, cells
 *   that move, px the mass travelled over the sample (0 = it did not)
 */
export function softMotion(frames, band, nb) {
  const W = frames[0].width, H = frames[0].height, c = Math.max(12, Math.round((MASS.cell * Math.min(W, H)) / 360)), cw = Math.floor(W / c), ch = Math.floor(H / c), n = cw * ch;
  const cells = new Uint32Array(nb), soft = new Uint32Array(nb), travel = new Float32Array(nb);
  if (n < 1 || frames.length < 2) return { cells, soft, travel };
  const lo = new Float32Array(n).fill(Infinity), hi = new Float32Array(n).fill(-Infinity), pathLen = new Float32Array(n), prev = new Float32Array(n), cur = new Float32Array(n);
  for (let f = 0; f < frames.length; f++) {
    const d = frames[f].data;
    cur.fill(0);
    for (let y = 0; y < ch * c; y++) { const row = Math.floor(y / c) * cw; for (let x = 0; x < cw * c; x++) { const i = (y * W + x) * 4; cur[row + Math.floor(x / c)] += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; } }
    for (let k = 0; k < n; k++) { const v = cur[k] / (c * c); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; if (f) pathLen[k] += Math.abs(v - prev[k]); prev[k] = v; }
  }
  for (let k = 0; k < n; k++) {
    const cx = (k % cw) * c + (c >> 1), cy = Math.floor(k / cw) * c + (c >> 1), b = band ? band[cy * W + cx] : Math.min(2, Math.floor((3 * cy) / H));
    if (b < 0 || b >= nb) continue;
    cells[b]++;
    const range = hi[k] - lo[k];
    if (range >= MASS.tone && (frames.length < 4 || range / Math.max(pathLen[k], 1e-6) >= MASS.coherent)) soft[b]++;
  }
  // travel: residual of the last frame against the first, in place and at whole-px shifts, per mass
  const A = frames[0].data, B = frames[frames.length - 1].data, reach = Math.max(4, Math.round((10 * Math.min(W, H)) / 360));
  const res = (/** @type {number} */ dx, /** @type {number} */ dy, /** @type {Float64Array} */ out) => {
    out.fill(0);
    for (let y = reach; y < H - reach; y += 2) for (let x = reach; x < W - reach; x += 2) {
      const b = band ? band[y * W + x] : Math.min(2, Math.floor((3 * y) / H));
      if (b < 0 || b >= nb) continue;
      const i = (y * W + x) * 4, j = ((y + dy) * W + x + dx) * 4;
      out[b] += Math.abs(A[i] - B[j]) + Math.abs(A[i + 1] - B[j + 1]) + Math.abs(A[i + 2] - B[j + 2]);
    }
  };
  const r0 = new Float64Array(nb), r1 = new Float64Array(nb), best = new Float64Array(nb).fill(Infinity);
  res(0, 0, r0);
  for (let d = 1; d <= reach; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
    res(dx, dy, r1);
    for (let b = 0; b < nb; b++) if (r1[b] < best[b]) { best[b] = r1[b]; if (r0[b] > 0 && r1[b] <= r0[b] * MASS.travel) travel[b] = d; }
  }
  return { cells, soft, travel };
}

/**
 * Motion by area. Tile cover counts a 40 px tile as moving when a few px in it change, so a handful of movers can
 * "cover" a frame that is nine tenths still. This is the px share (every px that ever changed), per large mass: each
 * depth plane that fills MASS.minShare % of the frame (the sea plane, the sky, the ground field), with the screen
 * region of it that moves least. Without planes the masses are the three thirds of the frame.
 * @param {ArrayLike<number>} heat per-px change count (lib/coverage.mjs motionCoverage().heat) @param {number} W @param {number} H
 * @param {{ band?: ArrayLike<number> | null, bandNames?: string[], minShare?: number, frames?: { width: number, height: number, data: ArrayLike<number> }[] | null }} [o]
 *   frames: the sampled frames of a STILL camera. With them a mass also MOVES when MASS.soft % of its cells shift in tone
 *   (softMotion: slow soft motion that changes no px past the threshold). Px that change while under MASS.flicker % of
 *   its cells shift in tone (4 frames or more) are one of two things, told apart by awayShare: MARKS that pass over a
 *   steady mass (rain, snow, sparks, motes: each px is at its usual tone at nearly every sample) — the mass has life
 *   over it and passes — or FLICKER, a surface whose px boil in place: noise, not motion
 * @returns {{ pxShare: number, masses: { name: string, frame: number, moved: number, soft: number, travel: number, away: number, verdict: 'moves' | 'marks' | 'barely' | 'static' | 'flicker', stillest: string, stillestMoved: number }[],
 *   gap: number, text: string }} pxShare: % of all px that ever changed · moved: % of the mass's px that ever changed ·
 *   gap: the stillest mass against MASS.barely, in margins (> 0 = open)
 */
export function massMotion(heat, W, H, o = {}) {
  const N = W * H, names = o.bandNames ?? [], band = o.band && o.band.length === N && names.length ? o.band : null;
  const nb = band ? names.length : 3, px = new Uint32Array(nb), mv = new Uint32Array(nb), rPx = new Uint32Array(nb * 9), rMv = new Uint32Array(nb * 9);
  let all = 0;
  for (let y = 0; y < H; y++) {
    const third = Math.min(2, Math.floor((3 * y) / H));
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = band ? band[i] : third, on = heat[i] ? 1 : 0;
      all += on;
      if (k < 0 || k >= nb) continue;
      const r = k * 9 + nineAt(x, y, W, H);
      px[k]++; rPx[r]++;
      if (on) { mv[k]++; rMv[r]++; }
    }
  }
  const label = band ? names : ['the upper third', 'the middle third', 'the lower third'];
  const fr = o.frames && o.frames.length > 1 && o.frames[0].width === W && o.frames[0].height === H ? o.frames : null, sm = fr ? softMotion(fr, band, nb) : null;
  const aw = fr && fr.length >= 4 ? awayShare(fr, band, nb) : null;
  const masses = [];
  for (let k = 0; k < nb; k++) {
    const frame = (100 * px[k]) / N;
    if (frame < (o.minShare ?? MASS.minShare) || label[k] === 'fore') continue;
    const moved = (100 * mv[k]) / px[k];
    // the part of the mass that moves least: a screen region that holds a tenth of it or more
    let sr = -1, sv = Infinity;
    for (let r = 0; r < 9; r++) { const n = rPx[k * 9 + r]; if (n < px[k] * 0.1) continue; const v = (100 * rMv[k * 9 + r]) / n; if (v < sv) { sv = v; sr = r; } }
    const soft = sm && sm.cells[k] ? (100 * sm.soft[k]) / sm.cells[k] : NaN;
    /** @type {'moves' | 'marks' | 'barely' | 'static' | 'flicker'} */ let verdict = moved < MASS.still ? 'static' : moved < MASS.barely ? 'barely' : 'moves';
    const went = sm ? sm.travel[k] : 0, away = aw ? aw[k] : NaN;
    if (soft >= MASS.soft || went > 0) verdict = 'moves';                                       // tone travels, or the whole mass slid: slow soft motion
    // px churn with no tone travelling: sparse marks passing over a steady mass, or a surface that boils in place
    else if (verdict === 'moves' && aw && soft < MASS.flicker) verdict = away < MASS.sparse ? 'marks' : 'flicker';
    masses.push({ name: label[k], frame: +frame.toFixed(1), moved: +moved.toFixed(2), soft: Number.isFinite(soft) ? +soft.toFixed(1) : NaN, travel: went, away: Number.isFinite(away) ? +away.toFixed(1) : NaN, verdict,
      stillest: sr >= 0 ? nineName(sr) : '', stillestMoved: sr >= 0 ? +sv.toFixed(2) : NaN });
  }
  const ok = (/** @type {string} */ v) => v === 'moves' || v === 'marks';
  const bad = masses.filter((m) => !ok(m.verdict)).sort((a, b) => a.moved - b.moved);
  const gap = masses.length ? Math.max(...masses.map((m) => (ok(m.verdict) ? Math.min(0, (MASS.barely - m.moved) / MASS.barely) : m.verdict === 'flicker' ? 0.25 : (MASS.barely - m.moved) / MASS.barely))) : -1;
  const text = bad.map((m) => m.verdict === 'flicker' ? `${m.name} (${Math.round(m.frame)} % of the frame) flickers but does not move: ${m.moved.toFixed(1)} % of its px change while ${m.soft.toFixed(1)} % of its cells shift in tone, and ${m.away.toFixed(0)} % of its px are off their usual tone at any one moment (a boil, not marks passing over it: give it a field that travels, in whole-px runs held at a low rate)` : `${m.name} (${Math.round(m.frame)} % of the frame) ${m.verdict === 'static' ? 'does not move' : 'barely moves'}: ${m.moved.toFixed(1)} % of its px ever change${m.verdict === 'barely' && m.stillest && band ? `, ${m.stillestMoved.toFixed(1)} % in the ${m.stillest}` : ''}`).join('; ');
  return { pxShare: +((100 * all) / N).toFixed(2), masses, gap: +gap.toFixed(3), text };
}

// ---------------------------------------------------------------- far band, mid values

/** Margins of the far-band row: its value spread (L p95 - p5, x100) may fall `spread` (a share) short of the reference's, its darks (L p10) may sit `dark` above. */
export const FAR_BAND = Object.freeze({ spread: 0.25, dark: 7, minShare: 5 });
/** Margins of the mid-value row: the mid plane's share may differ by `abs` points or `rel` of the reference's. */
export const MID_SHARE = Object.freeze({ abs: 4, rel: 0.35 });

/**
 * Contrast and darks of the far band (every plane behind the play plane, sky left out) against the reference at the
 * SAME screen px (the reference has no depth: the frame's far-band mask is laid over it, so it needs the same layout).
 * Under a day haze the far planes lose their darks: door voids, undersides and plank shadow sit at the haze's value.
 * @param {Img} now @param {Img | null} ref (stretched to the frame when its size differs) @param {ArrayLike<number>} band
 * @param {{ name: string, sky?: boolean }[]} bands
 * @returns {{ px: number, share: number, now: { p10: number, p50: number, p90: number, spread: number } | null,
 *   ref: { p10: number, p50: number, p90: number, spread: number } | null, gap: number, text: string }}
 *   Oklab L x 100; spread = p95 - p5; gap in margins (> 0 = open; -1 without a reference or a far band)
 */
export function farBand(now, ref, band, bands) {
  const W = now.width, H = now.height, N = W * H;
  const far = new Uint8Array(bands.length);
  bands.forEach((b, k) => { far[k] = b.name !== 'fore' && b.name !== 'play' && !b.sky ? 1 : 0; });
  let px = 0;
  for (let i = 0; i < N; i++) { const k = band[i]; if (k >= 0 && far[k]) px++; }
  const share = (100 * px) / N;
  if (share < FAR_BAND.minShare) return { px, share: +share.toFixed(1), now: null, ref: null, gap: -1, text: '' };
  const stat = (/** @type {Img} */ im) => {
    const lab = imageToOklab(/** @type {any} */ (im)), hist = new Uint32Array(1001);
    for (let i = 0; i < N; i++) { const k = band[i]; if (k >= 0 && far[k]) hist[Math.max(0, Math.min(1000, Math.round(lab[i * 3] * 1000)))]++; }
    const pc = (/** @type {number} */ p) => { let s = 0; for (let i = 0; i <= 1000; i++) { s += hist[i]; if (s >= p * px) return i / 10; } return 100; };
    const p5 = pc(0.05), p95 = pc(0.95);
    return { p10: pc(0.1), p50: pc(0.5), p90: pc(0.9), spread: +(p95 - p5).toFixed(1) };
  };
  const a = stat(now);
  if (!ref) return { px, share: +share.toFixed(1), now: a, ref: null, gap: -1, text: `far band: L spread ${a.spread.toFixed(0)}, darks at L ${a.p10.toFixed(0)}` };
  const r = stat(ref.width === W && ref.height === H ? ref : resizeBox(/** @type {any} */ (ref), W, H));
  const gs = r.spread > 0 ? (r.spread * (1 - FAR_BAND.spread) - a.spread) / (r.spread * FAR_BAND.spread) : -1, gd = (a.p10 - r.p10 - FAR_BAND.dark) / FAR_BAND.dark;
  const gap = Math.max(gs, gd);
  /** @type {string[]} */ const why = [];
  if (gs > 0) why.push(`its values span ${a.spread.toFixed(0)} against ${r.spread.toFixed(0)}`);
  if (gd > 0) why.push(`its darks sit at L ${a.p10.toFixed(0)} against ${r.p10.toFixed(0)}`);
  return { px, share: +share.toFixed(1), now: a, ref: r, gap: +gap.toFixed(3),
    text: why.length ? `the far band (${Math.round(share)} % of the frame) is flatter than the reference: ${why.join(', ')}` : `far band: L spread ${a.spread.toFixed(0)} vs ${r.spread.toFixed(0)}, darks at L ${a.p10.toFixed(0)} vs ${r.p10.toFixed(0)}` };
}

/**
 * The mid value plane's share (look.mjs planeMid: % of px with luma .135 to .36) against the reference's.
 * @param {number} now @param {number} ref @returns {{ now: number, ref: number, gap: number, text: string }}
 */
export function midShare(now, ref) {
  const m = Math.max(MID_SHARE.abs, MID_SHARE.rel * ref), gap = Math.abs(now - ref) / m - 1;
  return { now, ref, gap: +gap.toFixed(3), text: `mid values ${now.toFixed(0)} % of the frame vs ${ref.toFixed(0)} %${gap > 0 ? (now < ref ? ': the half-tones are missing (shade that is neither ink nor lit)' : ': too much of the frame sits in half-tone') : ''}` };
}

// ---------------------------------------------------------------- figures: parts, states, the whole clip

/** The parts a figure's box is cut into when the page gives no part masks: [name, from, to] as shares of its height. */
export const FIGURE_BANDS = Object.freeze([['head', 0, 0.34], ['body', 0.34, 0.66], ['legs', 0.66, 1]]);
/** Limits of the figure rows: a part is LOST in a sample when its colour distance to what is behind it is under `contrast`, or under `seen` of its usual px show; a state fails when a part is lost (or a lit-check problem shows) in more than `share` of its samples; a mask read from the frame is trusted when it holds `mask` of the box or more. */
export const FIGURE_CLIP = Object.freeze({ contrast: 0.12, seen: 0.5, share: 0.34, ring: 4, mask: 0.25 });

/** @typedef {{ w: number, h: number, bits: Uint8Array }} Mask */

/**
 * The px of a box that are figure when no mask is at hand: unlike every colour of the ring round the box by 20 RGB
 * units or more (as figureCheckLit reads it), cut into FIGURE_BANDS as part masks aligned with the box. A part whose
 * px take the colour of what stands beside them (navy legs on dark crates) comes out nearly empty: that is the signal.
 * @param {Img} img @param {{ x: number, y: number, w: number, h: number }} box view px
 * @returns {{ all: Mask, parts: Record<string, Mask>, px: Record<string, number> }}
 */
export function bandMasks(img, box) {
  const W = img.width, H = img.height, bx = Math.round(box.x), by = Math.round(box.y), bw = Math.max(0, Math.round(box.w)), bh = Math.max(0, Math.round(box.h)), R = FIGURE_CLIP.ring;
  const inImg = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < W && y < H;
  const ring = new Set();
  for (let y = by - R; y < by + bh + R; y++) for (let x = bx - R; x < bx + bw + R; x++) {
    if ((x >= bx && x < bx + bw && y >= by && y < by + bh) || !inImg(x, y)) continue;
    const i = (y * W + x) * 4;
    ring.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  }
  const cols = [...ring], all = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!inImg(bx + x, by + y)) continue;
    const i = ((by + y) * W + bx + x) * 4, r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    let best = 1e9;
    for (const c of cols) { const dr = r - (c >> 16), dg = g - ((c >> 8) & 255), db = b - (c & 255), d = dr * dr + dg * dg + db * db; if (d < best) { best = d; if (best < 400) break; } }
    all[y * bw + x] = best >= 400 ? 1 : 0;
  }
  /** @type {Record<string, Mask>} */ const parts = {};
  /** @type {Record<string, number>} */ const px = {};
  for (const [name, f0, f1] of FIGURE_BANDS) {
    const bits = new Uint8Array(bw * bh), y0 = Math.round(/** @type {number} */ (f0) * bh), y1 = Math.round(/** @type {number} */ (f1) * bh);
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = 0; x < bw; x++) if (all[y * bw + x]) { bits[y * bw + x] = 1; n++; }
    parts[/** @type {string} */ (name)] = { w: bw, h: bh, bits };
    px[/** @type {string} */ (name)] = n;
  }
  return { all: { w: bw, h: bh, bits: all }, parts, px };
}

/** A finite number from a page value (the page contract sends NaN as the string "NaN"), else NaN. @param {any} v */
export const numOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/**
 * One figure at one moment, part by part: figureCheckLit (the engine's lit-frame check, passed in so this file needs
 * no engine import) with the box cut into head / body / legs. Returns the check's own report plus, per part, the px
 * found and the colour distance to what is locally behind it.
 * `trust`: the mask is read from the frame (px unlike the ring round the box), which holds on a calm background and
 * fails on a busy one, where most of the figure's px are within reach of some colour beside it. Under
 * FIGURE_CLIP.mask of the box found, the parts are NOT to be judged from it (the page's exact masks are needed).
 * @param {(img: any, box: any, o?: any) => any} figureCheckLit anim/readable.js
 * @param {Img} img the lit frame at 1x @param {{ name?: string, x?: number, y?: number, vx?: number, vy?: number, w: number, h: number, role?: string }} box
 * @returns {{ name: string, off: boolean, trust: boolean, maskPx: number, report: any, parts: Record<string, { px: number, contrast: number }> }}
 *   off: the box is outside the frame (not judged)
 */
export function figureParts(figureCheckLit, img, box) {
  const b = { x: box.vx ?? box.x ?? 0, y: box.vy ?? box.y ?? 0, w: box.w, h: box.h };
  const off = b.x + b.w <= 0 || b.y + b.h <= 0 || b.x >= img.width || b.y >= img.height || !(b.w >= 4 && b.h >= 8);
  if (off) return { name: String(box.name ?? ''), off: true, trust: false, maskPx: 0, report: null, parts: {} };
  const m = bandMasks(img, b);
  const report = figureCheckLit(img, b, { parts: m.parts, minPart: FIGURE_CLIP.contrast, ...(box.role ? { role: box.role } : {}) });
  /** @type {Record<string, { px: number, contrast: number }>} */ const parts = {};
  let maskPx = 0;
  for (const [name] of FIGURE_BANDS) { const p = report.parts[/** @type {string} */ (name)]; maskPx += m.px[/** @type {string} */ (name)]; parts[/** @type {string} */ (name)] = { px: m.px[/** @type {string} */ (name)], contrast: p ? numOf(p.contrast) : NaN }; }
  return { name: String(box.name ?? ''), off: false, trust: maskPx >= FIGURE_CLIP.mask * Math.round(b.w) * Math.round(b.h), maskPx, report, parts };
}

/** What a lit-check problem is about: its first word ("silhouette: only 30 % …" -> silhouette; head -> face). @param {string} p */
const issueOf = (p) => { const k = String(p).split(':')[0].trim().split(/\s+/)[0].toLowerCase(); return k === 'head' ? 'face' : k; };
const ISSUE_TEXT = /** @type {Record<string, string>} */ ({
  silhouette: 'silhouette melts into what is beside it', value: 'sits on the same value as its surroundings', form: 'is flattened by the light',
  face: 'face does not read (a light washes it, or hair, skin and eye sit on one value)',
});

/**
 * Figures over a whole clip, per state. Each sample is one captured moment: the frame, the actor boxes, the state
 * each actor is in (when the page tells) and, when the page has one, its own lit-frame check of that moment
 * (`page`: __px.figures(), exact silhouettes and faces). Per figure and state:
 *   the lit check   the share of the state's samples in which the silhouette melts, the value or the form fails, or
 *                   the face does not read (a lamp that washes it): from the page's exact check when a sample carries
 *                   it, else from figureCheckLit on the frame (trusted only on a calm background)
 *   per part        the share of samples in which a part is LOST: its colour sits under FIGURE_CLIP.contrast from what
 *                   is behind it, or under half of its usual px show (legs that take the colour of a dark prop). From
 *                   the page's rows when they carry `parts` (figureCheckLit o.parts with part masks), else from the
 *                   box cut into head / body / legs on the frame; on a busy background that cut cannot be trusted and
 *                   the parts are "not measured" (partsFrom 'none')
 * Uses the engine's own checks: figureCheckLit per sample, occlusionOverClip for what shows over time, ribbonCheckLit
 * for cloth tails a sample carries.
 * @param {{ frame: Img, boxes: any[], states?: Record<string, string> | null, page?: any[] | null, t?: number, ribbons?: { name: string, xs: ArrayLike<number>, ys: ArrayLike<number>, n?: number, w?: number, ox?: number, oy?: number }[] }[]} samples
 * @param {{ figureCheckLit: (img: any, box: any, o?: any) => any, occlusionOverClip: (v: ArrayLike<number>, o?: any) => any, ribbonCheckLit?: (img: any, xs: any, ys: any, n: number, o?: any) => any }} fx
 *   the engine's checks (anim/readable.js)
 * @returns {{ samples: number, figures: { name: string, seen: number, off: number, exact: boolean, partsFrom: 'page' | 'bands' | 'none',
 *   states: { state: string, n: number, parts: Record<string, { lost: number, contrast: number, px: number }>, issues: Record<string, number>, face: number, hidden: number, problems: string[] }[] }[],
 *   problems: string[], gap: number, text: string }}
 *   exact: the lit check came from the page (exact masks) · lost: share 0..1 of the state's samples in which the part
 *   is lost · contrast: its median colour distance · issues: share of samples per lit-check problem · face: the face's
 *   share of them · hidden: share of the state's samples the whole figure is hidden (occlusionOverClip) · gap: the
 *   worst share against FIGURE_CLIP.share, in margins
 */
export function figureClip(samples, fx) {
  /** @typedef {{ state: string, t: number, off: boolean, parts: Record<string, { px: number, contrast: number }> | null, px: number, issues: string[], exact: boolean, from: 'page' | 'bands' | 'none' }} Row */
  /** @type {Map<string, Row[]>} */ const by = new Map();
  /** @type {string[]} */ const ribbonProblems = [];
  samples.forEach((s, si) => {
    for (const b of s.boxes || []) {
      const name = String(b.name ?? '');
      if (!name) continue;
      const r = figureParts(fx.figureCheckLit, s.frame, b);
      const pg = Array.isArray(s.page) ? s.page.find((x) => x && x.name === name) : null;
      const pgParts = pg && pg.parts && typeof pg.parts === 'object' && Object.keys(pg.parts).length ? pg.parts : null;
      const off = r.off || (!!pg && numOf(pg.px) === 0);
      /** @type {Record<string, { px: number, contrast: number }> | null} */ let parts = null;
      if (pgParts) { parts = {}; for (const k of Object.keys(pgParts)) parts[k] = { px: numOf(pgParts[k].px), contrast: numOf(pgParts[k].contrast) }; }
      else if (r.trust) parts = r.parts;
      const probs = off ? [] : pg ? (Array.isArray(pg.problems) ? pg.problems : []) : r.trust ? r.report.problems : [];
      const issues = [...new Set(probs.map(issueOf).filter((/** @type {string} */ k) => k in ISSUE_TEXT))];
      if (!by.has(name)) by.set(name, []);
      /** @type {Row[]} */ (by.get(name)).push({ state: (s.states && s.states[name]) || 'all', t: s.t ?? si, off, parts, px: off ? 0 : pg ? numOf(pg.px) : r.report.px, issues, exact: !!pg, from: pgParts ? 'page' : r.trust ? 'bands' : 'none' });
    }
    if (fx.ribbonCheckLit) for (const rb of s.ribbons || []) {
      const r = fx.ribbonCheckLit(s.frame, rb.xs, rb.ys, rb.n ?? rb.xs.length, { w: rb.w, ox: rb.ox, oy: rb.oy });
      if (!r.ok && r.points) ribbonProblems.push(`${rb.name} at sample ${si}: ${Math.round(100 * r.share)} % of its length stands off what is behind it`);
    }
  });
  const med = (/** @type {number[]} */ a) => { const v = a.filter(Number.isFinite).sort((p, q) => p - q); return v.length ? v[v.length >> 1] : NaN; };
  /** @type {string[]} */ const problems = [];
  const figures = [];
  let worst = 0;
  for (const [name, rows] of by) {
    const on = rows.filter((r) => !r.off), withParts = on.filter((r) => r.parts);
    const partNames = [...new Set(withParts.flatMap((r) => Object.keys(/** @type {any} */ (r.parts))))];
    // each part's usual px: the 90th percentile over the clip (the figure in the open)
    /** @type {Record<string, number>} */ const usual = {};
    for (const pn of partNames) { const v = withParts.map((r) => (/** @type {any} */ (r.parts)[pn] ? /** @type {any} */ (r.parts)[pn].px : 0)).sort((p, q) => p - q); usual[pn] = v.length ? v[Math.min(v.length - 1, Math.round(0.9 * (v.length - 1)))] : 0; }
    const states = [];
    for (const st of [...new Set(on.map((r) => r.state))]) {
      const rs = on.filter((r) => r.state === st), rp = rs.filter((r) => r.parts), few = !(rs.length >= 2 || samples.length === 1);
      /** @type {Record<string, { lost: number, contrast: number, px: number }>} */ const parts = {};
      /** @type {string[]} */ const sp = [];
      if (rp.length) for (const pn of partNames) {
        if (!(usual[pn] >= 4)) continue;                                           // the figure has no such part at this size
        const at = (/** @type {Row} */ r) => /** @type {any} */ (r.parts)[pn] || { px: 0, contrast: NaN };
        const seen = fx.occlusionOverClip(rp.map((r) => at(r).px), { expected: usual[pn], under: FIGURE_CLIP.seen, fps: 1, maxRun: Infinity, maxShare: 1 });
        const low = rp.filter((r) => at(r).px >= usual[pn] * FIGURE_CLIP.seen && at(r).contrast < FIGURE_CLIP.contrast).length;
        const lost = (seen.hidden + low) / rp.length, c = med(rp.map((r) => at(r).contrast));
        parts[pn] = { lost: +lost.toFixed(2), contrast: Number.isFinite(c) ? +c.toFixed(2) : NaN, px: Math.round(med(rp.map((r) => at(r).px))) };
        if (lost > FIGURE_CLIP.share && !few) {
          sp.push(`${pn} lost in ${Math.round(100 * lost)} % of its ${rp.length} sample(s) (${seen.hidden ? `${seen.hidden} with under half of its px showing: it takes the colour of what is beside it` : `colour distance ${Number.isFinite(c) ? c.toFixed(2) : '–'} to what is behind it`})`);
          worst = Math.max(worst, lost);
        }
      }
      /** @type {Record<string, number>} */ const issues = {};
      for (const k of Object.keys(ISSUE_TEXT)) {
        const share = rs.filter((r) => r.issues.includes(k)).length / rs.length;
        if (!share) continue;
        issues[k] = +share.toFixed(2);
        if (share > FIGURE_CLIP.share && !few) { sp.push(`${ISSUE_TEXT[k]} in ${Math.round(100 * share)} % of its ${rs.length} sample(s)`); worst = Math.max(worst, share); }
      }
      const occ = fx.occlusionOverClip(rs.map((r) => r.px), { fps: 1, maxRun: Infinity, maxShare: 1 });
      states.push({ state: st, n: rs.length, parts, issues, face: issues.face || 0, hidden: +occ.share.toFixed(2), problems: sp });
      for (const p of sp) problems.push(`${name}${st !== 'all' ? ` [${st}]` : ''}: ${p}`);
    }
    const from = on.some((r) => r.from === 'page') ? 'page' : on.some((r) => r.from === 'bands') ? 'bands' : 'none';
    figures.push({ name, seen: on.length, off: rows.length - on.length, exact: on.some((r) => r.exact), partsFrom: /** @type {'page' | 'bands' | 'none'} */ (from), states });
  }
  for (const p of ribbonProblems) problems.push(`cloth ${p}`);
  if (ribbonProblems.length) worst = Math.max(worst, 1);
  return { samples: samples.length, figures, problems, gap: +(problems.length ? Math.max(0.01, (worst - FIGURE_CLIP.share) / FIGURE_CLIP.share) : -1).toFixed(3), text: problems.slice(0, 3).join('; ') };
}

/**
 * One figure of figureClip as text: per state its samples, the lit-check problems by share and the parts
 * ("hero (exact masks): [run x3] ok · [idle x6] face 50 %; parts not measured (busy background: the page's part masks are needed)").
 * @param {ReturnType<typeof figureClip>['figures'][number]} g
 */
export function clipLine(g) {
  const st = g.states.map((s) => {
    const iss = Object.entries(s.issues).map(([k, v]) => `${k} ${Math.round(100 * v)} %`), parts = Object.entries(s.parts).map(([pn, q]) => `${pn} ${Number.isFinite(q.contrast) ? q.contrast.toFixed(2) : '–'}${q.lost > 0 ? ` (lost ${Math.round(100 * q.lost)} %)` : ''}`);
    return `${s.state === 'all' ? `x${s.n}` : `[${s.state} x${s.n}]`} ${[iss.join(', ') || 'ok', parts.join(', ')].filter(Boolean).join('; ')}${s.hidden > 0 ? `; hidden ${Math.round(100 * s.hidden)} %` : ''}`;
  });
  return `${g.name} (${g.exact ? 'exact masks' : 'no masks: a hint'}): ${st.join(' · ') || 'not in the frame'}${g.partsFrom === 'none' && g.seen ? '; parts not measured (busy background: the page\'s part masks are needed)' : ''}${g.off ? `; ${g.off} sample(s) off screen` : ''}`;
}
