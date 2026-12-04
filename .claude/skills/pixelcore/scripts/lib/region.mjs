// @ts-check
// lib/region — what a REGION of a picture is made of, read from its px: not only its mean tone, but which way its
// edges run, how large its marks are, how much of it lies in shade, how much is hot highlight and how much is 1 px
// line. Two regions with the same mean colour and edge density can still be different materials; these numbers tell
// them apart, at any frame size and for any picture (a render, a pixel-art reference, a photo, a sketch).
//
//   regionRead(img, box)                 one region of one picture
//   regionCompare(render, ref, plan)     every named region of a plan: the worst number and the primitive that moves it
//   objectRepetition(img, plan)          whole shapes of one group that came out as twins
//   stampedObjects(img)                  the same, with no plan: areas that repeat px for px at an offset
//   figureRead(img, box)                 does a figure of ANY body plan separate from what is behind it, part by part
//
// All lengths are reported in UNITS: px as at a frame whose shorter side is 360 (core/scale.js), so a 320x180 render
// and a 1280x720 reference give the same numbers for the same picture.

import { resizeBox, resizeNearest, rgbToOklab } from './image.mjs';
import { patternMark } from '../../assets/engine/paint/form-material.js';

/** Limits of the reads. side: the shorter side every picture is brought to · edge: the Oklab L step that counts as an
 *  edge · the margins of regionCompare (one margin = "a viewer sees the difference") */
export const REGION = Object.freeze({ side: 360, edge: 0.04, dirDeg: 25, mark: 1.6, shade: 18, L: 8, hue: 30, density: 2, hair: 6, coherent: 0.35, twoTone: 0.55 });

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} Img */
/** @typedef {{ L: number, chroma: number, hue: number | null, edgeDir: number | null, edgeCoherence: number, edgeDensity: number, markSize: number,
 *   markW: number, markH: number, shadeShare: number, twoTone: number, glossShare: number, hairShare: number, contrast: number, px: number }} RegionRead
 *   L, chroma, contrast ×100 · hue, edgeDir degrees (edgeDir: 0 = edges run level, 90 = upright, 45 = rising to the right; null when the region has no
 *   direction) · edgeDensity, shadeShare, glossShare, hairShare in % of the region · markSize, markW, markH in units */

/**
 * Bring a picture to the common size (shorter side REGION.side): box-shrunk when larger, nearest when smaller.
 * @param {Img} img @param {number} [side] @returns {Img}
 */
export function normalise(img, side = REGION.side) {
  const s = Math.min(img.width, img.height);
  if (s === side) return img;
  const w = Math.max(1, Math.round((img.width * side) / s)), h = Math.max(1, Math.round((img.height * side) / s));
  return s > side ? resizeBox(/** @type {any} */ (img), w, h) : resizeNearest(/** @type {any} */ (img), w, h);
}

/** Oklab planes of a picture. @param {Img} img @returns {{ w: number, h: number, L: Float32Array, a: Float32Array, b: Float32Array }} */
export function labPlanes(img) {
  const w = img.width, h = img.height, n = w * h, L = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), d = img.data;
  let last = -1, l0 = 0, a0 = 0, b0 = 0;
  for (let i = 0, s = 0; i < n; i++, s += 4) {
    const key = (d[s] << 16) | (d[s + 1] << 8) | d[s + 2];
    if (key !== last) { [l0, a0, b0] = rgbToOklab(d[s], d[s + 1], d[s + 2]); last = key; }
    L[i] = l0; a[i] = a0; b[i] = b0;
  }
  return { w, h, L, a, b };
}

const HIST = new Uint32Array(64);

/**
 * The read of a px rect of Oklab planes (optionally only the px for which `inside(i)` holds).
 * @param {{ w: number, h: number, L: Float32Array, a: Float32Array, b: Float32Array }} P @param {number} x0 @param {number} y0 @param {number} bw @param {number} bh
 * @param {((i: number) => boolean) | null} [inside] @param {number} [unit] px of P per unit (shorter side / 360)
 * @returns {RegionRead}
 */
export function readRect(P, x0, y0, bw, bh, inside = null, unit = 1) {
  const { w, h, L } = P;
  // the far corner from the UNCLAMPED rect: a box that starts left of the picture is cut, not moved
  const x1 = Math.min(w, Math.round(x0 + bw)), y1 = Math.min(h, Math.round(y0 + bh)), E = REGION.edge;
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
  let n = 0, sL = 0, sA = 0, sB = 0, sL2 = 0, jxx = 0, jyy = 0, jxy = 0, edges = 0, hair = 0;
  HIST.fill(0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x;
    if (inside && !inside(i)) continue;
    const l = L[i];
    n++; sL += l; sL2 += l * l; sA += P.a[i]; sB += P.b[i];
    HIST[Math.min(63, Math.max(0, (l * 64) | 0))]++;
    const xl = x > x0 ? L[i - 1] : l, xr = x < x1 - 1 ? L[i + 1] : l, yu = y > y0 ? L[i - w] : l, yd = y < y1 - 1 ? L[i + w] : l;
    const gx = (xr - xl) * 0.5, gy = (yd - yu) * 0.5, m = Math.max(Math.abs(xr - l), Math.abs(l - xl), Math.abs(yd - l), Math.abs(l - yu));
    if (m > E) { edges++; jxx += gx * gx; jyy += gy * gy; jxy += gx * gy; }
    // a 1 px line: the px steps off BOTH opposite neighbours the same way
    const dl = l - xl, dr = l - xr, du = l - yu, dd = l - yd;
    if ((Math.abs(dl) > E && Math.abs(dr) > E && dl * dr > 0) || (Math.abs(du) > E && Math.abs(dd) > E && du * dd > 0)) hair++;
  }
  if (!n) return { L: NaN, chroma: 0, hue: null, edgeDir: null, edgeCoherence: 0, edgeDensity: 0, markSize: 0, markW: 0, markH: 0, shadeShare: 0, twoTone: 0, glossShare: 0, hairShare: 0, contrast: 0, px: 0 };
  const mL = sL / n, mA = sA / n, mB = sB / n, sd = Math.sqrt(Math.max(0, sL2 / n - mL * mL)), chroma = Math.hypot(mA, mB);
  // direction the edges RUN (perpendicular to the mean gradient), y up
  const tr = jxx + jyy, coh = tr > 1e-9 ? Math.hypot(jxx - jyy, 2 * jxy) / tr : 0;
  let dir = null;
  if (edges >= 8 && coh >= 0.12) {
    const g = 0.5 * Math.atan2(2 * jxy, jxx - jyy);            // gradient axis, y down
    let d = (((-g * 180) / Math.PI + 90) % 180 + 180) % 180;    // edges run at 90° to it; flip y
    if (d > 179.5) d = 0;
    dir = Math.round(d);
  }
  // marks: the area-weighted median run between edges, along rows and along columns
  const runs = (/** @type {boolean} */ horiz) => {
    /** @type {number[]} */ const lens = [];
    let total = 0;
    const A = horiz ? y1 - y0 : x1 - x0, B = horiz ? x1 - x0 : y1 - y0;
    for (let a = 0; a < A; a++) {
      let run = 0, open = false, prev = 0;
      for (let b = 0; b < B; b++) {
        const x = horiz ? x0 + b : x0 + a, y = horiz ? y0 + a : y0 + b, i = y * w + x;
        if (inside && !inside(i)) { run = 0; open = false; continue; }
        const l = L[i], step = b > 0 && Math.abs(l - prev) > E;
        prev = l;
        if (step) { if (open && run > 0) { lens.push(run); total += run; } run = 1; open = true; } else run++;
      }
    }
    if (!lens.length) return 0;
    lens.sort((p, q) => p - q);
    let acc = 0;
    for (const v of lens) { acc += v; if (acc >= total / 2) return v; }
    return lens[lens.length - 1];
  };
  const mw = runs(true) / unit, mh = runs(false) / unit;
  // shade share: Otsu's cut of the L histogram, and how two-toned the region is (0 one tone … 1 two flat tones)
  let best = 0, cut = 0, w0 = 0, s0 = 0, sAll = 0;
  for (let k = 0; k < 64; k++) sAll += k * HIST[k];
  for (let k = 0; k < 63; k++) {
    w0 += HIST[k]; s0 += k * HIST[k];
    if (!w0 || w0 === n) continue;
    const m0 = s0 / w0, m1 = (sAll - s0) / (n - w0), v = (w0 / n) * (1 - w0 / n) * (m0 - m1) * (m0 - m1);
    if (v > best) { best = v; cut = k; }
  }
  let below = 0, hot = 0, vAll = 0;
  const mk = sAll / n, hotAt = Math.max(mL + Math.max(0.16, 2 * sd), 0.6);
  for (let k = 0; k < 64; k++) { vAll += HIST[k] * (k - mk) * (k - mk); if (k <= cut) below += HIST[k]; if ((k + 0.5) / 64 > hotAt) hot += HIST[k]; }
  const two = vAll > 0 ? best / (vAll / n) : 0;
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  return { L: r1(mL * 100), chroma: r1(chroma * 100), hue: chroma >= 0.02 ? Math.round(((Math.atan2(mB, mA) * 180) / Math.PI + 360) % 360) : null,
    edgeDir: dir, edgeCoherence: +coh.toFixed(2), edgeDensity: r1((100 * edges) / n), markSize: r1(mw && mh ? Math.sqrt(mw * mh) : mw || mh), markW: r1(mw), markH: r1(mh),
    shadeShare: sd < 0.015 ? 0 : r1((100 * below) / n), twoTone: +two.toFixed(2), glossShare: r1((100 * hot) / n), hairShare: r1((100 * hair) / n), contrast: r1(sd * 100), px: n };
}

/**
 * Read one region of a picture. @param {Img} img @param {number[]} box [x, y, w, h] as fractions of the picture
 * @param {{ side?: number }} [o] @returns {RegionRead}
 */
export function regionRead(img, box, o = {}) {
  const N = normalise(img, o.side ?? REGION.side), P = labPlanes(N);
  return readRect(P, box[0] * N.width, box[1] * N.height, box[2] * N.width, box[3] * N.height, null, Math.min(N.width, N.height) / REGION.side);
}

const angDiff = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ mod) => { const d = Math.abs(a - b) % mod; return Math.min(d, mod - d); };

/**
 * One region against its reference read: the gap of every number in margins (> 1 = a viewer sees it), the worst one
 * and the primitive that moves it. Never a subject: the hint names a form, a pattern, a material or a light control.
 * @param {RegionRead} now @param {RegionRead} ref
 * @returns {{ worst: 'edgeDir' | 'markSize' | 'shadeShare' | 'L' | 'hue' | 'edgeDensity' | 'hairShare', gap: number, now: number | null, ref: number | null, hint: string, gaps: Record<string, number> }}
 */
export function regionGap(now, ref) {
  /** @type {Record<string, number>} */ const g = { edgeDir: 0, markSize: 0, shadeShare: 0, L: 0, hue: 0, edgeDensity: 0, hairShare: 0 };
  const textured = ref.edgeDensity >= 3;
  if (textured && ref.edgeDir != null && ref.edgeCoherence >= REGION.coherent) {
    g.edgeDir = now.edgeDir == null || now.edgeCoherence < REGION.coherent * 0.5 ? 1.2 : angDiff(now.edgeDir, ref.edgeDir, 180) / REGION.dirDeg;
  }
  if (textured && ref.markSize > 0) g.markSize = now.markSize > 0 && now.edgeDensity >= 1 ? Math.abs(Math.log2(now.markSize / ref.markSize)) / Math.log2(REGION.mark) : 1.5;
  if (ref.twoTone >= REGION.twoTone && ref.contrast >= 3) g.shadeShare = Math.abs(now.shadeShare - ref.shadeShare) / REGION.shade + (now.contrast < ref.contrast * 0.4 ? 0.6 : 0);
  g.L = Math.abs(now.L - ref.L) / REGION.L;
  if (now.hue != null && ref.hue != null && ref.chroma >= 3 && now.chroma >= 3) g.hue = angDiff(now.hue, ref.hue, 360) / REGION.hue;
  if (ref.edgeDensity >= 1 || now.edgeDensity >= 4) g.edgeDensity = Math.abs(Math.log2((now.edgeDensity + 1) / (ref.edgeDensity + 1))) / Math.log2(REGION.density);
  g.hairShare = Math.abs(now.hairShare - ref.hairShare) / REGION.hair;
  let worst = /** @type {keyof typeof g} */ ('L');
  for (const k of Object.keys(g)) if (g[k] > g[worst]) worst = k;
  const n = /** @type {any} */ (now)[worst], r = /** @type {any} */ (ref)[worst];
  const more = n > r;
  const hint = worst === 'edgeDir' ? (now.edgeDir == null ? `its edges run every way, the reference's run at ${ref.edgeDir}°: give the material a pattern with one direction, in the form's own u, v`
    : `edges run ${now.edgeDir}°, the reference ${ref.edgeDir}°: give the form a pitch or a yaw (a plane form), or turn the pattern's \`along\``)
    : worst === 'markSize' ? (now.markSize > 0 && now.edgeDensity >= 1 ? `marks are ${now.markSize} units, the reference ${ref.markSize}: make the pattern's cell ${(ref.markSize / now.markSize).toFixed(1)}x`
      : `no marks, the reference has marks of ${ref.markSize} units: give the material a pattern at that cell`)
      : worst === 'shadeShare' ? `shade covers ${now.shadeShare} % of it, the reference ${ref.shadeShare} %${now.contrast < ref.contrast * 0.4 ? ' and it is nearly one tone' : ''}: move the form's band cut (a round or ridged form), or turn the key toward ${more ? 'it' : 'its side'}`
        : worst === 'L' ? `it is ${Math.abs(n - r).toFixed(0)} L ${more ? 'lighter' : 'darker'} than the reference: move the material's body step, then the plane's haze share or fill`
          : worst === 'hue' ? `its hue is ${angDiff(n, r, 360)}° off (${n}° against ${r}°): take the ramp nearer the reference's, or the colour of the light that reaches it`
            : worst === 'edgeDensity' ? `${more ? 'more' : 'fewer'} edges than the reference (${n} % against ${r} % of its px): ${more ? 'lower the pattern\'s joint contrast or wear, or the plane\'s detail' : 'add a pattern or wear, or raise the plane\'s detail'}`
              : `1 px lines are ${n} % of it, the reference ${r} %: ${more ? 'drop joints and cracks at this size (level of detail)' : 'add the thin marks: joints, a rim, a crease'}`;
  return { worst: /** @type {any} */ (worst), gap: +g[worst].toFixed(2), now: n ?? null, ref: r ?? null, hint, gaps: g };
}

/** px rect of a plan region on a picture. @param {{ box: number[] }} region @param {Img} img @param {number[]} [view] the part of the scene the picture shows, in scene fractions */
function regionRect(region, img, view = [0, 0, 1, 1]) {
  const b = region.box;
  return [((b[0] - view[0]) / view[2]) * img.width, ((b[1] - view[1]) / view[3]) * img.height, (b[2] / view[2]) * img.width, (b[3] / view[3]) * img.height];
}

/**
 * What the plan itself says a region should read as, where there is no reference picture: the tone of its shape's
 * material and the size of its pattern. @param {any} plan @param {{ shape?: string }} region @returns {Partial<RegionRead> | null}
 */
export function regionExpect(plan, region) {
  const s = (plan.shapes || []).find((/** @type {any} */ x) => x.id === region.shape);
  if (!s) return null;
  const m = s.material || {}, ramp = Array.isArray(m.ramp) ? m.ramp : (plan.palette?.ramps || {})[m.ramp];
  /** @type {Partial<RegionRead>} */ const e = {};
  if (ramp && ramp.length) { const c = ramp[Math.max(0, Math.min(ramp.length - 1, m.body ?? (ramp.length >> 1)))]; e.L = Math.round(rgbToOklab((c >> 16) & 255, (c >> 8) & 255, c & 255)[0] * 1000) / 10; }
  // (a plan's cell is the SHORT side of the kind's unit; marks are measured as the mean of their two sides)
  if (m.pattern && m.pattern.cell > 0 && m.pattern.kind !== 'none') e.markSize = Math.round(patternMark(m.pattern.kind, m.pattern.cell) * REGION.side * 10) / 10;
  return e;
}

/**
 * Every named region of a plan, the render against the reference (or, with no reference, against what the plan says).
 * @param {Img} render @param {Img | null} ref @param {any} plan
 * @param {{ view?: number[], refView?: number[], side?: number }} [o] view: the part of the scene the render shows (scene fractions; default all
 *   of it) · refView: the part the reference shows (default: the same view). A region that lies outside the view is left out.
 * @returns {{ name: string, shape: string, worst: string, gap: number, ok: boolean, now: number | null, ref: number | null, hint: string, read: RegionRead, refRead: RegionRead | null, box: number[] }[]}
 *   worst gap first
 */
export function regionCompare(render, ref, plan, o = {}) {
  const side = o.side ?? REGION.side, R = normalise(render, side), PR = labPlanes(R), F = ref ? normalise(ref, side) : null, PF = F ? labPlanes(F) : null;
  const unit = (/** @type {Img} */ im) => Math.min(im.width, im.height) / REGION.side;
  const rows = [];
  for (const rg of plan.regions || []) {
    const a = regionRect(rg, R, o.view);
    // a region the frame does not show (under a third of it in view) is not judged
    const vis = Math.max(0, Math.min(a[0] + a[2], R.width) - Math.max(a[0], 0)) * Math.max(0, Math.min(a[1] + a[3], R.height) - Math.max(a[1], 0));
    if (!(vis >= (a[2] * a[3]) / 3)) continue;
    const now = readRect(PR, a[0], a[1], a[2], a[3], null, unit(R));
    if (!now.px) continue;
    /** @type {RegionRead | null} */ let refRead = null;
    let res;
    if (F && PF) {
      const b = regionRect(rg, F, o.refView ?? o.view);
      refRead = readRect(PF, b[0], b[1], b[2], b[3], null, unit(F));
      res = regionGap(now, refRead);
    } else {
      const e = regionExpect(plan, rg) || {};
      const gL = e.L != null ? Math.abs(now.L - e.L) / (REGION.L * 2.5) : 0;            // the light moves a tone: a wide margin
      const gM = e.markSize ? (now.edgeDensity >= 1 && now.markSize > 0 ? Math.abs(Math.log2(now.markSize / e.markSize)) / Math.log2(REGION.mark * 1.5) : 1.5) : 0;
      const gF = now.contrast < 1.5 && now.px > 400 ? 1.1 : 0;                           // one flat tone over a large region
      const worst = gM >= gL && gM >= gF ? 'markSize' : gF >= gL ? 'shadeShare' : 'L';
      res = { worst, gap: +Math.max(gL, gM, gF).toFixed(2), now: worst === 'markSize' ? now.markSize : worst === 'L' ? now.L : now.shadeShare, ref: worst === 'markSize' ? e.markSize ?? null : worst === 'L' ? e.L ?? null : null,
        hint: worst === 'markSize' ? (now.edgeDensity >= 1 ? `marks are ${now.markSize} units, the plan's pattern makes marks of ${e.markSize}: the pattern is drawn at another size than planned (check the form's du, dv)` : `the plan gives it a pattern of ${e.markSize} units and none shows: the joints fell under the level of detail, or the light flattens them`)
          : worst === 'shadeShare' ? 'it is one flat tone: give it a form (round, ridged, a pitched plane) or a pattern so the light has something to model'
            : `it reads ${now.L} L, its material's body tone is ${e.L}: the light or the haze moves it ${now.L > (e.L ?? 0) ? 'up' : 'down'}; check the plane's haze share, the fill and the key` };
    }
    rows.push({ name: rg.name, shape: rg.shape ?? '', worst: res.worst, gap: res.gap, ok: res.gap <= 1, now: res.now, ref: res.ref, hint: res.hint, read: now, refRead, box: rg.box });
  }
  return rows.sort((p, q) => q.gap - p.gap);
}

// ---------------------------------------------------------------- whole objects that repeat

/** Limits of the object rows: a pair is TWINS when their 12x12 value signatures correlate past `corr`, their sizes are
 *  within `size` and their aspects within `aspect`; a group is flagged when `share` of it (3 or more) are twins.
 *  stampedObjects: block = a block's side in units · stamp: twins nearer than block x stamp are a texture · area: the
 *  smallest copy that counts, as the side of a square in units · join: blocks of one offset lie together when they are
 *  within this many blocks · agree: the share of a copy's px that must match · share100: % of the frame that flags, or copyShare % when one area
 *  stands at `copies` places or more ·
 *  period: an area that maps onto itself at an offset up to this many units is a lattice (a material), not a stamp ·
 *  lattice: the share of an area's edge px that must land on like edge px for that. */
export const OBJECTS = Object.freeze({ grid: 12, corr: 0.9, size: 0.18, aspect: 0.15, share: 0.5, min: 3, block: 12, stamp: 1.5, area: 26, join: 2, agree: 0.92, share100: 4, copies: 3, copyShare: 1.5, period: 44, lattice: 0.55 });

/** Bounding box of a ShapeDesc in scene fractions. @param {any} d @returns {number[] | null} */
export function shapeBox(d) {
  if (!d) return null;
  if (Array.isArray(d.box)) return d.box.slice(0, 4);
  if (Array.isArray(d.outline) && d.outline.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of d.outline) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  return null;
}

/** z-scored value signature of a px rect (grid × grid cell means), or null when it is flat. */
function signature(/** @type {{ w: number, h: number, L: Float32Array }} */ P, /** @type {number[]} */ r, /** @type {number} */ G) {
  const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(P.w, Math.ceil(r[0] + r[2])), y1 = Math.min(P.h, Math.ceil(r[1] + r[3]));
  if (x1 - x0 < 3 || y1 - y0 < 3) return null;
  const s = new Float32Array(G * G), c = new Uint32Array(G * G);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = Math.min(G - 1, (((y - y0) * G) / (y1 - y0)) | 0) * G + Math.min(G - 1, (((x - x0) * G) / (x1 - x0)) | 0);
    s[k] += P.L[y * P.w + x]; c[k]++;
  }
  let m = 0, v = 0;
  for (let k = 0; k < s.length; k++) { s[k] = c[k] ? s[k] / c[k] : 0; m += s[k]; }
  m /= s.length;
  for (let k = 0; k < s.length; k++) { s[k] -= m; v += s[k] * s[k]; }
  v = Math.sqrt(v / s.length);
  if (v < 0.01) return null;
  for (let k = 0; k < s.length; k++) s[k] /= v;
  return s;
}

/**
 * Whole shapes of one `group` that came out as twins: the same silhouette, size and inner values (a mirror image
 * counts). A set of buildings, trunks, crates or stones passes when its members differ as wholes, not when each is
 * made of many colours.
 * @param {Img} img @param {any} plan @param {{ view?: number[] }} [o]
 * @returns {{ groups: { group: string, n: number, twins: number, share: number, ids: string[], flagged: boolean }[], text: string }}
 */
export function objectRepetition(img, plan, o = {}) {
  const N = normalise(img), P = labPlanes(N), G = OBJECTS.grid;
  /** @type {Map<string, { id: string, r: number[], sig: Float32Array | null }[]>} */ const by = new Map();
  for (const s of plan.shapes || []) {
    if (!s.group) continue;
    const b = shapeBox(s.shape);
    if (!b) continue;
    const r = regionRect({ box: b }, N, o.view);
    if (!by.has(s.group)) by.set(s.group, []);
    /** @type {any} */ (by.get(s.group)).push({ id: s.id, r, sig: signature(P, r, G) });
  }
  const groups = [];
  for (const [group, list] of by) {
    const n = list.length, par = list.map((_, i) => i);
    const find = (/** @type {number} */ i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const A = list[i], B = list[j];
      if (!A.sig || !B.sig) continue;
      if (Math.abs(Math.log(A.r[2] * A.r[3]) - Math.log(B.r[2] * B.r[3])) > OBJECTS.size * 2) continue;
      if (Math.abs(Math.log(A.r[2] / A.r[3]) - Math.log(B.r[2] / B.r[3])) > OBJECTS.aspect) continue;
      let c = 0, cm = 0;
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { c += A.sig[y * G + x] * B.sig[y * G + x]; cm += A.sig[y * G + x] * B.sig[y * G + G - 1 - x]; }
      if (Math.max(c, cm) / (G * G) >= OBJECTS.corr) par[find(i)] = find(j);
    }
    const size = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); size.set(r, (size.get(r) || 0) + 1); }
    let big = 0, root = -1;
    for (const [r, c] of size) if (c > big) { big = c; root = r; }
    const twins = big > 1 ? big : 0;
    groups.push({ group, n, twins, share: n ? +(twins / n).toFixed(2) : 0, ids: twins ? list.filter((_, i) => find(i) === root).map((x) => x.id) : [], flagged: n >= OBJECTS.min && twins >= OBJECTS.min && twins / n >= OBJECTS.share });
  }
  groups.sort((p, q) => q.share - p.share);
  const bad = groups.filter((g) => g.flagged);
  return { groups, text: bad.map((g) => `${g.twins} of the ${g.n} shapes of group "${g.group}" are twins (${g.ids.slice(0, 5).join(', ')}): vary each as a whole — silhouette first (height, width, lean, a part added or left out), then tone; one recipe with its own seed per instance`).join('; ') };
}

/**
 * With no plan: areas that repeat at an offset, the mark of one object drawn once and stamped. Every block of the
 * picture is reduced to which of its cells are lighter than its own mean (so a lamp or a haze over one copy does not
 * hide the match). A block says something only when it has structure BOTH ways (a corner, a joint, a notch): a block
 * on a straight edge matches every other block along that edge and is left out. A block with a twin within its own
 * neighbourhood belongs to a TEXTURE (the cells of a tiled material) and is left out too, at every offset. The blocks
 * left vote for the offset of their twins; the blocks of one offset that lie together span an AREA (their bounding
 * box: the corners of an object span the object), and the area counts as a copy when it is large enough to be a thing
 * (OBJECTS.area units on a side as a square) and the whole of it agrees, px for px, with the place the offset points
 * at. Two different objects that share one corner give a small area and are not copies. An area that maps onto
 * itself at a short offset (OBJECTS.period) is a lattice — panes, courses, a grid of like cells — and is left out.
 * @param {Img} img @param {{ block?: number, minShare?: number }} [o] block: side of a block in units (default 12) ·
 *   minShare: flag at this % of the frame alone (default: OBJECTS.share100, or OBJECTS.copyShare with OBJECTS.copies places)
 * @returns {{ share: number, sets: { dx: number, dy: number, px: number, box: number[] }[], copies: number, flagged: boolean, text: string }}
 *   share: % of the frame that is a copy of another part of it · sets: the offsets (units) and the area each carries
 *   (box = [x, y, w, h] of the first copy, fractions) · copies: the most copies of one area
 */
export function stampedObjects(img, o = {}) {
  const N = normalise(img), P = labPlanes(N), W = P.w, H = P.h, L = P.L;
  const B = Math.max(8, Math.round(o.block ?? OBJECTS.block) & ~3), C = 4, cs = B / C;
  // integral image of L
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += L[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const sum = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => I[(y + h) * (W + 1) + x + w] - I[y * (W + 1) + x + w] - I[(y + h) * (W + 1) + x] + I[y * (W + 1) + x];
  /** @type {Map<number, number[]>} */ const seen = new Map();
  const nx = W - B + 1, ny = H - B + 1, cell = new Int8Array(C * C);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const m = sum(x, y, B, B) / (B * B);
    let key = 0, ones = 0, dev = 0;
    for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
      const v = sum(x + cx * cs, y + cy * cs, cs, cs) / (cs * cs) - m, t = v > 0.012 ? 2 : v < -0.012 ? 0 : 1;
      dev += Math.abs(v);
      cell[cy * C + cx] = t;
      key = key * 3 + t;
      if (t !== 1) ones++;
    }
    if (ones < 6 || dev / (C * C) < 0.015) continue;                  // a flat or nearly flat block says nothing
    // structure both ways: its rows are not all alike and its columns are not all alike (else it sits on a straight edge)
    let rowsAlike = true, colsAlike = true;
    for (let k = C; k < C * C && rowsAlike; k++) if (cell[k] !== cell[k - C]) rowsAlike = false;
    for (let cy = 0; cy < C && colsAlike; cy++) for (let cx = 1; cx < C; cx++) if (cell[cy * C + cx] !== cell[cy * C]) { colsAlike = false; break; }
    if (rowsAlike || colsAlike) continue;
    let list = seen.get(key);
    if (!list) { list = []; seen.set(key, list); }
    if (list.length < 96) list.push(y * W + x);
  }
  // do two blocks agree in value pattern on the px, not only in their 16 cells
  const agree = (/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by) => {
    let c = 0, sa = 0, sb = 0, saa = 0, sbb = 0;
    for (let v = 0; v < B; v += 2) for (let u = 0; u < B; u += 2) { const p = L[(ay + v) * W + ax + u], q = L[(by + v) * W + bx + u]; c += p * q; sa += p; sb += q; saa += p * p; sbb += q * q; }
    const k = (B / 2) * (B / 2), cov = c / k - (sa / k) * (sb / k), va = saa / k - (sa / k) ** 2, vb = sbb / k - (sb / k) ** 2;
    return va > 1e-5 && vb > 1e-5 && cov / Math.sqrt(va * vb) >= 0.93;
  };
  // a block with a twin in its own neighbourhood is part of a texture
  const near = B * OBJECTS.stamp, tex = new Uint8Array(W * H);
  for (const list of seen.values()) {
    if (list.length < 2) continue;
    const full = list.length >= 96;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const ax = list[i] % W, ay = (list[i] / W) | 0, bx = list[j] % W, by = (list[j] / W) | 0, dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
      if (dx >= near || dy >= near || (dx < 2 && dy < 2)) continue;   // far apart, or the same block one px on
      if (full || agree(ax, ay, bx, by)) { tex[list[i]] = 1; tex[list[j]] = 1; }
    }
    if (full) for (const p of list) tex[p] = 1;                        // a pattern seen that often is a texture
  }
  /** @type {Map<number, number[]>} offset → positions of the first copy */ const votes = new Map();
  for (const list of seen.values()) {
    if (list.length < 2 || list.length >= 96) continue;
    for (let i = 0; i < list.length; i++) {
      if (tex[list[i]]) continue;
      for (let j = i + 1; j < list.length; j++) {
        if (tex[list[j]]) continue;
        const ax = list[i] % W, ay = (list[i] / W) | 0, bx = list[j] % W, by = (list[j] / W) | 0, dx = bx - ax, dy = by - ay;
        if (Math.abs(dx) < near && Math.abs(dy) < near) continue;
        if (!agree(ax, ay, bx, by)) continue;
        const off = (dy + H) * (2 * W) + dx + W;
        let v = votes.get(off);
        if (!v) { v = []; votes.set(off, v); }
        v.push(list[i]);
      }
    }
  }
  const unit = Math.min(W, H) / REGION.side, minPx = (OBJECTS.area * unit) ** 2, G = B, gw = Math.ceil(W / G), gh = Math.ceil(H / G);
  const sets = [], cover = new Uint8Array(W * H), grid = new Int32Array(gw * gh), stack = new Int32Array(gw * gh);
  // nearest offsets first: an area that maps onto ITSELF at a short offset is a lattice (panes, courses, a grid of
  // like cells), and its px are then left out at every longer offset too (the multiples of its period)
  const lattice = new Uint8Array(W * H), texMax = OBJECTS.period * unit;
  // is an area a lattice in itself? Its edge px that run ACROSS a direction (a step of L along it) land on like edge
  // px of the same value when the area is moved by one short offset along that direction: courses, panes, a grid of
  // like cells, whatever their tones. (An edge that runs ALONG the move lands on itself for any thing, so it does
  // not count.) A thing that is not periodic puts its edges on plain px when it is moved.
  const ex = new Uint8Array(W * H), ey = new Uint8Array(W * H);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const i = y * W + x; if (Math.abs(L[i] - L[i + 1]) > 0.03) ex[i] = 1; if (Math.abs(L[i] - L[i + W]) > 0.03) ey[i] = 1; }
  const periodic = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) => {
    const smin = Math.max(3, Math.round(4 * unit)), smax = Math.round(texMax);
    for (let axis = 0; axis < 2; axis++) {
      const E = axis ? ey : ex;
      let ne = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) ne += E[y * W + x];
      if (ne < 12) continue;
      for (let sft = smin; sft <= smax; sft++) {
        const ox = axis ? 0 : sft, oy = axis ? sft : 0;
        if (x1 + ox > W || y1 + oy > H) break;
        let hit = 0, seen = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = y * W + x;
          if (!E[i]) continue;
          seen++;
          if (E[i + oy * W + ox] && Math.abs(L[i] - L[i + oy * W + ox]) <= 0.05) hit++;
          if (seen - hit > ne * (1 - OBJECTS.lattice)) { y = y1; break; }
        }
        if (hit >= ne * OBJECTS.lattice) return true;
      }
    }
    return false;
  };
  const order = [...votes].filter(([, list]) => list.length >= 4).map(([off, list]) => ({ dx: (off % (2 * W)) - W, dy: ((off / (2 * W)) | 0) - H, list }))
    .sort((p, q) => Math.max(Math.abs(p.dx), Math.abs(p.dy)) - Math.max(Math.abs(q.dx), Math.abs(q.dy)));
  for (const { dx, dy, list } of order) {
    // the blocks of this offset that lie together: coarse cells joined across one empty cell (an object's corners
    // are joined through its plain inside only when it is small: a larger object joins through its own details)
    grid.fill(0);
    for (const p of list) grid[Math.min(gh - 1, ((((p / W) | 0) + B / 2) / G) | 0) * gw + Math.min(gw - 1, (((p % W) + B / 2) / G) | 0)] = -1;
    let label = 0;
    /** @type {number[][]} */ const boxes = [];
    for (let s0 = 0; s0 < grid.length; s0++) {
      if (grid[s0] !== -1) continue;
      label++;
      let top = 0; stack[top++] = s0; grid[s0] = label;
      while (top) {
        const c = stack[--top], cx = c % gw, cy = (c / gw) | 0;
        for (let v = -OBJECTS.join; v <= OBJECTS.join; v++) for (let u = -OBJECTS.join; u <= OBJECTS.join; u++) {
          const xx = cx + u, yy = cy + v;
          if (xx < 0 || yy < 0 || xx >= gw || yy >= gh || grid[yy * gw + xx] !== -1) continue;
          grid[yy * gw + xx] = label; stack[top++] = yy * gw + xx;
        }
      }
      boxes.push([W, H, 0, 0, 0]);
    }
    for (const p of list) {
      const ax = p % W, ay = (p / W) | 0, b = boxes[grid[Math.min(gh - 1, ((ay + B / 2) / G) | 0) * gw + Math.min(gw - 1, ((ax + B / 2) / G) | 0)] - 1];
      if (ax < b[0]) b[0] = ax; if (ay < b[1]) b[1] = ay; if (ax + B > b[2]) b[2] = ax + B; if (ay + B > b[3]) b[3] = ay + B; b[4]++;
    }
    for (const b of boxes) {
      const [x0, y0, x1, y1] = b, bw = x1 - x0, bh = y1 - y0;
      if (bw * bh < minPx || x0 + dx < 0 || y0 + dy < 0 || x1 + dx > W || y1 + dy > H) continue;
      // the whole area agrees with the place the offset points at (its own mean taken out: a haze or a light over one copy)
      let ma = 0, mb = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { ma += L[y * W + x]; mb += L[(y + dy) * W + x + dx]; }
      ma /= bw * bh; mb /= bw * bh;
      let same = 0, va = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = L[y * W + x] - ma, q = L[(y + dy) * W + x + dx] - mb; if (Math.abs(p - q) <= 0.03) same++; va += p * p; }
      if (same < bw * bh * OBJECTS.agree || va / (bw * bh) < 1e-4) continue;
      if (periodic(x0, y0, x1, y1)) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) lattice[y * W + x] = 1; continue; }
      if (Math.abs(dx) < bw && Math.abs(dy) < bh && Math.max(Math.abs(dx), Math.abs(dy)) <= texMax) {
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { lattice[y * W + x] = 1; lattice[(y + dy) * W + x + dx] = 1; }
        continue;
      }
      let inLattice = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) inLattice += lattice[y * W + x];
      if (inLattice > bw * bh * 0.5) continue;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { cover[y * W + x] = 1; cover[(y + dy) * W + x + dx] = 1; }
      sets.push({ dx: Math.round(dx / unit), dy: Math.round(dy / unit), px: bw * bh, box: [x0 / W, y0 / H, bw / W, bh / H].map((v) => +v.toFixed(3)) });
    }
  }
  sets.sort((p, q) => q.px - p.px);
  let covered = 0;
  for (let i = 0; i < cover.length; i++) covered += cover[i];
  // copies of the largest area: the DISTINCT places it appears at (offsets a block apart are one place; a chain of
  // copies is found from each of its members, so the places are counted on the picture, not the offsets)
  let copies = sets.length ? 2 : 0;
  if (sets.length > 1) {
    const a = sets[0].box, bu = B / unit;
    /** @type {number[][]} */ const places = [[a[0] * W / unit, a[1] * H / unit]];
    const ax0 = places[0][0], ay0 = places[0][1], aw = a[2] * W / unit, ah = a[3] * H / unit;
    const onTop = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => Math.min(x + w, ax0 + aw) - Math.max(x, ax0) >= 0.5 * Math.min(w, aw) && Math.min(y + h, ay0 + ah) - Math.max(y, ay0) >= 0.5 * Math.min(h, ah);
    const add = (/** @type {number} */ x, /** @type {number} */ y) => { if (!places.some((q) => Math.abs(q[0] - x) <= bu && Math.abs(q[1] - y) <= bu)) places.push([x, y]); };
    for (const st of sets) {
      if (st.px < sets[0].px * 0.5) continue;
      const sx = st.box[0] * W / unit, sy = st.box[1] * H / unit, sw = st.box[2] * W / unit, sh = st.box[3] * H / unit;
      // the same area from the top one's place, or seen from another of its copies
      if (onTop(sx, sy, sw, sh)) add(ax0 + st.dx, ay0 + st.dy);
      else if (onTop(sx + st.dx, sy + st.dy, sw, sh)) add(ax0 - st.dx, ay0 - st.dy);
    }
    copies = Math.max(2, places.length);
  }
  const share = +((100 * covered) / (W * H)).toFixed(1);
  const flagged = sets.length > 0 && (o.minShare !== undefined ? share >= o.minShare : share >= OBJECTS.share100 || (copies >= OBJECTS.copies && share >= OBJECTS.copyShare));
  const top = sets[0];
  return { share, sets: sets.slice(0, 8), copies, flagged,
    text: flagged && top ? `${share} % of the frame is a px-for-px copy of another part of it: the area at ${Math.round(top.box[0] * 100)} %, ${Math.round(top.box[1] * 100)} % (${Math.round(top.box[2] * 100)} x ${Math.round(top.box[3] * 100)} % of the frame) appears again ${top.dx}, ${top.dy} units away${copies > 2 ? ` and ${copies} times in all` : ''}: one object stamped. Build it from a recipe with its own seed per instance and vary the silhouette first` : '' };
}

// ---------------------------------------------------------------- a figure of any body plan

/** Limits of figureRead: a part READS when `seen` of its px stand `step` (Oklab distance) off what is behind it. */
export const FIGURE_READ = Object.freeze({ step: 0.07, seen: 0.3, ring: 0.3, inner: 0.05 });

/**
 * Does a figure separate from what is behind it, part by part, in ONE lit shot? Works for any body plan: the box is
 * cut in three along its LONGER side (a standing figure: top, middle, bottom; a four-legged or flying one: left,
 * centre, right), and each part is read against the ring of px just outside it. No head or leg is assumed.
 * @param {Img} img the lit frame @param {number[]} box [x, y, w, h] px of the figure in the frame
 * @param {{ mask?: ArrayLike<number> | null, state?: string }} [o] mask: 1 per figure px, frame-sized (the page's own, when it has one)
 * @returns {{ state: string, ok: boolean, worst: string, parts: { name: string, seen: number, contrast: number, inner: number, ok: boolean }[], text: string }}
 *   seen: share of the part's box that stands off the background (0..1) · contrast: |L figure − L behind| · inner: the
 *   value range inside the figure px (a part that is one flat tone has lost its drawing)
 */
export function figureRead(img, box, o = {}) {
  const P = labPlanes(img), W = P.w, H = P.h;
  const x0 = Math.max(0, Math.round(box[0])), y0 = Math.max(0, Math.round(box[1])), bw = Math.round(box[2]), bh = Math.round(box[3]);
  const tall = bh >= bw, names = tall ? ['top', 'middle', 'bottom'] : ['left', 'centre', 'right'];
  const ring = Math.max(2, Math.round(Math.min(bw, bh) * FIGURE_READ.ring));
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const px0 = tall ? x0 : x0 + Math.round((bw * k) / 3), px1 = tall ? x0 + bw : x0 + Math.round((bw * (k + 1)) / 3);
    const py0 = tall ? y0 + Math.round((bh * k) / 3) : y0, py1 = tall ? y0 + Math.round((bh * (k + 1)) / 3) : y0 + bh;
    // what is behind: the ring beside this part (not across the other parts)
    let n = 0, rl = 0, ra = 0, rb = 0;
    for (let y = py0 - (tall ? 0 : ring); y < py1 + (tall ? 0 : ring); y++) for (let x = px0 - (tall ? ring : 0); x < px1 + (tall ? ring : 0); x++) {
      if (x < 0 || y < 0 || x >= W || y >= H || (x >= px0 && x < px1 && y >= py0 && y < py1)) continue;
      const i = y * W + x;
      if (o.mask && o.mask[i]) continue;
      n++; rl += P.L[i]; ra += P.a[i]; rb += P.b[i];
    }
    if (n) { rl /= n; ra /= n; rb /= n; }
    let fig = 0, all = 0, fl = 0, lo = 1, hi = 0;
    for (let y = Math.max(0, py0); y < Math.min(H, py1); y++) for (let x = Math.max(0, px0); x < Math.min(W, px1); x++) {
      const i = y * W + x;
      all++;
      const off = Math.hypot(P.L[i] - rl, P.a[i] - ra, P.b[i] - rb) >= FIGURE_READ.step;
      if (o.mask ? o.mask[i] && off : off) { fig++; fl += P.L[i]; if (P.L[i] < lo) lo = P.L[i]; if (P.L[i] > hi) hi = P.L[i]; }
    }
    const own = o.mask ? (() => { let c = 0; for (let y = Math.max(0, py0); y < Math.min(H, py1); y++) for (let x = Math.max(0, px0); x < Math.min(W, px1); x++) c += o.mask[y * W + x] ? 1 : 0; return c; })() : all;
    const seen = own ? fig / own : 0;
    parts.push({ name: names[k], seen: +seen.toFixed(2), contrast: +(fig ? Math.abs(fl / fig - rl) : 0).toFixed(3), inner: +(fig ? hi - lo : 0).toFixed(3),
      ok: seen >= (o.mask ? 0.6 : FIGURE_READ.seen) });
  }
  const bad = parts.filter((p) => !p.ok), flat = parts.filter((p) => p.ok && p.inner < FIGURE_READ.inner);
  const worst = parts.slice().sort((p, q) => p.seen - q.seen)[0];
  const state = o.state ?? '';
  const text = bad.length ? `${state ? state + ': ' : ''}its ${bad.map((p) => p.name).join(' and ')} ${bad.length > 1 ? 'do' : 'does'} not stand off what is behind (${bad.map((p) => `${Math.round(p.seen * 100)} % seen`).join(', ')}): a rim or a lighter fill on the figure, a darker or plainer plane behind it, or a light that follows it`
    : flat.length ? `${state ? state + ': ' : ''}it reads as a silhouette, but its ${flat.map((p) => p.name).join(' and ')} ${flat.length > 1 ? 'are' : 'is'} one flat tone under this light: lift the fill on its plane or give it a second value`
      : `${state ? state + ': ' : ''}reads (${parts.map((p) => `${p.name} ${Math.round(p.seen * 100)} %`).join(', ')})`;
  return { state, ok: !bad.length, worst: worst.name, parts, text };
}
