/**
 * The art of the regional pages (campaign-region-map.js): the town behind each landmark of Bob's atlas, cut from the same
 * paper with the same pen (CampaignPaperMapArt.kit). Nothing here knows the rules. It is given a plan, the spots with
 * their places on the sheet, and returns pixels:
 *   seeds(id, shape)      each page's own composition, where one was drawn by hand; the town grid otherwise
 *   footprint(id, kind)   how much paper a spot's drawing needs
 *   ground(g, M, dpr)     the still page, as a list of short steps
 *   cast(M)               the pop-ups, back to front, each with its own cutout
 *   blankPlan / blankGround / blankCast   the page of a sealed realm: the same press-out sheet for all eight
 * Rootwild and Sanctuary City are drawn here. campaign-region-map-core.js adds Emberfall, Frostveil, Zephyr Reach and the
 * Wildlands through realm(). The Outer and Elder realms are in campaign-region-map-outer.js and -elder.js.
 */
(function () {
  'use strict';
  var Book = window.CampaignPaperMapArt;
  if (!Book || !Book.kit) return;
  var K = Book.kit, INK = Book.INK, CARD = Book.CARD, mix = K.mix, alpha = K.alpha, hash = K.hash, TAU = Math.PI * 2;
  var WARP_PULL = 2.4;

  // ---- Buildings. Each stands on (0, 0), in units of one CSS pixel on a 390-wide phone ------------------------

  function leaf(p, x, y, len, wide, turn, fill, rib) {
    p.g.save(); p.g.translate(x, y); p.g.rotate(turn);
    p.path(function (g) { g.moveTo(0, 0); g.bezierCurveTo(len * .2, -wide, len * .72, -wide * .8, len, 0); g.bezierCurveTo(len * .72, wide * .8, len * .2, wide, 0, 0); }, fill, [0, -wide, len, wide], { edge: 1 });
    p.line([len * .06, 0, len * .86, 0], rib || mix(fill, '#ffffff', .38), Math.max(.7, wide * .12));
    for (var i = 1; i < 4; i++) { var q = len * (.12 + i * .17); p.line([q, 0, q + len * .12, -wide * .5], rib || mix(fill, '#ffffff', .28), .7).line([q, 0, q + len * .12, wide * .5], rib || mix(fill, INK, .18), .7); }
    p.g.restore();
  }
  function paw(p, x, y, r, c) { p.oval(x, y + r * .28, r * .62, r * .5, c, { edge: 0, flat: 1 }); [[-.72, -.12], [-.28, -.62], [.28, -.62], [.72, -.12]].forEach(function (q) { p.oval(x + q[0] * r, y + q[1] * r, r * .24, r * .3, c, { edge: 0, flat: 1 }); }); }
  function board(p, x, y, r, fill, draw) { p.circ(x, y, r, '#8a5a36', { edge: 1 }).circ(x, y, r * .78, fill, { edge: .5 }); draw(x, y, r * .62); }
  function awning(p, x, y, w, h, a, b) {
    for (var i = 0, n = Math.max(4, Math.round(w / 7)), s = w / n; i < n; i++) p.path(function (g) { g.moveTo(x + i * s + 1.5, y - h); g.lineTo(x + (i + 1) * s - (i === n - 1 ? 1.5 : 0) + (i < n - 1 ? 1.5 * (1 - 2 * (i + 1) / n) : 0), y - h); g.lineTo(x + (i + 1) * s, y); g.arc(x + (i + .5) * s, y, s / 2, 0, Math.PI); g.closePath(); }, i % 2 ? b : a, [x + i * s, y - h, x + (i + 1) * s, y + s / 2], { edge: .5 });
  }
  function smoke(p, x, y) { p.path(function (g) { [[0, 0, 3], [4, -5, 4], [2, -12, 5]].forEach(function (b) { g.moveTo(x + b[0] + b[2], y + b[1]); g.arc(x + b[0], y + b[1], b[2], 0, TAU); }); }, '#fbf3e2', [x - 4, y - 18, x + 10, y + 3], { edge: 0 }); }
  function door(p, x, y, w, h, c) { p.arch(x, y, w + 3, h + 2, '#f2dfb4', { edge: .6 }).arch(x, y, w, h, c, { edge: .4 }).circ(x + w * .26, y - h * .42, .9, '#ffd45e', { edge: 0, flat: 1 }); }
  function crate(p, x, y, s, c) { p.rect(x - s, y - s * 1.5, s * 2, s * 1.5, '#a9713f', { edge: .7 }); [-.55, 0, .55].forEach(function (q, i) { p.circ(x + q * s, y - s * 1.6, s * .42, c[i % c.length], { edge: .4 }); }); }

  /* The kit every town shares. s: [wall, roof, trim, accent]. */
  var KIT = {
    shop: function (p, s) {
      p.rect(-23, -27, 46, 27, s[0]).bricks(-23, 0, 46, 27).gable(0, -26, 50, 17, s[1]);
      p.line([-17, -33, 17, -33], mix(s[1], INK, .25), .9).line([-14, -38, 14, -38], mix(s[1], INK, .25), .9);
      p.rect(-19, -14, 21, 11, p.lit ? '#ffe07a' : '#5b4a5c', { edge: .9 }).rect(-20, -4, 23, 4, '#b77d48', { edge: .6 });
      [[-16, '#d9552f'], [-11, '#f0b83c'], [-6, '#7fae55'], [-1, '#d9552f']].forEach(function (f) { p.circ(f[0], -6, 2.5, f[1], { edge: .4 }); });
      door(p, 13, 0, 11, 18, s[2]); awning(p, -22, -14, 44, 9, s[3], '#fff3d6');
      board(p, 0, -39, 8, '#fff3d6', function (x, y, r) { p.poly([x - r, y - r * .2, x + r, y - r * .2, x + r * .7, y + r, x - r * .7, y + r], '#c98f4e', { edge: .4 }).line([x - r * .6, y - r * .2, x, y - r, x + r * .6, y - r * .2], '#8a5a36', 1.2); });
      crate(p, 26, 1, 5, ['#7fae55', '#d9552f', '#f0b83c']);
    },
    broker: function (p, s) {   // a round tent under a paw: Siegelings wait inside
      p.rect(-21, -20, 42, 20, mix(s[3], '#fff3d6', .72));
      for (var i = 0; i < 6; i++) p.rect(-21 + i * 7.2, -20, 3.6, 20, s[3], { edge: 0, flat: 1 });
      p.path(function (g) { g.moveTo(-28, -18); g.quadraticCurveTo(-6, -26, 0, -47); g.quadraticCurveTo(6, -26, 28, -18); for (var q = 0; q < 7; q++) g.arc(24 - q * 8, -18, 4, 0, Math.PI); g.closePath(); }, s[1], [-28, -47, 28, -14], { edge: 1.3 });
      p.path(function (g) { g.moveTo(0, -47); g.quadraticCurveTo(2, -26, 9, -18); g.lineTo(-9, -18); g.quadraticCurveTo(-2, -26, 0, -47); }, mix(s[1], '#fff3d6', .55), [-9, -47, 9, -18], { edge: 0, flat: 1 });
      p.flag(0, -46, 11, s[3]); p.poly([-7, 0, -7, -13, 0, -19, 7, -13, 7, 0], p.lit ? '#ffe07a' : '#4a3a4c', { edge: .9 }).poly([-7, 0, -7, -13, 0, -19, -3, -8, -10, 0], '#fff3d6', { edge: .6 }).poly([7, 0, 7, -13, 0, -19, 3, -8, 10, 0], '#fff3d6', { edge: .6 });
      board(p, 20, -29, 9, '#fff3d6', function (x, y, r) { paw(p, x, y, r, '#8a4a2c'); });
      p.path(function (g) { g.ellipse(-20, -5, 5, 6.5, 0, 0, TAU); }, '#fff7e2', [-25, -12, -15, 2]).circ(-21, -7, 1.3, s[3], { edge: 0, flat: 1 }).circ(-18.6, -3.6, 1.1, s[3], { edge: 0, flat: 1 });
    },
    trader: function (p, s) {   // a covered wagon with its shop hung on the side
      p.path(function (g) { g.moveTo(-23, -14); g.bezierCurveTo(-28, -46, 20, -46, 17, -14); g.closePath(); }, '#fbeccb', [-25, -40, 18, -14], { edge: 1.4 });
      p.path(function (g) { g.moveTo(17, -14); g.bezierCurveTo(19, -44, 1, -40, 0, -38); g.bezierCurveTo(8, -34, 9, -24, 9, -14); g.closePath(); }, s[3], [0, -40, 18, -14], { edge: .9 });
      [-14, -5].forEach(function (x) { p.g.beginPath(); p.g.moveTo(x, -14); p.g.quadraticCurveTo(x - 2, -30, x + 5, -37); p.g.lineWidth = 1.1; p.g.strokeStyle = 'rgba(138,90,54,.5)'; p.g.stroke(); });
      p.rect(-25, -15, 45, 9, s[2]).rect(-25, -15, 45, 3, mix(s[2], '#ffffff', .25), { edge: 0, flat: 1 });
      [-15, 11].forEach(function (x) { p.circ(x, -5, 6.6, '#7c4b2c').circ(x, -5, 4.4, '#d9a566', { edge: 0, flat: 1 }); for (var i = 0; i < 3; i++) { var a = i / 3 * Math.PI; p.line([x - Math.cos(a) * 5, -5 - Math.sin(a) * 5, x + Math.cos(a) * 5, -5 + Math.sin(a) * 5], '#7c4b2c', 1.1); } p.circ(x, -5, 1.6, '#7c4b2c', { edge: 0, flat: 1 }); });
      p.line([20, -10, 31, -5], '#7c4b2c', 2).line([22, -14, 25, -28], '#7c4b2c', 1.3); p.g.save(); if (p.lit) { p.g.shadowColor = '#ffb732'; p.g.shadowBlur = 14; } p.rect(22.4, -28, 5.4, 7, '#ffd45e', { edge: .7 }); p.g.restore();
      p.poly([-12, -24, -4, -28, -1, -20, -9, -16], '#d9552f', { edge: .6 }).circ(-7, -22, 1.8, '#ffd45e', { edge: 0, flat: 1 }); crate(p, -30, 1, 4.4, ['#c679c0', '#5aa0d0']);
    },
    home: function (p, s) {
      p.rect(9, -39, 6, 14, '#a5764e', { edge: .7 }); smoke(p, 12, -44);
      p.rect(-18, -20, 36, 20, s[0]).gable(0, -19, 40, 16, s[1]).line([-13, -26, 13, -26], mix(s[1], INK, .25), .8);
      door(p, -6, 0, 9, 14, s[2]); p.win(8, -5, 9, 9, true).line([8, -14, 8, -5], '#f2dfb4', .8).rect(2.5, -5, 11, 2.6, '#b77d48', { edge: .4 }); [4, 8, 12].forEach(function (x, i) { p.circ(x, -6, 1.6, ['#f08a6a', '#ffd45e', '#f08a6a'][i], { edge: 0, flat: 1 }); });
      [-24, -29].forEach(function (x) { p.rect(x, -8, 2.6, 8, '#fff3d6', { edge: .4 }); }); p.line([-30, -5, -19, -5], '#fff3d6', 1.6);
    },
    gate: function (p, s) {
      [-25, 25].forEach(function (x) { p.rect(x - 6, -36, 12, 36, s[0]).bricks(x - 6, 0, 12, 36).rect(x - 8, -39, 16, 5, mix(s[0], '#ffffff', .3), { edge: .7 }).cone(x, -38, 18, 12, s[1]).win(x, -18, 4, 8); });
      p.path(function (g) { g.moveTo(-20, -23); g.quadraticCurveTo(0, -42, 20, -23); g.lineTo(20, -34); g.quadraticCurveTo(0, -52, -20, -34); g.closePath(); }, s[2], [-20, -48, 20, -23]);
      p.flag(-25, -49, 9, s[3], -1).flag(25, -49, 9, s[3]);
    },
    temple: function (p, s, st) {   // plain stone and a pediment: every realm's own replaces it
      p.steps(0, 0, 84, 12, 3, s[0]).rect(-33, -48, 66, 37, mix(s[0], INK, .12)); [-31, -19, 11, 23].forEach(function (x) { p.rect(x, -48, 8, 37, s[0]); });
      p.rect(-38, -55, 76, 8, s[0]).poly([-40, -55, 0, -80, 40, -55], s[1]).circ(0, -63, 6, s[3]); doors(p, 0, -11, 18, 29, s[2], st); pips(p, 0, -51, st);
    },
    rival: function (p, s) { p.line([0, 0, 0, -36], '#7c4b2c', 2.4); p.poly([0, -36, 22, -34, 17, -26, 22, -18, 0, -17], '#c4343a').circ(0, -37, 2.4, '#ffd45e').line([6, -30, 14, -23], '#fff3d6', 1.8).line([14, -30, 6, -23], '#fff3d6', 1.8); p.oval(0, 0, 9, 3, '#8a7a5a'); },
    knight: function (p, s) { p.line([0, 0, 0, -40], '#7c4b2c', 2.6); p.poly([-13, -38, 13, -38, 13, -16, 0, -9, -13, -16], s[3], { edge: 1.4 }).rect(-15, -40, 30, 4, '#ffd45e', { edge: .6 }).poly([-6, -31, 6, -31, 6, -22, 0, -17, -6, -22], '#fff3d6', { edge: .4 }); p.oval(0, 0, 10, 3.4, '#8a7a5a'); },
    cave: function (p) { p.poly([-25, 0, -22, -17, -13, -30, 1, -33, 14, -27, 23, -13, 25, 0], '#8b8072').poly([1, -33, 14, -27, 23, -13, 25, 0, 11, 0, 9, -20], '#6d6458', { edge: 0, flat: 1 }).arch(-2, 0, 24, 23, '#cbbf9f').arch(-2, 0, 18, 19, '#352a3c').poly([-20, -17, -13, -30, -4, -31, -10, -22], '#8fae5a', { edge: .5 }); K.SCENERY.bush(p, ['#7fa04e', '#a7c26a']); },
    village: function (p) { p.house(-7, 0, 14, 9, '#f6e6bf', '#b9683c').house(8, 1, 12, 7, '#fbeed0', '#7d8f4a'); },
    caravan: function (p, s) { KIT.trader(p, ['', '', '#a2643a', '#e6a23c']); }
  };
  KIT.provisions = function (p, s) {   // Sunleaf: a sun-yellow shop under a leaf that is also a sun
    KIT.shop(p, ['#fbeccb', '#e0a030', '#7a5636', '#6d9a45']);
    p.g.save(); p.g.translate(0, -39); for (var i = 0; i < 9; i++) { var a = i / 9 * TAU; p.g.save(); p.g.rotate(a); p.poly([6, -2.4, 12.5, 0, 6, 2.4], '#ffd45e', { edge: .5 }); p.g.restore(); } p.circ(0, 0, 7.4, '#fff3d6', { edge: .7 }); p.g.restore();
    leaf(p, -4.4, -36, 10.5, 3.6, -.7, '#6d9a45');
  };
  KIT.forge = function (p) {   // Ember & Anvil: the chimney does the talking
    p.poly([8, -26, 10, -52, 20, -52, 22, -26], '#8c5a4a').rect(8, -55, 14, 5, '#c67c48', { edge: .7 }); smoke(p, 14, -60);
    p.rect(-25, -27, 48, 27, '#cdb79a').bricks(-25, 0, 48, 27).gable(-1, -26, 52, 16, '#a8432f').line([-18, -33, 14, -33], '#7c2f26', .9);
    p.arch(-9, 0, 25, 24, '#8a6a50').arch(-9, 0, 20, 20, '#5a2c24'); p.g.save(); p.g.shadowColor = '#ff8a2a'; p.g.shadowBlur = 12; p.path(function (g) { g.moveTo(-9, -15); g.quadraticCurveTo(0, -6, -4, -1); g.lineTo(-15, -1); g.quadraticCurveTo(-17, -7, -9, -15); }, '#ff9a34', [-16, -15, -2, 0], { edge: .4 }); p.g.restore();
    p.win(14, -7, 8, 10, true); p.path(function (g) { g.moveTo(16, 1); g.lineTo(19, -3); g.lineTo(18, -6); g.lineTo(11, -8); g.lineTo(11, -11); g.lineTo(32, -11); g.lineTo(32, -8); g.lineTo(27, -6); g.lineTo(26, -3); g.lineTo(29, 1); g.closePath(); }, '#59626b', [11, -11, 32, 1], { edge: 1 });
  };
  KIT.lodge = function (p) {   // Scout Lodge: a steep log roof and a lookout flag
    p.poly([-28, 0, 0, -52, 28, 0], '#6f8a4a').poly([-20, 0, 0, -39, 20, 0], '#c69a60'); [-6, -12, -18, -24].forEach(function (y) { var w = 20 * (1 + y / 39); p.line([-w, y, w, y], '#94683c', 1.1); });
    p.poly([0, -52, 28, 0, 20, 0, 0, -39], '#4f6b38', { edge: 0, flat: 1 }); door(p, 0, 0, 12, 18, '#6b4a34'); p.circ(0, -25, 4, p.lit ? '#ffe07a' : '#54425a', { edge: .8 }); p.flag(0, -51, 13, '#f0b83c');
    p.line([-24, 1, -30, -18], '#7c4b2c', 1.6).line([-34, 1, -29, -18], '#7c4b2c', 1.6); p.poly([-37, -13, -22, -16, -23, -9, -36, -6], '#fff3d6', { edge: .6 }).line([-33, -10.6, -30, -12, -27, -10.6], '#c4343a', 1);
  };

  /** Paper doors: shut until the realm is rallied, then folded back with the light on. */
  function doors(p, x, y, w, h, c, st) {
    p.arch(x, y, w + 7, h + 5, mix(c, '#fff3d6', .7));
    if (st === 'shut') { p.arch(x, y, w, h, c).line([x, y, x, y - h + 1], mix(c, INK, .55), 1.4).line([x - w * .34, y - h * .3, x + w * .34, y - h * .3], '#d9b25a', 1.6).circ(x - 2.6, y - h * .42, 1.2, '#ffd45e', { edge: 0, flat: 1 }).circ(x + 2.6, y - h * .42, 1.2, '#ffd45e', { edge: 0, flat: 1 }); return; }
    p.g.save(); p.g.shadowColor = '#ffb732'; p.g.shadowBlur = 16; p.arch(x, y, w, h, '#ffd76a', { edge: 0 }); p.g.restore(); p.arch(x, y, w * .58, h * .74, '#fff6cf', { edge: 0, flat: 1 });
    [-1, 1].forEach(function (d) { p.poly([x + d * w / 2, y, x + d * w / 2, y - h * .72, x + d * (w / 2 + w * .34), y - h * .62, x + d * (w / 2 + w * .34), y + 3], c, { edge: .7 }); });
  }
  /** Four trials, four little lamps over the door. */
  function pips(p, x, y, st) { var n = st === 'done' ? 4 : /^open/.test(st) ? +st.slice(4) : 0; for (var i = 0; i < 4; i++) { var a = x + (i - 1.5) * 8; p.poly([a, y - 3.4, a + 3.2, y, a, y + 3.4, a - 3.2, y], i < n ? '#ffd45e' : '#6b5c56', { edge: .6 }); } }

  // ---- Rootwild: everything here grew ------------------------------------------------------------------------------

  var BARK = '#7c5436', MOSS = '#7fa650';
  function clump(p, blobs, c, edge) { [edge, 0].forEach(function (e) { p.path(function (g) { blobs.forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, c, bounds(blobs), { edge: e, flat: !e }); }); }
  function bounds(b) { return [Math.min.apply(0, b.map(function (q) { return q[0] - q[2]; })), Math.min.apply(0, b.map(function (q) { return q[1] - q[2]; })), Math.max.apply(0, b.map(function (q) { return q[0] + q[2]; })), Math.max.apply(0, b.map(function (q) { return q[1] + q[2]; }))]; }
  function shroomAt(p, x, y, s, c, v) { p.g.save(); p.g.translate(x, y); p.g.scale(s, s); K.SCENERY.shroom(p, c, v || 0); p.g.restore(); }

  var ROOT = {
    temple: function (p, s, st) {   // Rootheart Temple: old stone, held in the arms of a tree that grew through its roof
      var stone = '#c9c19a', dark = '#9d9874';
      clump(p, [[-30, -66, 13], [30, -66, 13], [-15, -79, 15], [15, -79, 15], [0, -88, 13], [-43, -54, 8], [43, -54, 8]], '#4f8142', 2);
      clump(p, [[-32, -70, 6], [-17, -84, 8], [11, -87, 8], [27, -71, 6]], '#8dbb5a', 0);
      p.steps(0, 0, 86, 13, 3, stone).rect(-31, -49, 62, 37, dark).bricks(-31, -12, 62, 37);
      [-31, 21].forEach(function (x) { p.rect(x, -48, 10, 36, stone).rect(x - 2, -50, 14, 4, '#ddd6b2', { edge: .6 }); });
      p.rect(-36, -57, 72, 8, stone).poly([-37, -57, 0, -76, 37, -57], '#ddd6b2');
      p.poly([-37, -57, -20, -65.6, -14, -57, -20, -54, -26, -57, -31, -53], MOSS, { edge: .4 }).poly([20, -57, 26, -62.6, 37, -57, 32, -52, 27, -56], MOSS, { edge: .4 });
      [-1, 1].forEach(function (d) {   // two roots come down the front like folded arms
        p.path(function (g) { g.moveTo(d * 9, -80); g.bezierCurveTo(d * 34, -78, d * 45, -58, d * 40, -36); g.bezierCurveTo(d * 37, -20, d * 44, -8, d * 57, 2); g.lineTo(d * 41, 3); g.bezierCurveTo(d * 32, -6, d * 28, -20, d * 32, -36); g.bezierCurveTo(d * 36, -54, d * 24, -66, d * 5, -69); g.closePath(); }, BARK, [-57, -80, 57, 3], { edge: 1.3 });
        p.line([d * 20, -73, d * 34, -61, d * 36, -44], '#a9794e', 1.3).line([d * 35, -26, d * 40, -8], '#5a3a26', 1.2);
      });
      // The heart itself: two leaves folded together.
      p.path(function (g) { g.moveTo(0, -57); g.bezierCurveTo(-16, -66, -11, -80, 0, -73); g.bezierCurveTo(11, -80, 16, -66, 0, -57); }, st === 'shut' ? '#a9b56a' : '#b6e05a', [-13, -78, 13, -57], { edge: 1.1 }).line([0, -59, 0, -71], '#5f8f42', 1.1);
      doors(p, 0, -12, 21, 29, '#8a5a36', st); pips(p, 0, -53, st);
      p.poly([-12, 0, 12, 0, 16, 5, -16, 5], '#e6ddb4', { edge: .6 }); shroomAt(p, -37, 3, .55, ['#d0693f', '#fbeccb']); shroomAt(p, 45, 4, .45, ['#d99a3c', '#fbeccb'], 1);
    },
    shop: function (p) {   // Underleaf Goods: a stall under one enormous leaf
      p.rect(-22, -24, 44, 24, '#ecd9a6').bricks(-22, 0, 44, 24); [-21, 17].forEach(function (x) { p.rect(x, -30, 4, 30, BARK, { edge: .6 }); });
      p.rect(-14, -19, 17, 13, p.lit ? '#ffe07a' : '#5b4a5c', { edge: .7 }).rect(-17, -7, 23, 7, '#b77d48', { edge: .7 }); [[-13, '#d9552f'], [-8, '#f0b83c'], [-3, '#d9552f'], [2, '#c679c0']].forEach(function (f) { p.circ(f[0], -9, 2.7, f[1], { edge: .4 }); });
      door(p, 11.5, 0, 9, 17, '#6b4a34');
      p.path(function (g) { g.moveTo(-35, -20); g.bezierCurveTo(-28, -47, 3, -56, 38, -45); g.bezierCurveTo(34, -28, 20, -19, 6, -23); g.bezierCurveTo(-8, -27, -22, -25, -35, -20); }, '#6fa04a', [-35, -52, 38, -20], { edge: 1.5 });
      p.path(function (g) { g.moveTo(-35, -20); g.bezierCurveTo(-28, -47, 3, -56, 38, -45); g.quadraticCurveTo(0, -42, -35, -20); }, '#93c062', [-35, -52, 38, -20], { edge: 0, flat: 1 });
      p.line([-40, -14, -34, -21, -6, -36, 36, -45], '#4a7436', 1.6).line([-20, -29, -17, -41], '#4a7436', .9).line([-6, -36, 0, -47], '#4a7436', .9).line([9, -41, 16, -48], '#4a7436', .9).line([-14, -32, -5, -27], '#4a7436', .9).line([2, -39, 12, -27], '#4a7436', .9).line([16, -43, 24, -32], '#4a7436', .9);
      crate(p, 27, 1, 4.8, ['#8cbf33', '#d9552f', '#f0b83c']); crate(p, -28, 2, 4.2, ['#f0b83c', '#c0693f']);
    },
    broker: function (p) {   // a hollow stump with a nest on top
      p.path(function (g) { g.moveTo(-27, 1); g.bezierCurveTo(-20, -6, -22, -20, -20, -32); g.lineTo(20, -32); g.bezierCurveTo(22, -20, 20, -6, 28, 1); g.lineTo(14, 1); g.lineTo(11, -3); g.lineTo(-11, -3); g.lineTo(-14, 1); g.closePath(); }, BARK, [-27, -32, 28, 1], { edge: 1.3 });
      p.line([-15, -28, -16, -10], '#5a3a26', 1.1).line([16, -28, 17, -12], '#5a3a26', 1.1).line([12, -27, 12, -20], '#a9794e', 1); p.oval(0, -32, 21, 6, '#e6c892').oval(0, -32, 14, 3.8, '#c99c62', { edge: .5, flat: 1 });
      p.path(function (g) { g.ellipse(0, -36, 15, 6.5, 0, 0, TAU); }, '#a57a46', [-15, -43, 15, -30]); [[-7, -41, '#fff7e2'], [1, -43.5, '#cdebc0'], [8, -41, '#ffe3b8']].forEach(function (e) { p.oval(e[0], e[1], 4.4, 5.8, e[2], { edge: .6 }); }); p.circ(-8, -43, 1, '#7fa650', { edge: 0, flat: 1 }).circ(2, -45, 1.1, '#7fa650', { edge: 0, flat: 1 });
      p.path(function (g) { g.moveTo(-15, -33); for (var i = 0; i < 6; i++) g.lineTo(-12 + i * 5, -30 - (i % 2) * 4); g.quadraticCurveTo(12, -25, 0, -26); g.quadraticCurveTo(-12, -26, -15, -33); }, '#c79b5c', [-15, -36, 15, -26], { edge: .7 });
      p.arch(0, 0, 17, 22, '#e6c892').arch(0, 0, 13, 18, p.lit ? '#ffe07a' : '#40303c'); board(p, 23, -22, 9, '#fff3d6', function (x, y, r) { paw(p, x, y, r, '#5f7f35'); });
      leaf(p, -18, -30, 15, 4.6, -2.5, '#7fae55'); leaf(p, 18, -31, 13, 4.2, -.7, '#93c062');
    },
    trader: function (p) {   // a hand cart with a toadstool for a roof
      p.poly([-24, -16, 20, -16, 16, -5, -20, -5], '#8a5a36', { edge: 1.2 }).line([-22, -11, 18, -11], '#6b4426', 1).line([18, -14, 33, -20], '#7c4b2c', 2.4);
      p.path(function (g) { g.moveTo(-7, -15); g.quadraticCurveTo(-3, -27, -7, -35); g.lineTo(7, -35); g.quadraticCurveTo(3, -27, 7, -15); g.closePath(); }, '#fbeccb', [-7, -35, 7, -15], { edge: 1 });
      p.path(function (g) { g.moveTo(-31, -30); g.bezierCurveTo(-29, -50, 29, -50, 31, -30); g.quadraticCurveTo(0, -23, -31, -30); g.closePath(); }, '#c4633c', [-31, -47, 31, -26], { edge: 1.4 }); [[-15, -36, 3.6], [1, -40, 4.2], [16, -35, 3.2], [-4, -31, 2.2]].forEach(function (q) { p.oval(q[0], q[1], q[2], q[2] * .7, '#fbeccb', { edge: 0, flat: 1 }); });
      [[-16, '#7fae55'], [-9, '#f0b83c'], [9, '#c679c0'], [15, '#5aa0d0']].forEach(function (q) { p.circ(q[0], -18, 3.4, q[1], { edge: .5 }); }); p.line([26, -30, 26, -24], '#7c4b2c', 1.2).rect(23.4, -24, 5.2, 6.4, '#ffd45e', { edge: .7 });
      p.circ(-10, -4, 7, '#7c4b2c').circ(-10, -4, 4.6, '#d9a566', { edge: 0, flat: 1 }).line([-15, -4, -5, -4], '#7c4b2c', 1.1).line([-10, -9, -10, 1], '#7c4b2c', 1.1).line([12, -6, 14, 2], '#7c4b2c', 2.4);
    },
    home: function (p) {   // a neighbour's burrow
      p.rect(12, -36, 6, 14, '#a5764e', { edge: .7 }); smoke(p, 15, -41);
      p.path(function (g) { g.moveTo(-28, 0); g.bezierCurveTo(-27, -22, -13, -34, 2, -33); g.bezierCurveTo(18, -32, 27, -18, 28, 0); g.closePath(); }, '#7fae55', [-28, -34, 28, 0], { edge: 1.5 });
      p.path(function (g) { g.moveTo(-24, -4); g.bezierCurveTo(-23, -20, -12, -30, 0, -30); g.bezierCurveTo(-10, -22, -15, -12, -15, -2); g.closePath(); }, '#a9cf74', [-24, -30, 0, -2], { edge: 0, flat: 1 });
      p.circ(-2, -11, 12, '#e6d2a0').circ(-2, -11, 9.4, '#c4663a').line([-2, -20, -2, -2], '#8a4326', .9).circ(1.4, -11, 1.2, '#ffd45e', { edge: 0, flat: 1 }).rect(-15, -1.6, 26, 3.6, '#d9c08c', { edge: .5 });
      p.circ(17, -10, 4.4, '#e6d2a0', { edge: .7 }).circ(17, -10, 3, p.lit ? '#ffe07a' : '#54425a', { edge: 0 }); [[-20, -13], [8, -29], [21, -20], [-9, -28]].forEach(function (f, i) { p.circ(f[0], f[1], 1.5, i % 2 ? '#fff3c4' : '#f29a6a', { edge: 0, flat: 1 }); });
    },
    gate: function (p) {   // two living trunks that grew together over the road
      [-1, 1].forEach(function (d) {
        p.path(function (g) { g.moveTo(d * 36, 1); g.bezierCurveTo(d * 30, -8, d * 32, -22, d * 28, -32); g.bezierCurveTo(d * 22, -45, d * 8, -47, 0, -46); g.lineTo(0, -37); g.bezierCurveTo(d * 10, -38, d * 17, -34, d * 19, -25); g.bezierCurveTo(d * 21, -14, d * 19, -6, d * 16, 1); g.closePath(); }, BARK, [-36, -47, 36, 1], { edge: 1.3 });
        p.line([d * 26, -28, d * 26, -8], '#5a3a26', 1.1).line([d * 9, -42, d * 20, -36], '#a9794e', 1.1);
      });
      clump(p, [[-26, -42, 9], [-13, -50, 10], [2, -53, 10], [16, -49, 10], [28, -40, 8]], '#4f8142', 1.6); clump(p, [[-15, -53, 5], [1, -57, 5], [15, -52, 4.6], [-27, -44, 4]], '#8dbb5a', 0);
      p.line([0, -38, 0, -32], '#d9b878', 1.2); p.g.save(); p.g.shadowColor = '#ffb732'; p.g.shadowBlur = p.lit ? 20 : 8; p.poly([-4, -32, 4, -32, 5, -23, -5, -23], '#ffd45e', { edge: .7 }); p.g.restore();
      shroomAt(p, -35, 3, .5, ['#d0693f', '#fbeccb']);
    }
  };
  /** A young fern still rolled up: one stem and its curl, `r` wide. */
  function curl(p, x, y, tipX, tipY, r, c, d) {
    var g = p.g, i;
    function run() { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (tipX - x) * .1, y + (tipY - y) * .7, tipX - d * r, tipY); for (i = 0; i <= 44; i++) { var t = i / 44, a = Math.PI + t * TAU * 1.45, q = r * (1 - t * .8); g.lineTo(tipX + d * Math.cos(a) * q, tipY + Math.sin(a) * q); } }
    g.save(); g.lineCap = g.lineJoin = 'round';
    g.save(); g.shadowColor = 'rgba(38,20,48,.42)'; g.shadowBlur = 5; g.shadowOffsetX = 1.6; g.shadowOffsetY = 3; run(); g.strokeStyle = CARD; g.lineWidth = r * .62 + 2; g.stroke(); g.restore();
    run(); g.strokeStyle = c; g.lineWidth = r * .62; g.stroke(); run(); g.strokeStyle = mix(c, '#ffffff', .3); g.lineWidth = r * .16; g.stroke(); g.restore();
  }
  /** A broad smooth heart of a leaf, tip down, its ribs following the edge. */
  function heart(p, x, y, r, turn, c) {
    p.g.save(); p.g.translate(x, y); p.g.rotate(turn);
    p.path(function (g) { g.moveTo(0, r * 1.15); g.bezierCurveTo(-r * 1.25, r * .5, -r * 1.2, -r * .95, -r * .34, -r * .8); g.quadraticCurveTo(0, -r * .72, 0, -r * .5); g.quadraticCurveTo(0, -r * .72, r * .34, -r * .8); g.bezierCurveTo(r * 1.2, -r * .95, r * 1.25, r * .5, 0, r * 1.15); }, c, [-r, -r, r, r], { edge: 1.1 });
    [-.62, -.3, 0, .3, .62].forEach(function (q) { p.g.beginPath(); p.g.moveTo(0, -r * .5); p.g.quadraticCurveTo(r * q * 1.5, -r * .1, r * q * .5, r * .72); p.g.strokeStyle = mix(c, '#ffffff', .32); p.g.lineWidth = .9; p.g.stroke(); });
    p.g.restore();
  }
  /** One frame of the woodland tunnel, growing in from a page edge: a mossy root with curled ferns, broad leaves or toadstools. */
  function bank(p, tier, seed) {
    var c = [['#8db765', '#a9cd7d'], ['#74a350', '#97c469'], ['#548544', '#78a857'], ['#35653f', '#528650']][tier], d = seed % 3, i;
    p.path(function (g) { g.moveTo(-12, -14); g.bezierCurveTo(4, -12, 10, 6, 24, 14); g.quadraticCurveTo(34, 19, 46, 20); g.quadraticCurveTo(36, 27, 20, 25); g.lineTo(-12, 26); g.closePath(); }, mix(BARK, '#d9b88a', .32 - tier * .1), [-12, -14, 46, 27], { edge: 1.2 }).line([-4, -4, 8, 11, 24, 19], '#b98d5e', 1.2);
    if (d === 0) { curl(p, 4, 12, 18, -30, 9, c[1], 1); curl(p, 14, 18, 33, -7, 6, c[0], 1); }
    else if (d === 1) { heart(p, 8, -16, 14, -.5, c[0]); heart(p, 22, -1, 11.5, -.75, c[1]); curl(p, 2, -8, 7, -42, 6.4, c[1], 1); }
    else { curl(p, 2, 8, 9, -36, 8, c[1], 1); shroomAt(p, 22, 17, 1, ['#d0693f', '#fbeccb'], 1); shroomAt(p, 34, 20, .62, ['#d99a3c', '#fbeccb']); }
    clump(p, [[-8, 22, 11], [4, 24, 9], [14, 26, 7], [27, 27, 5.4]], c[0], 1.3); clump(p, [[-6, 17, 5], [5, 20, 4], [15, 23, 3]], c[1], 0);
    if (d === 0) shroomAt(p, 25, 26, .5, ['#d0693f', '#fbeccb']);
  }
  /** The far end of the tunnel: boughs that meet over the temple glade. */
  function boughs(p) {
    [-1, 1].forEach(function (d) { p.path(function (g) { g.moveTo(d * 92, 6); g.bezierCurveTo(d * 84, -30, d * 70, -60, d * 30, -66); g.quadraticCurveTo(d * 10, -68, 0, -62); g.lineTo(0, -57); g.quadraticCurveTo(d * 40, -62, d * 58, -42); g.bezierCurveTo(d * 72, -24, d * 74, -8, d * 76, 6); g.closePath(); }, '#8f6a48', [-92, -68, 92, 6], { edge: 1.3 }); });
    clump(p, [[-86, -22, 14], [-76, -44, 16], [-56, -60, 16], [-32, -70, 15], [-8, -73, 14], [14, -73, 14], [36, -69, 15], [58, -59, 16], [77, -43, 16], [87, -21, 14]], '#8db765', 2);
    clump(p, [[-79, -50, 8], [-58, -67, 8], [-33, -77, 7], [-6, -80, 7], [15, -80, 6], [38, -76, 7], [60, -66, 8], [80, -48, 7]], '#b4d487', 0);
  }

  // ---- Sanctuary City: honey stone, red and blue roofs, one ring wall --------------------------------------------------

  var HONEY = '#ecd29a', HONEY_LIT = '#f8e9c0', RED = '#c4452f', BLUE = '#3f6fa8';
  function sun(p, x, y, r, c) { p.g.save(); p.g.translate(x, y); p.path(function (g) { for (var i = 0; i < 16; i++) { var a = i / 16 * TAU - Math.PI / 2, q = i % 2 ? r * .42 : r; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); }, c, [-r, -r, r, r], { edge: 0, flat: 1 }); p.g.restore(); }
  function cloth(p, x, y, w, h) { p.poly([x - w / 2, y, x + w / 2, y, x + w / 2, y + h, x, y + h * .8, x - w / 2, y + h], RED, { edge: .8 }).rect(x - w / 2 - 1.4, y - 1.6, w + 2.8, 2.6, '#ffd45e', { edge: .4 }); sun(p, x, y + h * .4, w * .34, '#ffd45e'); }
  var CITY = {
    arena: function (p) {   // the drum of the Arena, with the city's keep and towers risen behind it as on the world map
      p.rect(-15, -112, 30, 60, '#f2deb2').bricks(-15, -56, 30, 54).wall(-17, -106, 34, 6, '#e3c48c', 4).cone(0, -111, 27, 21, BLUE).flag(0, -131, 13, '#ffd84a').win(-6, -86, 5, 10).win(6, -86, 5, 10);
      [[-47, -1], [47, 1]].forEach(function (t) { p.rect(t[0] - 9, -82, 18, 40, HONEY).bricks(t[0] - 9, -44, 18, 36).wall(t[0] - 10.5, -78, 21, 6, '#f2deb2', 3).cone(t[0], -83, 24, 22, RED).win(t[0], -62, 5, 9).flag(t[0], -103, 12, '#ffd84a', t[1]); });
      p.oval(0, -58, 69, 17, '#d8b679').oval(0, -57, 59, 13, '#b98f58', { edge: .8 }).oval(0, -55.5, 49, 9.6, '#cfa768', { edge: .8 }).oval(0, -54, 38, 6.6, '#f3dfae', { edge: .8 });
      p.path(function (g) { g.moveTo(-69, -58); g.lineTo(-65, -6); g.bezierCurveTo(-48, 7, 48, 7, 65, -6); g.lineTo(69, -58); g.bezierCurveTo(56, -36, -56, -36, -69, -58); g.closePath(); }, HONEY, [-69, -58, 69, 6], { edge: 1.6 });
      p.path(function (g) { g.moveTo(24, -42); g.bezierCurveTo(48, -44, 62, -50, 69, -58); g.lineTo(65, -6); g.quadraticCurveTo(52, 2, 30, 3.6); g.closePath(); }, '#c99f62', [24, -58, 69, 4], { edge: 0, flat: 1 }); p.bricks(-56, 0, 112, 36);
      for (var i = -5; i <= 5; i++) { var a = i * .235, c = Math.cos(a), x = Math.sin(a) * 71, y = -58 + 17 * c * (1.18 - Math.abs(i) * .02); if (Math.abs(i) > 1) { p.arch(x, y + 22, 10.5 * c, 16, '#fbeccb', { edge: .4 }).arch(x, y + 22, 7.6 * c, 13.4, p.lit ? '#ffe07a' : '#7a5a4c', { edge: 0, flat: 1 }); } p.rect(x - 4 * c, y - 6, 8 * c, 6, HONEY_LIT, { edge: .6 }); }
      p.path(function (g) { g.moveTo(-66, -29); g.bezierCurveTo(-46, -13, 46, -13, 66, -29); g.lineTo(65.6, -25.6); g.bezierCurveTo(46, -9.6, -46, -9.6, -65.6, -25.6); g.closePath(); }, HONEY_LIT, [-66, -29, 66, -9], { edge: .4 });
      cloth(p, -42, -28, 11, 21); cloth(p, 42, -28, 11, 21);
      p.rect(-20, -44, 40, 48, '#f2deb2').poly([-24, -44, 0, -58, 24, -44], '#e3c48c'); sun(p, 0, -48.5, 5.5, '#c4452f');
      p.arch(0, 4, 27, 40, '#c79a5c').arch(0, 4, 20, 34, '#5a3a30'); p.arch(0, 4, 13, 22, p.lit ? '#ffd15a' : '#8a5a3c', { edge: 0, flat: 1 });
      p.poly([-15, 4, 15, 4, 19, 8, -19, 8], '#fbeccb', { edge: .7 }).poly([-19, 8, 19, 8, 24, 12, -24, 12], '#f0d9a6', { edge: .7 });
      [[-62, -66, -1], [62, -66, 1], [-30, -72, -1], [30, -72, 1]].forEach(function (f) { p.flag(f[0], f[1] + 14, 15, f[0] * f[0] > 1000 ? RED : BLUE, f[2]); });
    },
    gate: function (p) {
      p.wall(-24, 0, 48, 34, HONEY, 6); [-1, 1].forEach(function (d) { var x = d * 31; p.rect(x - 11, -46, 22, 47, HONEY).bricks(x - 11, 0, 22, 44).wall(x - 12.5, -42, 25, 7, '#f2deb2', 3).cone(x, -48, 29, 24, d < 0 ? BLUE : RED).flag(x, -70, 12, '#ffd84a', d).win(x, -24, 6, 11); });
      p.arch(0, 0, 32, 32, '#c79a5c').arch(0, 0, 25, 27, '#7a5038').arch(0, 0, 20, 22, '#c8e0c0', { edge: 0, flat: 1 }).poly([-10, 0, 10, 0, 3, -9, -3, -9], '#e6bd82', { edge: 0, flat: 1 }); p.poly([-12.5, -27, 12.5, -27, 12.5, -20, -12.5, -20], '#5a3a26', { edge: 0, flat: 1 }); [-9, -4.5, 0, 4.5, 9].forEach(function (x) { p.line([x, -27, x, -17], '#5a3a26', 1.5); });
      sun(p, 0, -36.5, 4.6, '#c4452f'); cloth(p, -31, -16, 9, 15); cloth(p, 31, -16, 9, 15);
    },
    broker: function (p) { KIT.broker(p, ['', BLUE, '', '#d2693d']); },
    trader: function (p) { KIT.trader(p, ['', '', '#a2643a', BLUE]); },
    home: function (p) { KIT.home(p, ['#fbeed0', '#d2693d', '#4d86a8', '']); },
    fountain: function (p) {
      p.oval(0, -3, 30, 11, '#f2deb2').oval(0, -7, 25, 9, HONEY, { edge: .9 }).oval(0, -8, 21, 6.8, '#4bb7c0', { edge: .7 }).oval(-5, -9, 9, 2.4, '#a9e6e4', { edge: 0, flat: 1 });
      p.rect(-3.4, -26, 6.8, 19, '#f2deb2').oval(0, -25, 13, 4.6, HONEY, { edge: .9 }).oval(0, -26, 10, 3, '#4bb7c0', { edge: .5 }).rect(-2, -35, 4, 9, '#f2deb2', { edge: .6 }).circ(0, -37, 3.6, '#ffd45e');
      [[-1, 10], [1, 10], [-1, 5], [1, 5]].forEach(function (q) { p.g.beginPath(); p.g.moveTo(q[0] * 1.5, -34); p.g.quadraticCurveTo(q[0] * q[1] * 1.4, -38, q[0] * q[1] * 1.5, -12); p.g.lineWidth = 1.7; p.g.strokeStyle = 'rgba(230,250,250,.92)'; p.g.lineCap = 'round'; p.g.stroke(); });
    },
    stall: function (p, s) { [-12, 11].forEach(function (x) { p.rect(x - 1, -20, 2, 20, '#8a5a36', { edge: .4 }); }); p.rect(-14, -8, 28, 8, '#b77d48', { edge: .7 }); [-9, -3, 3, 9].forEach(function (x, i) { p.circ(x, -9, 2.6, ['#d9552f', '#f0b83c', '#7fae55', '#c679c0'][i], { edge: .4 }); }); awning(p, -15, -16, 30, 8, s, '#fff3d6'); }
  };
  /* Two pieces of small town scenery the world map has no need of. */
  K.SCENERY.town = function (p, c, v) { p.rect(3, -34 - v * 2, 4, 9, mix(c[0], INK, .3), { edge: .5 }).house(0, 0, 17 + v * 2, 15 + v * 3, c[1], c[0]); p.win(-4.6, -8, 3.4, 5, true).win(4.6, -8, 3.4, 5, true).arch(0, 0, 4.6, 7, '#7a5636', { edge: .4 }); };
  K.SCENERY.post = function (p) { p.rect(-1, -22, 2, 22, '#6b4a34', { edge: .5 }).rect(-3, -27, 6, 6, '#ffd45e', { edge: .7 }).cone(0, -26.5, 8.4, 4, '#3f6fa8'); };

  // ---- Compositions ----------------------------------------------------------------------------------------------------------

  /* Shares of the page, only where a page has been composed by hand. arrange() still checks every one against the compass. */
  var SEEDS = {
    earth: { tall: { temple: [.55, .245], home: [.17, .285], broker: [.85, .40], shop: [.155, .54], trader: [.84, .62], knight: [.5, .735], gate: [.5, .925] },
      wide: { temple: [.655, .37], home: [.235, .34], broker: [.86, .42], shop: [.145, .63], trader: [.83, .74], knight: [.43, .70], gate: [.45, .93] } },
    sanctuary: { tall: { arena: [.5, .40], broker: [.22, .42], trader: [.78, .42], provisions: [.2, .62], forge: [.8, .62], home: [.29, .80], lodge: [.71, .80], gate: [.5, .93] },
      wide: { arena: [.49, .551], broker: [.253, .175], trader: [.9, .219], provisions: [.323, .784], forge: [.685, .54], home: [.1, .95], lodge: [.837, .699], gate: [.497, .95] } }
  };
  var PRINT = { temple: [112, 142], knight: [48, 50], arena: [142, 146], gate: [72, 60], shop: [64, 52], broker: [58, 54], trader: [62, 44], home: [56, 46], rival: [30, 40], blank: [48, 38], landmark: [112, 142], provisions: [58, 52], forge: [58, 60], lodge: [62, 62], sign: [40, 44], cave: [46, 34], caravan: [60, 44], village: [30, 24] };
  function footprint(id, kind) { return id === 'sanctuary' && kind === 'gate' ? [88, 78] : PRINT[kind] || [50, 50]; }
  var TOWNS_ARE_WHOLE = { fire: 1, ice: 1, wind: 1, earth: 1 };   // the core pages set the temple in scenery of its own, away from the square
  function seeds(id, shape) { var s = SEEDS[id] || {}; return s[shape] || s.tall || {}; }
  function palette(id) { var s = Book.STOCK[id] || Book.STOCK.wildlands; return [mix(s[1], '#fff3d6', .5), mix(s[2], s[3], .3), mix(s[2], INK, .1), s[3]]; }

  // ---- The town plan on the page ------------------------------------------------------------------------------------------------

  /** Carries any point of the real town to the page, so streets and scenery follow the spots they serve. */
  function warp(M) {
    if (M.warp) return M.warp;
    if (M.id === 'wildlands') return (M.warp = homeWarp(M));
    var b = M.book, pins = [], i;
    function flat(x, y) { return [b.x + b.w * (.07 + .86 * x), b.y + b.h * (.07 + .86 * y)]; }
    M.list.forEach(function (p) { var a = M.at[p.key], f = flat(p.x, p.y); pins.push([p.x, p.y, a.x - f[0], a.y + 4 * M.U - f[1], 1]); });
    for (i = 0; i <= 4; i++) [[0, i / 4], [1, i / 4], [i / 4, 0], [i / 4, 1]].forEach(function (e) { pins.push([e[0], e[1], 0, 0, .4]); });
    return (M.warp = function (x, y) {
      var f = flat(x, y), q = pull(pins, x, y);
      return [f[0] + q[0], f[1] + q[1]];
    });
  }
  /**
   * The Wildlands' real ground is a square and its island is not. So the coast is fixed and the ground gives way: each point
   * keeps its share of the way from the middle to the edge, but of the way to the coast on that side. The spots that have been
   * pushed apart then pull their surroundings with them, never past the shore. A direction sign pulls nothing: its road ends at the bridge.
   */
  var SHORE = .93;
  function homeWarp(M) {
    var c = M.c, land = { pts: M.land, c: c }, box = M.field.box, pins = [], A = M.list.area, i, hub = A.roads[1][0];
    function fit(x, y) {
      var sx = (x * A.width - 2500) / 2300, sy = (y * A.height - 2220) / 1960, a = Math.atan2(sy * box.h, sx * box.w), r = Math.min(1, Math.max(Math.abs(sx), Math.abs(sy))) * SHORE * reach(land, a);
      return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r];
    }
    function pin(x, y, px, py, w) { var f = fit(x, y); pins.push([x, y, px - f[0], py - f[1], w]); }
    M.list.forEach(function (p) { var a = M.at[p.key]; if (a && p.kind !== 'sign') pin(p.x, p.y, a.x, a.y + 4 * M.U, 1); });
    if (M.mid) pin(hub[0] / A.width, hub[1] / A.height, M.mid.x, M.mid.y - 3 * M.U, 2);   // the signpost stands where the roads meet
    for (i = 0; i <= 4; i++) [[0, i / 4], [1, i / 4], [i / 4, 0], [i / 4, 1]].forEach(function (e) { pins.push([e[0], e[1], 0, 0, .4]); });
    return function (x, y) {
      var f = fit(x, y), q = pull(pins, x, y), px = f[0] + q[0] - c.x, py = f[1] + q[1] - c.y, r = Math.hypot(px, py) || 1, most = reach(land, Math.atan2(py, px)) * SHORE, t = Math.min(1, most / r);
      return [c.x + px * t, c.y + py * t];
    };
  }
  function pull(pins, x, y) {
    var sx = 0, sy = 0, sw = 0;
    pins.forEach(function (q) { var w = q[4] / Math.pow(Math.pow(q[0] - x, 2) + Math.pow(q[1] - y, 2) + 1e-5, WARP_PULL / 2); sx += q[2] * w; sy += q[3] * w; sw += w; });
    return [sx / sw, sy / sw];
  }
  /**
   * The Wildlands' roads. Each runs as it really does up to its last bend, then straight for the one bridge the world map has:
   * past the realm's gate where that stands on this side. The real last leg is left out, or a road would cross the sea twice.
   */
  function homeRoads(M) {
    var A = M.list.area, W = warp(M), gates = ways(M).filter(function (w) { return !w.trail; }).map(function (w) {
      var p = M.list.filter(function (q) { return q.key === w.from; })[0], s = w.shore, d = w.out[Math.min(3, w.out.length - 1)], l = Math.hypot(d[0] - s[0], d[1] - s[1]) || 1, z = Math.hypot(M.c.x - s[0], M.c.y - s[1]);
      var ux = (s[0] - d[0]) / l + (M.c.x - s[0]) / z, uy = (s[1] - d[1]) / l + (M.c.y - s[1]) / z, v = Math.hypot(ux, uy) || 1;   // half in line with the bridge, half straight inland
      return { x: p.x * A.width, y: p.y * A.height, end: [13, 6].map(function (n) { return [s[0] + ux / v * n * M.u, s[1] + uy / v * n * M.u]; }).concat([s]) };
    });
    return A.roads.map(function (r) {
      var head = [], tail = [], mid = r.filter(function (q) {
        var g = gates.filter(function (e) { return Math.hypot(e.x - q[0], e.y - q[1]) < 700; })[0]; if (!g) return true;
        if (q === r[0]) head = g.end.slice().reverse(); else if (q === r[r.length - 1]) tail = g.end; return false;
      });
      mid = mid.map(function (q) { return W(q[0] / A.width, q[1] / A.height); });
      var n = mid.length - 1, b = mid[n], a = mid[n - 1], z = tail[0];   // Rootwild's road sets out east and its bridge leaves south: ease the bend
      if (z && a && (b[0] - a[0]) * (z[0] - b[0]) + (b[1] - a[1]) * (z[1] - b[1]) < 0) mid[n] = [b[0] * .55 + (a[0] + z[0]) * .225, b[1] * .55 + (a[1] + z[1]) * .225];
      // Shorter and shorter steps down to the shore: a long one straight before the end would swing the road out over the water.
      var ease = function (from, to) { return !from || !to ? [] : [.62, .86].map(function (t) { return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]; }); };
      return K.spline(head.concat(ease(mid[0], head[head.length - 1]).reverse(), mid, ease(mid[mid.length - 1], tail[0]), tail));
    });
  }
  /** Dry ground under something `wide` across, clear of the bridges: `gap` px or more from where a road leaves the island. */
  function dry(M, x, y, wide, gap) {
    return [-1, 0, 1].every(function (s) { return K.inside(M.land, x + s * wide / 2, y + 2 * M.u); }) && ways(M).every(function (w) { return Math.hypot(w.shore[0] - x, w.shore[1] - y) >= gap; });
  }
  /** Hamlets a page is too small to list, still where they are: near their road, on dry ground, close to their real place. */
  function huts(M) {
    if (M.huts) return M.huts;
    var k = M.U, W = M.hamlets && warp(M), roads = M.hamlets ? streets(M).main : [], put = M.hamlets ? boxes(M) : [], out = [];
    if (M.mid) put.push({ x: M.mid.x - 44 * k, y: M.mid.y - 74 * k, w: 88 * k, h: 80 * k });
    (M.hamlets || []).forEach(function (p) {
      var from = W(p.x, p.y);
      for (var i = 0; i < 40; i++) {
        var x = from[0] + Math.cos(i * 2.4) * i * 1.5 * k, y = from[1] + Math.sin(i * 2.4) * i * 1.2 * k;
        if (!dry(M, x, y, 42 * k, 30 * k) || !clear(M, x, y + 6 * k, 36 * k, 34 * k, put) || roads.some(function (r) { return r.some(function (q) { return Math.abs(q[0] - x) < 19 * k && q[1] > y - 14 * k && q[1] < y + 11 * k; }); })) continue;
        put.push({ x: x - 19 * k, y: y - 28 * k, w: 38 * k, h: 34 * k }); out.push({ key: p.key, x: x, y: y }); break;
      }
    });
    return (M.huts = out);
  }
  /** The real streets: `main` joins the spots people use, `lanes` is everything else that can be walked. */
  function streets(M) {
    if (M.streets) return M.streets;
    if (M.id === 'wildlands') return (M.streets = { main: homeRoads(M), lanes: [], off: [] });
    var A = M.list.area, W = warp(M), main = [], lanes = [];
    function lay(pts) { return K.spline(pts.map(function (p) { return W(p[0] / A.width, p[1] / A.height); })); }
    if (A.atlas) {
      var grid = A.atlas.grid, pins = A.atlas.pins, cell = A.width / 11, plan = window.CampaignAdventureMap.doorPlan;
      var walk = function (r, c) { var k = grid[r] && grid[r][c]; return k && k !== '#' && k !== 'K' && k !== 'S'; }, spot = function (pin) { return [Math.floor(pin[1] / cell), Math.floor(pin[0] / cell)]; };
      var seek = function (a, z) {
        var seen = {}, q = [a], key = function (n) { return n[0] * 11 + n[1]; }, n; seen[key(a)] = [a];
        while ((n = q.shift())) { if (n[0] === z[0] && n[1] === z[1]) return seen[key(n)]; [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d) { var m = [n[0] + d[0], n[1] + d[1]]; if (walk(m[0], m[1]) && !seen[key(m)]) { seen[key(m)] = seen[key(n)].concat([m]); q.push(m); } }); }
        return null;
      };
      var mid = function (n) { return [(n[1] + .5) * cell, (n[0] + .5) * cell]; }, centre = spot(pins.C);
      [spot(pins.G), spot(pins.D)].forEach(function (z) { var r = seek(centre, z); if (r) main.push(lay(r.map(mid))); });
      plan.cityLots[M.id].forEach(function (lot) { var r = seek(centre, [lot[0] + 1, lot[1]]); if (r) main.push(lay(r.map(mid).concat([mid(lot)]))); });
      A.roads.forEach(function (r) { lanes.push(lay(r)); });
    } else { A.roads.concat(A.lanes || []).forEach(function (r) { main.push(lay(r)); }); }
    // The last stretch: from the gate to the bridge the world map shows.
    var off = [];
    ways(M).forEach(function (w) {
      var a = M.at.gate; if (!a) return;
      off.push(skirt(M, [a.x, a.y + 3 * M.U], w, M.id === 'sanctuary' ? 0 : .88));
    });
    return (M.streets = { main: main.concat(off), lanes: lanes, off: off });
  }

  /**
   * The island this page is about: its own coast from the world map, brought close (Book.closeUp). `book` is the ground a
   * page is composed on, the coast's box with a little sea, so a share of it means the same on every sheet.
   */
  var ABOVE = { sanctuary: .70, ice: .56 };   // short islands: more of the page goes to the coast that has something to show
  function field(L, id) {
    var u = L.u, b = L.book, wide = b.w / b.h > 1.16, room = [8 * u, (wide ? 30 : 22) * u, ((wide ? 24 : 26) + (id === 'sanctuary' ? 8 : 0)) * u, 8 * u, ABOVE[id]], F, q, m = 5 * u;
    // Four bridges leave the crossroads, one from each side: a strip of sea all round, so each is seen to cross it.
    if (id === 'wildlands') room = wide ? [34 * u, 24 * u, 26 * u, 34 * u] : [14 * u, 28 * u, 30 * u, 14 * u];
    F = Book.closeUp(L, id, room); q = F.box;
    F.book = { x: q.x - m, y: q.y - m, w: q.w + m * 2, h: q.h + m * 2 }; F.wide = q.w / q.h > 1.16;
    return F;
  }
  /** How far the land runs from its middle in one direction. The coast is cut at equal angles, so this is two looks. */
  function reach(land, turn) {
    var n = land.pts.length, at = ((turn / TAU) % 1 + 1) % 1 * n, i = Math.floor(at) % n, a = land.pts[i], c = land.pts[(i + 1) % n], x = Math.cos(turn), y = Math.sin(turn), ex = c[0] - a[0], ey = c[1] - a[1], d = x * ey - y * ex;
    return Math.abs(d) < 1e-6 ? Math.hypot(a[0] - land.c.x, a[1] - land.c.y) : ((a[0] - land.c.x) * ey - (a[1] - land.c.y) * ex) / d;
  }
  /** The roads and bridges off this island, on the page, leaving the coast exactly where the world map has them. */
  function ways(M) {
    if (M.ways) return M.ways;
    var F = M.field;
    return (M.ways = Book.waysTo(M.L, M.id).map(function (w) {
      var pts = w.pts.map(F.to), i = 0, a, c, s;
      while (i < pts.length - 1 && !K.inside(M.land, pts[i][0], pts[i][1])) i++;
      // The world map lets Rootwild's bridge end a hair off the coast. Close up that hair is water: carry it ashore.
      if (i === pts.length - 1 && !K.inside(M.land, pts[i][0], pts[i][1])) pts.push([pts[i][0] + (M.field.land.c.x - pts[i][0]) * .2, pts[i][1] + (M.field.land.c.y - pts[i][1]) * .2]), i++;
      a = pts[Math.max(0, i - 1)]; c = pts[i];
      for (s = 0; s < 1; s += .05) if (K.inside(M.land, a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s)) break;
      var shore = [a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s];
      return { from: w.from, trail: !!w.trail, shore: shore, out: [shore].concat(pts.slice(0, i).reverse()) };
    }));
  }
  /** From the town gate round the edge of the island to the bridge. No `hug`: on the strip of grass between a city's wall and the shore. */
  function skirt(M, from, w, hug) {
    var c = M.c, land = { pts: M.land, c: c }, wall = !hug && rampart(M.field, M.u), a = Math.atan2(from[1] - c.y, from[0] - c.x), z = Math.atan2(w.shore[1] - c.y, w.shore[0] - c.x), turn = z - a, pts = [from], n, r0 = Math.hypot(from[0] - c.x, from[1] - c.y) / reach(land, a);
    while (turn > Math.PI) turn -= TAU; while (turn < -Math.PI) turn += TAU;
    n = Math.max(1, Math.round(Math.abs(turn) / (hug ? .3 : .15)));
    for (var i = 1; i < n; i++) { var t = a + turn * i / n, far = reach(land, t), near = hug || (reach(wall, t) + far + 2 * M.u) / 2 / far, r = far * (near + (r0 - near) * Math.pow(1 - i / n, hug ? 4 : 9)); pts.push([c.x + Math.cos(t) * r, c.y + Math.sin(t) * r]); }
    var d = w.out[Math.min(3, w.out.length - 1)], l = Math.hypot(d[0] - w.shore[0], d[1] - w.shore[1]) || 1;
    pts.push([w.shore[0] - (d[0] - w.shore[0]) / l * 9 * M.u, w.shore[1] - (d[1] - w.shore[1]) / l * 9 * M.u], w.shore);
    return K.spline(pts);
  }
  function blob(x, y, rx, ry, seed, N) { var pts = []; for (var i = 0; i < (N || 40); i++) { var t = i / (N || 40) * TAU, r = 1 - .07 * hash(seed + i * 1.7) + .05 * Math.sin(t * 3 + seed); pts.push([x + Math.cos(t) * rx * r, y + Math.sin(t) * ry * r]); } return pts; }
  /** One sheet of card laid on the last: thickness, cream cut edge, light from the upper left. */
  function sheet(g, pts, lift, side, lo, hi, u, dpr) {
    var i, box = [1e9, 1e9, -1e9, -1e9]; pts.forEach(function (p) { box = [Math.min(box[0], p[0]), Math.min(box[1], p[1]), Math.max(box[2], p[0]), Math.max(box[3], p[1])]; });
    g.save(); g.shadowColor = 'rgba(30,18,44,.46)'; g.shadowBlur = (4 + lift * .6) * u * dpr; g.shadowOffsetX = 2.4 * u * dpr; g.shadowOffsetY = 3 * u * dpr; K.trace(g, pts, 0, lift * u); g.fillStyle = side; g.fill(); g.restore();
    for (i = lift; i > 0; i -= .8) { K.trace(g, pts, 0, i * u); g.fillStyle = mix(side, INK, .3 * i / lift); g.fill(); }
    K.trace(g, pts); g.lineJoin = 'round'; g.strokeStyle = alpha(INK, .5); g.lineWidth = 3 * u; g.stroke(); g.strokeStyle = CARD; g.lineWidth = 2.1 * u; g.stroke();
    var f = g.createLinearGradient(box[0], box[1], box[2], box[3]); f.addColorStop(0, hi); f.addColorStop(.6, lo); f.addColorStop(1, mix(lo, side, .22)); g.fillStyle = f; g.fill();
  }
  function stroke(g, pts, color, width, dash) { g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.setLineDash(dash || []); g.strokeStyle = color; g.lineWidth = width; g.stroke(); }
  function pave(g, M, dpr, skin) {
    var S = streets(M), k = M.U;
    g.save(); g.lineCap = g.lineJoin = 'round';
    g.save(); K.trace(g, M.land); g.clip();   // a lane stops at the coast, wherever the town plan would have it end
    S.lanes.forEach(function (r) { stroke(g, r, alpha(skin[0], .55), 6.4 * k); }); S.lanes.forEach(function (r) { stroke(g, r, skin[3], 4.6 * k); }); g.restore();
    g.save(); g.shadowColor = 'rgba(24,14,36,.4)'; g.shadowBlur = 3 * k * dpr; g.shadowOffsetY = 1.6 * k * dpr; S.main.forEach(function (r) { stroke(g, r, skin[0], 11.4 * k); }); g.restore();
    S.main.forEach(function (r) { stroke(g, r, '#fff3d6', 10 * k); }); S.main.forEach(function (r) { stroke(g, r, skin[1], 7.8 * k); }); S.main.forEach(function (r) { stroke(g, r, skin[2], 1.5 * k, [1.8 * k, 6.5 * k]); });
    g.restore();
  }
  /** The square: a round of paving with the realm's emblem let into it. */
  function plaza(g, x, y, r, skin, id, dpr) {
    g.save(); g.translate(x, y); g.scale(1, .44);
    g.save(); g.shadowColor = 'rgba(24,14,36,.45)'; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 3 * dpr; disc(r, skin[0]); g.restore();
    disc(r * .97, '#fff3d6'); disc(r * .9, skin[1]);
    for (var i = 0; i < 18; i++) { var a = i / 18 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r * .6, Math.sin(a) * r * .6); g.lineTo(Math.cos(a) * r * .9, Math.sin(a) * r * .9); g.strokeStyle = skin[2]; g.lineWidth = r * .02; g.stroke(); }
    disc(r * .6, skin[0]); disc(r * .56, '#fff3d6'); if (id && window.CampaignEmblems && CampaignEmblems.has(id)) CampaignEmblems.paint(g, 0, 0, r * .52, id); else disc(r * .5, skin[1]);
    g.restore();
    function disc(q, c) { g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fillStyle = c; g.fill(); }
  }
  var PLANK = { ice: '#4f94cf', fire: '#dd5a30', wind: '#4fa58a', earth: '#b0793c', sanctuary: '#e2a52e' };   // as on the crossroads' own signpost, and Sanctuary's gold
  /** A direction sign: one arrow of coloured card on a post, laid the way its road runs. The name is printed under it. */
  function signpost(p, id, turn) {
    var c = PLANK[id], x = Math.cos(turn), y = Math.sin(turn), at = -29;
    function board(s, dx, dy) { return [[-17, -7.5], [6, -7.5], [6, -13], [20, 0], [6, 13], [6, 7.5], [-17, 7.5]].reduce(function (o, q) { return o.concat([q[0] * s * x - q[1] * s * y + dx, q[0] * s * y + q[1] * s * x + at + dy]); }, []); }
    p.oval(0, 1, 9, 3, '#7f8f4a', { edge: .6 }).rect(-2.4, -40, 4.8, 41, '#7c5436', { edge: .9 }).circ(0, -41, 3, '#ffd45e', { edge: .7 });
    p.poly(board(1, 0, 0), c, { edge: 1.5 }).poly(board(.62, 0, 0), mix(c, '#fff8e6', .62), { edge: 0, flat: 1 });
  }
  /** Over the water: a road on planks as far as the next shore, or the Caravan's stitched trail where there is no road. */
  function pier(g, M, dpr, skin) {
    var u = M.u, on = nearby(M); skin = skin || ['#8f6238', '#e6bd82'];
    g.save(); K.bookClip(g, M.L); g.clip(); g.lineCap = g.lineJoin = 'round';
    ways(M).forEach(function (w) {
      if (w.trail) { stroke(g, w.out, 'rgba(43,25,58,.4)', 5.4 * u, [9 * u, 11 * u]); stroke(g, w.out, '#fff3d0', 4 * u, [9 * u, 11 * u]); g.setLineDash([]); return; }
      stroke(g, w.out, skin[0], 12 * u); stroke(g, w.out, '#fff3d6', 10.4 * u); stroke(g, w.out, '#e6bd82', 8 * u);
      for (var i = 1; i < w.out.length; i++) {
        var a = w.out[i - 1], c = w.out[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(l / (4.2 * u)));
        for (var j = 0; j < n; j++) {
          var x = a[0] + (c[0] - a[0]) * j / n, y = a[1] + (c[1] - a[1]) * j / n; if (on.some(function (q) { return K.inside(q.pts, x, y); })) continue;
          g.save(); g.translate(x, y); g.rotate(Math.atan2(c[1] - a[1], c[0] - a[0])); g.fillStyle = '#5a3a26'; g.fillRect(-2.1 * u, -9.4 * u, 4.2 * u, 19.4 * u); g.fillStyle = j % 2 ? '#c98f58' : '#b67c46'; g.fillRect(-1.8 * u, -8.8 * u, 3.3 * u, 17.6 * u); g.restore();
        }
      }
    });
    g.restore();
  }
  /** The other islands that reach onto this page. */
  function nearby(M) {
    var b = M.sheet;
    return M.near || (M.near = Book.PLACES.filter(function (p) { return p.id !== M.id; }).map(function (p) { return M.field.island(p.id); }).filter(function (q) { return q.pts.some(function (p) { return p[0] > b.x && p[0] < b.x + b.w && p[1] > b.y && p[1] < b.y + b.h; }); }));
  }
  /** Their coasts, in paler card so the eye stays on this one. No names, no buildings; an unprinted realm is bare card. */
  function coasts(g, M, dpr, skip) {
    g.save(); K.bookClip(g, M.L); g.clip();
    nearby(M).forEach(function (q) {
      if (skip && skip.indexOf(q.id) >= 0) return;
      var s = K.stock(q.id, !M.pale || M.pale(q.id)), far = '#8fb9bd';
      K.trace(g, q.pts, 0, 7 * M.u); g.lineJoin = 'round'; g.strokeStyle = 'rgba(190,238,232,.3)'; g.lineWidth = 17 * M.u; g.stroke();
      sheet(g, q.pts, 7, mix(s[2], far, .4), mix(s[0], far, .34), mix(s[1], far, .24), M.u, dpr);
      g.save(); K.trace(g, q.pts); g.clip(); K.trace(g, q.pts, 0, -2 * M.u, .84, q.c); g.strokeStyle = 'rgba(255,250,232,.4)'; g.lineWidth = 1.6 * M.u; g.stroke(); g.restore();
    });
    g.restore();
  }
  function boxes(M) { return Object.keys(M.at).map(function (k) { var a = M.at[k], hero = a.kind === 'temple' || a.kind === 'landmark'; return { x: a.x - a.bw / 2 - 2, y: a.y - a.up - (hero ? 0 : 2), w: a.bw + 4, h: a.up + a.down + 5 }; }); }
  function clear(M, x, y, w, h, list) { return !list.some(function (z) { return x + w / 2 > z.x && x - w / 2 < z.x + z.w && y > z.y && y - h < z.y + z.h; }); }

  /** Woods and hedges wherever nothing needs the room, back to front. */
  function grow(g, M, dpr, land, kinds, o) {
    var S = streets(M), k = M.U, taken = boxes(M).concat(M.kept || []), put = [], total = kinds.reduce(function (s, q) { return s + q[2]; }, 0), b = o.area || M.book, res = dpr * Math.min(2.6, Math.max(1, k * 1.2)), tries = o.tries || 900, i;
    var walls = [], step = 3; S.main.concat(S.lanes).forEach(function (r, n) { for (i = 0; i < r.length; i += step) walls.push([r[i][0], r[i][1], n < S.main.length ? 8 : 5]); });
    for (i = 0; i < tries && put.length < o.cap; i++) {
      var x = b.x + hash(i * 1.31 + o.seed) * b.w, y = b.y + hash(i * 2.17 + o.seed + 7) * b.h, pick = hash(i + .7) * total, m = 0;
      while (pick > kinds[m][2] && m < kinds.length - 1) { pick -= kinds[m][2]; m++; }
      var q = kinds[m], s = q[3] * (.78 + hash(i + .9) * .3) * k * (o.size || 1), low = q[0] === 'bush' || q[0] === 'rock' || q[0] === 'tulip', tall = (low ? 13 : 33) * s;
      if (![[-7, 0], [7, 0], [0, -6], [0, 4]].every(function (e) { return K.inside(land, x + e[0] * s, y + e[1] * s); })) continue;
      if (o.on && !o.on(x, y) || o.not && o.not(x, y, tall) || !clear(M, x, y, 15 * s, tall * .86, taken)) continue;
      if (walls.some(function (w) { return Math.abs(w[0] - x) < (w[2] + 4) * k && w[1] - y < 5 * k && w[1] - y > -tall * .45; })) continue;
      if (put.some(function (e) { return Math.abs(e.x - x) < (o.room || 9.5) * k && Math.abs(e.y - y) < (o.room || 9.5) * .62 * k; })) continue;
      put.push({ x: x, y: y, q: q, s: s, v: Math.floor(hash(i + .11) * 3), flip: hash(i + .5) > .5 });
    }
    put.sort(function (a, c) { return a.y - c.y; });
    put.forEach(function (t) { g.fillStyle = 'rgba(34,20,50,.28)'; g.beginPath(); g.ellipse(t.x + 5 * t.s, t.y + .6 * t.s, 11 * t.s, 3.8 * t.s, .12, 0, TAU); g.fill(); });
    put.forEach(function (t) { g.save(); g.translate(t.x, t.y); if (t.flip && t.q[0] !== 'town') g.scale(-1, 1); if (t.q[0] !== 'town') g.rotate((hash(t.x) - .5) * .09); g.drawImage(K.scenery(t.q[0], t.q[1], t.v, false, res), -24 * t.s, -47 * t.s, 48 * t.s, 52 * t.s); g.restore(); });
  }

  // ---- The still page, in steps -----------------------------------------------------------------------------------------------------

  /** Company for open water, so a short island does not leave a blank page: boats, an islet, something large and friendly. */
  function sails(g, M, dpr) {
    var b = M.sheet, k = Math.max(.8, M.u), near = nearby(M), mine = REALMS[M.id] || {}, taken = boxes(M).concat(mine.busy && M.step !== 'open' ? mine.busy(M) : []), n = 0, WHAT = ['boat', 'whale', 'boat', 'islet', 'boat', 'fish', 'islet'], at = 0;
    ways(M).forEach(function (w) { w.out.forEach(function (p) { taken.push({ x: p[0] - 16 * M.u, y: p[1] - 16 * M.u, w: 32 * M.u, h: 32 * M.u }); }); });
    for (var i = 0; i < 420 && at < WHAT.length; i++) {
      if (i % 60 === 59) { at++; continue; }   // no room for this one: the next may be smaller
      var what = WHAT[at], half = what === 'whale' ? 44 : 26, x = b.x + (half + 10 + hash(i * 1.7 + M.id.length) * (b.w / k - half * 2 - 20)) * k, y = b.y + (52 + hash(i * 2.9 + 3) * (b.h / k - 76)) * k;
      if (!clear(M, x, y + 8 * k, half * 2 * k, 50 * k, taken) || [[-half, 6], [half, 6], [0, -34], [0, 14], [0, 0], [-half, -24], [half, -24], [0, 26], [-half, 24], [half, 24]].some(function (q) { var u = x + q[0] * k, v = y + q[1] * k; return K.inside(M.land, u, v) || K.inside(M.land, u, v - 20 * M.u) || near.some(function (o) { return K.inside(o.pts, u, v); }); })) continue;
      taken.push({ x: x - 62 * k, y: y - 54 * k, w: 124 * k, h: 104 * k });
      if (what === 'whale') K.whale(g, dpr, x, y, k * .8);
      else if (what === 'islet') {
        var pts = blob(x, y, 19 * k, 9 * k, i, 18); K.trace(g, pts, 0, 4 * k); g.strokeStyle = 'rgba(222,250,240,.45)'; g.lineWidth = 8 * k; g.stroke(); sheet(g, pts, 4, '#a5824f', '#cfd890', '#ecd9a4', k, dpr);
        [['round', ['#6f9a45', '#9dc062'], -6, .56], ['fir', ['#4d7f4b', '#79a55e'], 5, .5]].forEach(function (q) { g.drawImage(K.scenery(q[0], q[1], 1, false, dpr * Math.min(2.6, Math.max(1, M.U * 1.2))), x + q[2] * k - 24 * q[3] * k, y + 1 * k - 47 * q[3] * k, 48 * q[3] * k, 52 * q[3] * k); });
      } else {
        g.save(); g.translate(x, y); g.scale(k * (n % 2 ? -.95 : .95), k * .95); g.strokeStyle = 'rgba(236,252,250,.6)'; g.lineWidth = 1.6; g.lineCap = 'round';
        if (what === 'fish') { [[-9, 2, .5], [8, -4, .4]].forEach(function (q) { g.save(); g.translate(q[0], q[1]); g.scale(q[2] * 2, q[2] * 2); g.beginPath(); g.moveTo(-9, 5); g.quadraticCurveTo(0, 2, 10, 5); g.stroke(); g.rotate(-.5); K.pen(g, dpr * k, { edge: .9 }).path(function (c) { c.moveTo(8, 0); c.quadraticCurveTo(1, -6, -5, 0); c.lineTo(-10, -4); c.lineTo(-10, 4); c.lineTo(-5, 0); c.quadraticCurveTo(1, 6, 8, 0); }, '#f0a45a', [-10, -5, 8, 5]); g.restore(); }); }
        else {
          g.beginPath(); g.moveTo(-20, 7); g.quadraticCurveTo(-8, 3, 0, 7); g.quadraticCurveTo(8, 11, 22, 6); g.stroke();
          K.pen(g, dpr * k, { edge: 1.1 }).poly([-13, -3, 13, -3, 8, 5, -8, 5], '#a5653a').poly([0, -5, 0, -30, 14, -5], '#fff8e8').poly([-2, -5, -2, -25, -10, -5], ['#e2704a', '#3f93a0', '#e6a23c'][n % 3]).line([-1, -3, -1, -31], '#6b4a34', 1.4); n++;
        }
        g.restore();
      }
      at++;
    }
  }
  /** A little growth on the neighbours' coasts. A realm that is still sealed stays bare card, as on the world map. */
  function abroad(g, M, dpr) {
    var b = M.sheet; g.save(); K.bookClip(g, M.L); g.clip(); g.globalAlpha = .8;
    var taken = []; ways(M).forEach(function (w) { w.out.forEach(function (p, i) { if (i % 2 === 0) taken.push({ x: p[0] - 12 * M.u, y: p[1] - 10 * M.u, w: 24 * M.u, h: 30 * M.u }); }); });
    var was = M.kept; M.kept = (was || []).concat(taken);
    nearby(M).forEach(function (q, n) {
      if (!M.pale || M.pale(q.id)) return;
      var xs = q.pts.map(function (p) { return p[0]; }), ys = q.pts.map(function (p) { return p[1]; }), l = Math.max(b.x + 12 * M.u, Math.min.apply(0, xs)), t = Math.max(b.y + 30 * M.u, Math.min.apply(0, ys)), r = Math.min(b.x + b.w - 12 * M.u, Math.max.apply(0, xs)), d = Math.min(b.y + b.h - 10 * M.u, Math.max.apply(0, ys));
      if (r - l < 24 * M.u || d - t < 14 * M.u) return;
      grow(g, M, dpr, q.pts, K.GROWS[q.id].slice(0, 4), { seed: 19 + n * 13, cap: Math.round((r - l) * (d - t) / (1500 * M.u * M.u)) + 3, tries: 260, room: 15, size: .8 * M.u / M.U, area: { x: l, y: t, w: r - l, h: d - t } });
    });
    M.kept = was; g.restore();
  }
  /** The book and its sea, then the shallows round `pts`: several steps, because the waves are the dearest thing on the page. */
  function surf(g, M, dpr, pts, skip) {
    return K.bookSteps(g, M.L, dpr).concat(function () { coasts(g, M, dpr, skip); shallows(g, M, dpr, pts); }, function () { if (!skip) { sails(g, M, dpr); abroad(g, M, dpr); } });
  }
  function shallows(g, M, dpr, pts) {
    var u = M.u; g.save(); K.bookClip(g, M.L); g.clip(); g.lineJoin = 'round';
    K.trace(g, pts, 0, 7 * u); g.strokeStyle = 'rgba(150,226,220,.36)'; g.lineWidth = 26 * u; g.stroke(); K.trace(g, pts, 0, 7 * u); g.strokeStyle = 'rgba(222,250,240,.5)'; g.lineWidth = 11 * u; g.stroke(); g.restore();
  }
  /** Patches of a second stock, and the marks that belong to this realm's soil. */
  function soil(g, M, pts, id, s, spots) {
    var u = M.u, b = M.book, i, j; g.save(); K.trace(g, pts); g.clip();
    for (i = 0; i < 26; i++) { var x = b.x + hash(i * 3.3) * b.w, y = b.y + hash(i * 7.1) * b.h, w = (16 + hash(i * 9) * 30) * u; g.beginPath(); for (j = 0; j < 11; j++) { var t = j / 11 * TAU, r = w * (.74 + hash(i * 11 + j) * .36); g[j ? 'lineTo' : 'moveTo'](x + Math.cos(t) * r, y + Math.sin(t) * r * .55); } g.closePath(); g.fillStyle = alpha(i % 3 ? s[1] : s[2], i % 3 ? .42 : .15); g.fill(); }
    spots.forEach(function (q) { K.dress(g, M.L, id, { x: b.x + b.w * q[0], y: b.y + b.h * q[1] }); }); g.restore();
  }
  function ground(g, M, dpr) { return M.step === 'open' ? fromTheRoad(g, M, dpr) : ((REALMS[M.id] || {}).ground || GROUND[M.id] || GROUND.plain)(g, M, dpr); }
  /** A realm Bob may walk to but has not seen: its coast and its colours, and the way in. No street, no terrain, no growth. */
  function fromTheRoad(g, M, dpr) {
    var s = Book.STOCK[M.id], u = M.u, k = M.U;
    return surf(g, M, dpr, M.land).concat([function () {
      sheet(g, M.land, 13, s[2], s[0], s[1], u, dpr);
      g.save(); K.trace(g, M.land); g.clip(); K.trace(g, M.land, 0, -2 * u, .9, M.c); g.setLineDash([5 * u, 5 * u]); g.strokeStyle = 'rgba(43,25,58,.2)'; g.lineWidth = 1.4 * u; g.stroke();
      M.list.forEach(function (p) { if (p.kind !== 'blank') return; var a = M.at[p.key]; g.beginPath(); g.ellipse(a.x, a.y, 27 * k, 9 * k, 0, 0, TAU); g.fillStyle = 'rgba(255,250,232,.3)'; g.fill(); g.stroke(); });
      g.restore();
    }, function () {
      pier(g, M, dpr); g.save(); g.lineCap = g.lineJoin = 'round'; streets(M).off.forEach(function (r) { stroke(g, r, '#a9794a', 11.4 * k); stroke(g, r, '#fff3d6', 10 * k); stroke(g, r, '#e6bd82', 7.8 * k); }); g.restore();
    }, function () { K.closeBook(g, M.L); }]);
  }
  /** Pages drawn in another file: { kit, seeds, ground, extras, busy }. busy(M) is the sea its moving paper needs. */
  var REALMS = {};
  /** A realm's landmark is its temple, so where the page set its landmark the temple goes, and its Knight stands just before it. */
  function together(s) { if (!s || !s.knight) return s; var c = Object.assign({}, s), k = s.knight; c.temple = [k[0], Math.max(.2, k[1] - .07)]; c.knight = [k[0], Math.min(.86, k[1] + .06)]; return c; }
  function realm(id, page) { REALMS[id] = page; SEEDS[id] = TOWNS_ARE_WHOLE[id] ? page.seeds : { tall: together(page.seeds.tall), wide: together(page.seeds.wide) }; api.finished[id] = 1; }
  var GROUND = {
    plain: function (g, M, dpr) {
      var s = Book.STOCK[M.id], land = { pts: M.land, c: M.c }, skin = ['#a9794a', '#e6bd82', 'rgba(150,98,52,.55)', mix(s[1], '#e6bd82', .5)], a = M.at.knight || M.at.temple;
      return surf(g, M, dpr, land.pts).concat([function () { sheet(g, land.pts, 12, s[2], s[0], s[1], M.u, dpr); soil(g, M, land.pts, M.id, s, [[.25, .3], [.75, .3], [.5, .6], [.2, .8], [.8, .8]]); },
        function () { if (a && M.at.temple) sheet(g, blob(M.at.temple.x, M.at.temple.y - 6 * M.U, 74 * M.U, 34 * M.U, 5), 5, mix(s[2], s[0], .3), mix(s[0], s[1], .5), mix(s[1], '#ffffff', .25), M.u, dpr); if (M.at.gate) pier(g, M); pave(g, M, dpr, skin); if (M.at.knight) plaza(g, a.x, a.y - 3 * M.U, 50 * M.U, ['#a9794a', mix(s[1], '#e6bd82', .4), 'rgba(110,70,40,.5)'], M.id, dpr); },
        function () { grow(g, M, dpr, land.pts, K.GROWS[M.id], { seed: M.id.length * 13, cap: 90 }); }, function () { K.closeBook(g, M.L); }]);
    },
    earth: function (g, M, dpr) {
      var s = Book.STOCK.earth, k = M.U, u = M.u, b = M.book, land = { pts: M.land, c: M.c }, T = M.at.temple, C = M.at.knight, skin = ['#8f6238', '#e2bb7c', 'rgba(140,88,46,.6)', '#c4bb74'], W = warp(M), pins = M.list.area.atlas.pins, A = M.list.area;
      function at(pin) { return W(pin[0] / A.width, pin[1] / A.height); }
      M.kept = [];
      return surf(g, M, dpr, land.pts).concat([
        function () {
          sheet(g, land.pts, 15, s[2], '#6b9a4e', '#a3c56c', u, dpr);
          // Roots hang out of the cut bank, over the water.
          g.save(); g.lineCap = 'round'; land.pts.forEach(function (p, i) { if (p[1] < land.c.y + b.h * .3 || Math.abs(p[0] - M.at.gate.x) < 24 * k) return; var n = 5 + hash(i) * 13; g.beginPath(); g.moveTo(p[0], p[1] + 4 * u); g.quadraticCurveTo(p[0] + (hash(i + 3) - .5) * 9 * u, p[1] + n * .6 * u, p[0] + (hash(i + 5) - .5) * 7 * u, p[1] + (6 + n) * u); g.strokeStyle = i % 2 ? '#a9794e' : '#4c3323'; g.lineWidth = (1 + hash(i + 9) * 1.5) * u; g.stroke(); }); g.restore();
          soil(g, M, land.pts, 'earth', s, [[.2, .42], [.8, .72], [.22, .84]]);
        },
        function () {   // three sheets climb to the temple glade, one carries the square
          g.save(); K.trace(g, land.pts); g.clip(); [[1.5, 1, 3], [1.18, .78, 4], [.9, .56, 5]].forEach(function (q, i) { var pts = blob(T.x, T.y - (8 + i * 3) * k, Math.min(74 * q[0] * k, b.w * .46), 50 * q[1] * k, 11 + i * 7).map(function (p) { return [p[0], Math.max(p[1], b.y + 15 * u)]; }); sheet(g, pts, q[2], ['#4f7440', '#5a7f45', '#66894a'][i], ['#7fab57', '#8fbb62', '#a5cb74'][i], ['#a9cd73', '#b9da83', '#d3e9a2'][i], u, dpr); }); g.restore();
          sheet(g, blob(C.x, C.y - 14 * k, 84 * k, 44 * k, 31), 4, '#587c42', '#8db765', '#c0dc8b', u, dpr);
          pier(g, M); pave(g, M, dpr, skin); plaza(g, C.x, C.y - 3 * k, 52 * k, ['#8f6238', '#e8d29a', 'rgba(120,80,44,.5)'], 'earth', dpr);
        },
        function () { patch(g, M, dpr, at); },
        function () { grow(g, M, dpr, land.pts, [['round', ['#4a7c40', '#7fae55'], 5, 1.16], ['round', ['#628f45', '#a2c562'], 4, 1], ['fir', ['#3c6a42', '#639553'], 3, 1], ['shroom', ['#c0693f', '#fbeccb'], 1, .7], ['bush', ['#6fa04a', '#a2c562'], 2, .9]], { seed: 23, cap: 150, tries: 1500, room: 9 }); },
        function () { K.closeBook(g, M.L); }
      ]);
      /** What grows at the real garden, orchard, burrows and hamlets. Drawn, never named: Bob cannot use them yet. */
      function patch(g, M, dpr, at) {
        var res = dpr * Math.min(2.6, Math.max(1, k * 1.2)), taken = boxes(M);
        function ground(pin, w, h, draw) { var p = at(pin), dx = [0, 12, -12, 24, -24, 0, 0, 36, -36, 14, -14], dy = [0, 0, 0, 0, 0, 14, -14, 8, 8, -22, 22]; for (var i = 0; i < dx.length; i++) { var x = K.clamp(p[0] + dx[i] * k, b.x + (w / 2 + 15) * k, b.x + b.w - (w / 2 + 15) * k), y = p[1] + dy[i] * k; if (clear(M, x, y, w * k, h * k, taken.concat(M.kept)) && K.inside(land.pts, x, y + 6 * k)) { M.kept.push({ x: x - w * k / 2, y: y - h * k, w: w * k, h: h * k + 3 }); g.save(); g.translate(x, y); g.scale(k, k); draw(K.pen(g, dpr * k, { edge: 1.1 })); g.restore(); return; } } }
        function bed(p, w, d, c) { p.poly([-w, 0, -w + 5, -d, w + 5, -d, w, 0], '#8a5f3c', { edge: 1 }); for (var r = 0; r < 3; r++) for (var q = 0; q < 7; q++) { var x = -w + 6 + q * (w * 2 - 8) / 6.4 + r * 1.6, y = -2 - r * (d - 4) / 2.4; p.line([x, y, x, y - 3], '#5f8f42', 1.1).circ(x, y - 4, 1.7, c[(q + r) % c.length], { edge: 0, flat: 1 }); } }
        ground(pins.M, 46, 22, function (p) { bed(p, 19, 17, ['#a2d062', '#e2704a', '#ffd45e']); });
        ground(pins.X, 44, 34, function (p) { [[-12, -13], [9, -15], [-4, 0], [16, -1]].forEach(function (t) { p.g.save(); p.g.translate(t[0], t[1]); p.g.scale(.68, .68); K.SCENERY.round(p, ['#6f9a45', '#a7cc66'], 0); [[-6, -20], [5, -17], [0, -27]].forEach(function (f) { p.circ(f[0], f[1], 2, '#e2553a', { edge: .4 }); }); p.g.restore(); }); });
        ground(pins.B, 44, 30, function (p) { p.poly([-20, 0, -17, -14, -6, -25, 6, -24, 17, -13, 21, 0], '#9b8a68').poly([6, -24, 17, -13, 21, 0, 8, 0, 6, -15], '#78694f', { edge: 0, flat: 1 }).arch(-1, 0, 15, 15, '#4a3a34'); p.poly([-17, -14, -6, -25, 6, -24, 1, -19, -6, -21, -11, -14], MOSS, { edge: .5 }); });
        ground(pins.R, 40, 16, function (p) { [[-11, 0, 9], [9, -1, 10]].forEach(function (m) { p.path(function (g) { g.arc(m[0], m[1], m[2], Math.PI, 0); g.closePath(); }, '#93bd62', [m[0] - m[2], -12, m[0] + m[2], 0]).path(function (g) { g.arc(m[0] - 1, m[1], m[2] * .42, Math.PI, 0); g.closePath(); }, '#5a3a26', null, { edge: .6 }); }); });
        [pins.T, pins.U].forEach(function (pin, n) { ground(pin, 42, 26, function (p) { [[-11, -3, 1], [10, 0, 0]].forEach(function (h) { p.g.save(); p.g.translate(h[0], h[1]); p.house(0, 0, 14, 9, '#f6e6bf', (n + h[2]) % 2 ? '#b9683c' : '#7d8f4a'); p.g.restore(); }); }); });
      }
    },
    sanctuary: function (g, M, dpr) {
      var k = M.U, u = M.u, s = Book.STOCK.sanctuary, land = { pts: M.land, c: M.c }, R = ring(M), inner = [], outer = [], skin = ['#a9794a', '#f7e7c0', 'rgba(160,112,60,.5)', '#f0dcae'], i;
      function round(x, y) { return within(R, x, y, 13 * k); }
      for (i = 0; i < 90; i++) { var a = i / 90 * TAU; inner.push(onRing(R, a)); outer.push(onRing(R, a, 7 * k)); }
      M.kept = (R.fountain ? [{ x: R.fx - 34 * k, y: R.fy - 40 * k, w: 68 * k, h: 46 * k }] : []).concat(R.stalls.map(function (q) { return { x: q[0] - 17 * k, y: q[1] - 25 * k, w: 34 * k, h: 28 * k }; }));
      return surf(g, M, dpr, land.pts).concat([
        function () { sheet(g, land.pts, 11, '#a5824f', '#a9c06a', '#cfdc90', u, dpr); soil(g, M, land.pts, 'wildlands', ['#a9c06a', '#cfdc90', '#6b7f41'], [[.15, .15], [.85, .2], [.12, .9], [.88, .9]]); grow(g, M, dpr, land.pts, K.GROWS.wildlands.slice(0, 4), { seed: 5, cap: 70, room: 9, size: .8, not: function (x, y, tall) { return round(x, y) || round(x, y - tall) || Math.abs(x - M.at.gate.x) < 44 * k && y > R.y; } }); },
        function () {
          sheet(g, outer, 7, '#8f6a40', '#d9b87c', '#f0dcae', u, dpr); sheet(g, inner, 2, '#b08350', '#ecd29a', '#fbf0cf', u, dpr);
          g.save(); K.trace(g, inner); g.clip();   // cobbles in rings about the plaza
          for (var r = 1; r < 16; r++) for (var c = 0, n = 10 + r * 6; c < n; c++) { if (hash(r * 40 + c) < .45) continue; var t = (c + (r % 2) * .5) / n * TAU, q = r * 15 * k; g.fillStyle = hash(r * 7 + c) > .5 ? 'rgba(160,116,66,.2)' : 'rgba(255,252,236,.42)'; g.save(); g.translate(R.fx + Math.cos(t) * q, R.fy + Math.sin(t) * q * .62); g.rotate(Math.atan2(Math.cos(t) * .62, -Math.sin(t))); g.fillRect(-3.2 * k, -1.4 * k, 6.4 * k, 2.6 * k); g.restore(); }
          g.restore();
          pave(g, M, dpr, skin); if (R.fountain) plaza(g, R.fx, R.fy, 40 * k, ['#a9794a', '#f8e9c0', 'rgba(160,112,60,.5)'], null, dpr); plaza(g, M.at.arena.x, M.at.arena.y + 6 * k, 76 * k, ['#a9794a', '#f8e9c0', 'rgba(160,112,60,.5)'], null, dpr);
          pier(g, M);
        },
        function () { grow(g, M, dpr, inner, [['town', ['#c4583a', '#fbeed0'], 4, .96], ['town', ['#4d86a8', '#f6e6bf'], 3, .92], ['town', ['#e0a030', '#fff3d6'], 2, .9], ['round', ['#7fa04e', '#a7c26a'], 3, .8], ['bush', ['#8fb05a', '#b9d07c'], 2, .85], ['post', ['#6b4a34'], 1, .7]], { seed: 41, cap: 60, room: 14, tries: 1500 }); },
        function () { K.closeBook(g, M.L); }
      ]);
    }
  };
  /** The city wall follows the island's own coast, a road's width inside it, with the snips smoothed out. */
  function rampart(F, u) {
    var c = F.land.c, n = 90, pts = [], i, d;
    for (i = 0; i < n; i++) { for (var sum = 0, m = -5; m <= 5; m++) sum += reach(F.land, (i + m) / n * TAU); d = Math.min(sum / 11, reach(F.land, i / n * TAU)) - 15 * u; pts.push([c.x + Math.cos(i / n * TAU) * d, c.y + Math.sin(i / n * TAU) * d]); }
    return { pts: pts, c: c };
  }
  function onRing(R, t, out) { var d = reach(R.land, t) + (out || 0), c = Math.cos(t); return [R.x + c * d, R.y + Math.sin(t) * d, c]; }
  function foot(R, x) { var y = R.y; R.land.pts.forEach(function (a, i) { var c = R.land.pts[(i + 1) % R.land.pts.length]; if (a[1] > R.y && c[1] > R.y && (a[0] - x) * (c[0] - x) <= 0 && a[0] !== c[0]) y = a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0]); }); return y; }
  function wallTop(R, x) { return foot(R, x) - R.h; }
  function within(R, x, y, grow) { var dx = x - R.x, dy = y - R.y; return Math.hypot(dx, dy) < reach(R.land, Math.atan2(dy, dx)) + (grow || 0); }
  /** Where Sanctuary's wall runs, and what stands in the middle of it. */
  function ring(M) {
    if (M.ring) return M.ring;
    var k = M.U, a = M.at, land = rampart(M.field, M.u), W = warp(M), f = W(870 / 1440, 660 / 1120), lo = a.arena.y + a.arena.down + 42 * k, hi = a.gate.y - a.gate.up - 6 * k, xs = land.pts.map(function (p) { return p[0]; }), ys = land.pts.map(function (p) { return p[1]; });
    return (M.ring = { land: land, x: land.c.x, y: land.c.y, l: Math.min.apply(0, xs), r: Math.max.apply(0, xs), t: Math.min.apply(0, ys), b: Math.max.apply(0, ys), h: 19 * k, fountain: lo <= hi, fx: K.clamp(f[0], M.book.x + M.book.w * .5, M.book.x + M.book.w * .55), fy: lo <= hi ? K.clamp(f[1], lo, hi) : (a.arena.y + a.gate.y) / 2, stalls: [] });
  }

  // ---- The pop-ups -----------------------------------------------------------------------------------------------------------------------

  /** Everything that stands up, back to front. `spot` ties a cutout to a button; `wait` 0..1 is its turn, gate first. */
  function cast(M) {
    var k = M.U, id = M.id, b = M.book, list = [], P = palette(id), F = M.field.box, mine = REALMS[id] || {}, own = id === 'earth' ? ROOT : id === 'sanctuary' ? CITY : mine.kit || {}, foot = b.y + b.h, i;
    function add(key, kind, x, y, box, draw, o) { list.push(Object.assign({ key: key, spot: key, kind: kind, x: x, y: y, box: box, size: [box[2] - box[0], -box[1]], draw: draw, wait: K.clamp((foot - y) / b.h, 0, 1) }, o || {})); }
    M.list.forEach(function (p) {
      var a = M.at[p.key], f = footprint(id, p.kind), box = [-f[0] / 2 - 9, -f[1] - 14, f[0] / 2 + 9, 14], lit = M.won || id === 'sanctuary';
      if (p.kind === 'temple' || p.kind === 'landmark') {   // the landmark is the temple
        var w = 138 * k, hy = a.y - 5 * k;
        M.hero = { x: a.x, y: hy, w: w };
        list.push({ key: 'hero', spot: p.key, hero: true, x: a.x, y: hy, landmark: id, px: 138, size: [138, 136], lit: M.won, wait: .3, after: M.won ? function (g, up) { Book.pieces.banner(g, a.x - w * .4, hy - w * .5, w * .2, P[3], 1); if (M.sigil) Book.pieces.foil(g, a.x + 40 * k, hy - 30 * k, 11 * k, id); } : null });
      } else if (p.kind === 'knight') {
        var face = PORTRAIT[id];
        if (face) list.push({ key: 'knight', spot: 'knight', x: a.x, y: a.y + 2 * k, image: face, tall: 47, size: [40, 47], wait: .35 }); else add('knight', 'knight', a.x, a.y, [-24, -50, 24, 8], function (q) { KIT.knight(q, P); }, { lit: M.won });
      } else if (p.kind === 'blank') add(p.key, 'blank', a.x, a.y, [-38, -60, 38, 14], function (q) { KIT.home(q, P); }, { blank: true });
      else if (p.kind === 'sign') { var w = ways(M).filter(function (q) { return q.from === p.key && !q.trail; })[0], z = w.out[Math.min(3, w.out.length - 1)]; add(p.key, 'sign', a.x, a.y, box, function (q) { signpost(q, p.key, Math.atan2(z[1] - w.shore[1], z[0] - w.shore[0])); }, { wait: .5 }); }
      else if (p.kind === 'arena') { M.hero = { x: a.x, y: a.y, w: 126 * k }; add('arena', 'arena', a.x, a.y, [-80, -150, 80, 18], CITY.arena, { hero: true, lit: true, wait: 1 }); }
      else add(p.key, p.kind, a.x, a.y, id === 'sanctuary' && p.kind === 'gate' ? [-56, -92, 56, 10] : box, function (q) { ((KIT[p.key] ? null : own[p.key]) || own[p.kind] || KIT[p.kind] || KIT.home)(q, P, p.key); }, { lit: lit && p.kind !== 'gate' || M.won });
    });
    huts(M).forEach(function (q) { add(q.key, 'village', q.x, q.y, [-20, -28, 20, 8], function (d) { (own.village || KIT.village)(d, P, q.key); }, { spot: null, lit: true }); });
    if (!M.hero) M.hero = { x: b.x + b.w / 2, y: b.y + b.h * .5, w: 90 * k };
    if (id === 'earth') {   // the tunnel: four frames of roots and ferns, each nearer than the last
      list.push({ key: 'boughs', x: M.at.temple.x, y: M.at.temple.y - 16 * k, box: [-108, -96, 108, 14], size: [0, 0], draw: boughs, wait: .1, slide: 0 });
      // Only where there is sea to spare: nothing may cover the coast a player knows the realm by.
      var s = M.sheet; (F.x - s.x > 44 * M.u ? [[-1, .13, .7, 0], [1, .17, .74, 0], [-1, .40, .8, 1], [1, .42, .78, 1], [-1, .68, .9, 2], [1, .70, .92, 2], [-1, .955, 1.1, 3], [1, .96, 1.06, 3]] : [[-1, .055, .56, 0], [1, .06, .6, 0], [-1, .965, .9, 3], [1, .97, .86, 3]]).forEach(function (t, n) { var d = t[0]; list.push({ key: 'leaf' + n, edge: true, x: d < 0 ? s.x + 2 * M.u : s.x + s.w - 2 * M.u, y: s.y + s.h * t[1], box: [0, -56, 52, 34], size: [0, 0], scale: t[2], flip: d > 0, draw: function (q) { bank(q, t[3], n); }, wait: (3 - t[3]) * .16 - .3, slide: d, order: t[3] === 3 ? 1e5 : 0 }); });
    }
    if (mine.extras && M.step !== 'open') mine.extras(M, list, add);
    if (id === 'sanctuary') {
      var R = ring(M), towers = [222, 252, 288, 318, 180, 0, 42, 138];
      list.push({ key: 'wall-back', x: R.x, y: R.t, page: [R.l - 14 * k, R.t - R.h * 2.1, R.r + 14 * k, R.y + 10 * k], size: [0, 0], draw: function (g) { wall(g, M, R, Math.PI, TAU, '#dcbd84'); }, wait: -.35, anchor: R.y });
      list.push({ key: 'wall-front', x: R.x, y: R.b, page: [R.l - 14 * k, R.y - R.h * 2, R.r + 14 * k, R.b + 10 * k], size: [0, 0], draw: function (g) { wall(g, M, R, 0, Math.PI, '#e8cb92', M.at.gate.x, 34 * k); }, wait: -.35, anchor: R.b, order: M.at.gate.y - 1 });
      towers.forEach(function (deg, n) { var at = onRing(R, deg / 180 * Math.PI), x = at[0], y = at[1]; add('tower' + n, 'tower', x, y + 3 * k, [-17, -60, 17, 8], function (q) { q.rect(-8, -30, 16, 32, HONEY).bricks(-8, 0, 16, 30).wall(-9.5, -27, 19, 5, '#f2deb2', 3).cone(0, -31, 21, 18, n % 2 ? RED : BLUE).win(0, -13, 4.4, 8); }, { spot: null, lit: true, wait: -.15, order: deg < 180 && deg > 0 ? M.at.gate.y - .5 : y }); });
      if (R.fountain) add('fountain', 'fountain', R.fx, R.fy, [-34, -44, 34, 12], CITY.fountain, { spot: null, wait: .5 });
      R.stalls.forEach(function (q, n) { add('stall' + n, 'stall', q[0], q[1], [-19, -30, 19, 6], function (p) { CITY.stall(p, n ? BLUE : RED); }, { spot: null, wait: .5 }); });
    }
    return list.sort(function (a, c) { return (a.order || a.y) - (c.order || c.y); });
  }
  /** One place's own drawing of one kind of building, as cast() picks it. The local maps stand the same pieces. */
  function drawer(id, kind, key) {
    var own = id === 'earth' ? ROOT : id === 'sanctuary' ? CITY : (REALMS[id] || {}).kit || {}, P = palette(id), f = (KIT[key] ? null : own[key]) || own[kind] || KIT[kind] || KIT.home;
    return { draw: function (p, state) { f(p, P, kind === 'temple' ? state : key); } };
  }
  /** One strip of cut wall along part of the ring, with a gap for the gate. */
  function wall(g, M, R, from, to, fill, gapX, gap) {
    var n = 120, k = M.U, runs = [[]], i;
    for (i = 0; i <= n; i++) { var t = from + (to - from) * i / n, at = onRing(R, t), x = at[0], y = at[1]; if (gap && Math.abs(x - gapX) < gap && y > R.y) { if (runs[runs.length - 1].length) runs.push([]); continue; } runs[runs.length - 1].push(at); }
    if (gap) [[runs[0], 1], [runs[1], -1]].forEach(function (q) { if (!q[0] || !q[0].length) return; var x = gapX + q[1] * gap, end = [x, wallTop(R, x) + R.h]; q[1] > 0 ? q[0].push(end) : q[0].unshift(end); });   // right up to the gate, however few points fell there
    runs.forEach(function (r) {
      if (r.length < 2) return;
      var top = [], d = 0, on = true; r.forEach(function (p, q) { if (q) { d += Math.hypot(p[0] - r[q - 1][0], p[1] - r[q - 1][1]); if (d > 6 * k) { d = 0; top.push([p[0], p[1] - R.h - (on ? 4.6 * k : 0)]); on = !on; } } top.push([p[0], p[1] - R.h - (on ? 4.6 * k : 0)]); });
      function shape() { g.beginPath(); r.forEach(function (p, q) { g[q ? 'lineTo' : 'moveTo'](p[0], p[1]); }); for (var q = top.length - 1; q >= 0; q--) g.lineTo(top[q][0], top[q][1]); g.closePath(); }
      g.lineJoin = 'round'; shape(); g.strokeStyle = INK; g.lineWidth = 4.6 * M.u; g.stroke(); g.strokeStyle = CARD; g.lineWidth = 3 * M.u; g.stroke();
      var f = g.createLinearGradient(R.l, 0, R.r, 0); f.addColorStop(0, mix(fill, '#ffffff', .3)); f.addColorStop(.55, fill); f.addColorStop(1, mix(fill, INK, .22)); g.fillStyle = f; g.fill();
      g.save(); shape(); g.clip(); r.forEach(function (p, q) { if (q % 2) return; g.fillStyle = 'rgba(90,58,40,.24)'; for (var c = 0; c < 3; c++) if (hash(q * 3 + c) > .35) g.fillRect(p[0], p[1] - R.h * (.18 + c * .3), 4.4 * k, 1.1 * k); });
      g.beginPath(); r.forEach(function (p, q) { g[q ? 'lineTo' : 'moveTo'](p[0], p[1] - R.h + 2.4 * k); }); g.strokeStyle = 'rgba(255,248,226,.8)'; g.lineWidth = 1.5 * k; g.stroke(); g.restore();
    });
  }

  /* The four core Knights already have a paper cutout. The others wait for the owner to name them. */
  var PORTRAIT = { earth: 'tweeg', fire: 'pyla', ice: 'glacia', wind: 'ser-airek' }, faces = {};
  function face(name) {
    if (!faces[name]) { var im = faces[name] = new Image(); im.onload = function () { if (api.onImage) api.onImage(name); }; im.src = '/img/sprites/' + name + '/stage.webp'; }
    return faces[name].complete && faces[name].naturalWidth ? faces[name] : null;
  }

  /** Print one cutout with its shadows baked in, so a frame of the opening is only copies. */
  function sprite(M, c, dpr, bare) {
    var k = M.U * (c.scale || 1) * dpr, art, raw, o, g;
    if (c.landmark) art = Book.landmark(c.landmark, c.px * k, c.blank ? 'blank' : c.lit ? 'lit' : 'open');
    else if (c.image) { var im = face(c.image); if (!im) return null; art = Book.sticker(im, c.tall * k); }
    else if (c.page) { raw = Book.canvas((c.page[2] - c.page[0]) * dpr, (c.page[3] - c.page[1]) * dpr); g = raw.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, -c.page[0] * dpr, -c.page[1] * dpr); c.draw(g); art = { canvas: raw, ax: (c.x - c.page[0]) * dpr, ay: ((c.anchor == null ? c.y : c.anchor) - c.page[1]) * dpr, w: raw.width, h: raw.height, dy: (c.anchor == null ? c.y : c.anchor) - c.y }; }
    else if (c.wax) { raw = Book.canvas((c.box[2] - c.box[0]) * k, (c.box[3] - c.box[1]) * k); g = raw.getContext('2d'); g.scale(k, k); g.translate(-c.box[0], -c.box[1]); c.draw(K.pen(g, k, {})); art = { canvas: raw, ax: -c.box[0] * k, ay: -c.box[1] * k, w: raw.width, h: raw.height }; }
    else {
      raw = Book.canvas((c.box[2] - c.box[0]) * k, (c.box[3] - c.box[1]) * k); g = raw.getContext('2d'); if (c.flip) { g.translate(raw.width, 0); g.scale(-1, 1); } g.scale(k, k); g.translate(-c.box[0], -c.box[1]);
      c.draw(K.pen(g, k, { lit: !!c.lit, edge: K.clamp(.75 / k, .9, 1.6) })); if (c.blank) K.unpaint(raw);
      o = K.cutout(raw, Math.max(1.2, 1.15 * dpr * Math.min(1.8, M.U)), Math.max(.9, .7 * dpr * Math.min(1.8, M.U)));
      art = { canvas: o.canvas, shade: o.dark, pad: o.pad, ax: (c.flip ? c.box[2] : -c.box[0]) * k + o.pad, ay: -c.box[1] * k + o.pad, w: o.canvas.width, h: o.canvas.height };
    }
    if (bare || c.bare) return art;
    var far = 9 * M.u * dpr, out = Book.canvas(art.w + far * 3 + (c.slide ? 0 : art.ay * .22), art.h + far * 2); g = out.getContext('2d'); g.translate(far, far);
    if (art.shade && !c.slide) { g.save(); g.translate(art.ax, art.ay); g.transform(1, 0, -.28, c.blank ? .42 : .6, 0, 0); g.globalAlpha = .28; g.drawImage(art.shade, art.pad - art.ax, art.pad - art.ay); g.restore(); }
    g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 5 * M.u * dpr; g.shadowOffsetX = 2.4 * M.u * dpr; g.shadowOffsetY = 2 * M.u * dpr; g.drawImage(art.canvas, 0, 0);
    return { canvas: out, ax: art.ax + far, ay: art.ay + far, w: out.width, h: out.height, dy: art.dy || 0 };
  }
  /** Stand a cutout on its hinge, `up` of the way. A sliding frame comes in from its page edge instead. */
  function put(g, art, c, d, up, big, tilt) {
    g.save(); g.translate(c.x, c.y + (art.dy || 0));
    if (c.pull) {   // a strip drawn down through its slot
      if (up >= 1) { g.drawImage(art.canvas, -art.ax / d, -art.ay / d, art.w / d, art.h / d); g.restore(); return; }
      // Its lower end thins out over a finger's width: cut straight, it would look like a picture still loading.
      var soft = Math.min(34 * d, art.h * .3), end = (art.h + soft) * K.clamp(up, .01, 1), y = Math.max(0, end - soft), n, h = soft / 8;
      if (y > 0) g.drawImage(art.canvas, 0, 0, art.w, y, -art.ax / d, -art.ay / d, art.w / d, y / d);
      for (n = 0; n < 8; n++) { var top = y + n * h, tall = Math.min(h, art.h - top); if (tall <= 0) break; g.globalAlpha = 1 - (n + .5) / 8; g.drawImage(art.canvas, 0, top, art.w, tall, -art.ax / d, (top - art.ay) / d, art.w / d, tall / d); }
      g.restore(); return;
    }
    if (c.fold) { g.scale(c.fold === 'x' ? up : 1, c.fold === 'y' ? up : 1); g.scale(big, big); }   // a flap turned out from its hinge
    else if (c.fan) { g.rotate(c.fan * up); g.scale(big, big * (.4 + .6 * up)); }   // a blade spread like a finger
    else if (c.turn) { g.rotate(c.turn * (1 - up)); g.globalAlpha = K.clamp(up * 3, 0, 1); g.scale(big, big); }   // a wheel on its pin
    else if (c.swing) { g.rotate(Math.sin(up * Math.PI * 2.5) * c.swing * K.clamp(1 - up, 0, 1) - tilt * 2); g.scale(big, big); }   // hung from its hook
    else if (c.fly) { g.translate(0, (1 - up) * c.fly); g.scale(big, big); g.rotate(tilt * 2); }
    else if (c.slide) { g.translate((1 - up) * c.slide * 60, 0); g.scale(big, big); } else { g.scale(big, big * up); g.transform(1, 0, -tilt, 1, 0, 0); }
    g.drawImage(art.canvas, -art.ax / d, -art.ay / d, art.w / d, art.h / d); g.restore();
  }
  function stand(g, art, x, y, d, up) { g.save(); g.translate(x, y); g.scale(1, Math.max(.02, up)); g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 5 * d; g.shadowOffsetX = 2.4 * d; g.shadowOffsetY = 2 * d; g.drawImage(art.canvas, -art.ax / d, -art.ay / d, art.w / d, art.h / d); g.restore(); }

  /** Bob on a page: his cutout in a ring of light, with a gold pointer over him that reads at any size. */
  function here(g, art, B, d, up) {
    var r = Math.max(13, B.h * .42), y = B.y - B.h - 3, w = Math.max(6, B.h * .19);
    g.save(); g.translate(B.x, B.y - 1); g.scale(up, up * .46);
    [[r + 3, INK], [r + 1.6, CARD], [r - .4, '#ffcf3e'], [r - 3.4, '#fff3c4']].forEach(function (q) { g.beginPath(); g.arc(0, 0, q[0], 0, TAU); g.fillStyle = q[1]; g.fill(); }); g.restore();
    stand(g, art, B.x, B.y, d, up);
    if (up < .9) return;
    g.save(); g.translate(B.x, y); g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-w, -w * .9); g.lineTo(-w * .42, -w * .9); g.lineTo(-w * .42, -w * 1.9); g.lineTo(w * .42, -w * 1.9); g.lineTo(w * .42, -w * .9); g.lineTo(w, -w * .9); g.closePath();
    g.save(); g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 4 * d; g.shadowOffsetY = 2 * d; g.strokeStyle = INK; g.lineWidth = 4.6; g.stroke(); g.restore(); g.strokeStyle = CARD; g.lineWidth = 2.2; g.stroke(); g.fillStyle = '#ffcf3e'; g.fill(); g.restore();
  }

  /** Where Bob's own cutout goes: his true spot in the town, stepped aside if a name is there. */
  function standing(M, where) {
    var A = M.list.area, h = Math.max(33, 40 * M.U), tip = h + 9 + Math.max(12, h * .4), at = where && where.id === M.id ? warp(M)(where.x, where.y) : null, b = M.book, best = null, least = Infinity;
    if (!at) { var a = M.at.knight || M.at.gate || M.at.sanctuary; at = [a.x + 40 * M.U, a.y - 2]; }
    for (var i = 0; i < 90; i++) {
      var r = i * 1.5 * M.U, t = i * 2.4, x = K.clamp(at[0] + Math.cos(t) * r, b.x + 18 * M.U, b.x + b.w - 18 * M.U), y = K.clamp(at[1] + Math.sin(t) * r, M.sheet.y + tip, b.y + b.h - 12 * M.u), hit = K.inside(M.land, x - 11 * M.U, y + 3) && K.inside(M.land, x + 11 * M.U, y + 3) ? 0 : 400;
      Object.keys(M.at).forEach(function (k) { var s = M.at[k], l = Math.max(0, Math.min(x + 13 * M.U, s.x + s.lw / 2 + 2) - Math.max(x - 13 * M.U, s.x - s.lw / 2 - 2)) * Math.max(0, Math.min(y, s.y + s.lh + 2) - Math.max(y - tip, s.y)); hit += l; if (Math.abs(x - s.x) < (13 + footprint(M.id, s.kind)[0] * .3) * M.U && y - 4 < s.y && y > s.y - s.up * .8) hit += 60; if (s.kind !== 'knight') hit += .12 * Math.max(0, Math.min(x + 12 * M.U, s.x + footprint(M.id, s.kind)[0] * .42 * M.U) - Math.max(x - 12 * M.U, s.x - footprint(M.id, s.kind)[0] * .42 * M.U)) * Math.max(0, Math.min(y, s.y) - Math.max(y - tip, s.y - footprint(M.id, s.kind)[1] * .85 * M.U)); });
      if (M.id === 'sanctuary') { var R = ring(M); if (!within(R, x, y + R.h, -9 * M.U)) hit += 500; if (R.fountain && Math.abs(x - R.fx) < 46 * M.U && y > R.fy - 40 * M.U && y < R.fy + 50 * M.U) hit += 200; }   // inside the walls, where he is
      if (hit + r < least) { least = hit + r; best = { x: x, y: y, h: h }; } if (!hit) break;
    }
    return best;
  }

  // ---- A realm nobody has printed ---------------------------------------------------------------------------------------------------------------

  /* The press-out sheet is the same for all eight realms, so it cannot give a street plan away. */
  var SLOTS = [[.22, .15, 0], [.5, .125, 1], [.78, .15, 0], [.13, .345, 1], [.87, .345, 1], [.15, .56, 0], [.85, .56, 0], [.14, .775, 1], [.86, .775, 1], [.27, .90, 0], [.5, .915, 1], [.73, .90, 0]];
  function blankPlan(w, h, id) {
    var L = Book.layout(w, h), F = field(L, id), b = F.book, U = Math.min(b.w / 390, b.h / 330) * .92, c = F.land.c;
    return { id: id, L: L, field: F, land: F.land.pts, c: c, book: b, sheet: L.book, u: L.u, U: U, w: w, h: h, wide: F.wide, tag: 11, at: {}, list: [], hero: { x: c.x, y: c.y + 62 * U, w: 176 * U } };
  }
  function hut(g) { g.beginPath(); g.moveTo(-20, 0); g.lineTo(-20, -20); g.lineTo(-26, -20); g.lineTo(0, -42); g.lineTo(26, -20); g.lineTo(20, -20); g.lineTo(20, 0); g.closePath(); }
  function tree(g) { g.beginPath(); g.moveTo(-3, 0); g.lineTo(-3, -9); g.bezierCurveTo(-19, -7, -21, -23, -11, -27); g.bezierCurveTo(-12, -42, 12, -42, 11, -27); g.bezierCurveTo(21, -23, 19, -7, 3, -9); g.lineTo(3, 0); g.closePath(); }
  function blankGround(g, M, dpr) {
    var b = M.book, u = M.u, k = M.U, i, land = { pts: M.land, c: M.c }, page = M.sheet, slots = SLOTS.map(function (q) { return [b.x + b.w * q[0], b.y + b.h * q[1], q[2]]; }).filter(function (q) { return [-24, 24].every(function (d) { return K.inside(land.pts, q[0] + d * k, q[1] + 24 * k) && K.inside(land.pts, q[0] + d * k, q[1] - 26 * k); }) && (Math.abs(q[0] - M.hero.x) > 112 * k || q[1] < M.hero.y - 190 * k); });
    return [K.bookSteps(g, M.L, dpr)[0], function () {   // no sea: nobody has printed it
      g.save(); K.bookClip(g, M.L); g.clip(); g.fillStyle = '#e3d3ae'; g.fillRect(page.x, page.y, page.w, page.h);
      g.strokeStyle = 'rgba(120,92,62,.16)'; g.lineWidth = .8 * u; for (i = -60; i < 80; i++) { g.beginPath(); g.moveTo(page.x + i * 13 * u, page.y + page.h); g.lineTo(page.x + i * 13 * u + page.h * .5, page.y); g.stroke(); }
      nearby(M).forEach(function (q) { K.trace(g, q.pts); g.fillStyle = 'rgba(255,250,232,.4)'; g.fill(); g.setLineDash([5 * u, 4 * u]); g.strokeStyle = 'rgba(122,92,62,.4)'; g.lineWidth = 1.1 * u; g.stroke(); g.setLineDash([]); }); g.restore();
    }, function () {
      sheet(g, land.pts, 3, '#a98f66', '#e6d6b2', '#f7ecd0', u, dpr);
      g.save(); K.trace(g, land.pts, 0, 0, .955, land.c); g.setLineDash([5 * u, 4 * u]); g.strokeStyle = 'rgba(122,92,62,.55)'; g.lineWidth = 1.1 * u; g.stroke(); g.restore();
    }].concat([0, 1, 2].map(function (third) { return function () {
      slots.forEach(function (q, n) {   // plain houses and trees still in their card: scored, perforated, waiting to be pressed out
        if (n % 3 !== third) return;
        var cut = q[2] ? tree : hut, foot = q[2] ? 13 : 26;
        g.save(); g.translate(q[0], q[1] + 18 * k); g.scale(k * 1.05, k * 1.05);
        g.save(); g.shadowColor = 'rgba(70,44,30,.5)'; g.shadowBlur = 2.5 * dpr; g.shadowOffsetX = -1 * dpr; g.shadowOffsetY = -1.2 * dpr; cut(g); g.fillStyle = '#d8c69c'; g.fill(); g.restore();
        cut(g); g.setLineDash([4.4, 2.4]); g.strokeStyle = '#8b6d4a'; g.lineWidth = 1.5; g.stroke(); g.translate(.9, 1.1); cut(g); g.strokeStyle = 'rgba(255,252,238,.9)'; g.lineWidth = .9; g.stroke(); g.translate(-.9, -1.1);
        g.strokeStyle = 'rgba(122,92,62,.45)'; g.lineWidth = .9; g.setLineDash([2, 2.4]); g.beginPath(); if (q[2]) { g.moveTo(0, -3); g.lineTo(0, -24); g.moveTo(-6, -20); g.lineTo(0, -13); g.lineTo(6, -21); } else { g.moveTo(-20, -20); g.lineTo(20, -20); g.moveTo(-5, 0); g.lineTo(-5, -11); g.lineTo(5, -11); g.lineTo(5, 0); } g.stroke();
        g.setLineDash([]); g.strokeStyle = '#7a5c3e'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-foot, 5); g.lineTo(foot, 5); g.stroke(); g.strokeStyle = 'rgba(255,252,238,.9)'; g.lineWidth = .8; g.beginPath(); g.moveTo(-foot, 6.4); g.lineTo(foot, 6.4); g.stroke(); g.restore();
      });
    }; }), [function () {
      // Score lines from every slot to the middle, where the first fold will be.
      g.save(); g.setLineDash([3 * u, 4 * u]); g.strokeStyle = 'rgba(122,92,62,.34)'; g.lineWidth = 1 * u; slots.forEach(function (q) { var x = q[0], y = q[1]; g.beginPath(); g.moveTo(x + (M.hero.x - x) * .24, y + (M.hero.y - 40 * k - y) * .24); g.lineTo(x + (M.hero.x - x) * .5, y + (M.hero.y - 40 * k - y) * .5); g.stroke(); }); g.restore();
      g.save(); K.trace(g, land.pts); g.clip(); sheet(g, blob(M.hero.x, M.hero.y - 6 * k, 104 * k, 44 * k, 3), 3, '#a98f66', '#eadbb8', '#fbf2da', u, dpr); g.restore();
    }, function () { K.closeBook(g, M.L); }]);
  }
  function blankCast(M, id) {
    var h = M.hero;
    return [{ key: 'hero', hero: true, x: h.x, y: h.y, landmark: id, blank: true, px: 176, size: [200, 198], wait: 0 },
      { key: 'seal', x: h.x, y: h.y + 13 * M.U, box: [-36, -66, 36, 8], size: [60, 60], wait: .9, scale: 1, draw: function (p) { Book.pieces.seal(p.g, 0, -29, 28, id); }, wax: true }];
  }

  var api = window.CampaignRegionMapArt = { signpost: signpost, seeds: seeds, footprint: footprint, ground: ground, cast: cast, sprite: sprite, drawer: drawer, put: put, stand: stand, here: here, ring: ring, realm: realm, field: field, reach: reach, ways: ways, rampart: rampart, within: within, wallTop: wallTop, mid: function (id) { return (REALMS[id] || {}).mid; }, standing: standing, blankPlan: blankPlan, blankGround: blankGround, blankCast: blankCast, finished: { earth: 1, sanctuary: 1 }, onImage: null,
    tools: { leaf: leaf, paw: paw, board: board, awning: awning, smoke: smoke, door: door, crate: crate, clump: clump, doors: doors, pips: pips, shroomAt: shroomAt, warp: warp, streets: streets, dry: dry, huts: huts, nearby: nearby, ways: ways, reach: reach, blob: blob, sheet: sheet, stroke: stroke, pave: pave, plaza: plaza, pier: pier, boxes: boxes, clear: clear, grow: grow, surf: surf, soil: soil, KIT: KIT, CITY: CITY } };
})();
