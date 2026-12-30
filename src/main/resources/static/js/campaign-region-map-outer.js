/**
 * The four Outer realms' regional pages, drawn with the tools of campaign-region-map-art.js and -core.js.
 *
 *   Tideglass    sand cut by tide pools and piers; strips of wave slide past one another in front of the shore
 *   Ironhold     riveted plate joined by rails; a train of paper cog wheels turns at the edge of the page
 *   Stormspire   slate terraces wired with copper; clouds drop from the top edge on folded zigzag springs
 *   Venomfen     moss over dark bog, everything on stilts; a ribbed glass bell lifts off a garden
 *
 * These pages fill in as Bob gets on: extras() and ground() are also asked for a town whose temple is not printed yet, so
 * neither may lean on it. Units and pen are those of the kit: a building stands on (0, 0), 1 unit is 1 CSS px on a phone.
 */
(function () {
  'use strict';
  var Book = window.CampaignPaperMapArt, Art = window.CampaignRegionMapArt;
  if (!Book || !Art || !Art.tools.lot) return;
  var K = Book.kit, T = Art.tools, INK = Book.INK, CARD = Book.CARD, mix = K.mix, alpha = K.alpha, hash = K.hash, TAU = Math.PI * 2;

  function eggs(p, list) { list.forEach(function (e) { p.oval(e[0], e[1], 4.6, 5.8, e[2], { edge: .6 }); p.circ(e[0] - 1.2, e[1] - 1, 1, mix(e[2], INK, .3), { edge: 0, flat: 1 }); }); }
  function sign(p, x, y, c) { T.board(p, x, y, 8.4, '#fff3d6', function (a, b, r) { T.paw(p, a, b, r, c); }); }
  function glow(p, c, blur, draw) { p.g.save(); p.g.shadowColor = c; p.g.shadowBlur = p.lit ? blur * 1.7 : blur; draw(); p.g.restore(); }
  function hang(p, x, y, l, c) { p.line([x, y, x, y + l], INK, .9); glow(p, '#ffb732', 6, function () { p.rect(x - 2.2, y + l, 4.4, 5.6, c || '#ffd45e', { edge: .6 }); }); }

  // ---- Tideglass: plaster, scallop roofs and striped poles ------------------------------------------------------------------

  var PLASTER = '#fdf1d6', TEAL = '#2f8f9f', DEEP = '#25608f', CORAL = '#ef8a72', PEARL = '#f7dccb', TIMBER = '#a2703f';
  /** A roof of one scallop shell: ribs fanned from its hinge. */
  function scallop(p, x, y, w, h, c) {
    p.path(function (g) { var n = 7, i; g.moveTo(x - w * .16, y); for (i = 0; i <= n; i++) { var a = Math.PI + (i + .0) / n * Math.PI, b = Math.PI + (i + 1) / n * Math.PI; if (!i) g.lineTo(x - w / 2, y - h * .12); if (i < n) { var mx = x + Math.cos((a + b) / 2) * w * .57, my = y - h * .12 + Math.sin((a + b) / 2) * h; g.quadraticCurveTo(mx, my, x + Math.cos(b) * w / 2, y - h * .12 + Math.sin(b) * h * .88); } } g.lineTo(x + w * .16, y); g.closePath(); }, c, [x - w / 2, y - h, x + w / 2, y], { edge: 1.4 });
    for (var i = 1; i < 7; i++) { var t = Math.PI + i / 7 * Math.PI; p.line([x + Math.cos(t) * w * .08, y - 2, x + Math.cos(t) * w * .46, y - h * .12 + Math.sin(t) * h * .8], mix(c, '#ffffff', .45), 1.1); }
  }
  function piles(p, xs, y, c) { xs.forEach(function (x) { p.rect(x - 1.5, y, 3, 8, c || TIMBER, { edge: .4 }); }); }
  function pole(p, x, h, w, a, b) { for (var i = 0; i < 6; i++) p.rect(x - w / 2, -h * (i + 1) / 6, w, h / 6 + .4, i % 2 ? a : b, { edge: .7 }); }
  var TIDE = {
    temple: function (p, s, st) {   // Conch Vault: a nautilus wound tight round what it keeps
      p.steps(0, 0, 90, 11, 2, PLASTER); p.path(function (g) { g.moveTo(-42, -8); g.bezierCurveTo(-46, -34, -48, -92, 4, -96); g.bezierCurveTo(50, -96, 52, -40, 24, -22); g.quadraticCurveTo(30, -12, 38, -8); g.closePath(); }, PEARL, [-46, -96, 44, -8], { edge: 1.6 });
      [[2, -62, 33], [9, -58, 21], [11, -55, 11]].forEach(function (q, i) { p.g.beginPath(); p.g.arc(q[0], q[1], q[2], -2.7 + i * .5, 2.1 + i * .5); p.g.strokeStyle = ['#d98a78', '#e2a08c', '#c97a86'][i]; p.g.lineWidth = 2.4; p.g.lineCap = 'round'; p.g.stroke(); });
      for (var i = 0; i < 9; i++) { var a = -2.9 + i * .52, r = 40 - i * .8; p.g.beginPath(); p.g.moveTo(9 + Math.cos(a) * 14, -58 + Math.sin(a) * 14); p.g.quadraticCurveTo(6 + Math.cos(a + .25) * 27, -60 + Math.sin(a + .25) * 27, 3 + Math.cos(a + .2) * r, -61 + Math.sin(a + .2) * r * .92); p.g.strokeStyle = i % 2 ? 'rgba(217,120,104,.75)' : 'rgba(47,143,159,.55)'; p.g.lineWidth = 3.2; p.g.stroke(); }
      p.circ(12, -55, 5, st === 'shut' ? '#9fc4c8' : '#ffffff', { edge: 1 });
      p.path(function (g) { g.moveTo(-42, -8); g.bezierCurveTo(-43, -30, -30, -48, -14, -46); g.bezierCurveTo(4, -44, 8, -22, 6, -8); g.closePath(); }, '#fbeee2', [-42, -46, 6, -8], { edge: 1.2 }); T.doors(p, -17, -9, 21, 28, TEAL, st); T.pips(p, -17, -1.5, st);
      [[33, -8, 5], [42, -3, 4]].forEach(function (q) { scallop(p, q[0], q[1], q[2] * 3, q[2] * 2, CORAL); });
    },
    shop: function (p) {   // an old hull turned over on four posts, and a counter under it
      piles(p, [-24, -8, 8, 24], -3); p.rect(-28, -5, 56, 5, TIMBER, { edge: .8 }); p.rect(-22, -23, 44, 18, PLASTER); p.rect(-18, -19, 22, 11, p.lit ? '#ffe07a' : '#3b5a70', { edge: .8 }).rect(-20, -9, 26, 4, '#c98f58', { edge: .6 });
      [['#ef8a72', -15], ['#ffd45e', -9], ['#8fd0d0', -3], ['#ef8a72', 2]].forEach(function (f) { scallop(p, f[1], -9, 5.5, 5, f[0]); }); T.door(p, 14, -5, 10, 15, TEAL);
      p.path(function (g) { g.moveTo(-36, -22); g.quadraticCurveTo(-31, -46, -4, -47); g.quadraticCurveTo(24, -48, 38, -30); g.lineTo(31, -22); g.closePath(); }, DEEP, [-36, -47, 38, -22], { edge: 1.5 });
      [[-29, -31, 30, -33], [-21, -39, 21, -41]].forEach(function (l) { p.g.beginPath(); p.g.moveTo(l[0], l[1]); p.g.quadraticCurveTo(0, l[1] - 4, l[2], l[3]); p.g.strokeStyle = 'rgba(214,240,246,.55)'; p.g.lineWidth = 1.3; p.g.stroke(); }); p.poly([-36, -22, 31, -22, 33, -25.5, -35, -25.5], CORAL, { edge: .5 });
      p.line([5, -46, 5, -56], '#6b4a34', 1.4).poly([6, -56, 17, -50, 6, -48], '#fff8e8', { edge: .6 });
    },
    broker: function (p) {   // a clam as big as a cart, propped open on a tide pool
      p.oval(0, -3, 30, 8, '#5cc0c8').oval(-5, -4, 14, 3, '#b8ecea', { edge: 0, flat: 1 });
      p.path(function (g) { g.moveTo(-27, -22); g.quadraticCurveTo(-31, -46, -18, -46); g.quadraticCurveTo(-13, -56, -3, -52); g.quadraticCurveTo(6, -58, 14, -48); g.quadraticCurveTo(29, -46, 27, -22); g.quadraticCurveTo(0, -31, -27, -22); }, '#a98cc8', [-30, -56, 28, -22], { edge: 1.5 }); [[-17, -42], [-4, -48], [9, -47], [20, -39]].forEach(function (q) { p.line([q[0] * .4, -28, q[0], q[1]], '#d8c4ea', 1.6); });
      p.path(function (g) { g.moveTo(-28, -20); g.quadraticCurveTo(-24, -1, 0, 0); g.quadraticCurveTo(24, -1, 28, -20); g.quadraticCurveTo(21, -13, 14, -19); g.quadraticCurveTo(7, -12, 0, -18); g.quadraticCurveTo(-7, -12, -14, -19); g.quadraticCurveTo(-21, -13, -28, -20); }, '#c3a8dc', [-28, -20, 28, 0], { edge: 1.4 }); eggs(p, [[-11, -21, '#ffffff'], [11, -21, '#ffe0d0'], [0, -23, '#cdeef0']]);
      p.path(function (g) { g.moveTo(-28, -18); g.quadraticCurveTo(-24, -1, 0, 0); g.quadraticCurveTo(24, -1, 28, -18); g.quadraticCurveTo(14, -10, 0, -13); g.quadraticCurveTo(-14, -10, -28, -18); }, '#b496d2', [-28, -18, 28, 0], { edge: .8 }); sign(p, 25, -30, DEEP);
    },
    trader: function (p) {   // a flat ferry with one square sail
      p.path(function (g) { g.moveTo(-31, 2); g.quadraticCurveTo(-15, -3, 0, 2); g.quadraticCurveTo(16, 6, 33, 1); g.lineTo(31, 5); g.lineTo(-29, 6); g.closePath(); }, '#8fd8dc', null, { edge: .6 }); p.line([-3, -8, -3, -45], '#6b4a34', 2);
      p.path(function (g) { g.moveTo(-1, -44); g.lineTo(23, -40); g.quadraticCurveTo(29, -26, 22, -13); g.lineTo(-1, -14); g.closePath(); }, '#fff8e8', [-1, -44, 27, -13], { edge: 1.3 }); [-36, -26].forEach(function (y) { p.path(function (g) { g.moveTo(-1, y); g.lineTo(25, y + 2); g.lineTo(26, y + 7); g.lineTo(-1, y + 5); g.closePath(); }, CORAL, null, { edge: 0, flat: 1 }); });
      p.poly([-31, -10, 29, -10, 23, 1, -25, 1], '#b5703c', { edge: 1.3 }).line([-28, -5, 26, -5], '#7c4b2c', 1.1); T.crate(p, -20, -9, 5, ['#ffd45e', CORAL, '#8fd0d0']); T.crate(p, -10, -9, 4, ['#a98cc8', '#ffd45e']); hang(p, -29, -24, 3); p.line([-29, -10, -29, -24], '#6b4a34', 1.4);
    },
    home: function (p) {   // a round hut on stilts, a scallop for its roof
      piles(p, [-14, 0, 14], -9); p.line([-14, -2, 0, -8, 14, -2], TIMBER, 1.2).rect(-20, -12, 40, 4, TIMBER, { edge: .7 }).rect(-14, -26, 28, 14, PLASTER, { edge: 1.1 }); T.door(p, -5, -12, 8, 12, CORAL); p.win(7, -15, 7, 7); scallop(p, 0, -23, 44, 23, TEAL); p.line([17, -9, 23, 1], TIMBER, 1.3).line([21, -10, 27, 0], TIMBER, 1.3).line([19, -6, 23, -7], TIMBER, 1).line([21, -3, 25, -4], TIMBER, 1);
    },
    gate: function (p) {   // two striped lights and a string of floats
      [-27, 27].forEach(function (x, i) { p.poly([x - 11, 2, x - 8, -5, x + 8, -5, x + 11, 2], '#cdb995', { edge: .8 }); pole(p, x, 38, 12, '#fff8e8', i ? CORAL : DEEP); p.rect(x - 8, -41, 16, 4, TIMBER, { edge: .6 }); glow(p, '#ffb732', 8, function () { p.rect(x - 4.5, -50, 9, 9, '#ffd45e', { edge: .7 }); }); p.cone(x, -49, 15, 10, TEAL); });
      p.g.beginPath(); p.g.moveTo(-20, -36); p.g.quadraticCurveTo(0, -20, 20, -36); p.g.strokeStyle = '#6b4a34'; p.g.lineWidth = 1.5; p.g.stroke(); [[-13, -31], [-6.5, -28.6], [0, -27.8], [6.5, -28.6], [13, -31]].forEach(function (q, i) { p.circ(q[0], q[1], 3, ['#ffd45e', CORAL, '#8fd0d0'][i % 3], { edge: .5 }); });
    }
  };
  /** The tide pools, shares of the page kept off the spots. */
  function pools(M) {
    if (M.pools) return M.pools;
    var k = M.U, taken = T.boxes(M), out = [];
    for (var i = 0; i < 70 && out.length < 6; i++) { var q = T.on(M, .1 + .8 * hash(i * 3.7 + 2), .14 + .72 * hash(i * 5.9 + 1)), rx = (17 + hash(i) * 15) * k, ry = rx * .52; if (!T.clear(M, q[0], q[1] + ry, rx * 2 + 4, ry * 2 + 4, taken) || [0, 1, 2, 3].some(function (n) { return !K.inside(M.land, q[0] + Math.cos(n * 1.57) * rx * 1.4, q[1] + Math.sin(n * 1.57) * ry * 1.6); })) continue; taken.push({ x: q[0] - rx * 1.5, y: q[1] - ry * 1.8, w: rx * 3, h: ry * 3.6 }); out.push([q[0], q[1], rx, ry]); }
    return (M.pools = out);
  }
  Art.realm('water', {
    kit: TIDE,
    seeds: { tall: { temple: [.1, .12], knight: [.678, .729], rival: [.644, .329], shop: [.389, .923], broker: [.304, .656], trader: [.671, .367], home: [.1, .574], gate: [.5, .88] }, wide: { temple: [.1, .167], knight: [.634, .458], rival: [.651, .133], shop: [.131, .77], broker: [.531, .886], trader: [.48, .305], home: [.143, .443], gate: [.495, .924] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, P = pools(M), skin = [TIMBER, '#ecc68a', 'rgba(120,78,40,.5)', '#f0dfae'];
      M.kept = P.map(function (q) { return { x: q[0] - q[2] * 1.1, y: q[1] - q[3] * 1.1, w: q[2] * 2.2, h: q[3] * 2.2 }; });
      return T.surf(g, M, dpr, land).concat([
        function () {   // sandbars off the shore, then the beach in three wet lines
          g.save(); K.bookClip(g, M.L); g.clip(); for (var i = 0; i < 9; i++) { var q = land[Math.floor((.06 + i / 9.4) * land.length) % land.length], x = q[0] + (q[0] - M.c.x) * .07, y = q[1] + (q[1] - M.c.y) * .06 + 9 * u; K.trace(g, T.blob(x, y, (13 + hash(i) * 12) * u, (4 + hash(i + 2) * 3) * u, i, 20)); g.fillStyle = 'rgba(250,236,190,.75)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.4 * u; g.stroke(); } g.restore();
          T.sheet(g, land, 11, '#b3986a', '#f0dba6', '#fdf3d2', u, dpr);
          T.onto(g, M, function () { [[.95, 'rgba(190,150,90,.2)', 9], [.84, 'rgba(255,255,255,.55)', 2.4], [.77, 'rgba(206,168,104,.3)', 3]].forEach(function (q) { K.trace(g, land, 0, 0, q[0], M.c); g.strokeStyle = q[1]; g.lineWidth = q[2] * u; g.stroke(); }); });
        },
        function () {   // dunes, then pools let into them with a painted bed
          T.onto(g, M, function () { for (var i = 0; i < 26; i++) { var x = b.x + hash(i * 3.3) * b.w, y = b.y + hash(i * 7.7) * b.h, w = (26 + hash(i) * 34) * u; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * .2, y - 9 * u, x + w, y + 2 * u); g.strokeStyle = i % 2 ? 'rgba(196,154,92,.38)' : 'rgba(255,255,255,.6)'; g.lineWidth = 1.6 * u; g.stroke(); } });
          P.forEach(function (q, i) { K.trace(g, T.blob(q[0], q[1] - 1.6 * k, q[2] * 1.13, q[3] * 1.16, i * 5)); g.fillStyle = '#c9a56a'; g.fill(); K.trace(g, T.blob(q[0], q[1], q[2], q[3], i * 5)); g.fillStyle = '#2f9fb0'; g.fill(); g.strokeStyle = CARD; g.lineWidth = 1.8 * u; g.stroke(); K.trace(g, T.blob(q[0] + 1 * k, q[1] + 2 * k, q[2] * .74, q[3] * .68, i * 5 + 1)); g.fillStyle = '#7fd6d6'; g.fill(); g.beginPath(); g.moveTo(q[0] - q[2] * .5, q[1] + q[3] * .1); g.quadraticCurveTo(q[0], q[1] - q[3] * .4, q[0] + q[2] * .45, q[1]); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.3 * k; g.stroke(); [[-.3, .3, CORAL], [.35, -.1, '#ffd45e'], [.1, .5, '#a98cc8']].forEach(function (s) { g.beginPath(); g.arc(q[0] + s[0] * q[2], q[1] + s[1] * q[3], 1.9 * k, 0, TAU); g.fillStyle = s[2]; g.fill(); }); });
        },
        function () {   // boardwalk, not road: planks across every street
          T.pier(g, M, dpr); T.pave(g, M, dpr, skin); T.streets(M).main.forEach(function (r) { g.lineCap = 'butt'; T.stroke(g, r, 'rgba(140,92,48,.5)', 7.6 * k, [.9 * k, 3.4 * k]); });
          T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, [DEEP, '#fdf1d6', 'rgba(47,143,159,.55)'], 'water', dpr);
        },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 42, 30, function (p) { p.oval(0, -3, 20, 6, '#7fd6d6'); [-11, 3].forEach(function (x, i) { p.line([x, 0, x, -26 + i * 4], '#6b4a34', 1.4).path(function (c) { c.moveTo(x + 1, -25 + i * 4); c.quadraticCurveTo(x + 16, -15, x + 12, -5); c.lineTo(x + 1, -6); c.closePath(); }, i ? '#ffd45e' : '#fff8e8', [x, -25, x + 14, -5], { edge: .8 }).poly([x - 7, -4, x + 13, -4, x + 9, 2, x - 4, 2], i ? TEAL : '#b5703c', { edge: .8 }); }); });
          lot('X', 38, 30, function (p) { p.poly([-18, 0, -16, -12, -7, -24, 4, -26, 14, -14, 18, 0], '#c9a578').arch(-1, 0, 17, 17, '#235a70').arch(-1, 0, 11, 12, '#49b4bf', { edge: 0, flat: 1 }); p.g.save(); p.g.translate(14, 2); p.g.scale(.6, .6); K.SCENERY.coral(p, [CORAL]); p.g.restore(); });
          lot('B', 44, 22, function (p) { p.rect(-20, -6, 40, 4, TIMBER, { edge: .6 }); piles(p, [-17, -6, 6, 17], -3); T.crate(p, -11, -6, 5, ['#8fd0d0', '#ffd45e']); T.crate(p, 2, -6, 4.4, [CORAL, '#fff8e8']); p.line([14, -6, 14, -20, 20, -14], '#6b4a34', 1.4); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 40, 26, function (p) { [[-10, -2], [10, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); p.rect(-7, -10, 14, 10, PLASTER, { edge: .9 }).win(3, -3, 3, 4); scallop(p, 0, -9, 21, 11, (n + i) % 2 ? CORAL : TEAL); p.g.restore(); }); }); });
        },
        function () { T.grow(g, M, dpr, land, [['coral', ['#ef8a72'], 3, .74], ['coral', ['#f2b25a'], 2, .62], ['reed', ['#5f9a62', '#9cc47a'], 3, .72], ['round', ['#5fa884', '#a2d6ae'], 3, .74], ['rock', ['#b79a74', '#dcc8a0'], 2, .66]], { seed: 71, cap: 64, tries: 900, room: 15 }); },
        function () { K.closeBook(g, M.L); }
      ]);
    },
    busy: function (M) { var s = M.sheet; return [{ x: s.x, y: s.y + s.h - 52 * M.u, w: s.w, h: 60 * M.u }]; },
    /** Three strips of cut wave, each drawn past the last. They keep to the open water below the shore. Longer than the page by more than they slide, so no end of one is ever on it. */
    extras: function (M, list) {
      var s = M.sheet, u = M.u, over = 72, low = Math.max.apply(0, M.land.map(function (p) { return p[1]; })) + 12 * u, gap = s.y + s.h - low, n;
      for (n = 0; n < 3; n++) (function (n) {
        var h = Math.min(17 * u, Math.max(9 * u, gap * .3)), y = s.y + s.h - (2 - n) * h * .8 - h * .55;
        list.push({ key: 'wave' + n, edge: true, x: s.x + s.w / 2, y: y, page: [s.x - over, y - h - 4 * u, s.x + s.w + over, s.y + s.h], bare: true, size: [0, 0], slide: n % 2 ? 1 : -1, wait: n * .3, order: 1e5 + n, draw: function (g) {
          var w = [34, 42, 52][n] * u, x, c = ['#4fa9bd', '#2f8ea8', '#24718f'][n]; g.save(); g.beginPath(); g.moveTo(s.x - over - w * 2, s.y + s.h + 9);
          for (x = s.x - w * (.3 + n * .27) - Math.ceil(over / w) * w; x < s.x + s.w + over + w; x += w) { g.lineTo(x, y); g.bezierCurveTo(x + w * .3, y - h * .1, x + w * .42, y - h * .95, x + w * .72, y - h * .82); g.bezierCurveTo(x + w * .92, y - h * .7, x + w * .8, y - h * .3, x + w * .66, y - h * .46); g.bezierCurveTo(x + w * .68, y - h * .12, x + w * .84, y, x + w, y); }
          g.lineTo(x, s.y + s.h + 9); g.closePath(); g.shadowColor = 'rgba(12,30,60,.5)'; g.shadowBlur = 6; g.shadowOffsetY = -2; g.fillStyle = c; g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = '#eefaf6'; g.lineWidth = 1.7 * u; g.stroke(); g.restore();
        } });
      })(n);
    }
  });

  // ---- Ironhold: plate, rivets, brick chimneys and cog wheels -----------------------------------------------------------------

  var PLATE = '#8d9ca3', IRON = '#59666e', RUST = '#c0683c', PATINA = '#5c9486', HOT = '#ff9a3c';
  function rivets(p, x, y, w, n) { for (var i = 0; i < n; i++) p.circ(x + w * i / (n - 1), y, 1.05, '#dfe6e6', { edge: 0, flat: 1 }); }
  function cog(p, x, y, r, n, c, spokes) {
    p.path(function (g) { for (var i = 0; i < n * 4; i++) { var a = (i - .5) / (n * 4) * TAU, q = i % 4 === 1 || i % 4 === 2 ? r : r * .82; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }, c, [x - r, y - r, x + r, y + r], { edge: 1.4 });
    p.circ(x, y, r * .62, mix(c, INK, .32), { edge: .7 }); for (var i = 0; i < spokes; i++) { var a = i / spokes * TAU; p.line([x, y, x + Math.cos(a) * r * .64, y + Math.sin(a) * r * .64], c, r * .16); } p.circ(x, y, r * .24, mix(c, '#ffffff', .4), { edge: .8 }).circ(x, y, r * .1, INK, { edge: 0, flat: 1 });
  }
  function stack(p, x, y, w, h, c) { p.poly([x - w / 2, y, x - w * .36, y - h, x + w * .36, y - h, x + w / 2, y], c || '#a8583c').rect(x - w * .48, y - h - 3, w * .96, 4, IRON, { edge: .6 }); }
  var FORGE = {
    temple: function (p, s, st) {   // Iron Foundry Depths: a blast furnace you go down into, its hoist climbing one side and its wheel sunk in the other
      p.line([-45, -8, -13, -84], INK, 7).line([-45, -8, -13, -84], '#a8583c', 4.6); for (var i = 1; i < 9; i++) p.line([-47 + i * 3.6, -8 - i * 8.4, -41 + i * 3.6, -8 - i * 8.4], '#e0b050', 1.4); p.rect(-41, -45, 13, 10, '#e0b050', { edge: 1 }); cog(p, 29, -27, 25, 12, '#8d9ca3', 6);
      p.poly([-24, -11, -27, -38, -15, -60, -11, -84, 11, -84, 15, -60, 27, -38, 24, -11], '#6d7b83', { edge: 1.6 }).poly([5, -83, 11, -84, 15, -60, 27, -38, 24, -11, 15, -11, 17, -38, 8, -60], '#4c5960', { edge: 0, flat: 1 }); [[-28, -38, 56], [-16, -61, 32]].forEach(function (q) { p.rect(q[0], q[1] - 3, q[2], 5.6, PATINA, { edge: .7 }); rivets(p, q[0] + 4, q[1], q[2] - 8, q[2] / 8 | 0); });
      p.rect(-15, -88, 30, 5, IRON, { edge: .8 }); glow(p, HOT, 9, function () { p.poly([-9, -88, 9, -88, 5, -97, 0, -93, -4, -99], st === 'shut' ? '#8a5a4a' : HOT, { edge: .8 }).arch(0, -65, 10, 11, st === 'shut' ? '#7c4a3a' : HOT, { edge: .8 }); });
      p.poly([-47, 0, -44, -12, 44, -12, 47, 0], IRON, { edge: 1.2 }); rivets(p, -40, -6, 80, 11); T.doors(p, 0, -9, 22, 27, '#8a4a34', st); p.steps(0, 2, 40, 10, 3, '#b8c2c4'); T.pips(p, 0, -48, st);
    },
    shop: function (p) {   // a saw-tooth roof: north light for the counter
      p.rect(-29, -23, 58, 23, '#d8cbb0', { edge: 1.2 }).bricks(-29, 0, 58, 22); p.poly([-31, -22, -31, -41, -12, -22, -12, -41, 7, -22, 7, -41, 31, -22], IRON, { edge: 1.4 }); [-31, -12, 7].forEach(function (x) { p.poly([x + 2, -24, x + 2, -36, x + 7, -31, x + 7, -24], p.lit ? '#ffe07a' : '#a9c4cc', { edge: .4 }); });
      p.rect(-25, -17, 28, 11, p.lit ? '#ffe07a' : '#43505a', { edge: .7 }).rect(-27, -7, 32, 7, RUST, { edge: .7 }); rivets(p, -24, -3.4, 26, 6); [-20, -12, -4].forEach(function (x, i) { p.poly([x - 2, -7, x - 2, -12, x + 2, -14, x + 4, -7], ['#ffd45e', '#c9d4d6', HOT][i], { edge: .4 }); }); T.door(p, 17, 0, 12, 18, PATINA); cog(p, 17, -29, 7, 8, '#e0b050', 0);
    },
    broker: function (p) {   // a boiler laid on its side, warm portholes for the eggs
      [-17, 17].forEach(function (x) { p.poly([x - 7, 1, x - 4, -9, x + 4, -9, x + 7, 1], IRON, { edge: .9 }); }); p.rect(9, -51, 7, 16, IRON, { edge: .8 }).rect(7, -53, 11, 4, RUST, { edge: .6 }); T.smoke(p, 12, -58);
      p.path(function (g) { g.moveTo(-20, -38); g.lineTo(20, -38); g.bezierCurveTo(33, -36, 33, -8, 20, -6); g.lineTo(-20, -6); g.bezierCurveTo(-33, -8, -33, -36, -20, -38); }, PATINA, [-30, -38, 30, -6], { edge: 1.5 }); [-21, 18].forEach(function (x) { p.rect(x, -38.5, 3.4, 33, mix(PATINA, INK, .35), { edge: .4 }); }); p.line([-22, -34, 22, -34], '#a9d2c4', 1.6);
      [-10, 0, 10].forEach(function (x, i) { glow(p, '#ffb732', 4, function () { p.circ(x, -20, 5.6, p.lit ? '#ffe07a' : '#4a5a5c', { edge: 1 }); }); p.oval(x, -19.4, 2.9, 3.8, ['#fff7e2', '#ffd0b0', '#d8f0c8'][i], { edge: .3 }); }); sign(p, -28, -28, RUST);
    },
    trader: function (p) {   // a small steam crane on rails, its hook full
      p.line([-33, 3, 33, 3], IRON, 2.2); [-28, -14, 0, 14, 28].forEach(function (x) { p.rect(x - 2, 2, 4, 3, '#8a5a36', { edge: .3 }); }); p.poly([-28, -13, 14, -13, 14, -4, -28, -4], IRON, { edge: 1 }); [-20, -7, 7].forEach(function (x) { p.circ(x, -2, 5, '#3f4a50', { edge: .8 }).circ(x, -2, 1.8, '#e0b050', { edge: 0, flat: 1 }); });
      p.rect(-27, -32, 17, 19, RUST, { edge: 1.1 }).rect(-30, -35, 23, 4, '#43505a', { edge: .6 }).win(-18.5, -20, 8, 7, true); p.poly([-6, -13, 18, -44, 22, -43, 2, -13], '#e0b050', { edge: 1 }).line([1, -20, 6, -20, 6, -27, 12, -27, 12, -35], '#8a6420', .9).line([20, -43, 20, -27], INK, 1.1); T.crate(p, 20, -20, 6, ['#c9d4d6', HOT, '#ffd45e']); T.crate(p, 27, 1, 4.6, ['#8fd0d0', '#c9d4d6']);
    },
    home: function (p) {   // half a pipe with a front door
      p.rect(11, -42, 5, 14, IRON, { edge: .7 }).poly([9, -42, 13.5, -47, 18, -42], RUST, { edge: .5 }); T.smoke(p, 13, -51); p.path(function (g) { g.moveTo(-26, 0); g.lineTo(-26, -10); g.bezierCurveTo(-25, -42, 25, -42, 26, -10); g.lineTo(26, 0); g.closePath(); }, '#a9b5b8', [-26, -34, 26, 0], { edge: 1.5 });
      [-18, -9, 0, 9, 18].forEach(function (x) { p.line([x, -33 + x * x * .032, x, -24 + x * x * .03], '#6d7b83', 1.4); }); p.path(function (g) { g.moveTo(-20, 0); g.lineTo(-20, -9); g.bezierCurveTo(-19, -30, 19, -30, 20, -9); g.lineTo(20, 0); g.closePath(); }, '#d8cbb0', [-20, -25, 20, 0], { edge: .8 }); T.door(p, -6, 0, 10, 15, RUST); p.win(9, -4, 8, 8, true).line([9, -12, 9, -4], '#d8cbb0', .8);
    },
    gate: function (p) {   // two riveted pylons and a girder, a half wheel let down as portcullis
      [-1, 1].forEach(function (d) { p.poly([d * 38, 2, d * 33, -46, d * 23, -46, d * 18, 2], IRON, { edge: 1.4 }); [[0, 34, 22], [-22, 31, 25]].forEach(function (q) { p.line([d * (q[1] + 1), q[0], d * q[2], q[0] - 20], PLATE, 1.8).line([d * (q[2] - 3), q[0], d * q[1], q[0] - 20], PLATE, 1.8); }); glow(p, HOT, 7, function () { p.rect(d * 28 - 4, -53, 8, 7, HOT, { edge: .7 }); }); });
      p.rect(-34, -46, 68, 10, RUST, { edge: 1.2 }); rivets(p, -29, -41, 58, 9); p.path(function (g) { g.arc(0, -36, 13, 0, Math.PI); g.closePath(); }, PLATE, [-13, -36, 13, -23], { edge: 1 }); [-10, -5, 0, 5, 10].forEach(function (x) { p.line([x, -30, x, -36 + Math.sqrt(196 - x * x) + 2], '#3f4a50', 1.8); }); p.circ(0, -36, 4, '#e0b050', { edge: .6 });
    }
  };
  Art.realm('metal', {
    kit: FORGE,
    seeds: { tall: { temple: [.538, .503], knight: [.409, .422], rival: [.554, .68], shop: [.601, .246], broker: [.626, .939], trader: [.876, .263], home: [.9, .531], gate: [.383, .95] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, skin = ['#39464d', '#aeb9b6', 'rgba(60,72,80,0)', '#b3aa98'];
      M.kept = [];
      function plates(cx, cy, w, h, lift, lo, hi, seed) { return function () { T.onto(g, M, function () { var x = b.x + b.w * cx, y = b.y + b.h * cy, W = b.w * w / 2, H = b.h * h / 2, c = 15 * u, pts = [[x - W + c, y - H], [x + W * .3, y - H], [x + W * .42, y - H + c], [x + W, y - H + c], [x + W, y + H - c], [x + W - c, y + H], [x - W * .3, y + H], [x - W * .42, y + H - c * .8], [x - W, y + H - c * .8], [x - W, y - H + c]]; T.sheet(g, pts, lift, '#48545a', lo, hi, u, dpr); }); }; }
      return T.surf(g, M, dpr, land).concat([
        function () {   // the cut bank is stacked iron: bands, bolts and rust runs
          T.sheet(g, land, 17, '#48545a', '#8b978c', '#b7c0ae', u, dpr); g.save(); land.forEach(function (p, i) { if (p[1] < M.c.y + 10 * u) return; for (var n = 0; n < 2; n++) { g.beginPath(); g.arc(p[0] + n * 5 * u, p[1] + (6 + n * 5) * u, 1.2 * u, 0, TAU); g.fillStyle = 'rgba(220,228,226,.7)'; g.fill(); } if (i % 3 === 0) { g.fillStyle = 'rgba(192,104,60,.65)'; g.fillRect(p[0], p[1] + 5 * u, 2.4 * u, (6 + hash(i) * 6) * u); } }); g.restore();
        },
        plates(.32, .30, .62, .46, 5, '#a3ada2', '#c6cdbd', 1), plates(.70, .60, .56, .52, 5, '#98a39f', '#bdc7c0', 2),
        function () {   // seams and rivets, then a gutter of slag that still glows
          T.onto(g, M, function () { var s = 46 * u, x, y; for (x = b.x; x < b.x + b.w; x += s) for (y = b.y; y < b.y + b.h; y += s * .72) { var o = (Math.round((y - b.y) / (s * .72)) % 2) * s / 2; g.strokeStyle = 'rgba(56,68,74,.22)'; g.lineWidth = 1.1 * u; g.strokeRect(x + o, y, s, s * .72); [[4, 4], [s / u - 4, 4]].forEach(function (q) { g.beginPath(); g.arc(x + o + q[0] * u, y + q[1] * u, 1.3 * u, 0, TAU); g.fillStyle = 'rgba(240,244,238,.6)'; g.fill(); }); if (hash(x + y * 3) > .8) { g.fillStyle = 'rgba(192,104,60,.16)'; g.fillRect(x + o, y, s, s * .72); } }
            var way = slag(M); T.stroke(g, way, '#3b3230', 11 * k); T.stroke(g, way, CARD, 9.4 * k); T.stroke(g, way, '#c4482a', 7.6 * k); T.stroke(g, way, HOT, 4 * k); T.stroke(g, way, '#ffe07a', 1.3 * k); });
          slag(M).forEach(function (q, i) { if (i % 3 === 0) M.kept.push({ x: q[0] - 9 * k, y: q[1] - 9 * k, w: 18 * k, h: 18 * k }); });
        },
        function () {   // rails: sleepers across, two bright lines along
          T.pier(g, M, dpr); T.pave(g, M, dpr, skin); g.save(); g.lineJoin = 'round'; T.streets(M).main.forEach(function (r) { T.stroke(g, r, '#8a5a3c', 8.4 * k, [1.9 * k, 3.6 * k]); }); T.streets(M).main.forEach(function (r) { [-2.4, 2.4].forEach(function (o) { var q = r.map(function (p, n) { var a = r[Math.max(0, n - 1)], c = r[Math.min(r.length - 1, n + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [p[0] - (c[1] - a[1]) / l * o * k, p[1] + (c[0] - a[0]) / l * o * k]; }); T.stroke(g, q, '#39464d', 1.9 * k); T.stroke(g, q, '#eef2f0', .8 * k); }); }); g.setLineDash([]); g.restore();
          T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, ['#39464d', '#c9d0cc', 'rgba(57,70,77,.7)'], 'metal', dpr);
        },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 42, 32, function (p) { cog(p, -7, -14, 13, 10, '#e0b050', 4); cog(p, 11, -9, 9, 8, PLATE, 0); p.rect(-20, -2, 40, 4, IRON, { edge: .6 }); });
          lot('X', 38, 30, function (p) { p.rect(-16, -14, 32, 14, IRON).arch(0, 0, 14, 11, HOT); stack(p, -9, -13, 8, 16); stack(p, 9, -13, 8, 12); });
          lot('B', 44, 26, function (p) { p.poly([-20, 0, -11, -18, -3, -11, 6, -24, 20, 0], '#6d6a62').poly([6, -24, 20, 0, 8, 0], '#4c4a46', { edge: 0, flat: 1 }); [[-9, -8], [3, -13], [10, -5]].forEach(function (q) { p.poly([q[0] - 3, q[1], q[0], q[1] - 4, q[0] + 3, q[1], q[0], q[1] + 2.4], '#9fd0c4', { edge: .4 }); }); });
          lot('Q', 36, 20, function (p) { [[-10, 0], [3, 0], [-3.4, -7]].forEach(function (q) { p.g.save(); p.g.translate(q[0], q[1]); p.path(function (c) { c.ellipse(0, -4, 6, 4, 0, 0, TAU); }, PLATE, [-6, -8, 6, 0], { edge: .7 }).oval(4, -4, 1.8, 3, '#43505a', { edge: .3 }); p.g.restore(); }); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 40, 24, function (p) { [[-10, -2], [10, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); p.path(function (c) { c.moveTo(-8, 0); c.lineTo(-8, -5); c.quadraticCurveTo(0, -18, 8, -5); c.lineTo(8, 0); c.closePath(); }, (n + i) % 2 ? RUST : PLATE, [-8, -13, 8, 0], { edge: 1 }).win(0, -2, 4, 4.5); p.g.restore(); }); }); });
        },
        function () { T.grow(g, M, dpr, land, [['pipe', ['#7d8a92', '#b3bcc2'], 4, .76], ['rock', ['#5c686d', '#98a5a6'], 3, .76], ['fir', ['#4f6a5c', '#7f9a82'], 3, .84], ['peak', ['#6a7678', '#9aa7a4'], 1, .7]], { seed: 43, cap: 56, tries: 900, room: 17 }); },
        function () { K.closeBook(g, M.L); }
      ]);
    },
    busy: function (M) { return cogs(M).map(function (q) { return { x: q.x - q.r * 1.1, y: q.y - q.r * 1.1, w: q.r * 2.2, h: q.r * 2.2 }; }); },
    /** Cog wheels in the sea corners, each turning the other way from its neighbour as the page opens. */
    extras: function (M, list) {
      var s = M.sheet, u = M.u;
      cogs(M).forEach(function (q) {
        var x = q.x, y = q.y, r = q.r, n = q.n, small = n % 2;
        list.push({ key: 'cog' + n, edge: true, x: x, y: y, page: [x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 1.2], size: [0, 0], turn: (n % 2 ? -1 : 1) * 2.4, wait: small ? .3 : 0, order: 1e5 + n, draw: function (g) { cog(K.pen(g, 2, { edge: 1.4 * u }), x, y, r, q.teeth, ['#8d9ca3', '#e0b050', '#c0683c', '#5c9486'][n], small ? 4 : 6); }   /* whole: it turns, and a quarter cut for the corner would turn with it */ });
      });
    }
  });
  function cogs(M) {
    var out = [], s = M.sheet, u = M.u, all = [[0, 0, 40, 14], [0, 0, 25, 9], [1, 1, 38, 14], [1, 1, 24, 9]], z = Math.min(1.5, M.w / 390);
    all.forEach(function (q, n) {
        var r = q[2] * u * z, x, y, side = q[0] ? -1 : 1, up = q[1] ? -1 : 1, small = n % 2;
        x = (q[0] ? s.x + s.w : s.x) + side * (small ? r * 2.9 : r * .35); y = (q[1] ? s.y + s.h : s.y) + up * (small ? r * .35 : r * .5);
        for (var a = 0; a < 16; a++) if (K.inside(M.land, x + Math.cos(a / 16 * TAU) * (r + 8 * u), y + Math.sin(a / 16 * TAU) * (r + 8 * u) - 4 * u)) return;   // never over the coast
        out.push({ x: x, y: y, r: r, n: n, teeth: q[3] });
      });
      return out;
  }
  /** Slag runs from the works to the sea, clear of every street that matters. */
  function slag(M) {
    if (M.slag) return M.slag;
    var a = M.at.temple || M.at.landmark, k = M.U, d = a.x < M.c.x ? -1 : 1, from = T.onLand(M, [a.x + d * 60 * k, a.y - 26 * k], 24 * k), to = T.onLand(M, [M.c.x + d * M.book.w * .8, a.y + 150 * k], -7 * M.u);
    return (M.slag = K.spline([from, [from[0] + d * 4 * k, from[1] + 24 * k], [(from[0] * .7 + to[0] * .3), (from[1] + to[1]) / 2], [(from[0] + to[0]) / 2, to[1] - 14 * k], to]));
  }

  // ---- Stormspire: slate, copper and glass ----------------------------------------------------------------------------------------

  var SLATE = '#55629f', NIGHT = '#333c74', COPPER = '#d8874c', SPARK = '#ffe04a', PALE = '#dfe4f7';
  function insulator(p, x, y, n, w) { for (var i = 0; i < n; i++) p.oval(x, y - i * 3.6, w * (1 - i * .08), 2.1, i % 2 ? '#fff6d0' : SPARK, { edge: .5 }); }
  function bolt(p, x, y, s, c) { p.poly([x + 2 * s, y - 10 * s, x - 5 * s, y + 1 * s, x - .6 * s, y + 1 * s, x - 2.4 * s, y + 10 * s, x + 5.4 * s, y - 2.4 * s, x + .8 * s, y - 2.4 * s, x + 4.6 * s, y - 10 * s], c || SPARK, { edge: .7 }); }
  function ball(p, x, y, r) { glow(p, SPARK, 7, function () { p.circ(x, y, r, '#fff2a0', { edge: .8 }); }); p.circ(x - r * .3, y - r * .3, r * .3, '#ffffff', { edge: 0, flat: 1 }); }
  var STORM = {
    temple: function (p, s, st) {   // Thunder Relay Tower: three copper eaves and a mast with its arms out
      p.line([0, -72, 0, -98], NIGHT, 3).line([-22, -84, 22, -84], NIGHT, 2.4).line([-13, -92, 13, -92], NIGHT, 2); [-22, 22].forEach(function (x) { insulator(p, x, -86, 3, 4.4); }); [-13, 13].forEach(function (x) { insulator(p, x, -94, 2, 3.4); }); ball(p, 0, -101, 4.8);
      p.steps(0, 0, 90, 11, 2, PALE); [[64, -10, 25, SLATE], [46, -36, 19, '#6a78b8'], [28, -57, 14, '#8290cc']].forEach(function (t, i) { p.rect(-t[0] / 2, t[1] - t[2], t[0], t[2] + 1, t[3], { edge: 1.1 }); var w = t[0] / 2 + 10 - i, y = t[1] - t[2]; p.path(function (g) { g.moveTo(-w - 4, y - 1); g.quadraticCurveTo(-w * .7, y - 2, -w * .55, y - 9); g.lineTo(w * .55, y - 9); g.quadraticCurveTo(w * .7, y - 2, w + 4, y - 1); g.lineTo(w, y + 3.4); g.lineTo(-w, y + 3.4); g.closePath(); }, COPPER, [-w, y - 9, w, y + 3], { edge: 1.2 }); [-1, 1].forEach(function (d) { p.circ(d * (w + 2), y + 5, 2, SPARK, { edge: .5 }); }); });
      [-24, 24].forEach(function (x) { p.win(x, -16, 6, 11); }); [-14, 14].forEach(function (x) { p.win(x, -41, 5, 8); }); bolt(p, 0, -47, .82, st === 'shut' ? '#aeb4d8' : SPARK); T.doors(p, 0, -9, 20, 24, NIGHT, st); T.pips(p, 0, -63, st);
    },
    shop: function (p) {   // a shop under its own dish
      p.poly([-22, 0, -19, -25, 19, -25, 22, 0], PALE, { edge: 1.2 }).rect(-20, -27, 40, 4, SLATE, { edge: .6 }); p.line([-2, -26, 4, -36], NIGHT, 3); p.g.save(); p.g.translate(5, -40); p.g.rotate(-.42); p.path(function (g) { g.moveTo(-26, -7); g.quadraticCurveTo(0, 21, 26, -7); g.quadraticCurveTo(0, 2, -26, -7); }, COPPER, [-26, -7, 26, 9], { edge: 1.4 }).oval(0, -6.6, 26, 4.2, mix(COPPER, '#ffffff', .5), { edge: .8 }).line([0, -4, 0, -17], NIGHT, 1.6); ball(p, 0, -19, 3.2); p.g.restore();
      p.rect(-18, -18, 21, 11, p.lit ? '#ffe07a' : '#3a4270', { edge: .8 }).rect(-21, -8, 27, 8, NIGHT, { edge: .7 }); [-15, -8, -1].forEach(function (x, i) { p.rect(x - 2, -14, 4, 6, [SPARK, COPPER, '#8fd0f0'][i], { edge: .4 }); }); T.door(p, 12.5, 0, 9, 17, COPPER); bolt(p, -8, -4, .34);
    },
    broker: function (p) {   // three glass jars, each with its own small weather
      p.rect(-28, -6, 56, 7, NIGHT, { edge: 1.1 }); rivets(p, -23, -2.6, 46, 8); [[-18, 27, '#cfe2ff'], [18, 27, '#e0d4ff'], [0, 36, '#d6f2ff']].forEach(function (j, i) { p.path(function (g) { g.moveTo(j[0] - 8.6, -6); g.lineTo(j[0] - 8.6, -j[1]); g.quadraticCurveTo(j[0] - 8, -j[1] - 5, j[0] - 4, -j[1] - 6); g.lineTo(j[0] + 4, -j[1] - 6); g.quadraticCurveTo(j[0] + 8, -j[1] - 5, j[0] + 8.6, -j[1]); g.lineTo(j[0] + 8.6, -6); g.closePath(); }, p.lit ? '#fff0b0' : j[2], [j[0] - 9, -j[1] - 6, j[0] + 9, -6], { edge: 1.2 }).rect(j[0] - 5, -j[1] - 11, 10, 5.4, COPPER, { edge: .7 }); eggs(p, [[j[0], -12.4, ['#fff7e2', '#ffd8c4', '#d8f0c8'][i]]]); p.line([j[0] - 5.6, -j[1] + 2, j[0] - 5.6, -13], '#ffffff', 1.4); });
      p.path(function (g) { g.moveTo(-18, -39); g.quadraticCurveTo(-9, -58, 0, -48); g.quadraticCurveTo(9, -58, 18, -39); g.lineTo(15, -39); g.quadraticCurveTo(8, -51, 0, -44); g.quadraticCurveTo(-8, -51, -15, -39); g.closePath(); }, COPPER, null, { edge: .6 }); sign(p, 28, -22, SLATE);
    },
    trader: function (p) {   // a tram that sells from its side window
      p.line([-34, 3, 34, 3], NIGHT, 2); [-15, 13].forEach(function (x) { p.circ(x, -2, 5, NIGHT, { edge: .9 }).circ(x, -2, 1.8, SPARK, { edge: 0, flat: 1 }); }); p.path(function (g) { g.moveTo(-30, -6); g.lineTo(-30, -27); g.quadraticCurveTo(-29, -33, -22, -33); g.lineTo(21, -33); g.quadraticCurveTo(29, -33, 30, -26); g.lineTo(31, -6); g.closePath(); }, COPPER, [-30, -33, 31, -6], { edge: 1.4 }); p.rect(-30, -14, 61, 4, '#fff3d6', { edge: .4 }).rect(-26, -29, 26, 13, p.lit ? '#ffe07a' : '#3a4270', { edge: .7 }).win(9, -16, 8, 12, true).win(21, -16, 8, 12, true);
      [-20, -13, -6].forEach(function (x, i) { p.circ(x, -18, 3, [SPARK, '#8fd0f0', '#ffb08a'][i], { edge: .4 }); }); T.awning(p, -28, -26, 30, 5, SLATE, '#fff3d6'); p.line([-6, -33, 3, -41, -6, -47, 10, -47], NIGHT, 1.7); ball(p, 31, -17, 2.6);
    },
    home: function (p) {   // tall, narrow, its roof turned to the wind; a rod to keep it safe
      p.line([14, -30, 14, -52], NIGHT, 1.8); ball(p, 14, -53, 2.6); p.line([14, -40, 21, -40, 21, 0], COPPER, 1.4); p.rect(-13, -26, 27, 26, PALE, { edge: 1.2 }).bricks(-12, 0, 25, 24).poly([-19, -21, -8, -48, 21, -26, 16, -23], SLATE, { edge: 1.4 }).line([-11, -30, 9, -28], '#8290cc', 1); p.win(-5, -14, 6, 7, true).win(7, -14, 6, 7, true).circ(-4, -32, 2.6, p.lit ? '#ffe07a' : NIGHT, { edge: .6 }); T.door(p, 5, 0, 8, 11, COPPER); p.rect(-23, -9, 8, 9, COPPER, { edge: .7 }).line([-23, -5, -15, -5], NIGHT, .8);
    },
    gate: function (p) {   // two coils, and the thing that jumps between them folded in paper
      [-28, 28].forEach(function (x) { p.poly([x - 11, 2, x - 8, -9, x + 8, -9, x + 11, 2], NIGHT, { edge: 1 }).rect(x - 5, -34, 10, 26, SLATE, { edge: 1 }); for (var i = 0; i < 5; i++) p.oval(x, -12 - i * 5, 8.6 - i * .5, 2.4, COPPER, { edge: .5 }); p.oval(x, -37, 12, 4, PALE, { edge: .9 }); ball(p, x, -45, 6.2); });
      p.poly([-22, -45, -11, -50, -13, -44, 0, -51, 1, -45, 12, -51, 10, -45, 22, -47, 10, -38, 11, -43, -1, -36, 0, -42, -13, -36, -11, -42], SPARK, { edge: 1 });
    }
  };
  /** Slate steps up toward the middle of the town: straight cuts, never two alike. */
  function terrace(M, x, y, w, h, seed) { return T.crag(T.blob(x, y, w, h, seed, 40), 4, .05, seed); }
  Art.realm('electric', {
    kit: STORM,
    seeds: { tall: { temple: [.486, .247], knight: [.885, .808], rival: [.166, .613], shop: [.495, .82], broker: [.285, .675], trader: [.64, .12], home: [.292, .317], gate: [.3, .89] }, wide: { temple: [.418, .165], knight: [.742, .714], rival: [.1, .137], shop: [.466, .535], broker: [.192, .555], trader: [.119, .358], home: [.179, .282], gate: [.469, .916] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, skin = [NIGHT, '#c9cfe8', 'rgba(70,80,140,.55)', '#93a0cf'];
      M.kept = [];
      return T.surf(g, M, dpr, land).concat([
        function () { T.sheet(g, land, 19, '#2f3a72', '#7080bf', '#a3b0e2', u, dpr); g.save(); g.strokeStyle = 'rgba(150,164,220,.5)'; g.lineWidth = 1.1 * u; land.forEach(function (p, i) { var n = land[(i + 1) % land.length]; if (p[1] < M.c.y) return; [5, 10, 14].forEach(function (d) { g.beginPath(); g.moveTo(p[0], p[1] + d * u); g.lineTo(n[0], n[1] + d * u); g.stroke(); }); }); g.restore(); },
        function () { T.onto(g, M, function () { [[.30, .28, .42, .22, 5], [.72, .40, .36, .26, 9]].forEach(function (q) { T.sheet(g, terrace(M, b.x + b.w * q[0], b.y + b.h * q[1], b.w * q[2], b.h * q[3], q[4]), 8, '#39447f', '#8492cc', '#b2bdea', u, dpr); }); }); },
        function () { T.onto(g, M, function () { T.sheet(g, terrace(M, A.knight.x, A.knight.y - 16 * k, 92 * k, 50 * k, 17), 8, '#39447f', '#97a4da', '#c6cff2', u, dpr); circuit(); }); },
        function () { T.pier(g, M, dpr); T.pave(g, M, dpr, skin); T.streets(M).main.forEach(function (r) { T.stroke(g, r, 'rgba(255,224,74,.95)', 1.5 * k); g.setLineDash([]); }); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, [NIGHT, '#e4e8f8', 'rgba(216,135,76,.8)'], 'electric', dpr); },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 36, 38, function (p) { p.poly([-9, 0, -3, -26, 3, -26, 9, 0], NIGHT, { edge: .9 }); [0, 1, 2].forEach(function (i) { p.g.save(); p.g.translate(0, -27); p.g.rotate(i * TAU / 3 + .3); p.path(function (c) { c.moveTo(-2, 0); c.quadraticCurveTo(-4, -9, 0, -16); c.quadraticCurveTo(4, -9, 2, 0); c.closePath(); }, '#fff3d6', [-3, -16, 3, 0], { edge: .7 }); p.g.restore(); }); p.circ(0, -27, 2.6, COPPER, { edge: .5 }); });
          lot('X', 40, 24, function (p) { [-12, 0, 12].forEach(function (x, i) { p.rect(x - 5, -14 - (i % 2) * 5, 10, 14 + (i % 2) * 5, SLATE, { edge: .9 }); insulator(p, x, -16 - (i % 2) * 5, 3, 4); }); });
          lot('B', 42, 32, function (p) { p.poly([-19, 0, -12, -20, -4, -14, 3, -30, 11, -17, 20, 0], NIGHT).poly([3, -30, 11, -17, 20, 0, 8, 0], mix(NIGHT, INK, .4), { edge: 0, flat: 1 }); bolt(p, 0, -10, .7); });
          lot('R', 38, 24, function (p) { p.line([-15, 0, -15, -20], NIGHT, 1.8).line([15, 0, 15, -20], NIGHT, 1.8); [-19, -13].forEach(function (y) { p.g.beginPath(); p.g.moveTo(-15, y); p.g.quadraticCurveTo(0, y + 8, 15, y); p.g.strokeStyle = COPPER; p.g.lineWidth = 1.2; p.g.stroke(); }); insulator(p, -15, -20, 2, 3.6); insulator(p, 15, -20, 2, 3.6); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 40, 30, function (p) { [[-10, -2], [10, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); p.rect(-6, -13, 12, 13, PALE, { edge: .9 }).poly([-9, -11, -3 + i * 3, -25, 9, -13], (n + i) % 2 ? COPPER : SLATE, { edge: 1 }).win(0, -3, 4, 5, true); p.g.restore(); }); }); });
        },
        function () { T.grow(g, M, dpr, land, [['peak', ['#4c5790', '#8390ca'], 4, .84], ['fir', ['#3f4f7e', '#6b7db0'], 5, .88], ['crystal', ['#ffe98a', '#c99a3a'], 2, .62], ['rock', ['#5d69a4', '#93a0d4'], 3, .74]], { seed: 29, cap: 66, tries: 1000, room: 15 }); },
        function () { K.closeBook(g, M.L); }
      ]);
      /** Copper let into the slate, all square corners, with a glass stud wherever a run ends. */
      function circuit() {
        g.save(); g.lineJoin = 'miter'; for (var i = 0; i < 26; i++) { var x = b.x + hash(i * 3.9) * b.w, y = b.y + (.06 + .9 * hash(i * 6.1)) * b.h, pts = [[x, y]], d = i % 2; for (var n = 0; n < 4; n++) { if ((n + d) % 2) x += (hash(i * 5 + n) > .5 ? 1 : -1) * (12 + hash(i + n) * 22) * u; else y += (hash(i * 7 + n) > .5 ? 1 : -1) * (8 + hash(i + n * 3) * 14) * u; pts.push([x, y]); } T.stroke(g, pts, 'rgba(44,52,104,.55)', 3 * u); T.stroke(g, pts, i % 3 ? '#d8955c' : '#ffe98a', 1.3 * u); g.beginPath(); g.arc(x, y, 2.6 * u, 0, TAU); g.fillStyle = '#fff2a0'; g.fill(); g.strokeStyle = NIGHT; g.lineWidth = .9 * u; g.stroke(); } g.restore();
      }
    },
    busy: function (M) { var s = M.sheet; return [.16, .86].map(function (f) { return { x: s.x + s.w * f - 58 * M.u, y: s.y, w: 116 * M.u, h: 78 * M.u }; }); },
    /** Two storm clouds let down from the top edge on springs of folded paper, and copper wire strung from the mast to the roofs. */
    extras: function (M, list) {
      var s = M.sheet, u = M.u, k = M.U, z = Math.min(1.35, Math.max(.62, s.w / 390 * .9)) * u, a = M.at, hall = a.temple || a.landmark, mast = [hall.x, hall.y - 64 * k];
      [[.16, 1], [.86, .84]].forEach(function (q, n) {
        var x = s.x + s.w * q[0], h = 56 * z * q[1], y = s.y + h; if ([-34, 0, 34].some(function (d) { return K.inside(M.land, x + d * z, y + 6 * u); })) { y = s.y + 34 * z; h = 34 * z; if ([-30, 0, 30].some(function (d) { return K.inside(M.land, x + d * z, y + 4 * u); })) return; }
        list.push({ key: 'cloud' + n, edge: true, x: x, y: y, page: [x - 44 * z, s.y, x + 44 * z, y + 12 * z], size: [0, 0], fly: -h, wait: n * .4, order: 1e5, draw: function (g) {
          g.save(); K.bookClip(g, M.L); g.clip(); var p = K.pen(g, 2 * z, { edge: 1.4 }), i, top = (s.y - y) / z; g.translate(x, y); g.scale(z, z);
          [-13, 13].forEach(function (d) { var pts = []; for (i = 0; i <= 6; i++) pts.push(d + (i % 2 ? 4.6 : -4.6), top + (-16 - top) * i / 6); p.line(pts, '#8a6a1c', 5.4).line(pts, SPARK, 3.4); });
          var puff = [[-26, -8, 11], [-12, -17, 14], [6, -18, 15], [23, -9, 12], [0, -5, 12]]; T.clump(p, puff, '#5a68ac', 1.8); T.clump(p, [[-13, -20, 7], [5, -23, 8], [21, -13, 5]], '#8c9ad6', 0); bolt(p, 2, 2, .72); g.restore();
        } });
      });
      var ends = M.list.filter(function (p) { return /shop|broker|trader|home/.test(p.kind); }).map(function (p) { return [a[p.key].x, a[p.key].y - Art.footprint(M.id, p.kind)[1] * k * .92]; });
      var xs = ends.map(function (e) { return e[0]; }).concat(mast[0]), ys = ends.map(function (e) { return e[1]; }).concat(mast[1]);
      list.push({ key: 'wires', x: mast[0], y: mast[1], page: [Math.min.apply(0, xs) - 9, Math.min.apply(0, ys) - 9, Math.max.apply(0, xs) + 9, Math.max.apply(0, ys) + 30 * k], size: [0, 0], fan: 0.0001, wait: .9, order: 2, draw: function (g) {
        ends.forEach(function (e) { [[INK, 2.6], [COPPER, 1.4]].forEach(function (c) { g.beginPath(); g.moveTo(mast[0], mast[1]); g.quadraticCurveTo((mast[0] + e[0]) / 2, Math.max(mast[1], e[1]) + 8 * k, e[0], e[1]); g.strokeStyle = c[0]; g.lineWidth = c[1] * Math.max(.7, k); g.stroke(); }); });
      } });
    }
  });

  // ---- Venomfen: stilts, thatch and green glass ---------------------------------------------------------------------------------------

  var BOG = '#3f4a3a', MOSS = '#8ba650', PLUM = '#8c4a88', GLASS = '#c6e8a2', BONE = '#efe2bd', WOOD = '#7a5a3e';
  function stilts(p, xs, y) { xs.forEach(function (x) { p.line([x, y, x + (x > 0 ? 2 : -2), 3], '#5a412c', 2.4); }); }
  function thatch(p, x, y, w, h, c) { p.path(function (g) { g.moveTo(x - w / 2, y); g.quadraticCurveTo(x - w * .2, y - h * .55, x, y - h); g.quadraticCurveTo(x + w * .2, y - h * .55, x + w / 2, y); for (var i = 6; i > 0; i--) g.quadraticCurveTo(x - w / 2 + (i - .5) * w / 6, y + 5, x - w / 2 + (i - 1) * w / 6, y); g.closePath(); }, c, [x - w / 2, y - h, x + w / 2, y], { edge: 1.4 }); [-.24, -.08, .1, .26].forEach(function (q) { p.line([x + q * w * .4, y - h * (.62 - Math.abs(q)), x + q * w * 1.3, y - 1], mix(c, INK, .28), .9); }); }
  var FEN = {
    temple: function (p, s, st) {   // Glassroot Conservatory: three pointed bays of green glass with roots for a foundation
      [[-44, 4], [-26, 6], [28, 6], [45, 4]].forEach(function (q) { p.path(function (g) { g.moveTo(q[0] * .7 - 5, -14); g.quadraticCurveTo(q[0] * .8, -2, q[0] * 1.12, q[1]); g.lineTo(q[0] * .96, q[1]); g.quadraticCurveTo(q[0] * .7, 0, q[0] * .7 + 5, -14); g.closePath(); }, WOOD, null, { edge: 1 }); });
      function bay(x, w, h) { p.path(function (g) { g.moveTo(x - w / 2, -11); g.lineTo(x - w / 2, -h * .52); g.bezierCurveTo(x - w * .52, -h * .8, x - w * .1, -h * .84, x, -h); g.bezierCurveTo(x + w * .1, -h * .84, x + w * .52, -h * .8, x + w / 2, -h * .52); g.lineTo(x + w / 2, -11); g.closePath(); }, st === 'shut' ? '#9fc487' : p.lit ? '#e6f59a' : GLASS, [x - w / 2, -h, x + w / 2, -11], { edge: 1.5 }); [-.25, 0, .25].forEach(function (q) { p.line([x + q * w, -12, x + q * w, -h * .56, x + q * w * .3, -h * .86], '#5f8a4a', 1.2); }); [.3, .52].forEach(function (q) { p.line([x - w / 2, -h * q, x + w / 2, -h * q], '#5f8a4a', 1.2); }); p.line([x - w * .38, -h * .5, x - w * .38, -18], '#f4ffe0', 1.4); }
      bay(-29, 30, 66); bay(29, 30, 66); bay(0, 38, 96); [[-29, -67], [29, -67], [0, -97]].forEach(function (q) { p.circ(q[0], q[1], 2.8, '#e0b050', { edge: .6 }); }); p.rect(-46, -13, 92, 8, BONE, { edge: 1.1 }); p.path(function (g) { g.moveTo(-15, -14); g.quadraticCurveTo(-13, -52, 3, -60); g.quadraticCurveTo(-5, -44, -9, -14); g.closePath(); }, '#5f8f42', null, { edge: 0, flat: 1 });
      T.doors(p, 0, -6, 20, 28, PLUM, st); T.pips(p, 0, -1, st); T.shroomAt(p, -40, 3, .5, [PLUM, '#e3b8e0']); T.shroomAt(p, 44, 3, .42, ['#c9a23c', '#fff3d6'], 1);
    },
    shop: function (p) {   // a remedy shop in a flask
      p.path(function (g) { g.moveTo(-7, -50); g.lineTo(-7, -38); g.quadraticCurveTo(-28, -22, -30, -3); g.quadraticCurveTo(-28, 1, -22, 1); g.lineTo(22, 1); g.quadraticCurveTo(28, 1, 30, -3); g.quadraticCurveTo(28, -22, 7, -38); g.lineTo(7, -50); g.closePath(); }, GLASS, [-30, -50, 30, 1], { edge: 1.5 }); p.path(function (g) { g.moveTo(-26, -15); g.quadraticCurveTo(-12, -20, 0, -15); g.quadraticCurveTo(12, -11, 26, -15); g.lineTo(30, -3); g.quadraticCurveTo(28, 1, 22, 1); g.lineTo(-22, 1); g.quadraticCurveTo(-28, 1, -30, -3); g.closePath(); }, '#a7c04e', null, { edge: 0, flat: 1 });
      p.rect(-10, -54, 20, 5, WOOD, { edge: .8 }).circ(0, -58, 3.6, '#c9a23c', { edge: .7 }).circ(4, -32, 2.2, '#f4ffe0', { edge: 0, flat: 1 }).circ(-3, -26, 3, '#f4ffe0', { edge: 0, flat: 1 }).line([-20, -20, -11, -31], '#f8ffe8', 2); T.awning(p, -23, -14, 28, 5, PLUM, '#fff3d6'); p.rect(-20, -9, 22, 6, p.lit ? '#ffe07a' : BOG, { edge: .6 }).rect(-23, -4, 28, 5, WOOD, { edge: .6 }); [-17, -10, -3].forEach(function (x, i) { p.circ(x, -6, 2.4, ['#e3b8e0', '#ffd45e', '#8fd0b0'][i], { edge: .4 }); }); T.door(p, 14, 1, 10, 17, PLUM);
    },
    broker: function (p) {   // a water lily: the eggs sleep in the flower
      p.path(function (g) { g.ellipse(0, -3, 30, 8.6, 0, .12, TAU - .32); g.lineTo(2, -4); g.closePath(); }, '#5f8f42', [-30, -11, 30, 5], { edge: 1.3 }); [-22, -13, 12, 21].forEach(function (x) { p.line([2, -4, x, -3 + (x > 0 ? -4 : 3)], '#a2c562', .9); });
      function petal(a, l, w, c) { p.g.save(); p.g.translate(0, -8); p.g.rotate(a); p.path(function (g) { g.moveTo(0, 0); g.bezierCurveTo(-w, -l * .35, -w * .7, -l * .82, 0, -l); g.bezierCurveTo(w * .7, -l * .82, w, -l * .35, 0, 0); }, c, [-w, -l, w, 0], { edge: 1 }); p.g.restore(); }
      [-.95, .95, -.5, .5, 0].forEach(function (a, i) { petal(a, 40 - Math.abs(a) * 9, 11, i < 2 ? '#c98cc4' : '#dba9d6'); }); eggs(p, [[-10, -19, '#fff7e2'], [10, -19, '#d8f0c8'], [0, -22, '#ffe0a8']]); [-1.22, 1.22, -.72, .72, 0].forEach(function (a) { petal(a, 21, 10, '#f3cdec'); }); sign(p, 27, -18, PLUM);
    },
    trader: function (p) {   // a snail in no hurry, with the shop on its back
      p.path(function (g) { g.moveTo(-31, 3); g.quadraticCurveTo(-20, -8, 2, -7); g.quadraticCurveTo(18, -8, 19, -19); g.quadraticCurveTo(19, -28, 26, -28); g.quadraticCurveTo(34, -27, 33, -15); g.quadraticCurveTo(32, 3, 17, 3); g.closePath(); }, '#d9b878', [-31, -28, 34, 3], { edge: 1.3 }); p.line([24, -27, 20, -38], '#d9b878', 2).line([29, -27, 32, -38], '#d9b878', 2).circ(20, -39, 2.2, INK, { edge: .8 }).circ(32, -39, 2.2, INK, { edge: .8 }).circ(28, -20, 1.4, INK, { edge: 0, flat: 1 });
      p.circ(-5, -22, 19, PLUM, { edge: 1.5 }); p.g.beginPath(); for (var i = 0; i < 70; i++) { var a = i / 70 * TAU * 2.2, r = 16 * (1 - i / 78); p.g[i ? 'lineTo' : 'moveTo'](-5 + Math.cos(a) * r, -22 + Math.sin(a) * r); } p.g.strokeStyle = '#e3b8e0'; p.g.lineWidth = 2.6; p.g.stroke(); T.awning(p, -25, -10, 34, 5, '#c9a23c', '#fff3d6'); p.rect(-24, -5, 32, 5, WOOD, { edge: .7 }); [-18, -9, 0].forEach(function (x, i) { p.circ(x, -6, 2.8, ['#a7c04e', '#ffd45e', '#e3b8e0'][i], { edge: .4 }); }); hang(p, 25, -14, 3);
    },
    home: function (p) {   // a thatched box, well out of the wet
      stilts(p, [-13, 0, 13], -14); p.line([-14, -5, 13, -12], '#5a412c', 1.2).rect(-20, -17, 40, 4, WOOD, { edge: .8 }).rect(-13, -31, 26, 14, BONE, { edge: 1.1 }); T.door(p, -4, -17, 8, 12, PLUM); p.win(7, -20, 6, 6, true); thatch(p, 0, -28, 44, 24, '#a08a4c'); p.line([15, -14, 21, 3], WOOD, 1.4).line([19, -15, 25, 2], WOOD, 1.4).line([17, -9, 21, -10], WOOD, 1).line([19, -4, 23, -5], WOOD, 1); hang(p, -18, -14, 2);
    },
    gate: function (p) {   // two bent willows, tied at the top, with bulbs of green light
      [-1, 1].forEach(function (d) { p.path(function (g) { g.moveTo(d * 36, 3); g.bezierCurveTo(d * 40, -26, d * 28, -52, d * 2, -55); g.lineTo(d * 1, -48); g.bezierCurveTo(d * 18, -44, d * 26, -24, d * 22, 3); g.closePath(); }, WOOD, [-38, -55, 38, 3], { edge: 1.4 }); p.line([d * 30, -4, d * 31, -24, d * 20, -43], '#a5835c', 1.2); [[34, -30, 15], [29, -40, 12], [21, -48, 9]].forEach(function (q) { p.line([d * q[0], q[1], d * (q[0] + 5), q[1] + q[2]], MOSS, 2.4); }); });
      T.clump(p, [[-18, -51, 8], [-6, -56, 9], [7, -56, 9], [19, -50, 8]], '#6f8a3e', 1.4); T.clump(p, [[-7, -59, 4], [7, -59, 4]], '#a7c04e', 0); [[-9, 9], [0, 13], [9, 9]].forEach(function (q) { p.line([q[0], -48, q[0], -48 + q[1]], '#5a412c', 1); glow(p, '#c8ff6a', 8, function () { p.circ(q[0], -45 + q[1], 3.8, '#dcff9a', { edge: .7 }); }); }); T.shroomAt(p, 33, 4, .55, [PLUM, '#e3b8e0']);
    }
  };
  /** The dark water between the moss islands. */
  function mires(M) {
    if (M.mires) return M.mires;
    var b = M.book, k = M.U, out = [];
    [[.20, .16], [.80, .20], [.10, .52], [.88, .54], [.30, .84], [.80, .84], [.52, .44], [.36, .32]].forEach(function (q, i) { var c = T.on(M, q[0], q[1]); out.push(T.blob(c[0], c[1], (.13 + hash(i) * .06) * b.w, (.055 + hash(i + 3) * .03) * b.h, i * 9 + 4, 34)); });
    return (M.mires = out);
  }
  function garden(M) {   // where the glass bell stands: the emptiest place on dry moss, and a smaller bell on a crowded page
    if (M.garden !== undefined) return M.garden;
    var k, taken = T.boxes(M), best = null, most = 0;
    for (var i = 0; i < 480 && !(best && i % 160 === 0); i++) { k = M.U * [1, .78, .6][i / 160 | 0]; var q = T.on(M, .12 + .76 * hash(i * 3.1), .2 + .7 * hash(i * 4.7)); if (!T.clear(M, q[0], q[1] + 6 * k, 54 * k, 66 * k, taken) || [-26, 26].some(function (d) { return !K.inside(M.land, q[0] + d * k, q[1] + 6 * k) || !K.inside(M.land, q[0] + d * k, q[1] - 14 * k); })) continue; var far = Math.min.apply(0, taken.map(function (z) { return Math.hypot(Math.max(z.x - q[0], 0, q[0] - z.x - z.w), Math.max(z.y - q[1], 0, q[1] - z.y - z.h)); })); T.streets(M).main.forEach(function (r) { r.forEach(function (z, n) { if (n % 4 === 0 && Math.abs(z[0] - q[0]) < 30 * k && z[1] > q[1] - 20 * k && z[1] < q[1] + 12 * k) far *= .5; }); }); if (far > most) { most = far; best = [q[0], q[1], k / M.U]; } }
    return (M.garden = best);
  }
  Art.realm('poison', {
    kit: FEN,
    seeds: { tall: { temple: [.304, .61], knight: [.498, .779], rival: [.532, .15], shop: [.474, .931], broker: [.274, .362], trader: [.896, .12], home: [.361, .149], gate: [.3, .95] }, wide: { temple: [.275, .12], knight: [.9, .63], rival: [.1, .12], shop: [.144, .711], broker: [.664, .545], trader: [.77, .396], home: [.761, .429], gate: [.456, .909] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, A = M.at, land = M.land, B = mires(M), G = garden(M), skin = ['#4a3a2a', '#c9a26a', 'rgba(80,54,34,0)', '#a5a058'];
      M.kept = G ? [{ x: G[0] - 27 * k, y: G[1] - 60 * k, w: 54 * k, h: 70 * k }] : [];
      return T.surf(g, M, dpr, land).concat([
        function () { T.sheet(g, land, 13, '#4d4a35', '#8fa552', '#c0d07e', u, dpr); g.save(); g.lineCap = 'round'; land.forEach(function (p, i) { if (p[1] < M.c.y + 20 * u) return; for (var n = 0; n < 2; n++) { var x = p[0] + n * 7 * u; g.beginPath(); g.moveTo(x, p[1] + 3 * u); g.quadraticCurveTo(x + (hash(i + n) - .5) * 6 * u, p[1] + 12 * u, x + (hash(i * 2 + n) - .5) * 7 * u, p[1] + (13 + hash(i + n * 5) * 11) * u); g.strokeStyle = n ? '#8ba650' : '#5f7438'; g.lineWidth = 1.7 * u; g.stroke(); } }); g.restore(); },
        function () {   // bog: a dark sheet seen through holes in the moss
          T.onto(g, M, function () { for (var i = 0; i < 20; i++) { var q = T.on(M, hash(i * 3.7), hash(i * 8.3)); K.trace(g, T.blob(q[0], q[1], (18 + hash(i) * 26) * u, (9 + hash(i + 1) * 12) * u, i, 24)); g.fillStyle = i % 2 ? 'rgba(190,208,120,.42)' : 'rgba(104,132,62,.34)'; g.fill(); }
            B.forEach(function (m, i) { K.trace(g, m, 0, -2 * u); g.lineJoin = 'round'; g.strokeStyle = '#5f7438'; g.lineWidth = 7 * u; g.stroke(); K.trace(g, m); g.strokeStyle = CARD; g.lineWidth = 2.2 * u; g.stroke(); g.fillStyle = BOG; g.fill(); g.save(); K.trace(g, m); g.clip(); K.trace(g, m, 0, 5 * u); g.fillStyle = '#566b4c'; g.fill(); for (var n = 0; n < 5; n++) { var p = m[Math.floor(hash(i * 7 + n) * m.length)], c = m.reduce(function (s, z) { return [s[0] + z[0] / m.length, s[1] + z[1] / m.length]; }, [0, 0]), t = .3 + hash(i + n) * .4, x = c[0] + (p[0] - c[0]) * t, y = c[1] + (p[1] - c[1]) * t; g.beginPath(); g.ellipse(x, y, 5 * u, 2.3 * u, 0, .3, TAU - .3); g.lineTo(x, y); g.closePath(); g.fillStyle = '#9fbe5a'; g.fill(); if (n % 2) { g.beginPath(); g.arc(x, y - 1.6 * u, 1.7 * u, 0, TAU); g.fillStyle = '#eab8e2'; g.fill(); } } g.restore(); }); });
        },
        function () {   // boards on posts, wide apart, over wet and dry alike
          T.pier(g, M, dpr); T.pave(g, M, dpr, skin); g.save(); g.lineCap = 'butt'; T.streets(M).main.forEach(function (r) { T.stroke(g, r, '#4a3a2a', 11 * k, [1.1 * k, 3.7 * k]); }); g.setLineDash([]); g.restore();
          T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, ['#4a3a2a', '#dcd2a0', 'rgba(110,84,52,.6)'], 'poison', dpr);
          if (G) { K.trace(g, T.blob(G[0], G[1], 27 * k, 10 * k, 3)); g.fillStyle = '#6b5238'; g.fill(); g.strokeStyle = CARD; g.lineWidth = 2 * u; g.stroke(); }
        },
        function () {
          var lot = T.lot(g, M, dpr);
          lot('M', 40, 30, function (p) { [[-10, 0, 1.1, 0], [6, 1, .8, 1], [15, 0, .5, 2]].forEach(function (q) { T.shroomAt(p, q[0], q[1], q[2], q[3] % 2 ? ['#c9a23c', '#fff3d6'] : [PLUM, '#e3b8e0'], q[3]); }); });
          lot('X', 38, 28, function (p) { stilts(p, [-12, 12], -8); p.rect(-17, -11, 34, 4, WOOD, { edge: .6 }).rect(-11, -21, 22, 10, BONE, { edge: .9 }).win(0, -13, 5, 6, true); thatch(p, 0, -19, 34, 14, '#8a7a44'); });
          lot('B', 42, 26, function (p) { [[-12, 13], [-3, 19], [7, 15], [15, 10]].forEach(function (q, i) { p.path(function (c) { c.moveTo(q[0] - 5, 0); c.quadraticCurveTo(q[0] - 6, -q[1], q[0] - 3, -q[1]); c.quadraticCurveTo(q[0] + 2, -q[1] - 7, q[0] + 5, -q[1] - 3); c.quadraticCurveTo(q[0] + 1, -q[1], q[0] + 4, 0); c.closePath(); }, i % 2 ? '#7fae55' : '#a7c04e', [q[0] - 5, -q[1] - 5, q[0] + 5, 0], { edge: .8 }).oval(q[0], -q[1], 3, 1.5, PLUM, { edge: .3 }); }); });
          lot('Q', 40, 18, function (p) { p.oval(0, -2, 19, 6, BOG).poly([-13, -6, 10, -6, 6, 0, -9, 0], WOOD, { edge: .9 }).line([12, -20, 2, 2], '#5a412c', 1.5); });
          ['T', 'U'].forEach(function (pin, n) { lot(pin, 42, 30, function (p) { [[-11, -1], [10, 1]].forEach(function (h, i) { p.g.save(); p.g.translate(h[0], h[1]); stilts(p, [-5, 5], -6); p.rect(-7, -15, 14, 9, BONE, { edge: .8 }).win(0, -8, 4, 4, true); thatch(p, 0, -13, 22, 12, (n + i) % 2 ? '#a08a4c' : PLUM); p.g.restore(); }); }); });
        },
        function () { var wet = function (x, y) { return B.some(function (m) { return K.inside(m, x, y); }); }; T.grow(g, M, dpr, land, [['reed', ['#6f8240', '#a3b55c'], 5, .86]], { seed: 9, cap: 26, tries: 700, room: 13, on: wet }); T.grow(g, M, dpr, land, [['shroom', ['#8c4a88', '#e3b8e0'], 3, .8], ['round', ['#6f8a3e', '#a0b85a'], 5, .92], ['dead', ['#5f5638', '#7f7450'], 2, .84], ['bush', ['#7f9a46', '#b3c86c'], 3, .8]], { seed: 83, cap: 52, tries: 1000, room: 15, not: wet }); },
        function () { K.closeBook(g, M.L); }
      ]);
    },
    /** A garden that never sees the weather: the bed is printed, the ribbed bell lifts off it and hangs. */
    extras: function (M, list, add) {
      var G = garden(M), k; if (!G) return; k = M.U * G[2];
      add('bed', 'bed', G[0], G[1] + 2 * k, [-26, -30, 26, 8], function (p) { p.oval(0, -1, 21, 6, '#4c3a28', { edge: .9 }); [[-13, .42, 0], [12, .4, 1], [0, .62, 2]].forEach(function (q) { T.shroomAt(p, q[0], 1, q[1], q[2] === 1 ? ['#c9a23c', '#fff3d6'] : [PLUM, '#e3b8e0'], q[2]); }); T.leaf(p, -6, 1, 13, 4, -2, '#7fae55'); T.leaf(p, 7, 1, 13, 4, -1, '#a7c04e'); }, { spot: null, wait: .2, scale: G[2] });
      add('bell', 'bell', G[0], G[1] - 9 * k, [-30, -50, 30, 8], function (p) {
        p.g.save(); p.g.globalAlpha = .62; p.path(function (g) { g.moveTo(-23, 0); g.bezierCurveTo(-24, -34, -10, -42, 0, -43); g.bezierCurveTo(10, -42, 24, -34, 23, 0); g.quadraticCurveTo(0, 7, -23, 0); }, '#d4f2b4', [-23, -43, 23, 4], { edge: 1.6 }); p.g.restore();
        [-1, -.5, 0, .5, 1].forEach(function (q) { p.g.beginPath(); p.g.moveTo(0, -43); p.g.bezierCurveTo(q * 13, -41, q * 24, -30, q * 23, q * q * -3.4 + 3.4); p.g.strokeStyle = '#4f7a40'; p.g.lineWidth = 1.8; p.g.stroke(); }); [-15, -29].forEach(function (y) { p.g.beginPath(); p.g.ellipse(0, y, y < -20 ? 18 : 22.6, 4, 0, 0, Math.PI); p.g.lineWidth = 1.4; p.g.stroke(); }); p.path(function (g) { g.ellipse(0, 0, 23, 4.4, 0, 0, TAU); g.ellipse(0, 0, 20, 2.8, 0, TAU, 0, true); }, '#e0b050', null, { edge: .6 }).circ(0, -46, 3.4, '#e0b050', { edge: .8 });
      }, { spot: null, scale: G[2], fly: 24 * k, wait: .55, order: G[1] + 3 * k });
    }
  });
})();
