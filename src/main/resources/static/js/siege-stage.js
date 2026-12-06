/*
 * Siege stop stages: a lit, animated pixel-art layer for the non-combat stops.
 *
 * The Land backdrops are calm painted fields, and on top of them each stop used
 * to be the warband plus a glyph in a bubble. This module stands a centrepiece
 * in the clearing — a campfire, the merchant's wagon, the forge and anvil, the
 * broker's stall, the dig site, the standing stone, the rift — and lets it light
 * the scene: a coloured light pool (screen-blended over the figures and ground)
 * that flickers with the source, plus drifting particles that follow the Land's
 * element. Props are drawn at low resolution with hard pixels and hand-shaded
 * ramps lit from their light source, to sit beside the pixel NPC sprites.
 *
 * Presentation only: adventure.js calls SiegeStage.show(screenId, run) from
 * showScreen; the module reads the run (land, cache) and never changes it.
 */
(function () {
  'use strict';

  var STOPS = {
    campScreen: 'camp', caravanScreen: 'caravan', brokerScreen: 'broker',
    smithScreen: 'smith', cacheScreen: 'cache', eventScreen: 'event',
    // battles get only the Land's motes, drifting between the map and the units
    battleScreen: 'battle'
    // riftScreen keeps its own painted portal (no Land scene is applied there)
  };
  // Colour of each stop's light (screen-blended), and how far it reaches in
  // stage pixels at a 844px-tall stage.
  var LIGHT = {
    camp: { rgb: [255, 140, 52], reach: 300, a: 0.6 },
    caravan: { rgb: [255, 196, 92], reach: 150, a: 0.32 },
    broker: { rgb: [255, 190, 110], reach: 150, a: 0.3 },
    smith: { rgb: [255, 118, 40], reach: 230, a: 0.5 },
    cache: { rgb: [255, 206, 90], reach: 150, a: 0.0 },
    event: { rgb: [96, 236, 214], reach: 220, a: 0.45 },
    rift: { rgb: [140, 160, 255], reach: 240, a: 0.42 },
    battle: { rgb: [0, 0, 0], reach: 0, a: 0 }
  };
  // Land particles by element. kind: rise | fall | drift | flicker.
  var MOTES = {
    FIRE: { kind: 'rise', cols: ['#ffb347', '#ff7a2a', '#ffd27a'], n: 26, glow: true },
    ICE: { kind: 'fall', cols: ['#ffffff', '#dff4ff', '#b8e4ff'], n: 40 },
    WIND: { kind: 'drift', cols: ['#e8fff6', '#c9f3e6'], n: 18, streak: true },
    EARTH: { kind: 'fall', cols: ['#8fb35a', '#6e8f3a', '#b38a4a'], n: 16, leaf: true },
    WATER: { kind: 'rise', cols: ['#bfeaff', '#8fd3ff'], n: 18, ring: true },
    ELECTRIC: { kind: 'flicker', cols: ['#fff27a', '#ffe14a', '#ffffff'], n: 14, glow: true },
    METAL: { kind: 'drift', cols: ['#d7dde4', '#aab3bd'], n: 18 },
    SHADOW: { kind: 'rise', cols: ['#a27bff', '#6b4bd1', '#c7a8ff'], n: 18, glow: true },
    UNDEAD: { kind: 'rise', cols: ['#9dffb0', '#5fd38a'], n: 16, glow: true },
    PSYCHIC: { kind: 'drift', cols: ['#ff9be8', '#d38bff', '#ffd1f4'], n: 20, glow: true },
    POISON: { kind: 'rise', cols: ['#b6f05a', '#7fd13b', '#d9ff8a'], n: 20 },
    LIGHT: { kind: 'drift', cols: ['#fff3b0', '#ffe27a', '#ffffff'], n: 22, glow: true },
    NEUTRAL: { kind: 'drift', cols: ['#ffffff', '#e6e6ea'], n: 12 },
    BADLANDS: { kind: 'fall', cols: ['#9a9a9a', '#6f6a66', '#ff7a2a'], n: 30 }
  };
  var EL_HEX = {
    FIRE: '#ff6b35', ICE: '#7dd3fc', WIND: '#6ee7b7', EARTH: '#c08a4a', WATER: '#3b82f6',
    ELECTRIC: '#facc15', METAL: '#9ca3af', SHADOW: '#8b5cf6', UNDEAD: '#4ade80',
    PSYCHIC: '#ec4899', POISON: '#84cc16', LIGHT: '#fde68a', NEUTRAL: '#d1d5db'
  };
  var OUT = '#1a1318';
  // Art pixels per prop: the small centrepieces (fire, dig, stone, rift) are
  // drawn chunkier so they hold their own beside the warband; the wagon, stall
  // and forge are wide and stay at the base size.
  var PROP_ART = { camp: 210, cache: 200, event: 220, rift: 220, caravan: 290, broker: 290, smith: 290, battle: 290 }; // shared ink outline, as on the pixel NPC sprites

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cur = null; // { screenId, kind, stage, back, light, motes, run, ... }
  var raf = 0;

  // ---- colour helpers ------------------------------------------------------
  function hexRgb(h) { var n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(c) { return '#' + ((1 << 24) | (clamp(c[0]) << 16) | (clamp(c[1]) << 8) | clamp(c[2])).toString(16).slice(1); }
  function clamp(v) { v = Math.round(v); return v < 0 ? 0 : v > 255 ? 255 : v; }
  function shade(h, f) {
    var c = hexRgb(h);
    return rgbHex(f >= 0 ? [c[0] + (255 - c[0]) * f, c[1] + (255 - c[1]) * f, c[2] + (255 - c[2]) * f] : [c[0] * (1 + f), c[1] * (1 + f), c[2] * (1 + f)]);
  }
  /** Lit ramp of a base colour: [deep shadow, shadow, base, lit, highlight]. */
  function ramp(h) { return [shade(h, -0.55), shade(h, -0.28), h, shade(h, 0.22), shade(h, 0.45)]; }
  function warm(h, k) { var c = hexRgb(h); return rgbHex([c[0] + 70 * k, c[1] + 30 * k, c[2] - 10 * k]); }

  // ---- low-res pixel painting ---------------------------------------------
  function P(g, x, y, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
  function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function ell(g, cx, cy, rx, ry, c) {
    g.fillStyle = c;
    for (var y = -ry; y <= ry; y++) {
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01))));
      g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
    }
  }
  /** A rounded stone lit from (lx, ly): ramp picked per pixel by facing. */
  function stone(g, cx, cy, rx, ry, base, lx, ly, k) {
    var r = ramp(base);
    for (var y = -ry - 1; y <= ry + 1; y++) for (var x = -rx - 1; x <= rx + 1; x++) {
      var d = (x * x) / ((rx + 0.6) * (rx + 0.6)) + (y * y) / ((ry + 0.6) * (ry + 0.6));
      if (d > 1) continue;
      if (d > 0.72) { P(g, cx + x, cy + y, OUT); continue; }
      var nx = x / (rx + 0.6), ny = y / (ry + 0.6);
      var dx = lx - (cx + x), dy = ly - (cy + y), dl = Math.sqrt(dx * dx + dy * dy) || 1;
      var f = (nx * dx + ny * dy) / dl - ny * 0.35;
      var i = f > 0.55 ? 4 : f > 0.2 ? 3 : f > -0.2 ? 2 : f > -0.55 ? 1 : 0;
      P(g, cx + x, cy + y, k ? warm(r[i], k * (i / 4)) : r[i]);
    }
  }
  /** Outlined box, lit on the side toward lx. */
  function box(g, x, y, w, h, base, lx, plank) {
    var r = ramp(base);
    R(g, x - 1, y - 1, w + 2, h + 2, OUT);
    R(g, x, y, w, h, r[2]);
    var litLeft = lx < x + w / 2;
    R(g, litLeft ? x : x + w - 1, y, 1, h, r[3]);
    R(g, litLeft ? x + w - 1 : x, y, 1, h, r[1]);
    R(g, x, y, w, 1, r[4]);
    R(g, x, y + h - 1, w, 1, r[1]);
    if (plank) for (var py = y + plank; py < y + h - 1; py += plank) R(g, x + 1, py, w - 2, 1, r[1]);
  }

  // ---- heat-field flames (shared by the campfire and the forge) ------------
  var FLAME = ['', '#7a1a0c', '#c4351a', '#f07a1e', '#ffb43a', '#ffe27a', '#fff8d8'];
  function heatStep(h, w, hh, power) {
    if (!h || h.length !== w * hh) h = new Float32Array(w * hh);
    for (var x = 0; x < w; x++) {
      var e = Math.abs(x - (w - 1) / 2) / (w / 2);
      h[(hh - 1) * w + x] = e > 0.9 ? 0 : (0.72 + Math.random() * 0.4) * (1 - e * e * 0.7) * power;
    }
    for (var y = 0; y < hh - 1; y++) for (var x2 = 0; x2 < w; x2++) {
      // average the three cells below (with a little drift) so tongues stay whole
      var sx = x2 + ((Math.random() * 3) | 0) - 1;
      var a0 = h[(y + 1) * w + Math.max(0, Math.min(w - 1, sx - 1))], a1 = h[(y + 1) * w + Math.max(0, Math.min(w - 1, sx))], a2 = h[(y + 1) * w + Math.max(0, Math.min(w - 1, sx + 1))];
      h[y * w + x2] = Math.max(0, (a0 + a1 * 2 + a2) / 4 - (0.02 + Math.random() * 0.05) * (20 / hh));
    }
    return h;
  }
  function drawHeat(g, h, w, hh, ox, oy) {
    for (var y = 0; y < hh; y++) for (var x = 0; x < w; x++) {
      var k = Math.min(6, Math.round(h[y * w + x] * 6.4 + ((x + y) & 1 ? 0.08 : -0.08)));
      if (k > 0) P(g, ox + x, oy + y, FLAME[k]);
    }
  }

  // ---- props ---------------------------------------------------------------
  // Each draws upward from a ground anchor (ax, ay) in low-res pixels, s = scale
  // multiplier (1 at a phone stage), t = seconds, S = per-stop state.
  var PROPS = {};
  PROPS.battle = function () {}; // the battle map is already painted

  PROPS.camp = function (g, ax, ay, t, S) {
    var lx = ax, ly = ay - 6;
    // embers-scorched ground, then the back half of the stone ring
    ell(g, ax, ay, 15, 4, '#2a1c16'); ell(g, ax, ay, 11, 3, '#3a2419');
    var stones = [];
    for (var i = 0; i < 9; i++) { var a = i / 9 * Math.PI * 2 + 0.3; stones.push({ x: ax + Math.cos(a) * 13, y: ay + Math.sin(a) * 4, back: Math.sin(a) < 0 }); }
    stones.forEach(function (st) { if (st.back) stone(g, st.x, st.y - 1, 3, 2, '#6b625c', lx, ly, 0.8); });
    // crossed logs, tops lit by the flames
    [[-1, 0.35], [1, -0.35]].forEach(function (L) {
      for (var k = -9; k <= 9; k++) {
        var x = ax + k, y = ay - 2 + k * L[1] * 0.5;
        var burnt = Math.abs(k) < 4;
        P(g, x, y - 2, OUT); P(g, x, y + 2, OUT);
        P(g, x, y - 1, burnt ? '#ff8a3a' : '#a0704a');
        P(g, x, y, burnt ? '#3a2018' : '#6e4a30');
        P(g, x, y + 1, burnt ? '#24140f' : '#4a3020');
      }
    });
    S.heat = heatStep(S.heat, 12, 22, S.flick);
    drawHeat(g, S.heat, 12, 22, ax - 6, ay - 25);
    stones.forEach(function (st) { if (!st.back) stone(g, st.x, st.y, 3, 2, '#6b625c', lx, ly - 6, 0.5); });
    S.light = [ax, ay - 10];
    S.sparkFrom = [ax, ay - 18];
  };

  PROPS.caravan = function (g, ax, ay, t, S) {
    var lx = ax + 40, ly = ay - 30; // lantern on the front pole
    var bx = ax - 30, by = ay - 22;
    // wheels behind the bed
    function wheel(cx, cy) {
      for (var a = 0; a < 40; a++) { var an = a / 40 * Math.PI * 2; P(g, cx + Math.cos(an) * 7, cy + Math.sin(an) * 7, OUT); P(g, cx + Math.cos(an) * 6, cy + Math.sin(an) * 6, an > Math.PI ? '#7a5634' : '#4e351f'); }
      for (var s = 0; s < 6; s++) { var sa = s / 6 * Math.PI * 2 + 0.3; for (var r = 1; r < 6; r++) P(g, cx + Math.cos(sa) * r, cy + Math.sin(sa) * r, '#5e4128'); }
      R(g, cx - 1, cy - 1, 3, 3, '#2a1d14');
    }
    // the canvas cover: an arch of striped cloth, lit on the lantern side
    var cloth = ramp('#e8dcc0'), stripe = ramp(S.tint || '#b8442e');
    for (var x = 0; x <= 48; x++) {
      var u = (x - 24) / 24, top = Math.round(by - 4 - Math.sqrt(Math.max(0, 1 - u * u)) * 20);
      P(g, bx + x, top - 1, OUT);
      for (var y = top; y < by; y++) {
        var band = Math.floor(x / 6) % 2 === 0;
        var lit = u > 0.35 ? 3 : u < -0.6 ? 1 : 2;
        var c = band ? stripe[lit] : cloth[lit];
        if (y === by - 1) c = band ? stripe[0] : cloth[1];
        P(g, bx + x, y, c);
      }
    }
    R(g, bx - 1, by - 22, 1, 22, OUT); R(g, bx + 49, by - 12, 1, 12, OUT);
    box(g, bx - 2, by, 52, 10, '#8a5a36', lx, 3);
    wheel(bx + 9, ay - 7); wheel(bx + 41, ay - 7);
    // barrel and crate by the tail
    box(g, bx - 14, ay - 11, 9, 11, '#7a5232', lx, 4);
    R(g, bx - 14, ay - 8, 9, 1, '#3a2a1e'); R(g, bx - 14, ay - 3, 9, 1, '#3a2a1e');
    box(g, ax + 26, ay - 9, 10, 9, '#9b7346', lx, 0);
    // lantern post and the lantern itself, swinging a little
    R(g, ax + 38, ay - 34, 2, 34, '#4a3322'); R(g, ax + 37, ay - 34, 1, 34, OUT);
    var sw = Math.round(Math.sin(t * 1.6) * 1);
    R(g, ax + 39 + sw, ly - 3, 1, 2, '#2a2a2a');
    R(g, ax + 37 + sw, ly - 1, 5, 6, OUT);
    R(g, ax + 38 + sw, ly, 3, 4, S.flick > 0.92 ? '#fff4b0' : '#ffd36a');
    S.light = [ax + 39 + sw, ly + 2];
  };

  PROPS.broker = function (g, ax, ay, t, S) {
    var x0 = ax - 30, top = ay - 44;
    var lx = ax + 22, ly = top + 14;
    // posts
    R(g, x0 - 1, top, 3, 44, OUT); R(g, x0, top, 1, 44, '#6e4a30');
    R(g, x0 + 51, top, 3, 44, OUT); R(g, x0 + 52, top, 1, 44, '#8a5e3a');
    // striped awning with a scalloped edge that sways
    var a1 = ramp(S.tint || '#6b3fa0'), a2 = ramp('#e8c66a');
    for (var x = -3; x <= 56; x++) {
      var sag = Math.round(Math.sin((x + 3) / 59 * Math.PI) * 2);
      var band = Math.floor((x + 3) / 5) % 2 === 0;
      var rr = band ? a1 : a2;
      P(g, x0 + x, top - 1 + sag, OUT);
      for (var y = 0; y < 8; y++) P(g, x0 + x, top + y + sag, y < 2 ? rr[3] : y > 5 ? rr[1] : rr[2]);
      var scallop = ((x + 3) % 5 < 3 ? 1 : 0) + Math.round(Math.sin(t * 2 + x * 0.3) * 0.6);
      for (var y2 = 8; y2 < 9 + scallop; y2++) P(g, x0 + x, top + y2 + sag, rr[1]);
      P(g, x0 + x, top + 9 + scallop + sag, OUT);
    }
    // counter with cloth, and wares
    box(g, x0 + 2, ay - 14, 48, 14, '#7a5232', lx, 0);
    R(g, x0 + 2, ay - 14, 48, 4, a1[2]); R(g, x0 + 2, ay - 11, 48, 1, a1[0]);
    for (var k = 0; k < 4; k++) { var px = x0 + 6 + k * 11; ell(g, px + 2, ay - 17, 2, 2, ['#c0392b', '#2e86c1', '#27ae60', '#d4ac0d'][k]); P(g, px + 1, ay - 18, '#ffffff'); }
    // a hanging lantern under the awning
    R(g, lx, top + 9, 1, 3, '#2a2a2a');
    R(g, lx - 2, top + 12, 5, 6, OUT); R(g, lx - 1, top + 13, 3, 4, S.flick > 0.92 ? '#fff4b0' : '#ffd36a');
    // the broker's pennant on the right post
    var wave = Math.sin(t * 3);
    for (var py = 0; py < 10; py++) for (var pxx = 0; pxx < 10 - py * 0.6; pxx++) {
      P(g, x0 + 54 + pxx, top - 10 + py + Math.round(Math.sin(t * 3 + pxx * 0.6) * (pxx / 6)), pxx === 0 || py === 0 ? OUT : (wave > 0 ? a2[3] : a2[2]));
    }
    R(g, x0 + 53, top - 12, 1, 12, OUT);
    S.light = [lx, top + 15];
  };

  PROPS.smith = function (g, ax, ay, t, S) {
    // forge behind (stone hearth with a glowing mouth), anvil in front
    var fx = ax - 26, fy = ay - 4;
    var lx = fx + 13, ly = fy - 9;
    R(g, fx + 4, fy - 46, 10, 30, OUT); box(g, fx + 5, fy - 45, 8, 29, '#6e6660', lx + 30, 4); // chimney
    // smoke from the chimney
    for (var i = 0; i < 4; i++) {
      var ph = (t * 0.35 + i / 4) % 1;
      ell(g, fx + 9 + Math.sin(ph * 6 + i) * 3, fy - 48 - ph * 26, 2 + ph * 3, 1 + ph * 2, 'rgba(120,112,108,' + (0.5 * (1 - ph)).toFixed(2) + ')');
    }
    box(g, fx - 2, fy - 18, 30, 18, '#7a706a', lx + 40, 3);
    // stones pattern on the hearth
    for (var sy = fy - 15; sy < fy - 1; sy += 3) for (var sx = fx + (sy % 2 ? 0 : 3); sx < fx + 26; sx += 6) P(g, sx, sy, '#55504b');
    // the mouth: coals glowing with a slow heat field
    R(g, fx + 6, fy - 12, 14, 8, OUT);
    S.heat = heatStep(S.heat, 12, 6, S.flick * 0.9);
    R(g, fx + 7, fy - 11, 12, 6, '#2a0f08');
    drawHeat(g, S.heat, 12, 6, fx + 7, fy - 11);
    // anvil on a stump, a hot ingot on it
    var nx = ax + 10, ny = ay;
    box(g, nx - 4, ny - 8, 9, 8, '#6e4a30', lx, 0);
    var steel = ramp('#7f8a96');
    R(g, nx - 9, ny - 15, 19, 1, OUT); R(g, nx - 9, ny - 10, 19, 1, OUT);
    R(g, nx - 9, ny - 14, 19, 4, steel[2]); R(g, nx - 9, ny - 14, 19, 1, steel[4]);
    R(g, nx - 12, ny - 14, 3, 2, steel[3]); // horn
    R(g, nx - 3, ny - 10, 7, 2, steel[1]); R(g, nx - 5, ny - 9, 11, 1, OUT);
    R(g, nx - 2, ny - 17, 6, 2, S.flick > 0.9 ? '#ffcf5a' : '#ff8a2a');
    S.light = [lx, ly];
    S.sparkFrom = [nx + 1, ny - 17];
    S.sparkBurst = true;
  };

  PROPS.cache = function (g, ax, ay, t, S) {
    var c = S.cache || {};
    var game = c.game || 'DIG';
    var risk = (c.bustChance || 0) / 100;
    var shake = risk > 0.55 && !reduceMotion ? Math.round(Math.sin(t * 40) * (risk > 0.75 ? 1 : 0.6)) : 0;
    ax += shake;
    if (game === 'CHESTS') {
      for (var k = -1; k <= 1; k++) chest(g, ax - 2 + k * 18, ay - (k === 0 ? 3 : 0), 0.9, false, t, k + 1);
      S.light = [ax, ay - 8];
      return;
    }
    if (game === 'WHEEL') {
      R(g, ax - 1, ay - 30, 3, 30, OUT); R(g, ax, ay - 30, 1, 30, '#8a5e3a');
      var cols = ['#c0392b', '#f1c40f', '#2e86c1', '#27ae60', '#8e44ad', '#e67e22'];
      var rot = t * 0.6;
      for (var y = -11; y <= 11; y++) for (var x = -11; x <= 11; x++) {
        var d = Math.sqrt(x * x + y * y);
        if (d > 11) continue;
        if (d > 9.8) { P(g, ax + x, ay - 32 + y, OUT); continue; }
        var an = (Math.atan2(y, x) + rot + Math.PI * 4) % (Math.PI * 2);
        var col = cols[Math.floor(an / (Math.PI * 2) * 6)];
        P(g, ax + x, ay - 32 + y, d > 8.5 ? shade(col, -0.3) : x + y < -6 ? shade(col, 0.2) : col);
      }
      R(g, ax - 1, ay - 33, 3, 3, '#ffe27a');
      S.light = [ax, ay - 32];
      return;
    }
    var digs = c.digs || 0;
    // the mound of dug earth, the hole, and a shovel stuck in the spoil
    var dirt = ramp('#7a5638');
    var mrx = 8 + digs, mry = 5 + Math.min(4, digs * 1.5);
    for (var my = -mry; my <= 0; my++) {
      var mw = Math.round(mrx * Math.sqrt(1 - (my * my) / (mry * mry)));
      for (var mx = -mw - 1; mx <= mw + 1; mx++) {
        var edge = mx === -mw - 1 || mx === mw + 1 || my === -mry;
        var u = mx / (mrx + 1), v = my / mry;
        var lit = -u * 0.6 - v * 0.5; // lit from the upper left
        P(g, ax - 14 + mx, ay - 1 + my, edge ? OUT : lit > 0.45 ? dirt[4] : lit > 0.1 ? dirt[3] : lit > -0.25 ? dirt[2] : dirt[1]);
      }
    }
    for (var pb = 0; pb < 4 + digs; pb++) P(g, ax - 14 - mrx + 2 + ((pb * 7) % (mrx * 2 - 2)), ay - 2 - ((pb * 5) % Math.max(1, mry - 1)), '#5a4434');
    var hr = 9 + digs * 1.5;
    ell(g, ax + 4, ay + 1, hr + 2, 5 + digs * 0.5, dirt[3]);
    ell(g, ax + 4, ay, hr + 1, 4 + digs * 0.5, OUT);
    ell(g, ax + 4, ay, hr, 3 + digs * 0.5, '#1c120c');
    ell(g, ax + 4, ay - 1, hr - 1, 1.5 + digs * 0.3, '#2c1d14');
    // shovel driven into the spoil heap, blade half buried, handle leaning back
    var bx0 = ax - 17, by0 = ay - mry + 1;
    for (var sh = 0; sh < 13; sh++) { P(g, bx0 + 1 - Math.round(sh * 0.3), by0 - 3 - sh, OUT); P(g, bx0 + 2 - Math.round(sh * 0.3), by0 - 3 - sh, '#a07a4a'); }
    R(g, bx0 - 4, by0 - 17, 5, 1, OUT); R(g, bx0 - 3, by0 - 18, 3, 1, '#a07a4a');
    R(g, bx0 - 1, by0 - 3, 6, 4, OUT); R(g, bx0, by0 - 2, 4, 3, '#9aa3ad'); R(g, bx0, by0 - 2, 4, 1, '#e3e8ee');
    R(g, bx0 - 1, by0 + 1, 6, 1, dirt[3]);
    if (digs === 0) {
      // an X scratched over the spot, glinting
      for (var q = -4; q <= 4; q++) { P(g, ax + 4 + q, ay - 1 + Math.round(q * 0.5), '#ffe27a'); P(g, ax + 4 + q, ay - 1 - Math.round(q * 0.5), '#ffe27a'); }
      if ((t * 1.5) % 2 < 0.4) { P(g, ax + 4, ay - 2, '#ffffff'); P(g, ax + 3, ay - 1, '#fff6b0'); P(g, ax + 5, ay - 1, '#fff6b0'); }
    } else {
      // the chest rises out of the hole as you dig; the hole's front lip covers its foot
      chest(g, ax + 4, ay + 4 - Math.min(3, digs) * 2, 0.8, digs >= 3, t, 0);
      for (var lx2 = -hr; lx2 <= hr; lx2++) {
        var ly2 = Math.round((3 + digs * 0.5) * Math.sqrt(Math.max(0, 1 - (lx2 * lx2) / (hr * hr))));
        P(g, ax + 4 + lx2, ay + ly2, OUT); P(g, ax + 4 + lx2, ay + ly2 + 1, dirt[3]);
        for (var fy = ay + ly2 + 2; fy < ay + 6 + digs; fy++) if (Math.abs(lx2) < hr - 1) P(g, ax + 4 + lx2, fy, dirt[2]);
      }
    }
    // cracks spreading over the ground as the collapse risk rises
    var n = Math.round(risk * 7);
    for (var ci = 0; ci < n; ci++) {
      var ang = ci * 2.1 + 0.4, len = 6 + (ci * 7) % 9;
      for (var r2 = hr; r2 < hr + len; r2++) P(g, ax + 4 + Math.cos(ang) * r2, ay + Math.sin(ang) * r2 * 0.35, '#120c09');
    }
    if (risk > 0.4 && !reduceMotion) {
      var pf = (t * 1.4) % 1;
      P(g, ax + 4 + Math.sin(t * 7) * hr * 0.6, ay - 30 + pf * 30, '#6b5a4a');
    }
    S.light = [ax + 4, ay - 4];
    S.lightA = digs >= 3 ? 0.45 : digs > 0 ? 0.25 : 0.12;
  };

  function chest(g, cx, by, sc, open, t, seed) {
    var w = 16, h = 9;
    var x = cx - w / 2, y = by - h;
    if (open) {
      // lid tipped back: its dark inside faces us above the body
      R(g, x - 1, y - 8, w + 2, 8, OUT); R(g, x, y - 7, w, 6, '#4a2c1a'); R(g, x, y - 7, w, 1, '#a0703f');
    }
    box(g, x, y, w, h, '#8a5a36', cx - 20, 3);
    R(g, x, y + 3, w, 1, '#d4a640'); R(g, cx - 1, y + 2, 3, 3, '#e8c66a');
    if (open) {
      for (var k = 0; k < w; k++) P(g, x + k, y - 1 - ((k * 3) % 2), ['#ffe27a', '#ffd23a', '#ffe27a', '#7df9ff', '#ffd23a', '#ff7ab6'][k % 6]);
      for (var k3 = 2; k3 < w - 2; k3 += 3) P(g, x + k3, y - 2, '#fff1a8');
      var tw = (t * 2 + seed) % 2;
      if (tw < 0.5) { P(g, x + 4, y - 3, '#ffffff'); P(g, x + 3, y - 3, '#fff6b0'); P(g, x + 5, y - 3, '#fff6b0'); P(g, x + 4, y - 4, '#fff6b0'); P(g, x + 4, y - 2, '#fff6b0'); }
    } else {
      R(g, x - 1, y - 4, w + 2, 4, OUT); R(g, x, y - 3, w, 3, '#a0703f'); R(g, x, y - 3, w, 1, '#c79257');
    }
  }

  PROPS.event = function (g, ax, ay, t, S) {
    var col = S.tint || '#60ecd6';
    var glow = 0.6 + Math.sin(t * 1.8) * 0.4;
    var r = ramp('#7d7a86');
    var w = 14, h = 40, x0 = ax - w / 2;
    // the monolith, tapering to a slanted top, lit from the left by the moon
    for (var y = 0; y < h; y++) {
      var inset = y < 6 ? Math.round((6 - y) * 0.9) : 0;
      var xl = x0 + (y < 6 ? inset : 0), xr = x0 + w - 1 - (y < 6 ? Math.max(0, inset - 3) : 0);
      for (var x = xl - 1; x <= xr + 1; x++) {
        var c;
        if (x === xl - 1 || x === xr + 1 || y === 0) c = OUT;
        else { var u = (x - xl) / Math.max(1, xr - xl); c = u < 0.25 ? r[3] : u > 0.78 ? r[1] : r[2]; if ((x * 7 + y * 13) % 19 === 0) c = r[1]; }
        P(g, x, ay - h + y, c);
      }
    }
    // moss at the foot
    for (var m = 0; m < 14; m++) P(g, x0 + m, ay - 1 - ((m * 5) % 3), (m % 3) ? '#4f7a3a' : '#6e9a4a');
    // carved runes, glowing in pulses
    var rc = rgbHex(hexRgb(col).map(function (v) { return v * (0.45 + 0.55 * glow); }));
    var runes = [[0, 0, 1, 0, 2, 0, 1, 1, 1, 2], [0, 0, 0, 1, 0, 2, 1, 1, 2, 2], [1, 0, 0, 1, 2, 1, 1, 2, 1, 3], [0, 0, 2, 0, 1, 1, 0, 2, 2, 2]];
    runes.forEach(function (rr, i) { for (var k = 0; k < rr.length; k += 2) P(g, ax - 1 + rr[k], ay - h + 8 + i * 7 + rr[k + 1], rc); });
    // ground mist drifting past the base
    for (var k2 = 0; k2 < 18; k2++) {
      var mx = ((k2 * 13 + t * 6) % 60) - 30, my = (k2 % 3);
      P(g, ax + mx, ay - my, 'rgba(210,240,236,' + (0.18 + (k2 % 2) * 0.1).toFixed(2) + ')');
    }
    S.light = [ax, ay - h / 2];
    S.lightA = 0.2 + 0.18 * glow;
  };

  PROPS.rift = function (g, ax, ay, t, S) {
    var col = hexRgb(S.tint || '#8aa0ff');
    var cx = ax, cy = ay - 26;
    for (var y = -24; y <= 24; y++) for (var x = -16; x <= 16; x++) {
      var d = Math.sqrt((x * x) / 256 + (y * y) / 576);
      if (d > 1) continue;
      var an = Math.atan2(y / 1.5, x);
      var sw = Math.sin(an * 3 + d * 10 - t * 3);
      var k = d > 0.86 ? 1 : d < 0.35 ? 0.15 + 0.1 * sw : 0.35 + 0.35 * sw * (1 - d);
      if (d > 0.93) { P(g, cx + x, cy + y, OUT); continue; }
      P(g, cx + x, cy + y, rgbHex([col[0] * k + 20, col[1] * k + 10, col[2] * k + 40]));
    }
    for (var i = 0; i < 10; i++) {
      var a = t * 1.4 + i / 10 * Math.PI * 2;
      P(g, cx + Math.cos(a) * 17, cy + Math.sin(a) * 25, '#ffffff');
    }
    S.light = [cx, cy];
  };

  // ---- layout --------------------------------------------------------------
  /** Ground anchor of a stop's prop, in stage CSS pixels. */
  function anchorFor(kind, stage) {
    var sb = stage.getBoundingClientRect();
    var rel = function (q) {
      var e = stage.querySelector(q);
      if (!e || !e.offsetParent) return null;
      var b = e.getBoundingClientRect();
      return b.width ? { l: b.left - sb.left, r: b.right - sb.left, t: b.top - sb.top, b: b.bottom - sb.top, cx: (b.left + b.right) / 2 - sb.left } : null;
    };
    var party = rel('.location-party');
    var npc = rel('.location-npc');
    var focus = rel('.cache-focus') || rel('.event-focus');
    var W = sb.width, H = sb.height;
    var ground = party ? party.b - H * 0.035 : H * 0.55;
    var portrait = H > W;
    switch (kind) {
      case 'camp': return { x: portrait ? W * 0.6 : W * 0.6, y: ground }; // left of the Checkpoint cart
      case 'caravan': return npc ? { x: npc.cx - (portrait ? 26 : 70), y: npc.b - 4 } : { x: W * 0.7, y: ground };
      case 'broker': return npc ? { x: npc.cx - (portrait ? 14 : 40), y: npc.b - 2 } : { x: W * 0.7, y: ground };
      case 'smith': return npc ? { x: npc.cx - (portrait ? 30 : 60), y: npc.b - 2 } : { x: W * 0.7, y: ground };
      case 'cache': return focus ? { x: focus.cx, y: focus.b + 6 } : { x: W * 0.72, y: ground };
      case 'event': return focus ? { x: focus.cx, y: focus.b + 10 } : { x: W * 0.74, y: ground };
      case 'rift': return { x: portrait ? W * 0.72 : W * 0.62, y: ground };
    }
    return { x: W * 0.7, y: ground };
  }

  function ensureLayers(stage) {
    var layers = stage._siegeStage;
    if (layers) return layers;
    function cv(cls) {
      var c = document.createElement('canvas');
      c.className = 'stage-fx ' + cls;
      c.setAttribute('aria-hidden', 'true');
      stage.appendChild(c);
      return c;
    }
    layers = { back: cv('stage-fx-props'), light: cv('stage-fx-light'), motes: cv('stage-fx-motes') };
    stage._siegeStage = layers;
    return layers;
  }

  function landTint(run) {
    var land = run && run.land;
    if (!land) return { el: 'NEUTRAL', hex: null };
    if (land.kind === 'BADLANDS') return { el: 'BADLANDS', hex: '#b8442e' };
    var el = (land.elements || [])[0] || 'NEUTRAL';
    return { el: el, hex: EL_HEX[el] || null };
  }

  // ---- loop ----------------------------------------------------------------
  function measure(stage) {
    var b = stage.getBoundingClientRect();
    return { w: Math.round(b.width), h: Math.round(b.height) };
  }

  function frame(ts) {
    raf = 0;
    if (!cur) return;
    var st = cur;
    if (!st.stage.isConnected || st.stage.closest('.hidden')) { hide(); return; }
    var t = ts / 1000;
    // Reading the stage's box here every frame forced a full style and layout
    // pass 60 times a second; during a battle's animations that pass covered
    // the whole battlefield and was most of the main thread on phones. The
    // size comes from a ResizeObserver instead (a slow re-measure without one).
    if (!st.size || (!st.ro && ts - st.sizeAt > 500)) { st.size = measure(st.stage); st.sizeAt = ts; }
    var W = st.size.w, H = st.size.h;
    if (!W || !H) { raf = requestAnimationFrame(frame); return; }
    var battle = st.kind === 'battle';
    // A battle stop only shows its motes, which drift a fraction of an art
    // pixel per frame: 30fps (two steps per paint) looks the same and halves
    // the canvas repaints competing with the battle's own animations.
    if (battle && st.drawnAt != null && ts - st.drawnAt < 30) { raf = requestAnimationFrame(frame); return; }
    var steps = battle && st.drawnAt != null && ts - st.drawnAt < 60 ? 2 : 1;
    st.drawnAt = ts;
    // One art pixel = scale CSS pixels: about 3 on a phone, more on a big stage.
    var scale = Math.max(2, Math.round(H / 290));
    var pscale = Math.max(2, Math.round(H / PROP_ART[st.kind]));
    var w = Math.ceil(W / scale), h = Math.ceil(H / scale);
    var pw = Math.ceil(W / pscale), ph = Math.ceil(H / pscale);
    // CSS size is a whole multiple of the art size, so every art pixel is square
    function fit(c, cw, ch, k) { if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = (cw * k) + 'px'; c.style.height = (ch * k) + 'px'; } }
    fit(st.layers.back, pw, ph, pscale); fit(st.layers.light, w, h, scale); fit(st.layers.motes, w, h, scale);
    // The battle stop draws no prop and no light (both layers are hidden in
    // adventure.css), so it skips the anchor measure and those two canvases.
    if (battle) {
      if (!reduceMotion) {
        var bmg = st.layers.motes.getContext('2d');
        bmg.clearRect(0, 0, w, h);
        for (var i = 0; i < steps; i++) stepMotes(st, w, h, t);
        drawMotes(bmg, st.motes);
      }
      raf = requestAnimationFrame(frame);
      return;
    }
    if (!st.anchor || ts - st.anchorAt > 400) { st.anchor = anchorFor(st.kind, st.stage); st.anchorAt = ts; }
    var ax = Math.round(st.anchor.x / pscale), ay = Math.round(st.anchor.y / pscale);
    var k2 = pscale / scale; // prop pixels → light/particle pixels
    var S = st.S;
    S.flick = reduceMotion ? 0.95 : 0.86 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23 + 1) * 0.04 + Math.random() * 0.05;
    S.cache = st.run && st.run.cache;
    S.tint = st.tint.hex;

    var g = st.layers.back.getContext('2d');
    g.clearRect(0, 0, pw, ph);
    // the prop's contact shadow sits on the ground under everything it draws
    var shadowW = { camp: 16, caravan: 34, broker: 32, smith: 26, cache: 0, event: 9, rift: 14, battle: 0 }[st.kind];
    if (shadowW) { ell(g, ax, ay + 1, shadowW + 2, 2, 'rgba(0,0,0,0.14)'); ell(g, ax, ay + 1, shadowW, 1, 'rgba(0,0,0,0.18)'); }
    S.light = null; S.lightA = null; S.sparkFrom = null; S.sparkBurst = false;
    PROPS[st.kind](g, ax, ay, t, S);

    // light pool, screen-blended over the scene and the warband
    var L = LIGHT[st.kind];
    var lg = st.layers.light.getContext('2d');
    lg.clearRect(0, 0, w, h);
    var la = S.lightA != null ? S.lightA : L.a;
    if (S.light && la > 0) {
      var reach = L.reach * (H / 844) / scale;
      var lx = S.light[0] * k2, ly = S.light[1] * k2;
      var a = la * (0.75 + 0.25 * S.flick);
      var grad = lg.createRadialGradient(lx, ly, 0, lx, ly, reach);
      grad.addColorStop(0, 'rgba(' + L.rgb.join(',') + ',' + a.toFixed(3) + ')');
      grad.addColorStop(0.35, 'rgba(' + L.rgb.join(',') + ',' + (a * 0.45).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + L.rgb.join(',') + ',0)');
      lg.fillStyle = grad;
      // squashed onto the ground plane, plus a softer round halo in the air
      lg.save(); lg.translate(lx, ly); lg.scale(1, 0.62); lg.translate(-lx, -ly);
      lg.fillRect(0, 0, w, h * 2);
      lg.restore();
    }

    // particles: the Land's motes, plus sparks from fire sources
    var mg = st.layers.motes.getContext('2d');
    mg.clearRect(0, 0, w, h);
    if (!reduceMotion) {
      stepMotes(st, w, h, t);
      drawMotes(mg, st.motes);
      if (S.sparkFrom) { S.sparkFrom = [S.sparkFrom[0] * k2, S.sparkFrom[1] * k2]; stepSparks(st, S, mg); }
    }
    raf = requestAnimationFrame(frame);
  }

  function stepMotes(st, w, h, t) {
    var spec = MOTES[st.tint.el] || MOTES.NEUTRAL;
    var list = st.motes;
    while (list.length < spec.n) list.push(spawnMote(spec, w, h, true));
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      m.age += 1;
      if (spec.kind === 'rise') { m.y -= m.v; m.x += Math.sin(t * 1.3 + m.ph) * 0.15; }
      else if (spec.kind === 'fall') { m.y += m.v; m.x += Math.sin(t * 0.9 + m.ph) * (spec.leaf ? 0.35 : 0.18); }
      else if (spec.kind === 'drift') { m.x += m.v; m.y += Math.sin(t + m.ph) * 0.08; }
      else { m.on = Math.random() < 0.08 ? !m.on : m.on; }
      if (m.y < -2 || m.y > h + 2 || m.x < -4 || m.x > w + 4 || m.age > m.life) list[i] = spawnMote(spec, w, h, false);
    }
  }
  function spawnMote(spec, w, h, anywhere) {
    var m = { x: Math.random() * w, y: 0, v: 0.08 + Math.random() * 0.22, ph: Math.random() * 6, age: 0, life: 400 + Math.random() * 600,
      c: spec.cols[(Math.random() * spec.cols.length) | 0], spec: spec, on: true };
    if (spec.kind === 'rise') m.y = anywhere ? Math.random() * h : h * (0.55 + Math.random() * 0.45);
    else if (spec.kind === 'fall') m.y = anywhere ? Math.random() * h : -1;
    else { m.y = Math.random() * h * 0.8; if (!anywhere) m.x = -2; m.v = 0.1 + Math.random() * 0.3; }
    return m;
  }
  function drawMotes(g, list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (!m.on) continue;
      var fade = Math.min(1, m.age / 40, (m.life - m.age) / 60);
      g.globalAlpha = Math.max(0, fade) * 0.85;
      g.fillStyle = m.c;
      if (m.spec.streak) g.fillRect(Math.round(m.x), Math.round(m.y), 4, 1);
      else if (m.spec.leaf) { g.fillRect(Math.round(m.x), Math.round(m.y), 2, 1); }
      else if (m.spec.ring) { g.fillRect(Math.round(m.x) - 1, Math.round(m.y), 1, 1); g.fillRect(Math.round(m.x) + 1, Math.round(m.y), 1, 1); g.fillRect(Math.round(m.x), Math.round(m.y) - 1, 1, 1); g.fillRect(Math.round(m.x), Math.round(m.y) + 1, 1, 1); }
      else g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
    g.globalAlpha = 1;
  }
  function stepSparks(st, S, g) {
    var list = st.sparks;
    var burst = S.sparkBurst;
    if (burst) {
      // the smith's hammer: a spray every couple of seconds
      if (st.nextBurst == null || st.clock > st.nextBurst) {
        for (var k = 0; k < 10; k++) list.push({ x: S.sparkFrom[0], y: S.sparkFrom[1], vx: (Math.random() - 0.5) * 1.6, vy: -0.4 - Math.random() * 1.1, g: 0.06, life: 1 });
        st.nextBurst = (st.clock || 0) + 90 + Math.random() * 80;
      }
    } else if (Math.random() < 0.35) {
      list.push({ x: S.sparkFrom[0] + (Math.random() - 0.5) * 6, y: S.sparkFrom[1], vx: (Math.random() - 0.5) * 0.25, vy: -0.25 - Math.random() * 0.35, g: 0, life: 1 });
    }
    st.clock = (st.clock || 0) + 1;
    for (var i = list.length - 1; i >= 0; i--) {
      var s = list[i];
      s.x += s.vx; s.y += s.vy; s.vy += s.g; s.life -= burst ? 0.03 : 0.012;
      if (s.life <= 0) { list.splice(i, 1); continue; }
      g.fillStyle = s.life > 0.6 ? '#fff2b0' : s.life > 0.3 ? '#ffb347' : '#ff6a2a';
      g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
  }

  // ---- public --------------------------------------------------------------
  function show(screenId, run) {
    var kind = STOPS[screenId];
    if (!kind) { hide(); return; }
    var screen = document.getElementById(screenId);
    var stage = screen && screen.querySelector(kind === 'battle' ? '.battle-stage' : '.location-stage');
    if (!stage) { hide(); return; }
    var same = cur && cur.stage === stage;
    if (!same) {
      hide();
      cur = { screenId: screenId, kind: kind, stage: stage, layers: ensureLayers(stage), S: {}, motes: [], sparks: [] };
      if (typeof ResizeObserver === 'function') {
        var st = cur;
        st.ro = new ResizeObserver(function () { st.size = measure(st.stage); st.anchor = null; });
        st.ro.observe(stage);
      }
      stage.classList.add('has-stage-fx');
      stage.dataset.stageKind = kind;
    }
    cur.run = run;
    cur.tint = landTint(run);
    cur.anchor = null; // re-measure: the copy and buttons may have moved
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function hide() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (cur && cur.ro) cur.ro.disconnect();
    if (cur && cur.stage) {
      cur.stage.classList.remove('has-stage-fx');
      [cur.layers.back, cur.layers.light, cur.layers.motes].forEach(function (c) { var g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); });
    }
    cur = null;
  }

  window.SiegeStage = { show: show, hide: hide };
})();
