/**
 * The four Elder realms' regional pages, drawn with the tools of campaign-region-map-art.js and -core.js.
 *
 *   Dawnhaven     white paving in rings and wheat in steps; long rays of card fan out from behind the great arch
 *   Gloamwood     windows cut in dark paper and lantern light on the ground; the hooded trees draw apart like a stage
 *   Dreamfold     a floor of mirrored tiles; blocks of ground turn over in the air, each with its own reflection
 *   Hollow March  hills in strips, one behind another, with stone walls between; a bell swings once and hangs still
 *
 * As on the Outer pages, the town may be printed before its temple is, so nothing here leans on the temple. Units and pen
 * are those of the kit: a building stands on (0, 0), 1 unit is 1 CSS px on a 390-wide phone.
 */
(function () {
  'use strict';
  var Book = window.CampaignPaperMapArt, Art = window.CampaignRegionMapArt;
  if (!Book || !Art || !Art.tools.lot) return;
  var K = Book.kit, T = Art.tools, INK = Book.INK, CARD = Book.CARD, mix = K.mix, alpha = K.alpha, hash = K.hash, TAU = Math.PI * 2;

  function eggs(p, list) { list.forEach(function (e) { p.oval(e[0], e[1], 4.6, 5.8, e[2], { edge: .6 }); p.circ(e[0] - 1.2, e[1] - 1, 1, mix(e[2], INK, .3), { edge: 0, flat: 1 }); }); }
  function sign(p, x, y, c) { T.board(p, x, y, 8.4, '#fff3d6', function (a, b, r) { T.paw(p, a, b, r, c); }); }
  function glow(p, c, blur, draw) { p.g.save(); p.g.shadowColor = c; p.g.shadowBlur = p.lit ? blur * 1.7 : blur; draw(); p.g.restore(); }
  function lamp(p, x, y, s, c) { glow(p, c || '#ffb732', 7, function () { p.poly([x - 3 * s, y, x + 3 * s, y, x + 3.8 * s, y + 7 * s, x - 3.8 * s, y + 7 * s], '#ffd45e', { edge: .7 }); }); p.rect(x - 3.6 * s, y - 1.6 * s, 7.2 * s, 2 * s, '#5a4632', { edge: .3 }); }
  /** A dome: half a circle, taller or flatter, with one lit side. */
  function dome(p, x, y, w, h, c) { p.path(function (g) { g.moveTo(x - w / 2, y); g.bezierCurveTo(x - w / 2, y - h * 1.32, x + w / 2, y - h * 1.32, x + w / 2, y); g.closePath(); }, c, [x - w / 2, y - h, x + w / 2, y], { edge: 1.3 }).path(function (g) { g.moveTo(x - w * .38, y - 1.4); g.quadraticCurveTo(x - w * .36, y - h * .72, x - w * .08, y - h * .86); g.quadraticCurveTo(x - w * .24, y - h * .5, x - w * .24, y - 1.4); g.closePath(); }, mix(c, '#ffffff', .5), null, { edge: 0, flat: 1 }); }

  // ---- Dawnhaven: white stone, gilt and morning ----------------------------------------------------------------------------------

  var WHITE = '#fffaf0', GILT = '#f2b23a', WHEAT = '#eccb74', AMBER = '#d98a35', SKY = '#8fc4dc';
  /** Half a sun of cut wedges standing on its flat side. */
  function halfSun(p, x, y, r, n, c, d) { for (var i = 0; i < n; i++) { var a = Math.PI + (i + .08) / n * Math.PI, z = Math.PI + (i + .92) / n * Math.PI, q = r * (i % 2 ? .84 : 1); p.poly([x + Math.cos(a) * r * .5, y + Math.sin(a) * r * .5, x + Math.cos(a) * q, y + Math.sin(a) * q, x + Math.cos(z) * q, y + Math.sin(z) * q, x + Math.cos(z) * r * .5, y + Math.sin(z) * r * .5], i % 2 ? d : c, { edge: .8 }); } p.path(function (g) { g.arc(x, y, r * .46, Math.PI, 0); g.closePath(); }, c, [x - r * .46, y - r * .46, x + r * .46, y], { edge: 1 }); }
  var DAWN = {
    temple: function (p, s, st) {   // Temple of the First Lantern: the whole building is one
      p.steps(0, 0, 90, 12, 3, WHITE); [-1, 1].forEach(function (d) { p.rect(d * 32 - 7, -34, 14, 23, WHITE, { edge: 1 }).win(d * 32, -15, 5, 11); dome(p, d * 32, -33, 17, 12, GILT); });
      p.poly([-22, -10, -26, -42, 26, -42, 22, -10], WHITE, { edge: 1.4 }); p.rect(-29, -46, 58, 5, GILT, { edge: .8 }); glow(p, '#ffc84a', st === 'shut' ? 3 : 14, function () { p.rect(-19, -73, 38, 28, st === 'shut' ? '#c9bfa2' : '#ffe58a', { edge: 1.2 }); }); [-19, -7, 5, 16].forEach(function (x) { p.rect(x, -74, 3.4, 29, GILT, { edge: .5 }); }); p.circ(0, -58, 6, st === 'shut' ? '#8a7f68' : '#fff8d8', { edge: .8 });
      p.poly([-27, -73, -17, -86, 17, -86, 27, -73], AMBER, { edge: 1.3 }).poly([-11, -86, 0, -97, 11, -86], GILT, { edge: 1 }).circ(0, -100, 3.4, GILT, { edge: .8 }); T.doors(p, 0, -10, 20, 28, AMBER, st); T.pips(p, 0, -43.5, st);
    },
    shop: function (p) {   // a half sun for a roof, bread and candles on the sill
      halfSun(p, 0, -25, 25, 9, GILT, '#ffdf8a'); p.rect(-25, -27, 50, 27, WHITE, { edge: 1.3 }).rect(-28, -29, 56, 5, AMBER, { edge: .7 }); p.rect(-20, -18, 23, 11, p.lit ? '#ffe07a' : '#7a6a72', { edge: .8 }).rect(-23, -8, 29, 8, WHEAT, { edge: .7 }); T.awning(p, -23, -18, 29, 5, SKY, '#ffffff'); [[-16, AMBER], [-10, '#fff0c4'], [-4, AMBER], [1, '#f08a6a']].forEach(function (f) { p.oval(f[0], -9, 2.9, 2.1, f[1], { edge: .4 }); }); T.door(p, 14, 0, 10, 18, AMBER);
    },
    broker: function (p) {   // a skep hive, wound out of straw, a niche for each egg
      p.rect(-23, -4, 46, 5, '#a2703f', { edge: .8 }); [[24, -4, 13], [23, -15, 12], [18, -26, 11], [10.5, -36, 9]].forEach(function (r, i) { p.path(function (g) { g.moveTo(-r[0], r[1]); g.quadraticCurveTo(-r[0] - 4, r[1] - r[2] * .5, -r[0] * .86, r[1] - r[2]); g.lineTo(r[0] * .86, r[1] - r[2]); g.quadraticCurveTo(r[0] + 4, r[1] - r[2] * .5, r[0], r[1]); g.closePath(); }, i % 2 ? '#e2b04e' : '#f0c766', [-r[0], r[1] - r[2], r[0], r[1]], { edge: 1.1 }); for (var x = -r[0] + 4; x < r[0] - 2; x += 6) p.line([x, r[1] - 2, x + 3, r[1] - r[2] + 2], 'rgba(150,96,30,.4)', 1); }); p.circ(0, -47, 3, AMBER, { edge: .7 });
      [[-12, -17], [12, -17], [0, -29]].forEach(function (q, i) { p.arch(q[0], q[1] + 5, 10, 12, p.lit ? '#ffe07a' : '#6a4a2c', { edge: .7 }); eggs(p, [[q[0], q[1], [WHITE, '#ffd9c0', '#d8ecc8'][i]]]); }); p.arch(0, -3, 11, 11, '#5a3a26', { edge: .8 }); sign(p, -28, -20, AMBER);
    },
    trader: function (p) {   // a mirror cart: the round glass turns to follow the sun
      p.circ(-3, -29, 17, GILT, { edge: 1.4 }).circ(-3, -29, 13, '#d4eef6', { edge: .8 }); p.path(function (g) { g.arc(-3, -29, 12, 2.6, 4.6); g.arc(-3, -29, 7, 4.6, 2.6, true); g.closePath(); }, '#ffffff', null, { edge: 0, flat: 1 }); p.poly([-26, -14, 22, -14, 18, -5, -22, -5], AMBER, { edge: 1.2 }).line([-23, -10, 19, -10], '#ffdf8a', 1.4).line([20, -11, 33, -5], '#7c4b2c', 2); [-12, 9].forEach(function (x) { p.circ(x, -2, 6, '#7c4b2c').circ(x, -2, 4, '#ffdf8a', { edge: 0, flat: 1 }).line([x - 4, -2, x + 4, -2], '#7c4b2c', 1.1).line([x, -6, x, 2], '#7c4b2c', 1.1); }); T.crate(p, 19, -13, 4.4, [WHEAT, '#f08a6a', SKY]); T.crate(p, -23, -13, 3.8, ['#ffffff', GILT]);
    },
    home: function (p) {   // white boxes stacked in the sun, a blue dome on the upper one
      p.rect(-24, -18, 48, 18, WHITE, { edge: 1.2 }).rect(-26, -20.5, 52, 3.6, WHEAT, { edge: .6 }).rect(-6, -35, 24, 15, '#fff3dc', { edge: 1.1 }); dome(p, 6, -34, 22, 11, SKY); p.circ(6, -46, 1.8, GILT, { edge: .5 }); T.door(p, -13, 0, 9, 13, SKY); p.win(1, -5, 6, 8).win(14, -5, 6, 8).win(6, -23, 6, 8); [[-20, -23], [-14, -24], [-10, -23]].forEach(function (f, i) { p.circ(f[0], f[1], 2.6, i % 2 ? '#f08a6a' : '#a7c26a', { edge: .4 }); });
    },
    gate: function (p) {   // sunrise between two plain pillars
      halfSun(p, 0, -28, 31, 11, GILT, '#ffdf8a'); p.path(function (g) { g.arc(0, -27, 17, Math.PI, 0); g.closePath(); }, '#fff6d4', [-17, -44, 17, -27], { edge: .8 }); [-27, 27].forEach(function (x) { p.rect(x - 7, -30, 14, 31, WHITE, { edge: 1.2 }).rect(x - 9, -32, 18, 4, AMBER, { edge: .7 }).rect(x - 9, -2, 18, 4, WHEAT, { edge: .6 }); }); p.poly([-19, 1, 19, 1, 14, -4, -14, -4], '#fff3d6', { edge: .4 }); lamp(p, 0, -28, .9);
    }
  };
  function ring(M, r, from, to) { var a = M.at.knight, y = a.y - 4 * M.U, pts = []; for (var i = 0; i <= 60; i++) { var t = from + (to - from) * i / 60; pts.push([a.x + Math.cos(t) * r * M.U, y + Math.sin(t) * r * .56 * M.U]); } return pts; }
  Art.realm('light', {
    kit: DAWN,
    seeds: { tall: { temple: [.171, .732], knight: [.693, .463], rival: [.4, .351], shop: [.304, .95], broker: [.788, .723], trader: [.896, .319], home: [.424, .294], gate: [.384, .95] }, wide: { temple: [.1, .741], knight: [.469, .697], rival: [.319, .453], shop: [.512, .475], broker: [.9, .455], trader: [.9, .197], home: [.369, .12], gate: [.684, .926] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, skin = ['#c08e45', WHITE, 'rgba(210,160,80,.6)', '#fbe6ae'];
      var hall = A.temple || A.landmark; M.kept = [];   // the rays need their ground: nothing small is stood where one will lie
      for (var n = -3; n <= 3; n++) for (var q = 30; q < 150; q += 14) M.kept.push({ x: hall.x + Math.sin(n * .42) * q * k - 9 * k, y: hall.y - 12 * k - Math.cos(n * .42) * q * k - 8 * k, w: 18 * k, h: 16 * k });
      return T.surf(g, M, dpr, land).concat([
        function () { T.sheet(g, land, 14, '#c9a066', '#f3d98c', '#fff0c0', u, dpr); g.save(); land.forEach(function (p, i) { if (p[1] < M.c.y || i % 2) return; g.beginPath(); g.moveTo(p[0], p[1] + 3 * u); g.lineTo(p[0], p[1] + 12 * u); g.strokeStyle = 'rgba(255,250,230,.7)'; g.lineWidth = 2.6 * u; g.stroke(); }); g.restore(); },
        function () {   // wheat in steps: each field ruled its own way
          T.onto(g, M, function () { [[.20, .24, .24, .13, .3], [.78, .22, .26, .14, -.4], [.16, .70, .22, .14, -.2], [.84, .66, .24, .15, .5], [.34, .90, .26, .10, .1], [.72, .92, .24, .09, -.3], [.50, .12, .20, .08, 0]].forEach(function (q, i) {
            var c = T.on(M, q[0], q[1]), pts = T.blob(c[0], c[1], b.w * q[2], b.h * q[3], i * 7 + 2, 40), n; T.sheet(g, pts, 5, '#c9984a', i % 3 === 1 ? '#c5d08a' : '#eec565', i % 3 === 1 ? '#e2e8b0' : '#fbe49a', u, dpr); g.save(); K.trace(g, pts); g.clip(); g.translate(c[0], c[1]); g.rotate(q[4]); for (n = -14; n < 15; n++) { g.beginPath(); g.moveTo(-b.w * .3, n * 7 * u); g.quadraticCurveTo(0, n * 7 * u - 6 * u, b.w * .3, n * 7 * u); g.strokeStyle = n % 2 ? 'rgba(196,140,52,.42)' : 'rgba(255,250,214,.7)'; g.lineWidth = 1.7 * u; g.stroke(); } g.restore(); }); });
        },
        function () {   // the white town: paving in rings round the arch
          T.onto(g, M, function () { T.sheet(g, T.blob(A.knight.x, A.knight.y - 6 * k, 118 * k, 68 * k, 5, 60), 5, '#cfa765', '#fbf0d6', '#ffffff', u, dpr); [[106, 8], [88, 5], [72, 3]].forEach(function (r) { T.stroke(g, ring(M, r[0], 0, TAU), 'rgba(214,170,96,.55)', 1.5 * k); }); for (var i = 0; i < 36; i++) { var t = i / 36 * TAU, y = A.knight.y - 4 * k; T.stroke(g, [[A.knight.x + Math.cos(t) * 72 * k, y + Math.sin(t) * 72 * .56 * k], [A.knight.x + Math.cos(t + .04) * 106 * k, y + Math.sin(t + .04) * 106 * .56 * k]], 'rgba(214,170,96,.35)', 1.1 * k); } });
        },
        function () { T.pier(g, M, dpr, ['#c08e45', '#fffaf0']); T.pave(g, M, dpr, skin); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 54 * k, ['#c08e45', '#fffaf0', 'rgba(242,178,58,.7)'], 'light', dpr); },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 40, 28, function (p) { [[-11, SKY], [1, '#f08a6a'], [12, GILT]].forEach(function (q, i) { p.poly([q[0] - 6, 0, q[0] - 4, -19 - i * 3, q[0] + 5, -22 - i * 3, q[0] + 6, 0], q[1], { edge: .9 }).poly([q[0] - 3, -2, q[0] - 2, -15 - i * 3, q[0] + 1, -17 - i * 3, q[0], -2], '#ffffff', { edge: 0, flat: 1 }); }); });
          lot('X', 40, 28, function (p) { p.rect(-17, -15, 34, 15, WHITE, { edge: 1 }).rect(-19, -18, 38, 4, WHEAT, { edge: .6 }); [-11, -4, 3, 10].forEach(function (x) { p.arch(x, 0, 5, 11, '#8a7a6a', { edge: .4 }); }); });
          lot('B', 42, 26, function (p) { p.poly([-19, 0, -14, -16, -2, -23, 12, -18, 20, 0], '#fff3dc').poly([-2, -23, 12, -18, 20, 0, 6, 0], '#e6cf9c', { edge: 0, flat: 1 }); [[-9, -8], [4, -13]].forEach(function (q) { p.poly([q[0] - 3, q[1], q[0], q[1] - 6, q[0] + 3, q[1]], GILT, { edge: .5 }); }); });
          lot('R', 34, 34, function (p) { p.poly([-7, 0, -4, -24, 4, -24, 7, 0], WHITE, { edge: 1 }); dome(p, 0, -23, 11, 7, AMBER); [.5, 2.07, 3.64, 5.21].forEach(function (a) { p.g.save(); p.g.translate(0, -21); p.g.rotate(a); p.rect(1.5, -2.6, 14, 5.2, '#fff0c4', { edge: .6 }); p.g.restore(); }); p.circ(0, -21, 2, AMBER, { edge: .4 }); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 40, 24, function (p) { [[-10, -2], [9, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); p.rect(-8, -11, 16, 11, WHITE, { edge: 1 }).win(0, -2, 4, 6); if ((n + i) % 2) dome(p, 0, -10, 13, 7, SKY); else p.rect(-9, -13, 18, 3, AMBER, { edge: .5 }); p.g.restore(); }); }); });
        },
        function () { T.grow(g, M, dpr, land, [['poplar', ['#c9a23e', '#ffdf84'], 4, .86], ['round', ['#e2b23f', '#ffe48c'], 4, .82], ['tulip', ['#ffb43c', '#fff3c4'], 3, .8], ['round', ['#a5b75c', '#d2dc92'], 2, .78]], { seed: 57, cap: 54, tries: 900, room: 16 }); },
        function () {   // low sun: a long soft shadow and a bar of light by turns, all one way
          T.onto(g, M, function () { g.globalCompositeOperation = 'soft-light'; for (var i = 0; i < 6; i++) { var x = b.x + b.w * (i * .23 - .3); g.beginPath(); g.moveTo(x, b.y); g.lineTo(x + b.w * .10, b.y); g.lineTo(x + b.w * .10 + b.h * .5, b.y + b.h); g.lineTo(x + b.h * .5, b.y + b.h); g.closePath(); g.fillStyle = 'rgba(255,244,190,.62)'; g.fill(); } g.globalCompositeOperation = 'source-over'; });
          K.closeBook(g, M.L);
        }
      ]);
    },
    /** Seven rays laid on the ground behind the arch: they open from one closed blade, like a hand fan. */
    extras: function (M, list) {
      var a = M.at.temple || M.at.landmark, k = M.U, x = a.x, y = a.y - 12 * k, far = Math.min(150 * k, y - M.sheet.y - 14 * M.u);
      for (var n = -3; n <= 3; n++) (function (n) {
        var turn = n * .42, l = far / k * (n % 2 ? .82 : 1); list.push({ key: 'ray' + n, x: x, y: y, box: [-22, -l, 22, 4], size: [0, 0], fan: turn || .0001, wait: .05 + Math.abs(n) * .1, order: 1 - Math.abs(n) * .1, draw: function (p) { p.g.globalAlpha = .8; p.path(function (g) { g.moveTo(-3, 0); g.lineTo(-13 + Math.abs(n), -l + 8); g.quadraticCurveTo(0, -l - 4, 13 - Math.abs(n), -l + 8); g.lineTo(3, 0); g.closePath(); }, n % 2 ? '#ffe9a6' : '#ffd876', null, { edge: 1.1 }); p.g.globalAlpha = 1; } });
      })(n);
    }
  });

  // ---- Gloamwood: dark paper with the light behind it ---------------------------------------------------------------------------------

  var DUSK = '#4a3a6a', DARK = '#33264f', VIOLET = '#7a62a6', MOON = '#f0e4b8', EMBER = '#ffbf5a', BARK = '#5b4668';
  function crescent(p, x, y, r, c, turn) { p.g.save(); p.g.translate(x, y); p.g.rotate(turn || 0); p.path(function (g) { g.arc(0, 0, r, .9, TAU - .9); g.quadraticCurveTo(-r * .3, 0, Math.cos(.9) * r, Math.sin(.9) * r); g.closePath(); }, c, [-r, -r, r, r], { edge: 1 }); p.g.restore(); }
  /** A window cut clean through dark card: lit even when nobody has rallied the wood, brighter when they have. */
  function cut(p, x, y, w, h) { glow(p, EMBER, 6, function () { p.arch(x, y, w, h, p.lit ? '#ffe28a' : '#f0a94a', { edge: .5 }); }); }
  /** A hood of a roof: high, bent over at the tip. */
  function hood(p, x, y, w, h, c, lean) { p.path(function (g) { g.moveTo(x - w / 2, y); g.quadraticCurveTo(x - w * .3, y - h * .42, x + lean * .35, y - h * .82); g.quadraticCurveTo(x + lean * .7, y - h * 1.06, x + lean * 1.5, y - h * .8); g.quadraticCurveTo(x + lean, y - h * .82, x + lean * .8 + w * .06, y - h * .62); g.quadraticCurveTo(x + w * .34, y - h * .34, x + w / 2, y); g.quadraticCurveTo(x, y + 5, x - w / 2, y); }, c, [x - w / 2, y - h, x + w / 2, y], { edge: 1.4 }); p.line([x - w * .32, y - 3, x - w * .1, y - h * .42, x + lean * .4, y - h * .74], mix(c, '#ffffff', .3), 1.1); }
  var GLOAM = {
    temple: function (p, s, st) {   // The Unlit Archive: two hooded towers with their backs turned, a low hall of shut books between
      p.steps(0, 0, 92, 10, 2, '#8d7ba8'); [[-29, 24, 60, 34, -5], [30, 20, 42, 28, 5]].forEach(function (t, n) {
        p.poly([t[0] - t[1] / 2 - 3, -8, t[0] - t[1] / 2, -8 - t[2], t[0] + t[1] / 2, -8 - t[2], t[0] + t[1] / 2 + 3, -8], n ? DUSK : VIOLET, { edge: 1.4 }); hood(p, t[0], -6 - t[2], t[1] + 15, t[3], DARK, t[4]);
        for (var r = 0; r < (n ? 2 : 3); r++) { p.line([t[0] - t[1] / 2 + 2, -17 - r * 17, t[0] + t[1] / 2 - 2, -17 - r * 17], '#c9b070', 1.4); for (var i = 0; i < 3; i++) p.rect(t[0] - t[1] / 2 + 3.6 + i * (t[1] - 6) / 3, -28 - r * 17 + hash(r * 5 + i + n) * 2, (t[1] - 12) / 3, 10, st === 'shut' ? ['#5f4f80', '#6a5a8c', '#544574'][(i + r) % 3] : (i + r + n) % 3 ? '#ffd67a' : '#8a78a8', { edge: .3 }); }
      });
      p.rect(-18, -39, 38, 31, '#6a5a8c', { edge: 1.3 }).rect(-20, -43, 42, 5.4, '#c9b070', { edge: .8 }); T.doors(p, 1, -8, 19, 25, '#2a1f40', st); T.pips(p, 1, -40.3, st); crescent(p, 1, -52, 6, MOON, .5);
    },
    shop: function (p) {   // a paper lantern big enough to serve from, hung on a bent bough
      p.path(function (g) { g.moveTo(-31, 2); g.bezierCurveTo(-28, -26, -30, -58, 2, -56); g.lineTo(2, -52); g.bezierCurveTo(-22, -52, -20, -24, -22, 2); g.closePath(); }, BARK, [-31, -57, 2, 2], { edge: 1.3 }); p.line([3, -54, 5, -46], BARK, 1.6);
      glow(p, EMBER, 9, function () { p.path(function (g) { g.moveTo(-7, -45); g.lineTo(17, -45); g.bezierCurveTo(36, -34, 34, -10, 20, -1); g.lineTo(-10, -1); g.bezierCurveTo(-24, -10, -26, -34, -7, -45); }, p.lit ? '#ffd67a' : '#d98a4c', [-20, -45, 31, -1], { edge: 1.5 }); }); [-34, -23, -12].forEach(function (y) { p.g.beginPath(); p.g.moveTo(-16 - (y === -23 ? 2 : 0), y); p.g.quadraticCurveTo(5, y + 5, 26 + (y === -23 ? 2 : 0), y); p.g.strokeStyle = 'rgba(90,46,40,.45)'; p.g.lineWidth = 1.3; p.g.stroke(); }); p.rect(-9, -48, 28, 5, DARK, { edge: .7 }).rect(-12, -3, 34, 5, DARK, { edge: .7 });
      p.rect(-12, -20, 19, 10, DARK, { edge: .7 }).rect(-14, -11, 23, 5, VIOLET, { edge: .5 }); [-9, -3, 3].forEach(function (x, i) { p.circ(x, -13, 2.4, [MOON, '#c78be0', EMBER][i], { edge: .4 }); }); T.door(p, 16, -1, 9, 16, DARK);
    },
    broker: function (p) {   // a tent like a cloak somebody left standing, warm at the hem
      p.path(function (g) { g.moveTo(-28, 1); g.quadraticCurveTo(-19, -14, -15, -33); g.quadraticCurveTo(-13, -53, 2, -54); g.quadraticCurveTo(15, -53, 16, -34); g.quadraticCurveTo(20, -14, 28, 1); g.quadraticCurveTo(20, -3, 14, 1); g.quadraticCurveTo(7, -3, 0, 1); g.quadraticCurveTo(-7, -3, -14, 1); g.quadraticCurveTo(-20, -3, -28, 1); }, DUSK, [-28, -54, 28, 1], { edge: 1.5 }); p.path(function (g) { g.moveTo(1, -48); g.bezierCurveTo(-13, -44, -13, -22, -15, -1); g.lineTo(15, -1); g.bezierCurveTo(12, -22, 14, -44, 1, -48); }, DARK, null, { edge: .8 }); glow(p, EMBER, 9, function () { p.path(function (g) { g.moveTo(0, -31); g.quadraticCurveTo(-11, -16, -11, -1); g.lineTo(11, -1); g.quadraticCurveTo(11, -16, 0, -31); }, p.lit ? '#ffe28a' : '#e09a4c', null, { edge: .6 }); }); eggs(p, [[-5, -6, '#fffaf0'], [5, -6, '#dcc4f4'], [0, -13, '#ffd9b0']]); p.circ(0, -40, 3, MOON, { edge: .6 }); sign(p, 26, -22, DUSK);
    },
    trader: function (p) {   // a tall narrow wagon with a bowed roof and a moon on its door
      [-13, 13].forEach(function (x) { p.circ(x, -4, 7, DARK, { edge: 1 }).circ(x, -4, 4.8, '#a58a5c', { edge: 0, flat: 1 }); for (var i = 0; i < 3; i++) { var a = i * 1.047; p.line([x - Math.cos(a) * 5, -4 - Math.sin(a) * 5, x + Math.cos(a) * 5, -4 + Math.sin(a) * 5], DARK, 1.1); } }); p.poly([-21, -9, -24, -34, 24, -34, 21, -9], VIOLET, { edge: 1.3 }); p.path(function (g) { g.moveTo(-31, -31); g.quadraticCurveTo(-26, -46, 0, -46); g.quadraticCurveTo(26, -46, 31, -31); g.quadraticCurveTo(0, -39, -31, -31); }, DARK, [-31, -46, 31, -31], { edge: 1.2 }); p.rect(-17, -29, 18, 12, p.lit ? '#ffe28a' : '#e09a4c', { edge: .7 }).rect(-19, -18, 22, 4, '#a58a5c', { edge: .5 }); [-13, -8, -3].forEach(function (x, i) { p.circ(x, -20, 2.3, ['#c78be0', MOON, '#7fae9a'][i], { edge: .4 }); }); p.rect(6, -30, 12, 20, DARK, { edge: .7 }); crescent(p, 12, -21, 4, MOON, .4); lamp(p, -29, -27, .8);
    },
    home: function (p) {   // a hollow trunk under a bent cap
      p.path(function (g) { g.moveTo(-19, 1); g.quadraticCurveTo(-13, -8, -13, -23); g.lineTo(13, -23); g.quadraticCurveTo(13, -8, 20, 1); g.closePath(); }, BARK, [-19, -23, 20, 1], { edge: 1.2 }); p.line([-9, -20, -10, -6], '#8a7296', 1); hood(p, 0, -20, 44, 30, '#6a4f96', 9); cut(p, -4, 0, 9, 14); cut(p, 7, -9, 5, 6); cut(p, 2, -27, 5, 6); T.shroomAt(p, 21, 2, .42, ['#9a6ac0', MOON]);
    },
    gate: function (p) {   // two hooded trees with their heads together
      [-1, 1].forEach(function (d) { p.path(function (g) { g.moveTo(d * 37, 2); g.quadraticCurveTo(d * 30, -6, d * 30, -24); g.lineTo(d * 21, -24); g.quadraticCurveTo(d * 21, -6, d * 17, 2); g.closePath(); }, BARK, [-37, -24, 37, 2], { edge: 1.1 }); p.path(function (g) { g.moveTo(d * 41, -13); g.bezierCurveTo(d * 42, -40, d * 26, -58, d * 2, -53); g.quadraticCurveTo(d * 14, -46, d * 14, -34); g.lineTo(d * 18, -20); g.lineTo(d * 23, -25); g.lineTo(d * 29, -18); g.lineTo(d * 35, -23); g.closePath(); }, d < 0 ? '#8d76b8' : '#a18ac8', [-42, -57, 42, -13], { edge: 1.4 }); }); p.line([0, -52, 0, -43], '#a58a5c', 1.2); crescent(p, 0, -36, 7, MOON, .3); lamp(p, -26, -16, .7); lamp(p, 26, -16, .7);
    }
  };
  Art.realm('shadow', {
    kit: GLOAM,
    seeds: { tall: { temple: [.487, .154], knight: [.871, .541], rival: [.1, .153], shop: [.153, .82], broker: [.494, .935], trader: [.8, .95], home: [.15, .12], gate: [.3, .88] }, wide: { temple: [.673, .641], knight: [.689, .623], rival: [.482, .253], shop: [.238, .813], broker: [.809, .398], trader: [.9, .524], home: [.176, .362], gate: [.3, .923] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, skin = ['#2a1f40', '#b7a0c4', 'rgba(60,44,92,.5)', '#8573a4'];
      M.kept = [];
      return T.surf(g, M, dpr, land).concat([
        function () {   // four sheets, each darker toward the shore: the wood closes in
          T.sheet(g, land, 16, '#281d3e', '#54427a', '#6d5896', u, dpr);
        },
        function () { T.onto(g, M, function () { [[.84, '#5d4a86', '#7a65a6'], [.64, '#6a5694', '#8a75b4'], [.42, '#7a66a4', '#9c88c4']].forEach(function (q, n) { var pts = land.map(function (p, i) { var r = q[0] * (1 + (hash(i * 3 + n * 40) - .5) * .13); return [M.c.x + (p[0] - M.c.x) * r, M.c.y + (p[1] - M.c.y) * r]; }); T.sheet(g, K.spline(pts), 5, '#33264f', q[1], q[2], u, dpr); }); }); },
        function () {   // a stream that has caught the moon
          T.onto(g, M, function () { var d = A.knight.x < M.c.x ? 1 : -1, way = M.stream = K.spline([T.on(M, .5 + d * .20, -.02), T.on(M, .5 + d * .30, .18), T.on(M, .5 + d * .22, .40), T.on(M, .5 + d * .36, .62), T.on(M, .5 + d * .30, .82), T.on(M, .5 + d * .40, 1.02)]); T.ribbon(g, way, 8 * u, 5); g.strokeStyle = '#33264f'; g.lineWidth = 6 * u; g.stroke(); g.strokeStyle = CARD; g.lineWidth = 2 * u; g.stroke(); g.fillStyle = '#6f86c4'; g.fill(); T.ribbon(g, way, 3.4 * u, 2); g.fillStyle = '#c9d6f4'; g.fill(); way.forEach(function (q, i) { if (i % 3 === 0) M.kept.push({ x: q[0] - 10 * u, y: q[1] - 8 * u, w: 20 * u, h: 16 * u }); }); });
        },
        function () { T.pier(g, M, dpr); T.pave(g, M, dpr, skin); T.crossings(M, M.stream, 13 * u).forEach(function (r) { g.lineCap = 'butt'; T.stroke(g, r, '#2a1f40', 15 * k); T.stroke(g, r, CARD, 13.4 * k); T.stroke(g, r, '#8a6a7c', 11.6 * k); T.stroke(g, r, 'rgba(42,31,64,.6)', 11.6 * k, [.9 * k, 3 * k]); g.setLineDash([]); }); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, ['#2a1f40', '#c9b6dc', 'rgba(74,58,106,.6)'], 'shadow', dpr); },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 40, 30, function (p) { [[-12, 0, .8], [10, 1, .7]].forEach(function (q) { p.g.save(); p.g.translate(q[0], q[1]); p.g.scale(q[2], q[2]); K.SCENERY.hood(p, [DUSK, VIOLET], 0); p.g.restore(); }); lamp(p, -1, -14, .9); p.line([-1, -16, -1, -23, 6, -25], BARK, 1.3); });
          lot('X', 40, 26, function (p) { p.rect(-16, -14, 32, 14, DUSK, { edge: 1 }); hood(p, 0, -12, 40, 13, DARK, 3); cut(p, -8, -2, 5, 8); cut(p, 0, -2, 5, 8); cut(p, 8, -2, 5, 8); });
          lot('B', 42, 28, function (p) { [[-13, 24], [0, 28], [13, 22]].forEach(function (q) { p.path(function (c) { c.moveTo(q[0] - 7, 0); c.quadraticCurveTo(q[0] - 3, -q[1] * .6, q[0] + 1, -q[1]); c.quadraticCurveTo(q[0] + 5, -q[1] * .5, q[0] + 7, 0); c.closePath(); }, '#7a65a6', [q[0] - 7, -q[1], q[0] + 7, 0], { edge: .9 }); }); p.poly([-5, 0, -3, -13, 0, -17, 3, -13, 5, 0], '#d8c8f0', { edge: .5 }); });
          lot('Q', 34, 22, function (p) { [-10, 0, 10].forEach(function (x, i) { p.line([x, 0, x, -15 - (i % 2) * 4], BARK, 1.5); lamp(p, x, -20 - (i % 2) * 4, .75); }); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 42, 28, function (p) { [[-11, -1], [10, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); p.rect(-6, -11, 12, 11, BARK, { edge: .8 }); hood(p, 0, -9, 19, 15, (n + i) % 2 ? '#6a4f96' : DARK, i ? 4 : -4); cut(p, 0, -1, 4.4, 7); p.g.restore(); }); }); });
        },
        function () { T.grow(g, M, dpr, land, [['hood', ['#3f2f62', '#6a5494'], 7, 1.02], ['hood', ['#5a4684', '#8d76b8'], 4, .86], ['dead', ['#3c2d52', '#5a4776'], 2, .84], ['rock', ['#5e5080', '#8878a8'], 1, .7]], { seed: 91, cap: 88, tries: 1300, room: 12 }); },
        function () {   // pools of lantern light down every path, laid over the wood like tissue
          T.onto(g, M, function () { g.globalCompositeOperation = 'screen'; var spots = M.list.filter(function (p) { return p.kind !== 'blank'; }).map(function (p) { return [M.at[p.key].x, M.at[p.key].y - 8 * k, p.kind === 'knight' ? 74 : 44]; }); T.streets(M).main.forEach(function (r, n) { for (var i = 6; i < r.length; i += 14) spots.push([r[i][0], r[i][1], 17]); }); spots.slice(0, 46).forEach(function (q) { var f = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], q[2] * k); f.addColorStop(0, 'rgba(255,196,104,.34)'); f.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(q[0], q[1], q[2] * k, q[2] * .6 * k, 0, 0, TAU); g.fill(); }); g.globalCompositeOperation = 'source-over'; });
          K.closeBook(g, M.L);
        }
      ]);
    },
    busy: function (M) { var s = M.sheet, u = M.u; var m = moonrise(M), out = [[0, 0], [1, 0], [0, 1], [1, 1]].map(function (q) { return { x: s.x + q[0] * (s.w - 96 * u), y: s.y + q[1] * (s.h - 66 * u), w: 96 * u, h: 66 * u }; }); if (m) out.push({ x: m - 24 * u, y: s.y, w: 48 * u, h: 66 * u }); return out; },
    /** A shadow theatre: stage flats of hooded trees meet in the middle, then draw apart to the edges of the page. */
    extras: function (M, list) {
      var s = M.sheet, u = M.u, z = Math.min(1.5, M.w / 390 * .95) * u, m = moonrise(M), rows = [[0, .07, .72], [1, .99, 1]];
      rows.forEach(function (r) { [-1, 1].forEach(function (d) {
        var x = d < 0 ? s.x : s.x + s.w, y = s.y + s.h * r[1], w = 92 * z * r[2], h = 62 * z * r[2]; if (!r[0]) y = s.y + h * .96;
        for (var i = 0; i < 3; i++) if ([0, .5, 1].some(function (q) { return K.inside(M.land, x - d * w * q * .95, y - h * .9 * (1 - q * .55)) || K.inside(M.land, x - d * w * q * .95, y); })) { w *= .72; h *= .72; if (!r[0]) y = s.y + h * .96; if (i === 2) return; }
        list.push({ key: 'flat' + r[0] + d, edge: true, x: x, y: y, page: [Math.min(x + d * w * .2, x - d * w), y - h, Math.max(x + d * w * .2, x - d * w), Math.min(s.y + s.h, y + 9 * z)], size: [0, 0], slide: -d * 1.6, wait: r[0] ? 0 : .35, order: 1e5 + r[0], draw: function (g) {
          g.save(); g.translate(x, y); g.scale(-d * w / 92, h / 62); var p = K.pen(g, 2, { edge: 1.3 });
          [[70, 26, '#7a65a6'], [48, 38, '#5d4a86'], [24, 50, '#463664'], [4, 58, '#33264f']].forEach(function (t, n) { p.path(function (c) { c.moveTo(t[0] - 17, 8); c.bezierCurveTo(t[0] - 16, -t[1] * .5, t[0] - 8, -t[1] * .9, t[0] + 5, -t[1]); c.bezierCurveTo(t[0] + 10, -t[1] * .7, t[0] + 16, -t[1] * .4, t[0] + 17, 8); c.closePath(); }, t[2], [t[0] - 17, -t[1], t[0] + 17, 8], { edge: 1.3 }); if (n % 2 === 0) p.path(function (c) { c.moveTo(t[0] - 4, -t[1] * .36); c.quadraticCurveTo(t[0], -t[1] * .5, t[0] + 4, -t[1] * .36); c.quadraticCurveTo(t[0], -t[1] * .28, t[0] - 4, -t[1] * .36); }, EMBER, null, { edge: 0, flat: 1 }); }); g.restore();
        } });
      }); });
      if (m) list.push({ key: 'moon', edge: true, x: m, y: s.y + 2 * u, scale: z / M.U, box: [-18, -2, 18, 58], size: [0, 0], swing: .9, wait: .5, order: 1e5 + 4, draw: function (p) { p.line([0, 0, 0, 20], '#d8c8f0', 1.2); crescent(p, 0, 34, 14, MOON, .5); p.line([4, 34, 4, 42], '#d8c8f0', .8).poly([4, 41, 6, 46, 11, 47, 7, 50, 8, 55, 4, 52, 0, 55, 1, 50, -3, 47, 2, 46], '#ffd67a', { edge: .6 }); } });
    }
  });
  /** Where a paper moon can hang from the top of the page over open water; null where the wood reaches the top. */
  function moonrise(M) {
    var s = M.sheet, z = Math.min(1.5, M.w / 390 * .95) * M.u, taken = T.boxes(M), near = T.nearby(M);
    for (var i = 0; i < 40; i++) { var x = s.x + s.w * (.5 + (i % 2 ? -1 : 1) * i * .008); if (T.clear(M, x, s.y + 58 * z, 40 * z, 60 * z, taken) && ![[-16, 58], [0, 62], [16, 58], [-16, 30], [16, 30]].some(function (q) { var a = x + q[0] * z, c = s.y + q[1] * z; return K.inside(M.land, a, c) || near.some(function (o) { return K.inside(o.pts, a, c); }); })) return x; }
    return null;
  }

  // ---- Dreamfold: folded paper and wrong turns --------------------------------------------------------------------------------------------

  var ROSE = '#e59ac4', LILAC = '#a99ae0', AQUA = '#9fdce0', CREAM = '#fff4ec', PLUM = '#8d5f9f', BUTTER = '#ffe2a0';
  function cube(p, x, y, r, a, b, c) { var h = r * .56; p.poly([x, y - h * 2 - r, x + r, y - h - r, x, y - r, x - r, y - h - r], a, { edge: 1.1 }).poly([x - r, y - h - r, x, y - r, x, y, x - r, y - h], b, { edge: 1.1 }).poly([x + r, y - h - r, x, y - r, x, y, x + r, y - h], c, { edge: 1.1 }); }
  var DREAM = {
    temple: function (p, s, st) {   // The Folded Observatory: a dome creased like a paper star, its long eye out of the slit
      p.steps(0, 0, 90, 10, 2, CREAM); p.poly([-40, -9, -31, -41, 31, -41, 40, -9], LILAC, { edge: 1.4 }).poly([-31, -41, -12, -41, -17, -9, -40, -9], '#c6baf0', { edge: 0, flat: 1 }).poly([14, -41, 31, -41, 40, -9, 20, -9], '#8d7cc8', { edge: 0, flat: 1 });
      var r = 36, i, a, b; for (i = 0; i < 6; i++) { a = Math.PI + i / 6 * Math.PI; b = Math.PI + (i + 1) / 6 * Math.PI; p.poly([0, -40, Math.cos(a) * r, -40 + Math.sin(a) * r, Math.cos(b) * r, -40 + Math.sin(b) * r], [ROSE, '#f6c4de', '#fbdcec', '#f3b2d4', '#d987b6', '#c274a4'][i], { edge: 1.1 }); }
      p.poly([0, -52, 28, -87, 37, -81, 11, -45], PLUM, { edge: 1.2 }).poly([26, -86, 31, -92, 43, -84, 38, -79], BUTTER, { edge: 1 }); p.g.save(); p.g.translate(0, -43); p.g.rotate(-.26); p.path(function (g) { g.ellipse(0, 0, 44, 9, 0, 0, TAU); g.ellipse(0, 0, 40, 6.2, 0, TAU, 0, true); }, BUTTER, [-44, -9, 44, 9], { edge: .8 }); p.g.restore();
      T.doors(p, 0, -8, 21, 28, PLUM, st); T.pips(p, 0, -51, st);
    },
    shop: function (p) {   // a shop, and the same shop the other way up on top of it
      function half(d) { p.g.save(); p.g.translate(0, -27); p.g.scale(1, d); p.rect(-19, 0, 38, 17, d > 0 ? CREAM : '#e6dcf6', { edge: 1.2 }).poly([-27, 17, -19, 27, 19, 27, 27, 17], d > 0 ? ROSE : LILAC, { edge: 1.3 }); p.g.restore(); }
      half(-1); half(1); p.rect(-24, -29.4, 48, 4.4, BUTTER, { edge: .8 }); p.rect(-14, -22, 13, 10, p.lit ? '#ffe07a' : '#6a5488', { edge: .7 }).rect(-14, -42, 13, 10, p.lit ? '#ffe07a' : '#6a5488', { edge: .7 }); T.door(p, 9, -10, 9, 14, PLUM); p.g.save(); p.g.translate(0, -54); p.g.scale(1, -1); T.door(p, 9, -10, 9, 14, AQUA); p.g.restore(); [-12, -7, -3].forEach(function (x, i) { p.circ(x, -13, 2.2, [ROSE, AQUA, BUTTER][i], { edge: .4 }); }); p.poly([-24, 1, -19, -1, 19, -1, 24, 1, 19, 4, -19, 4], CREAM, { edge: .6 });
    },
    broker: function (p) {   // three bubbles over a folded dish: nothing holds them up
      p.poly([-24, -11, -9, -7, 0, -13, 9, -7, 24, -11, 13, 1, -13, 1], LILAC, { edge: 1.3 }).poly([0, -13, 9, -7, 24, -11, 13, 1, 0, 1], '#8d7cc8', { edge: 0, flat: 1 }); [[-14, -25, 11.5, '#f6d4ec'], [14, -24, 11, '#d4f0f2'], [1, -42, 12.5, '#e4dcfa']].forEach(function (q, i) { p.circ(q[0], q[1], q[2], p.lit ? mix(q[3], '#ffe9a0', .6) : q[3], { edge: 1.3 }); eggs(p, [[q[0], q[1] + 2.4, [CREAM, '#ffe2a0', '#f3b2d4'][i]]]); p.path(function (g) { g.arc(q[0], q[1], q[2] * .78, 3.5, 4.6); g.arc(q[0], q[1], q[2] * .56, 4.6, 3.5, true); g.closePath(); }, '#ffffff', null, { edge: 0, flat: 1 }); }); sign(p, 27, -43, PLUM);
    },
    trader: function (p) {   // a paper crane on wheels, the wares under its wing
      p.poly([-7, -14, -34, -38, -13, -31], ROSE, { edge: 1.1 }); p.poly([10, -15, 25, -41, 31, -40, 36, -34, 29, -36, 20, -13], '#fbdcec', { edge: 1.2 }); p.poly([-22, -15, 0, -46, 13, -15], '#f3b2d4', { edge: 1.3 }).poly([0, -46, 13, -15, 2, -15], ROSE, { edge: 0, flat: 1 }); p.poly([-27, -17, 23, -17, 12, -4, -14, -4], LILAC, { edge: 1.3 }).poly([-27, -17, 23, -17, 2, -11], '#c6baf0', { edge: 0, flat: 1 }); [-11, 9].forEach(function (x) { p.circ(x, -2, 5, PLUM, { edge: .9 }).circ(x, -2, 2, BUTTER, { edge: 0, flat: 1 }); }); T.crate(p, -20, -15, 4.4, [AQUA, BUTTER, CREAM]); p.line([28, -34, 28, -28], PLUM, 1); lamp(p, 28, -28, .7);
    },
    home: function (p) {   // a cube balanced on its corner, quite at home there
      p.oval(0, 1, 17, 3.6, '#c6a6d6', { edge: .5 }); cube(p, 0, 1, 22, BUTTER, CREAM, '#d9c4ee'); p.g.save(); p.g.transform(1, .56, 0, 1, -13, -20); p.rect(-4, -5, 8, 10, p.lit ? '#ffe07a' : '#6a5488', { edge: .7 }); p.g.restore(); p.g.save(); p.g.transform(1, -.56, 0, 1, 12, -13); T.door(p, 0, 4, 9, 14, ROSE); p.g.restore(); p.poly([-4, -41, 0, -47, 4, -41, 0, -37], AQUA, { edge: .8 });
    },
    gate: function (p) {   // three beams that cannot meet, and do
      var o = [[0, -58], [36, 2], [-36, 2]], i = [[0, -31], [15, -7], [-15, -7]]; p.poly([-36, 2, 0, -58, 7, -47, -15, -9, 24, -9, 30, 2], AQUA, { edge: 1.4 }).poly([0, -58, 36, 2, 30, 2, 10, -32, -9, 0, -15, -9, 7, -47], ROSE, { edge: 1.3 }).poly([36, 2, -36, 2, -30, -8, 14, -8, 3, -28, 9, -38], LILAC, { edge: 1.3 }); p.poly([-12, 2, 12, 2, 7, -9, -7, -9], CREAM, { edge: .5 }); lamp(p, -30, -29, .8); lamp(p, 30, -29, .8); p.circ(0, -58, 3.6, BUTTER, { edge: .8 });
    }
  };
  Art.realm('psychic', {
    kit: DREAM,
    seeds: { tall: { temple: [.168, .557], knight: [.774, .813], rival: [.138, .191], shop: [.1, .775], broker: [.68, .456], trader: [.896, .289], home: [.42, .155], gate: [.451, .901] }, wide: { temple: [.1, .252], knight: [.537, .739], rival: [.345, .12], shop: [.581, .61], broker: [.528, .543], trader: [.216, .304], home: [.9, .12], gate: [.3, .88] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, skin = [PLUM, CREAM, 'rgba(169,154,224,.7)', '#f0cfe6'];
      M.kept = [];
      return T.surf(g, M, dpr, land).concat([
        function () { T.sheet(g, land, 14, '#8d5f9f', '#e3aed8', '#f8d8ee', u, dpr); g.save(); land.forEach(function (p, i) { var n = land[(i + 1) % land.length]; if (p[1] < M.c.y) return; g.beginPath(); g.moveTo(p[0], p[1] + 1 * u); g.lineTo(n[0], n[1] + 1 * u); g.lineTo((p[0] + n[0]) / 2, (p[1] + n[1]) / 2 + 13 * u); g.closePath(); g.fillStyle = i % 2 ? 'rgba(246,212,236,.55)' : 'rgba(169,154,224,.6)'; g.fill(); }); g.restore(); },
        function () {   // a floor of triangles; right of the seam it is the left, looking back
          T.onto(g, M, function () { var s = 30 * u, h = s * .62, mid = M.c.x, tint = ['rgba(255,244,236,.62)', 'rgba(169,154,224,.42)', 'rgba(159,220,224,.42)', 'rgba(229,154,196,.40)', 'rgba(255,226,160,.42)'], n, r; for (r = 0; r < b.h / h + 1; r++) for (n = 0; n < b.w / s * 2; n++) { var q = Math.floor(hash(n * 7 + r * 31) * 9), y = b.y + r * h, x = n * s / 2, up = (n + r) % 2; if (q > 4) continue; [-1, 1].forEach(function (d) { g.beginPath(); g.moveTo(mid + d * x, y + (up ? h : 0)); g.lineTo(mid + d * (x + s / 2), y + (up ? 0 : h)); g.lineTo(mid + d * (x + s), y + (up ? h : 0)); g.closePath(); g.fillStyle = tint[(q + (d > 0 ? 1 : 0)) % 5]; g.fill(); }); } });
        },
        function () {   // the fold itself, and steps that go down whichever way they are climbed
          T.onto(g, M, function () { var f = g.createLinearGradient(M.c.x - 16 * u, 0, M.c.x + 16 * u, 0); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(.48, 'rgba(255,255,255,.75)'); f.addColorStop(.5, 'rgba(141,95,159,.5)'); f.addColorStop(1, 'rgba(141,95,159,0)'); g.fillStyle = f; g.fillRect(M.c.x - 16 * u, b.y, 32 * u, b.h); T.sheet(g, T.crag(T.blob(A.knight.x, A.knight.y - 10 * k, 88 * k, 48 * k, 8, 24), 3, .03, 4), 5, PLUM, '#f3d3ea', '#fff4fb', u, dpr); });
          var taken = T.boxes(M); for (var n = 0, put = 0; n < 160 && put < 3; n++) (function (q) { var c = T.on(M, q[0], q[1]), i; if (T.streets(M).main.some(function (r) { return r.some(function (z) { return Math.abs(z[0] - c[0]) < 28 * k && z[1] > c[1] - 24 * k && z[1] < c[1] + 12 * k; }); }) || !T.clear(M, c[0], c[1] + 6 * k, 52 * k, 34 * k, taken.concat(M.kept)) || !K.inside(land, c[0] - 24 * k, c[1]) || !K.inside(land, c[0] + 24 * k, c[1])) return; put++; M.kept.push({ x: c[0] - 26 * k, y: c[1] - 26 * k, w: 52 * k, h: 34 * k }); g.save(); g.translate(c[0], c[1]); g.scale(q[2] * k, k); var p = K.pen(g, dpr * k, { edge: .9 }); for (i = 0; i < 5; i++) p.poly([-22 + i * 9, 2 - i * 4, -13 + i * 9, 2 - i * 4, -13 + i * 9, 6 - i * 1.2, -22 + i * 9, 6 - i * 1.2], [CREAM, AQUA, BUTTER, ROSE, LILAC][i]); for (i = 0; i < 3; i++) p.poly([14 - i * 8, -20 + i * 4, 22 - i * 8, -20 + i * 4, 22 - i * 8, -16 + i * 4, 14 - i * 8, -16 + i * 4], mix(LILAC, CREAM, i * .3)); g.restore(); })([.1 + .8 * hash(n * 3.9), .14 + .74 * hash(n * 2.7), n % 2 ? -1 : 1]);
        },
        function () { T.pier(g, M, dpr); T.pave(g, M, dpr, skin); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, [PLUM, '#fff4fb', 'rgba(169,154,224,.8)'], 'psychic', dpr); },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 38, 22, function (p) { [[-12, -2, ROSE], [0, -2, AQUA], [12, -2, BUTTER], [-6, -11, LILAC], [6, -11, CREAM]].forEach(function (q) { p.poly([q[0] - 5.4, q[1], q[0] - 4, q[1] - 7.6, q[0] + 5.4, q[1] - 7.6, q[0] + 4, q[1]], q[2], { edge: .8 }); }); });
          lot('X', 36, 30, function (p) { p.rect(-13, -22, 26, 22, LILAC, { edge: 1 }).poly([-17, -21, 0, -31, 17, -21], PLUM, { edge: 1 }); [0, 1, 2].forEach(function (i) { p.arch(0, 0, 17 - i * 5, 17 - i * 4.4, [CREAM, ROSE, PLUM][i], { edge: .5 }); }); });
          lot('B', 42, 28, function (p) { [[-12, 20, AQUA, -5], [1, 27, CREAM, 2], [13, 18, ROSE, 5]].forEach(function (q) { p.poly([q[0] - 5, 0, q[0] + q[3] - 4, -q[1] + 4, q[0] + q[3], -q[1], q[0] + q[3] + 5, -q[1] + 7, q[0] + 5, 0], q[2], { edge: .9 }).poly([q[0] + q[3], -q[1], q[0] + q[3] + 5, -q[1] + 7, q[0] + 5, 0, q[0] + 1, 0], mix(q[2], PLUM, .3), { edge: 0, flat: 1 }); }); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 42, 26, function (p) { cube(p, -10, 0, 9, n ? AQUA : BUTTER, CREAM, '#d9c4ee'); cube(p, 10, 1, 8, n ? ROSE : AQUA, '#f6eefc', LILAC); p.win(-14, -8, 3, 4, true).win(7, -6, 3, 4, true); }); });
        },
        function () { T.grow(g, M, dpr, land, [['facet', ['#c77fc4', '#ffd6f4'], 5, .9], ['facet', ['#8f86d8', '#cfcaff'], 4, .8], ['facet', ['#7fc8d0', '#d4f4f4'], 2, .74], ['bush', ['#d79acb', '#fbd8f0'], 2, .8]], { seed: 13, cap: 50, tries: 900, room: 17 }); },
        function () { K.closeBook(g, M.L); }
      ]);
    },
    busy: function (M) { return adrift(M).map(function (q) { return { x: q[0] - 40 * M.u, y: q[1] - 52 * M.u, w: 80 * M.u, h: 96 * M.u }; }); },
    /** Blocks of ground adrift over the sea. Each turns over on its edge as the page opens, and its reflection turns with it. */
    extras: function (M, list) {
      var z = Math.min(1.45, Math.max(.7, M.w / 390)) * M.u;
      adrift(M).forEach(function (q, v) {
        var x = q[0], y = q[1], tone = [[ROSE, '#fbdcec'], [AQUA, '#e4f8f8'], [LILAC, '#e4dcfa'], [BUTTER, '#fff6dc']][v];
        [0, 1].forEach(function (under) { list.push({ key: 'block' + v + (under ? 'r' : ''), edge: true, x: x, y: y, scale: z / M.U, box: [-26, under ? -3 : -44, 26, under ? 36 : 5], size: [0, 0], fold: v % 2 ? 'x' : 'y', wait: v * .22 + under * .1, order: 1e5 + v * 2 - under, draw: function (p) {
          if (under) { p.g.globalAlpha = .5; p.g.scale(1, -.8); } p.poly([-23, -9, -8, 0, 15, -2, 23, -10, 9, -17, -12, -16], tone[1], { edge: 1.1 }).poly([-23, -9, -8, 0, 15, -2, 23, -10, 13, 1, -6, 4], tone[0], { edge: .8 }); p.g.save(); p.g.translate(v % 2 ? 5 : -4, -7); p.g.scale(.72, .72); if (v === 3) p.house(0, 0, 15, 10, CREAM, ROSE); else K.SCENERY.facet(p, [mix(tone[0], PLUM, .25), '#ffffff'], v); p.g.restore();
        } }); });
      });
    }
  });
  /** Where the open water has room for a block and its reflection, clear of coast, neighbours and bridges. */
  function adrift(M) {
    if (M.adrift) return M.adrift;
    var out = [], s = M.sheet, u = M.u, z = Math.min(1.45, Math.max(.7, M.w / 390)) * u, taken = T.boxes(M), near = T.nearby(M);
      T.ways(M).forEach(function (w) { w.out.forEach(function (q) { taken.push({ x: q[0] - 14 * u, y: q[1] - 14 * u, w: 28 * u, h: 28 * u }); }); });
      for (var i = 0; i < 260 && out.length < 4; i++) (function (i) {
        var x = s.x + (34 + hash(i * 3.3) * (s.w / z - 68)) * z, y = s.y + (44 + hash(i * 5.1) * (s.h / z - 90)) * z; if (!T.clear(M, x, y + 34 * z, 62 * z, 76 * z, taken) || [[-26, 0], [26, 0], [0, -40], [0, 30], [-22, 20], [22, 20], [-18, -30], [18, -30]].some(function (q) { var a = x + q[0] * z, c = y + q[1] * z; return K.inside(M.land, a, c) || K.inside(M.land, a, c - 16 * u) || near.some(function (o) { return K.inside(o.pts, a, c); }); })) return;
        taken.push({ x: x - 52 * z, y: y - 54 * z, w: 104 * z, h: 100 * z }); out.push([x, y]);
      })(i);
    return (M.adrift = out);
  }

  // ---- Hollow March: old wood, turf and bells ------------------------------------------------------------------------------------------------

  var TURF = '#8f9a7c', STONE = '#b3a9bd', OAK = '#5e4c5c', THATCH = '#b59a78', WAX = '#fff0c8', IRON = '#5a5470', BRONZE = '#c9974a';
  function bell(p, x, y, s, c) { p.path(function (g) { g.moveTo(x - 2.4 * s, y); g.quadraticCurveTo(x - 7 * s, y + 2 * s, x - 7 * s, y + 10 * s); g.quadraticCurveTo(x - 7.4 * s, y + 14 * s, x - 10.4 * s, y + 17 * s); g.lineTo(x + 10.4 * s, y + 17 * s); g.quadraticCurveTo(x + 7.4 * s, y + 14 * s, x + 7 * s, y + 10 * s); g.quadraticCurveTo(x + 7 * s, y + 2 * s, x + 2.4 * s, y); g.closePath(); }, c || BRONZE, [x - 10 * s, y, x + 10 * s, y + 17 * s], { edge: 1.1 }); p.line([x - 7 * s, y + 12 * s, x + 7 * s, y + 12 * s], mix(c || BRONZE, INK, .3), 1 * s).circ(x, y + 18.6 * s, 2.2 * s, mix(c || BRONZE, INK, .35), { edge: .4 }); }
  function candle(p, x, y, h) { p.rect(x - 1.5, y - h, 3, h, WAX, { edge: .4 }); glow(p, '#ffb732', 6, function () { p.oval(x, y - h - 2.6, 1.6, 2.8, '#ffd45e', { edge: .3 }); }); }
  var MARCH = {
    temple: function (p, s, st) {   // Crypt of the Last Watch: a green barrow, a stone door, and a lamp somebody still tends
      p.rect(-10, -92, 20, 40, STONE, { edge: 1.2 }).bricks(-9, -52, 18, 38).wall(-12, -88, 24, 5, '#cfc6d8', 3); glow(p, '#ffc84a', st === 'shut' ? 4 : 13, function () { p.arch(0, -72, 9, 13, st === 'shut' ? '#e0b070' : '#ffe28a', { edge: .7 }); }); p.cone(0, -91, 27, 14, IRON).flag(0, -103, 7, '#a99ac8');
      p.path(function (g) { g.moveTo(-47, 1); g.bezierCurveTo(-45, -36, -22, -59, 2, -59); g.bezierCurveTo(26, -58, 45, -34, 47, 1); g.closePath(); }, TURF, [-47, -59, 47, 1], { edge: 1.6 }); p.path(function (g) { g.moveTo(-41, -5); g.bezierCurveTo(-37, -34, -20, -53, -1, -54); g.quadraticCurveTo(-24, -36, -27, -5); g.closePath(); }, '#b3bc96', null, { edge: 0, flat: 1 }); [[-31, -13, -20, -32], [33, -12, 24, -30]].forEach(function (q) { p.line(q, '#6f7a62', 1.2); });
      p.poly([-25, 0, -22, -36, -13, -41, 13, -41, 22, -36, 25, 0], STONE, { edge: 1.3 }).bricks(-20, -2, 40, 34); p.poly([-27, -36, -22, -45, 22, -45, 27, -36], '#cfc6d8', { edge: 1.1 }); T.doors(p, 0, 0, 20, 29, OAK, st); T.pips(p, 0, -40.5, st); candle(p, -30, 3, 7); candle(p, 31, 3, 5); candle(p, 35, 4, 8);
    },
    shop: function (p) {   // an upper floor that leans out to see who is coming
      p.poly([-18, 0, -17, -20, 19, -20, 18, 0], '#e2d6dc', { edge: 1.1 }).poly([-25, -19, -21, -39, 25, -42, 23, -20], '#efe6e4', { edge: 1.2 }); [[-14, -20, -11, -39], [1, -20, 3, -40], [13, -20, 16, -41], [-24, -29, 24, -31]].forEach(function (l) { p.line(l, OAK, 1.8); }); p.poly([-28, -37, -9, -57, 17, -56, 31, -41], IRON, { edge: 1.4 }).line([-19, -44, 25, -47], '#7e7894', 1).line([-13, -50, 20, -52], '#7e7894', 1); p.rect(16, -61, 5, 11, STONE, { edge: .6 });
      p.win(-6, -24, 6, 8, true).win(9, -25, 6, 8, true); p.rect(-15, -14, 18, 9, p.lit ? '#ffe07a' : '#584a62', { edge: .7 }).rect(-18, -6, 24, 6, THATCH, { edge: .6 }); [-13, -7, -1].forEach(function (x, i) { candle(p, x, -6, 4 + (i % 2) * 2.4); }); T.door(p, 11.5, 0, 9, 15, OAK); p.line([-20, -26, -30, -26], OAK, 1.6); lamp(p, -29, -24, .9);
    },
    broker: function (p) {   // a hollow gourd as big as a shed, straw inside
      p.path(function (g) { g.moveTo(-2, -44); g.quadraticCurveTo(-5, -53, 5, -57); g.lineTo(8, -53); g.quadraticCurveTo(2, -50, 5, -44); g.closePath(); }, '#7f8a5c', null, { edge: 1 }); [[-15, 15], [15, 15], [0, 17]].forEach(function (q, i) { p.path(function (g) { g.ellipse(q[0], -22, q[1], 22 + (i === 2 ? 1 : -1), 0, 0, TAU); }, i === 2 ? '#e09a5c' : '#c97f4c', [q[0] - q[1], -44, q[0] + q[1], 0], { edge: 1.3 }); }); [-8, 8].forEach(function (x) { p.g.beginPath(); p.g.moveTo(x * .5, -43); p.g.quadraticCurveTo(x * 2.1, -22, x * .7, -1); p.g.strokeStyle = 'rgba(140,72,44,.5)'; p.g.lineWidth = 1.3; p.g.stroke(); });
      glow(p, '#ffb732', 7, function () { p.arch(0, -1, 25, 24, p.lit ? '#ffe07a' : '#6a4450', { edge: 1 }); }); p.path(function (g) { g.moveTo(-12, -1); g.lineTo(-12, -6); for (var i = 0; i < 6; i++) g.lineTo(-10 + i * 4, -5 - (i % 2) * 3); g.lineTo(12, -1); g.closePath(); }, THATCH, null, { edge: .5 }); eggs(p, [[-6, -8.4, '#fff7e2'], [6, -8.4, '#dcd0ec'], [0, -10.6, '#d8e4c0']]); sign(p, 27, -33, OAK);
    },
    trader: function (p) {   // a long barrow of lamps, pushed from village to village
      p.poly([-26, -17, 18, -17, 11, -5, -17, -5], OAK, { edge: 1.3 }).line([-23, -11, 14, -11], '#8a7686', 1.2).line([14, -14, 35, -22], OAK, 2.4).line([11, -6, 15, 3], OAK, 2.2); p.circ(-19, -2, 7.4, OAK, { edge: 1 }).circ(-19, -2, 5, THATCH, { edge: 0, flat: 1 }).line([-24, -2, -14, -2], OAK, 1.1).line([-19, -7, -19, 3], OAK, 1.1);
      p.line([-14, -17, -14, -45, 8, -45, 8, -17], OAK, 2); [[-14, -39], [-3, -42], [8, -39]].forEach(function (q, i) { p.line([q[0], -45, q[0], q[1]], IRON, 1); lamp(p, q[0], q[1] + 1, 1.05, ['#ffb732', '#c8a4ff', '#ffb732'][i]); }); T.crate(p, -5, -17, 5.4, [WAX, '#a99ac8', WAX]); p.path(function (g) { g.ellipse(6, -20, 6, 5, 0, 0, TAU); }, '#a99ac8', [0, -25, 12, -15], { edge: .7 });
    },
    home: function (p) {   // a cottage whose roof has settled down for good
      p.poly([12, -26, 11, -48, 17, -50, 20, -25], STONE, { edge: .9 }); T.smoke(p, 14, -54); p.poly([-20, 0, -19, -16, 20, -15, 21, 0], '#e2d6dc', { edge: 1.1 }).line([-8, 0, -8, -15], OAK, 1.6).line([8, 0, 8, -15], OAK, 1.6); p.path(function (g) { g.moveTo(-29, -9); g.quadraticCurveTo(-22, -26, -17, -37); g.quadraticCurveTo(-1, -27, 18, -35); g.quadraticCurveTo(23, -24, 30, -8); g.quadraticCurveTo(15, -14, 0, -12); g.quadraticCurveTo(-15, -10, -29, -9); }, THATCH, [-29, -37, 30, -8], { edge: 1.5 }); [[-20, -16, -14, -31], [-7, -16, -4, -28], [6, -17, 6, -28], [19, -17, 15, -30]].forEach(function (l) { p.line(l, '#8a7258', 1); }); T.door(p, 0, 0, 9, 12, OAK); p.win(-14, -4, 6, 6, true).win(14, -4, 6, 6, true);
    },
    gate: function (p) {   // a lych gate: a roof on four posts, a bench, a small bell
      [[-24, 0], [24, 0], [-17, -4], [17, -4]].forEach(function (q) { p.rect(q[0] - 2.6, -37, 5.2, 38 + q[1], OAK, { edge: .8 }); }); p.poly([-33, 2, -30, -8, -17, -8, -17, 2], STONE, { edge: 1 }).poly([33, 2, 30, -8, 17, -8, 17, 2], STONE, { edge: 1 }); p.path(function (g) { g.moveTo(-42, -31); g.quadraticCurveTo(-24, -37, -14, -57); g.lineTo(14, -57); g.quadraticCurveTo(24, -37, 42, -31); g.quadraticCurveTo(0, -38, -42, -31); }, IRON, [-42, -57, 42, -31], { edge: 1.5 }); [-46, -40].forEach(function (y, i) { p.line([-20 - i * 6, y, 20 + i * 6, y], '#7e7894', 1.1); }); p.line([0, -35, 0, -31], IRON, 1.2); bell(p, 0, -31, .62); p.poly([-4, -57, 0, -63, 4, -57], BRONZE, { edge: .7 });
    }
  };
  /** One hill after another across the island, as the edge each strip of card is cut to. */
  function hill(M, n) { var b = M.book, y = b.y + b.h * (.05 + n * .155), pts = [], i; for (i = 0; i <= 26; i++) { var x = b.x + b.w * i / 26; pts.push([x, y + Math.sin(i * .42 + n * 2.1) * 13 * M.u + Math.sin(i * .9 + n) * 5 * M.u]); } return pts; }
  Art.realm('undead', {
    kit: MARCH,
    seeds: { tall: { temple: [.302, .147], knight: [.526, .788], rival: [.774, .153], shop: [.501, .507], broker: [.524, .426], trader: [.43, .95], home: [.138, .277], gate: [.3, .88] }, wide: { temple: [.1, .191], knight: [.459, .641], rival: [.493, .12], shop: [.236, .931], broker: [.9, .946], trader: [.9, .448], home: [.9, .398], gate: [.7, .939] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, skin = ['#5e4c5c', '#d8cbb8', 'rgba(94,76,92,.45)', '#b0a698'];
      M.kept = [];
      function strips(from, to) { return function () { T.onto(g, M, function () { for (var n = from; n < to; n++) { var top = hill(M, n), pts = top.concat([[b.x + b.w + 30, b.y + b.h + 30], [b.x - 30, b.y + b.h + 30]]), c = [['#a79fb4', '#c6bfce'], ['#9aa089', '#b9bf9f'], ['#a49bb0', '#c2bacb'], ['#8f9a7c', '#b0b996'], ['#a097ac', '#bfb7c8'], ['#98a184', '#b8c09e']][n]; g.save(); g.shadowColor = 'rgba(38,24,54,.5)'; g.shadowBlur = 7 * u * dpr; g.shadowOffsetY = -2 * u * dpr; path(pts); g.fillStyle = c[0]; g.fill(); g.restore(); path(pts); g.strokeStyle = CARD; g.lineWidth = 2 * u; g.stroke(); var f = g.createLinearGradient(0, top[0][1], 0, top[0][1] + b.h * .17); f.addColorStop(0, c[1]); f.addColorStop(1, c[0]); g.fillStyle = f; g.fill(); } }); }; }
      function path(pts) { g.beginPath(); pts.forEach(function (q, i) { g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.closePath(); }
      return T.surf(g, M, dpr, land).concat([
        function () { T.sheet(g, land, 16, '#584d6a', '#a096ae', '#c9c0d2', u, dpr); }, strips(0, 3), strips(3, 6),
        function () {   // dry stone walls along the brows, and mist lying where the ground dips
          T.onto(g, M, function () { [1, 3, 5].forEach(function (n) { var t = hill(M, n); for (var i = 2; i < t.length - 1; i++) { if (hash(i * 3 + n) < .3) continue; for (var j = 0; j < 4; j++) { var x = t[i][0] + (t[i + 1] ? (t[i + 1][0] - t[i][0]) * j / 4 : 0), y = t[i][1] + 5 * u + (t[i + 1] ? (t[i + 1][1] - t[i][1]) * j / 4 : 0); g.beginPath(); g.ellipse(x, y - hash(i + j) * 1.6 * u, 3 * u, 2.3 * u, 0, 0, TAU); g.fillStyle = j % 2 ? '#8b80a0' : '#b9b0c4'; g.fill(); g.strokeStyle = 'rgba(43,25,58,.45)'; g.lineWidth = .7 * u; g.stroke(); } } });
            [0, 2, 4].forEach(function (n) { var t = hill(M, n), y = t[8][1] + b.h * .115; for (var i = 0; i < 4; i++) { var x = b.x + b.w * (.12 + i * .26 + hash(n + i) * .1), w = (26 + hash(i + n * 3) * 26) * u; g.beginPath(); g.ellipse(x, y + hash(i) * 8 * u, w, 4.4 * u, 0, 0, TAU); g.fillStyle = 'rgba(250,246,255,.4)'; g.fill(); } }); });
        },
        function () { T.pier(g, M, dpr); T.pave(g, M, dpr, skin); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, ['#5e4c5c', '#e2d8e4', 'rgba(94,76,92,.55)'], 'undead', dpr); },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 44, 30, function (p) { p.line([-18, 0, -18, -25, 18, -25, 18, 0], OAK, 2.2); [[-10, .5], [0, .66], [11, .42]].forEach(function (q) { bell(p, q[0], -24, q[1]); }); });
          lot('X', 42, 20, function (p) { [-13, 0, 13].forEach(function (x, i) { p.arch(x, 0, 9, 14 + (i % 2) * 4, i % 2 ? '#cfc6d8' : STONE, { edge: .9 }).line([x - 2.4, -8, x + 2.4, -8], '#7c7189', 1).line([x - 2.4, -5, x + 2.4, -5], '#7c7189', 1); }); candle(p, 6.6, 2, 5); });
          lot('B', 46, 22, function (p) { [[-11, 13], [10, 15]].forEach(function (q) { p.path(function (c) { c.moveTo(q[0] - q[1], 0); c.bezierCurveTo(q[0] - q[1] * .8, -q[1] * 1.3, q[0] + q[1] * .8, -q[1] * 1.3, q[0] + q[1], 0); c.closePath(); }, TURF, [q[0] - q[1], -q[1], q[0] + q[1], 0], { edge: 1.1 }).rect(q[0] - 5, -8, 10, 8, STONE, { edge: .6 }).rect(q[0] - 3, -6, 6, 6, '#4a3e54', { edge: .3 }); }); });
          lot('Q', 32, 32, function (p) { p.poly([-6, 0, -5, -20, 5, -20, 6, 0], STONE, { edge: 1 }).cone(0, -26, 15, 8, IRON); glow(p, '#ffb732', 8, function () { p.rect(-4, -27, 8, 7, '#ffd45e', { edge: .6 }); }); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 42, 26, function (p) { [[-11, -1], [10, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); p.rect(-6, -9, 12, 9, '#e2d6dc', { edge: .9 }).win(0, -2, 4, 5, true); p.path(function (c) { c.moveTo(-10, -6); c.quadraticCurveTo(-7, -14, -5, -19); c.quadraticCurveTo(1, -15, 6, -18); c.quadraticCurveTo(8, -12, 11, -6); c.quadraticCurveTo(0, -9, -10, -6); }, (n + i) % 2 ? THATCH : IRON, [-10, -19, 11, -6], { edge: 1 }); p.g.restore(); }); }); });
        },
        function () { T.grow(g, M, dpr, land, [['dead', ['#5d5169', '#857891'], 3, .92], ['fir', ['#64597a', '#8b80a0'], 4, .88], ['round', ['#8a7f6a', '#b5a98c'], 3, .84], ['grave', ['#b9b0c2', '#d9d2de'], 1, .74], ['rock', ['#7c7189', '#a59bb0'], 2, .72]], { seed: 77, cap: 54, tries: 900, room: 16 }); },
        function () { K.closeBook(g, M.L); }
      ]);
    },
    /** One bell on a post swings itself still; where there is sea to spare, two far hills come up behind like flats on a stage. */
    extras: function (M, list, add) {
      var s = M.sheet, u = M.u, k = M.U, top = Math.min.apply(0, M.land.map(function (p) { return p[1]; })), room = top - s.y, taken = T.boxes(M), best = null;
      if (room > 44 * u) [0, 1].forEach(function (n) { var h = Math.min(34 * u, room * .9) * (n ? .62 : 1), y = s.y + h; list.push({ key: 'far' + n, edge: true, x: s.x + s.w / 2, y: y, page: [s.x, s.y, s.x + s.w, y + 3 * u], size: [0, 0], fly: -h, wait: n * .35, order: n - 1, draw: function (g) { g.save(); K.bookClip(g, M.L); g.clip(); g.beginPath(); g.moveTo(s.x - 9, y); for (var i = 0; i <= 40; i++) g.lineTo(s.x + s.w * i / 40, y - h * (.45 + .34 * Math.sin(i * .36 + n * 2.4))); g.lineTo(s.x + s.w + 9, y); g.closePath(); g.shadowColor = 'rgba(30,18,44,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.fillStyle = n ? '#8d83a2' : '#b9b0c8'; g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = CARD; g.lineWidth = 2 * u; g.stroke(); g.restore(); } }); });
      for (var i = 0; i < 200; i++) { var q = T.on(M, .1 + .8 * hash(i * 3.7), .16 + .72 * hash(i * 2.3)); if (T.clear(M, q[0], q[1] + 5 * k, 40 * k, 50 * k, taken.concat(M.kept || [])) && K.inside(M.land, q[0] - 18 * k, q[1] + 5 * k) && K.inside(M.land, q[0] + 18 * k, q[1] + 5 * k) && !T.streets(M).main.some(function (r) { return r.some(function (z) { return Math.abs(z[0] - q[0]) < 20 * k && Math.abs(z[1] - q[1]) < 10 * k; }); })) { best = q; break; } }
      if (!best) return;
      add('post', 'post', best[0], best[1], [-26, -48, 26, 8], function (p) { p.oval(0, 0, 18, 4.6, '#8f9a7c', { edge: .7 }); [-14, 14].forEach(function (x) { p.rect(x - 2, -36, 4, 36, OAK, { edge: .8 }); }); p.poly([-21, -34, 0, -45, 21, -34], IRON, { edge: 1.2 }).rect(-15, -34, 30, 3.4, OAK, { edge: .5 }); }, { spot: null, wait: .3 });
      add('ringer', 'ringer', best[0], best[1] - 31 * k, [-16, -4, 16, 26], function (p) { bell(p, 0, 0, 1); }, { spot: null, swing: 1.1, wait: .75, order: best[1] + 1, lit: true });
    }
  });
})();
