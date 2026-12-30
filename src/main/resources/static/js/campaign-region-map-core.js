/**
 * Four more regional pages, drawn with the tools of campaign-region-map-art.js: Emberfall, Frostveil, Zephyr Reach and the
 * Wildlands. Each is { kit, seeds, ground, extras }: its own buildings, composition, still page and moving paper.
 *
 *   Emberfall     basalt shelves climb to the volcano; the back wall splits like a V-fold and strips of lava are pulled through
 *   Frostveil     a frozen river cuts the page in two; clear blue acetate slides in over the white
 *   Zephyr Reach  no ground at all: islands on hidden stilts over cloud, rope bridges, kites let up on real string
 *   Wildlands     the crossroads: one painted flap turns out for each of the four roads
 *
 * Units and pen are those of the kit: a building stands on (0, 0), 1 unit is 1 CSS px on a 390-wide phone.
 */
(function () {
  'use strict';
  var Book = window.CampaignPaperMapArt, Art = window.CampaignRegionMapArt;
  if (!Book || !Art) return;
  var K = Book.kit, T = Art.tools, INK = Book.INK, CARD = Book.CARD, mix = K.mix, alpha = K.alpha, hash = K.hash, TAU = Math.PI * 2;

  /** An outline with corners instead of curves: rock and ice break, they do not bend. */
  function crag(pts, every, rough, seed) {
    var out = [], c = pts.reduce(function (s, p) { return [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length]; }, [0, 0]);
    pts.forEach(function (p, i) { if (i % every) return; var q = 1 - hash(seed + i * 1.9) * rough; out.push([c[0] + (p[0] - c[0]) * q, c[1] + (p[1] - c[1]) * q]); });
    return out;
  }
  function flame(p, x, y, s) {
    p.g.save(); p.g.shadowColor = '#ff8a2a'; p.g.shadowBlur = p.lit ? 16 : 6;
    p.path(function (g) { g.moveTo(x, y - 13 * s); g.bezierCurveTo(x + 2 * s, y - 8 * s, x + 6.5 * s, y - 6 * s, x + 5 * s, y - 1.5 * s); g.quadraticCurveTo(x, y + 2 * s, x - 5 * s, y - 1.5 * s); g.bezierCurveTo(x - 6 * s, y - 5 * s, x - 2 * s, y - 7 * s, x, y - 13 * s); }, '#ff7a2a', [x - 5 * s, y - 13 * s, x + 5 * s, y], { edge: .8 }); p.g.restore();
    p.path(function (g) { g.moveTo(x, y - 7 * s); g.quadraticCurveTo(x + 4 * s, y - 2 * s, x, y); g.quadraticCurveTo(x - 4 * s, y - 2 * s, x, y - 7 * s); }, '#ffe07a', null, { edge: 0, flat: 1 });
  }
  /** Share of the page to a point on it. */
  function on(M, x, y) { return [M.book.x + M.book.w * x, M.book.y + M.book.h * y]; }
  /** Where a line of points crosses the streets people use: each crossing as the run of road inside it. */
  function crossings(M, line, half) {
    var runs = [];
    T.streets(M).main.forEach(function (r) {
      var run = null; r.forEach(function (q) { var near = line.some(function (z) { return Math.hypot(z[0] - q[0], z[1] - q[1]) < half; }); if (near) { if (!run) runs.push(run = []); run.push(q); } else run = null; });
    });
    return runs.filter(function (r) { return r.length > 1; });
  }
  function ribbon(g, pts, w, seed) {   // a filled band along a line, its width wandering
    g.beginPath(); var i, n = pts.length, side = [];
    for (i = 0; i < n; i++) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = w * (.8 + .35 * Math.sin(i * .55 + seed) * hash(seed + (i >> 2))), nx = -(b[1] - a[1]) / l * q, ny = (b[0] - a[0]) / l * q; g[i ? 'lineTo' : 'moveTo'](pts[i][0] + nx, pts[i][1] + ny); side.push([pts[i][0] - nx, pts[i][1] - ny]); }
    for (i = n - 1; i >= 0; i--) g.lineTo(side[i][0], side[i][1]); g.closePath();
  }

  // ---- Emberfall: brick, brass and black rock -------------------------------------------------------------------------------

  var BASALT = '#4a3438', BRICK = '#b5563a', BRASS = '#f0b83c', SAND = '#f0cf9a';
  function columns(p, x, y, w, h, n, c) { for (var i = 0; i < n; i++) { var q = w / n, t = h * (.82 + hash(x + i * 3.7) * .28); p.poly([x + i * q, y, x + i * q, y - t + 2, x + (i + .5) * q, y - t, x + (i + 1) * q, y - t + 2, x + (i + 1) * q, y], mix(c, i % 2 ? '#ffffff' : INK, .1), { edge: .7 }); } }
  var EMBER = {
    temple: function (p, s, st) {   // Cinder Temple: a stair for a building, fire at the top
      columns(p, -46, 2, 22, 34, 4, BASALT); columns(p, 24, 2, 22, 34, 4, BASALT);
      p.poly([-38, 0, -34, -22, 34, -22, 38, 0], '#c4633c', { edge: 1.4 }).bricks(-34, -2, 68, 18).poly([-29, -22, -25, -45, 25, -45, 29, -22], '#d97f45', { edge: 1.3 }).bricks(-24, -24, 48, 18).poly([-19, -45, -16, -62, 16, -62, 19, -45], '#eda354', { edge: 1.2 });
      [[-34, -22, 72], [-25, -45, 54], [-16, -62, 36]].forEach(function (q) { p.rect(-q[2] / 2, q[1] - 3, q[2], 4, BRASS, { edge: .5 }); });
      p.path(function (g) { g.moveTo(-15, -65); g.lineTo(15, -65); g.quadraticCurveTo(13, -74, 18, -78); g.lineTo(-18, -78); g.quadraticCurveTo(-13, -74, -15, -65); }, BASALT, [-18, -78, 18, -65]);
      flame(p, -8, -77, .95); flame(p, 9, -77, .95); flame(p, 0, -78, 1.65);
      [-31, 31].forEach(function (x) { p.rect(x - 4, -29, 8, 5, BASALT, { edge: .5 }); flame(p, x, -29, .8); });
      p.g.save(); p.g.translate(0, 1); T.doors(p, 0, -4, 21, 28, '#5b3230', st); T.pips(p, 0, -39, st); p.steps(0, 3, 38, 8, 3, '#f0cf9a'); p.g.restore();
    },
    shop: function (p) {   // a kiln with a counter: bread, tiles and torches all come out of the same fire
      p.poly([9, -36, 11, -58, 20, -58, 22, -36], BRICK).rect(7.6, -61, 16, 5, BRASS, { edge: .6 }); T.smoke(p, 14, -66);
      p.path(function (g) { g.moveTo(-26, 0); g.lineTo(-26, -20); g.bezierCurveTo(-25, -48, 25, -48, 26, -20); g.lineTo(26, 0); g.closePath(); }, '#d9824a', [-26, -44, 26, 0], { edge: 1.5 }).bricks(-22, 0, 44, 34);
      p.path(function (g) { g.moveTo(-26, -20); g.bezierCurveTo(-25, -48, 25, -48, 26, -20); g.lineTo(22, -20); g.bezierCurveTo(18, -42, -18, -42, -22, -20); g.closePath(); }, BRASS, [-26, -44, 26, -20], { edge: .6 });
      p.rect(-19, -20, 23, 15, p.lit ? '#ffe07a' : '#5b3a3a', { edge: .7 }).rect(-22, -7, 29, 7, '#8a4a32', { edge: .7 }); [[-17, '#ffd45e'], [-11, '#ff8a5a'], [-5, '#fff3d6'], [1, '#ff8a5a']].forEach(function (f) { p.poly([f[0] - 2.6, -7, f[0] - 1.8, -12, f[0] + 1.8, -12, f[0] + 2.6, -7], f[1], { edge: .4 }); });
      T.door(p, 15, 0, 10, 18, '#5b3230'); T.awning(p, -23, -20, 31, 6, '#ff9a4a', '#fff3d6');
    },
    broker: function (p) {   // eggs kept warm over a brass brazier, under a bell of a roof
      [-20, 20].forEach(function (x) { p.line([x, 0, x * .92, -34], '#5b3230', 3.2); });
      p.path(function (g) { g.moveTo(-29, -30); g.bezierCurveTo(-16, -34, -9, -44, 0, -54); g.bezierCurveTo(9, -44, 16, -34, 29, -30); g.quadraticCurveTo(0, -23, -29, -30); }, '#c4452f', [-29, -54, 29, -26], { edge: 1.4 });
      p.path(function (g) { g.moveTo(0, -54); g.bezierCurveTo(9, -44, 16, -34, 29, -30); g.quadraticCurveTo(15, -27, 8, -27); g.closePath(); }, '#93301f', null, { edge: 0, flat: 1 }).circ(0, -55, 3, BRASS, { edge: .6 });
      p.path(function (g) { g.moveTo(-19, -13); g.lineTo(19, -13); g.bezierCurveTo(17, -2, 9, 1, 0, 1); g.bezierCurveTo(-9, 1, -17, -2, -19, -13); }, BRASS, [-19, -13, 19, 1], { edge: 1.1 }).rect(-7, 0, 14, 3.4, '#a8762a', { edge: .5 });
      [-9, -3, 3, 9].forEach(function (x) { p.circ(x, -7, 1.7, p.lit ? '#ff5a2a' : '#7a3a2a', { edge: 0, flat: 1 }); });
      [[-10, -16, '#fff3d6'], [10, -16, '#ffd9a0'], [0, -18, '#ffb08a']].forEach(function (e) { p.oval(e[0], e[1], 5.6, 7.2, e[2], { edge: .7 }); }); p.circ(-1.6, -20, 1.2, '#c4452f', { edge: 0, flat: 1 }).circ(1.8, -16, 1, '#c4452f', { edge: 0, flat: 1 });
      T.board(p, 25, -13, 8.4, '#fff3d6', function (x, y, r) { T.paw(p, x, y, r, '#a8432f'); });
    },
    trader: function (p) {   // an ore cart on its own bit of rail
      p.line([-32, 1, 32, 1], '#5b4a4c', 2.4); [-26, -13, 0, 13, 26].forEach(function (x) { p.rect(x - 2, 1, 4, 3, '#8a5a36', { edge: .3 }); });
      p.path(function (g) { g.moveTo(-17, -22); g.quadraticCurveTo(-12, -35, -3, -31); g.quadraticCurveTo(4, -40, 12, -31); g.quadraticCurveTo(20, -30, 20, -22); g.closePath(); }, '#6b4a4a', [-17, -36, 20, -22], { edge: .8 }); [[-9, -28, '#ff7a2a'], [4, -31, '#6fd3e6'], [13, -27, '#ffd45e']].forEach(function (q) { p.poly([q[0] - 3.4, q[1] + 3, q[0] - 2, q[1] - 3, q[0] + 2, q[1] - 4, q[0] + 4, q[1] + 2], q[2], { edge: .5 }); });
      p.poly([-26, -24, 26, -24, 19, -6, -19, -6], '#7c5a58', { edge: 1.3 }).poly([-26, -24, 26, -24, 25, -20, -25, -20], BRASS, { edge: .5 }).line([-9, -19, -7, -7], '#4a3438', 1.6).line([9, -19, 7, -7], '#4a3438', 1.6);
      [-12, 12].forEach(function (x) { p.circ(x, -3, 5.4, BASALT, { edge: .9 }).circ(x, -3, 2, BRASS, { edge: 0, flat: 1 }); });
      p.line([-24, -24, -24, -44], '#5b3230', 1.8).line([24, -24, 24, -44], '#5b3230', 1.8); T.awning(p, -29, -39, 58, 8, '#ff8a3c', '#fff3d6');
    },
    home: function (p) {   // two brick floors and a flat roof to sit out on
      p.rect(-22, -19, 44, 19, '#e0955a', { edge: 1.2 }).bricks(-20, 0, 40, 17).rect(-24, -22, 48, 4, '#8a4a32', { edge: .6 }).rect(-20, -38, 25, 16, '#c4633c', { edge: 1.1 }).bricks(-18, -22, 21, 14).rect(-22, -41, 29, 4, '#8a4a32', { edge: .6 });
      p.rect(-17, -48, 6, 8, BASALT, { edge: .6 }); T.smoke(p, -14, -52); T.door(p, 9, 0, 10, 14, '#5b3230'); p.win(-10, -5, 7, 8, true).win(-9, -26, 6, 7, true).win(0, -26, 5, 7, true);
      p.line([10, -22, 10, -32], '#8a5a36', 1.2).line([22, -22, 22, -32], '#8a5a36', 1.2).poly([8, -31, 24, -34, 24, -30, 8, -27], '#ffcf6a', { edge: .5 }); p.rect(12, -24, 8, 3, '#7a9a4a', { edge: .4 });
    },
    gate: function (p) {   // basalt columns, a brass beam and two bowls of fire
      columns(p, -39, 2, 18, 40, 3, BASALT); columns(p, 21, 2, 18, 40, 3, BASALT);
      p.poly([-41, -33, 41, -33, 36, -43, -36, -43], '#c4633c', { edge: 1.2 }).rect(-37, -36, 74, 3, BRASS, { edge: .4 });
      p.poly([-10, -43, 0, -54, 10, -43], BRASS, { edge: .8 }); flame(p, 0, -44, .55);
      [-30, 30].forEach(function (x) { p.poly([x - 8, -49, x + 8, -49, x + 4, -43, x - 4, -43], '#8a5a2a', { edge: .7 }); flame(p, x, -49, 1); });
      [-12, 0, 12].forEach(function (x, i) { p.line([x, -33, x, -27 - (i % 2) * 2], '#5b3230', 1.2).circ(x, -25 - (i % 2) * 2, 2, BRASS, { edge: .4 }); });
    }
  };
  /** The lava's course: out of the crater's shadow, past the square and off the southern edge. */
  /** Keep a point of a composition on the island, `gap` in from the coast. */
  function onLand(M, p, gap) { var c = M.c, x = p[0] - c.x, y = p[1] - c.y, r = Math.hypot(x, y) || 1, most = T.reach({ pts: M.land, c: c }, Math.atan2(y, x)) - gap; return r <= most ? p : [c.x + x / r * most, c.y + y / r * most]; }
  function lavaLine(M) {
    if (M.lava) return M.lava;
    var a = M.at, k = M.U, b = M.book, way = M.wide ? [on(M, .30, .13), on(M, .345, .30), on(M, .26, .47), on(M, .33, .66), on(M, .25, .82), on(M, .235, .965)]
      : [on(M, .755, .10), on(M, .775, .235), on(M, .60, .385), on(M, .345, .47), on(M, .325, .64), on(M, .17, .765), on(M, .13, .965)];
    way = way.map(function (p, i) { return i === way.length - 1 ? onLand(M, [M.c.x + (p[0] - M.c.x) * 3, M.c.y + (p[1] - M.c.y) * 3], -8 * M.u) : onLand(M, p, (i ? 12 : 24) * k); });   // out of a vent on the land, over the coast and into the sea
    return (M.lava = K.spline(way));
  }
  function shelf(M, n) {
    var b = M.book, k = M.U, q = M.wide ? [[.52, .33, .47, .30], [.60, .25, .36, .22], [.655, .18, .25, .15]][n] : [[.5, .255, .49, .205], [.5, .20, .42, .16], [.5, .15, .34, .115]][n];
    return crag(T.blob(b.x + b.w * q[0], b.y + b.h * q[1], b.w * q[2], b.h * q[3], 7 + n * 9), 2, .06, n * 31);
  }
  Art.realm('fire', {
    kit: EMBER,
    seeds: { tall: { temple: [.47, .265], home: [.16, .37], trader: [.155, .60], shop: [.85, .43], knight: [.585, .675], broker: [.84, .83], gate: [.40, .925] },
      wide: { temple: [.655, .40], home: [.17, .36], trader: [.13, .66], shop: [.88, .44], knight: [.50, .70], broker: [.80, .82], gate: [.36, .925] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, land = { pts: M.land, c: M.c }, A = M.at, W = T.warp(M), pins = M.list.area.atlas.pins, wide = M.list.area.width, skin = ['#5b3230', '#f3d3a0', 'rgba(130,70,44,.6)', '#c98a5a'];
      M.kept = T.boxes({ at: {} }); lavaLine(M).forEach(function (q, i) { if (i % 2 === 0) M.kept.push({ x: q[0] - 13 * k, y: q[1] - 12 * k, w: 26 * k, h: 26 * k }); });
      return T.surf(g, M, dpr, land.pts).concat([
        function () {   // the coast: black rock, broken straight
          T.sheet(g, land.pts, 19, '#3b2830', '#8d5148', '#b96a4a', u, dpr);
          g.save(); g.lineCap = 'round'; land.pts.forEach(function (p, i) { var n = land.pts[(i + 1) % land.pts.length]; if (p[1] < b.y + b.h * .45) return; for (var t = 0; t < 1; t += .2) { var x = p[0] + (n[0] - p[0]) * t, y = p[1] + (n[1] - p[1]) * t; g.beginPath(); g.moveTo(x, y + 2 * u); g.lineTo(x, y + (12 + hash(i + t) * 6) * u); g.strokeStyle = 'rgba(150,104,100,.55)'; g.lineWidth = 1 * u; g.stroke(); } }); g.restore();
        },
        function () { g.save(); K.trace(g, land.pts); g.clip(); [0, 1].forEach(function (n) { T.sheet(g, shelf(M, n), 9, '#4a3038', ['#c4633c', '#d67a43'][n], ['#e08a50', '#efa35c'][n], u, dpr); }); g.restore(); },
        function () { g.save(); K.trace(g, land.pts); g.clip(); T.sheet(g, shelf(M, 2), 9, '#4a3038', '#e3904c', '#f6b870', u, dpr); T.sheet(g, crag(T.blob(A.knight.x, A.knight.y - 12 * k, 88 * k, 46 * k, 31), 2, .07, 3), 6, '#4a3038', '#c4633c', '#e6955a', u, dpr); T.sheet(g, crag(T.blob(A.broker.x, A.broker.y - 6 * k, 52 * k, 34 * k, 13), 2, .07, 8), 5, '#4a3038', '#c4633c', '#dd8850', u, dpr); g.restore(); },
        function () {   // cracks with the glow showing, then the stair of the main road
          g.save(); K.trace(g, land.pts); g.clip(); g.lineCap = 'round';
          for (var i = 0; i < 34; i++) { var x = b.x + hash(i * 3.1) * b.w, y = b.y + b.h * (.3 + .7 * hash(i * 5.3)), a = hash(i) * TAU, pts = [[x, y]]; for (var j = 0; j < 4; j++) { a += (hash(i * 7 + j) - .5) * 1.6; x += Math.cos(a) * 9 * k; y += Math.sin(a) * 6 * k; pts.push([x, y]); } T.stroke(g, pts, '#4a2a2c', 2.6 * k); T.stroke(g, pts, i % 3 ? '#8a3f30' : '#ff8a3c', 1.1 * k); }
          g.restore(); T.pier(g, M); T.pave(g, M, dpr, skin); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 52 * k, ['#5b3230', '#f6d9a6', 'rgba(130,70,44,.5)'], 'fire', dpr);
        },
        function () { yards(W, pins, wide); },
        function () { T.grow(g, M, dpr, land.pts, [['peak', ['#4a3438', '#6b4a44'], 5, .74], ['rock', ['#5a4240', '#8a6458'], 4, .8], ['round', ['#c8452a', '#f08a3c'], 3, .84], ['round', ['#e2862f', '#ffc258'], 3, .78], ['fir', ['#7c3a34', '#b5563a'], 3, .86]], { seed: 61, cap: 84, tries: 1300, room: 13 }); },
        function () { K.closeBook(g, M.L); }
      ]);
      /** The real forge, smelter, yard and hamlets of the town: drawn, never named. */
      function yards(W, pins, wide) {
        var taken = T.boxes(M);
        function put(pin, w, h, draw) { var p = W(pin[0] / wide, pin[1] / wide), dx = [0, 14, -14, 26, -26, 0, 0, 38, -38], dy = [0, 0, 0, 0, 0, 15, -15, 9, 9]; for (var i = 0; i < 9; i++) { var x = K.clamp(p[0] + dx[i] * k, b.x + (w / 2 + 18) * k, b.x + b.w - (w / 2 + 18) * k), y = p[1] + dy[i] * k; if (T.clear(M, x, y, w * k, h * k, taken.concat(M.kept)) && K.inside(land.pts, x, y + 6 * k)) { M.kept.push({ x: x - w * k / 2, y: y - h * k, w: w * k, h: h * k + 3 }); g.save(); g.translate(x, y); g.scale(k, k); draw(K.pen(g, dpr * k, { edge: 1.1 })); g.restore(); return; } } }
        put(pins.M, 34, 30, function (p) { p.poly([4, -12, 5, -30, 12, -30, 13, -12], BRICK); T.smoke(p, 8, -34); p.path(function (g) { g.arc(-3, 0, 13, Math.PI, 0); g.closePath(); }, '#d9824a', [-16, -13, 10, 0]).path(function (g) { g.arc(-3, 0, 6, Math.PI, 0); g.closePath(); }, '#ff9a34', null, { edge: .6 }); });
        put(pins.X, 36, 34, function (p) { p.rect(-15, -15, 30, 15, '#7c5a58').rect(-11, -32, 6, 18, BASALT).rect(1, -27, 6, 13, BASALT); T.smoke(p, -8, -35); p.win(6, -4, 12, 6, true); });
        put(pins.B, 40, 28, function (p) { p.poly([-19, 0, -15, -16, -5, -26, 7, -23, 16, -12, 20, 0], '#6b4a4a').poly([7, -23, 16, -12, 20, 0, 8, 0], '#4a3438', { edge: 0, flat: 1 }).arch(-2, 0, 16, 16, '#ff9a4a').arch(-2, 0, 12, 13, '#3b2228'); });
        [pins.T, pins.U].forEach(function (pin, n) { put(pin, 38, 24, function (p) { [[-10, -3, 0], [9, 0, 1]].forEach(function (h) { p.rect(h[0] - 8, h[1] - 12, 16, 12, h[2] ? '#e0955a' : '#c4633c', { edge: 1 }).rect(h[0] - 9, h[1] - 15, 18, 3.4, '#5b3230', { edge: .5 }).win(h[0], h[1] - 3, 4, 5, true); }); }); });
      }
    },
    extras: function (M, list, add) {
      var k = M.U, b = M.book, t = M.at.temple, line = lavaLine(M), xs = line.map(function (q) { return q[0]; }), ys = line.map(function (q) { return q[1]; }), top = ys[0], pad = 20 * k;
      // The far ridge splits down the middle and the two halves draw apart behind the temple.
      [-1, 1].forEach(function (d) { list.push({ key: 'ridge' + d, x: t.x, y: t.y - 30 * k, box: [d < 0 ? -118 : -16, -98, d < 0 ? 16 : 118, 10], size: [0, 0], slide: -d, wait: -.1, order: 1, draw: function (p) { ridge(p, d); } }); });
      list.push({ key: 'lava', x: line[0][0], y: top, order: 2, pull: true, wait: .45, size: [0, 0], page: [Math.min.apply(0, xs) - pad, top - 6 * k, Math.max.apply(0, xs) + pad, Math.max.apply(0, ys) + pad], draw: function (g) { lava(g, M, line); } });
      add('vent0', 'vent', line[0][0], line[0][1] + 7 * k, [-18, -30, 18, 8], vent, { spot: null, lit: M.won, order: 3, wait: .3 });
      add('steam', 'steam', line[line.length - 1][0], line[line.length - 1][1] + 7 * k, [-26, -26, 26, 10], steam, { spot: null, wait: .35 });
    }
  });
  function ridge(p, d) {
    var c = ['#7c4a48', '#5f3a40'];
    [[96, 60, 24], [66, 84, 27], [36, 70, 23], [10, 88, 26]].forEach(function (q, i) { var x = d * q[0]; if (i === 3 && d < 0) x = -14; if (i === 3 && d > 0) x = 14; p.poly([x - q[2], 8, x - q[2] * .5, -q[1] * .62, x - q[2] * .28, -q[1] * .58, x, -q[1], x + q[2] * .3, -q[1] * .6, x + q[2] * .55, -q[1] * .66, x + q[2], 8], c[i % 2], { edge: 1.3 }).poly([x, -q[1], x + q[2] * .3, -q[1] * .6, x + q[2] * .55, -q[1] * .66, x + q[2], 8, x + 3, 8, x - 2, -q[1] * .4], mix(c[i % 2], INK, .32), { edge: 0, flat: 1 }).poly([x - 5, -q[1] * .82, x, -q[1], x + 5, -q[1] * .85, x + 1.5, -q[1] * .74, x - 2, -q[1] * .78], '#ff9a4a', { edge: 0, flat: 1 }); });
  }
  function vent(p) { p.poly([-15, 4, -11, -8, -7, -19, 7, -21, 12, -8, 16, 4], '#6b4448', { edge: 1.2 }).poly([7, -21, 12, -8, 16, 4, 5, 4], '#4a3038', { edge: 0, flat: 1 }).oval(0, -19, 7, 2.6, '#ffb04a', { edge: .6 }).poly([-5, -18, 5, -18, 7, 6, -7, 6], '#ff6a24', { edge: 0, flat: 1 }).poly([-2, -18, 2, -18, 3, 6, -3, 6], '#ffd45e', { edge: 0, flat: 1 }); T.smoke(p, -1, -25); }
  function steam(p) { p.oval(0, 2, 22, 5, 'rgba(236,252,246,.8)', { edge: 0, flat: 1 }); T.clump(p, [[-13, -3, 6], [-4, -7, 7], [7, -5, 7], [15, -1, 5], [-1, -14, 5], [6, -19, 3.4]], '#fbf3e6', 1.2); T.clump(p, [[-11, 0, 4], [2, -1, 5], [12, 1, 3.6]], '#d9d2dc', 0); }
  function lava(g, M, line) {
    var k = M.U, w = 6.2 * k;
    g.save(); g.lineJoin = 'round';
    ribbon(g, line, w, 3); g.strokeStyle = '#3b2228'; g.lineWidth = 7 * k; g.stroke(); g.strokeStyle = '#ffcf6a'; g.lineWidth = 1.8 * k; g.stroke();
    g.fillStyle = '#ff5a1e'; g.fill(); ribbon(g, line, w * .62, 8); g.fillStyle = '#ff8f2e'; g.fill(); ribbon(g, line, w * .24, 5); g.fillStyle = '#ffe07a'; g.fill();
    line.forEach(function (q, i) { if (i % 5 !== 2) return; g.save(); g.translate(q[0] + (hash(i) - .5) * w * 1.3, q[1]); g.rotate(hash(i + 3)); g.beginPath(); g.moveTo(-2.4 * k, 0); g.lineTo(-.6 * k, -1.7 * k); g.lineTo(2.2 * k, -.4 * k); g.lineTo(.8 * k, 1.5 * k); g.closePath(); g.fillStyle = '#5a2a24'; g.fill(); g.restore(); });
    // Every road still crosses: a stone arch wherever the two meet.
    crossings(M, line, w * 2.3).forEach(function (r) { g.lineCap = 'butt'; g.save(); g.shadowColor = 'rgba(24,14,36,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 4; T.stroke(g, r, INK, 17 * k); g.restore(); T.stroke(g, r, CARD, 15.4 * k); T.stroke(g, r, '#7c5a58', 13 * k); T.stroke(g, r, '#f3d3a0', 8.6 * k); T.stroke(g, r, 'rgba(90,50,44,.5)', 8.6 * k, [1 * k, 3.2 * k]); });
    g.restore();
  }

  // ---- Frostveil: snow, glass and pale timber ----------------------------------------------------------------------------------

  var SNOW = '#fdfeff', GLASS = '#a9dcf2', DEEP = '#4f79b8', PINE = '#8a6a58';
  /** Snow lying on a roof line from (x1, y1) to (x2, y2), sagging between its drips. */
  function drift(p, x1, y1, x2, y2, h, n) {
    p.path(function (g) { g.moveTo(x1, y1); g.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - h * 1.1, x2, y2); for (var i = n; i > 0; i--) { var a = i / n, c = (i - 1) / n, q = h * (.5 + .6 * hash(i * 3 + n)); g.quadraticCurveTo(x1 + (x2 - x1) * (a + c) / 2, y1 + (y2 - y1) * (a + c) / 2 + q * 1.9, x1 + (x2 - x1) * c, y1 + (y2 - y1) * c); } }, SNOW, [x1, Math.min(y1, y2) - h, x2, Math.max(y1, y2) + h], { edge: .8 });
  }
  /** One tall prism of ice, its lit face to the left. */
  function prism(p, x, y, w, h, c, lean) { var t = x + (lean || 0); p.poly([x - w / 2, y, t - w / 2, y - h * .84, t, y - h, t + w / 2, y - h * .8, x + w / 2, y], c, { edge: 1.1 }).poly([t, y - h, t + w / 2, y - h * .8, x + w / 2, y, x + w * .1, y, t + w * .06, y - h * .78], mix(c, DEEP, .38), { edge: 0, flat: 1 }).poly([x - w * .32, y - 2, t - w * .32, y - h * .8, t - w * .12, y - h * .86, x - w * .14, y - 2], mix(c, '#ffffff', .55), { edge: 0, flat: 1 }); }
  var FROST = {
    temple: function (p, s, st) {   // Glacier Temple: a crown of ice standing on two broad steps
      prism(p, -42, 0, 15, 52, '#8fc6ea', -6); prism(p, 42, 0, 15, 52, '#8fc6ea', 6); prism(p, -27, -2, 17, 78, '#a9dcf2', -4); prism(p, 27, -2, 17, 78, '#a9dcf2', 4); prism(p, -11, -4, 17, 96, '#c4ebf8', -1); prism(p, 11, -4, 17, 92, '#b4e2f6', 1);
      p.steps(0, 0, 92, 12, 2, '#dcebf8').rect(-29, -45, 58, 34, '#e9f5fc', { edge: 1.3 }); [-28, -14, 7, 21].forEach(function (x) { p.rect(x, -45, 7, 34, '#c7e2f4', { edge: .6 }); });
      p.poly([-35, -45, 0, -64, 35, -45], '#8db8e2', { edge: 1.3 }); drift(p, -36, -45, 0, -65, 6, 3); drift(p, 0, -65, 36, -45, 6, 3);
      p.poly([0, -58, 5, -51.5, 0, -46.5, -5, -51.5], st === 'shut' ? '#7fa6cf' : '#8ff0ff', { edge: .8 }); T.doors(p, 0, -11, 19, 27, '#3f69ad', st); T.pips(p, 0, -5, st === 'shut' ? st : st);
    },
    shop: function (p) {   // a dome of snow blocks with a glass shopfront
      p.path(function (g) { g.moveTo(-29, 0); g.bezierCurveTo(-30, -48, 26, -52, 27, 0); g.closePath(); }, '#e6f2fb', [-29, -40, 27, 0], { edge: 1.5 });
      p.g.save(); p.g.strokeStyle = 'rgba(94,132,184,.5)'; p.g.lineWidth = 1; [[-9, 25], [-19, 21], [-28, 14]].forEach(function (r) { p.g.beginPath(); p.g.moveTo(-r[1] - 2, r[0]); p.g.quadraticCurveTo(-1, r[0] - 5, r[1], r[0]); p.g.stroke(); }); [[-18, -1], [-9, -10], [-16, -20], [8, -20], [16, -10], [-2, -29], [20, -1]].forEach(function (q) { p.g.beginPath(); p.g.moveTo(q[0], q[1]); p.g.lineTo(q[0] + 1, q[1] - 8); p.g.stroke(); }); p.g.restore();
      p.path(function (g) { g.moveTo(-17, -4); g.lineTo(-17, -14); g.quadraticCurveTo(-7, -23, 4, -14); g.lineTo(4, -4); g.closePath(); }, p.lit ? '#ffe07a' : '#4f6fa4', [-17, -20, 4, -4], { edge: .9 }).rect(-20, -6, 27, 6, PINE, { edge: .7 }); [[-14, '#e2555a'], [-8, '#5ab0d0'], [-2, '#f0b83c']].forEach(function (f) { p.rect(f[0] - 2.4, -11, 4.8, 5, f[1], { edge: .4 }); });
      p.arch(16, 0, 15, 21, '#c7e2f4', { edge: .8 }).arch(16, 0, 10, 17, DEEP, { edge: .4 }); T.awning(p, -21, -16, 29, 6, '#4f9ad0', '#ffffff');
      p.line([-6, -37, -6, -45], PINE, 1.6); T.board(p, -6, -48, 7.4, '#ffffff', function (x, y, r) { p.g.save(); p.g.translate(x, y); K.glyph(p.g, 'ice', r, '#4f79b8'); p.g.restore(); });
    },
    broker: function (p) {   // a glasshouse: warm inside, the snow kept out
      p.rect(-26, -8, 52, 8, PINE, { edge: 1 }).path(function (g) { g.moveTo(-24, -7); g.lineTo(-24, -20); g.bezierCurveTo(-22, -50, 22, -50, 24, -20); g.lineTo(24, -7); g.closePath(); }, p.lit ? '#ffeeb4' : '#cfeefa', [-24, -44, 24, -7], { edge: 1.5 });
      [[-10, -12, '#fff7e2'], [0, -10, '#ffd7c4'], [11, -12, '#d8f0c8']].forEach(function (e) { p.oval(e[0], e[1], 5, 6.4, e[2], { edge: .6 }); });
      p.g.save(); p.g.strokeStyle = '#ffffff'; p.g.lineWidth = 1.7; p.g.beginPath(); p.g.moveTo(-24, -20); p.g.lineTo(24, -20); p.g.moveTo(0, -42); p.g.lineTo(0, -7); p.g.moveTo(-2, -42); p.g.quadraticCurveTo(-14, -34, -12, -7); p.g.moveTo(2, -42); p.g.quadraticCurveTo(14, -34, 12, -7); p.g.stroke(); p.g.restore();
      p.path(function (g) { g.moveTo(-19, -31); g.bezierCurveTo(-12, -46, 12, -46, 19, -31); g.quadraticCurveTo(12, -34, 8, -37); g.quadraticCurveTo(2, -33, -4, -37); g.quadraticCurveTo(-11, -32, -19, -31); }, SNOW, [-19, -44, 19, -31], { edge: .8 }).circ(0, -46, 3, '#e2555a', { edge: .6 }); T.board(p, 25, -24, 8.6, '#ffffff', function (x, y, r) { T.paw(p, x, y, r, '#4f79b8'); });
    },
    trader: function (p) {   // a long sled under a striped cover, lantern at the prow
      p.path(function (g) { g.moveTo(-28, 1); g.lineTo(24, 1); g.bezierCurveTo(35, 1, 36, -12, 28, -14); g.lineTo(27, -11); g.bezierCurveTo(31, -9, 30, -3, 23, -3); g.lineTo(-28, -3); g.closePath(); }, '#c9d6e6', [-28, -14, 36, 1], { edge: 1 }); [-19, -2, 15].forEach(function (x) { p.rect(x - 1.4, -9, 2.8, 8, PINE, { edge: .3 }); });
      p.poly([-29, -16, 27, -16, 23, -7, -26, -7], '#b5574e', { edge: 1.2 }).line([-27, -12, 25, -12], '#ffd9a0', 1.1);
      p.path(function (g) { g.moveTo(-26, -15); g.bezierCurveTo(-29, -44, 13, -46, 14, -15); g.closePath(); }, '#f4faff', [-26, -40, 14, -15], { edge: 1.4 }); [[-20, -11], [-4, 5]].forEach(function (q) { p.path(function (g) { g.moveTo(q[0], -15); g.quadraticCurveTo(q[0] - 1, -30, q[0] + 5, -35.5); g.lineTo(q[1] + 1, -36.5); g.quadraticCurveTo(q[1] - 2, -30, q[1], -15); g.closePath(); }, '#5a9fd4', null, { edge: 0, flat: 1 }); });
      T.crate(p, 20, -15, 4, ['#e2555a', '#ffd45e']); p.line([28, -14, 30, -32, 25, -34], PINE, 1.5); p.g.save(); if (p.lit) { p.g.shadowColor = '#ffb732'; p.g.shadowBlur = 14; } p.rect(22, -33, 5, 6.6, '#ffd45e', { edge: .6 }); p.g.restore();
    },
    home: function (p) {   // steep timber, so the snow slides off
      p.rect(9, -45, 6, 14, '#93a2bd', { edge: .7 }); T.smoke(p, 12, -50); p.rect(-17, -15, 34, 15, '#c99a78', { edge: 1 }); [-10, -5].forEach(function (y) { p.line([-16, y, 16, y], '#a87a5c', .9); });
      p.poly([-25, -12, 0, -45, 25, -12], '#4a6fae', { edge: 1.4 }); drift(p, -26, -12, 0, -46, 7, 3); drift(p, 0, -46, 26, -12, 7, 3); p.circ(0, -23, 4.4, p.lit ? '#ffe07a' : '#3f4f7a', { edge: .8 }); T.door(p, -5, 0, 9, 13, '#b5574e'); p.win(9, -4, 7, 7, true);
      [-20, -13, 14, 21].forEach(function (x, i) { p.poly([x - 1.4, -12, x + 1.4, -12, x, -5 - (i % 2) * 2], '#c4ebf8', { edge: 0, flat: 1 }); }); K.SCENERY.fir && (p.g.save(), p.g.translate(-25, 2), p.g.scale(.5, .5), K.SCENERY.fir(p, ['#3f6f74', '#6a9a98', '#ffffff'], 0), p.g.restore());
    },
    gate: function (p) {   // two blades of river ice leaning together
      [-1, 1].forEach(function (d) { p.poly([d * 38, 2, d * 30, -30, d * 4, -52, d * 2, -40, d * 17, -26, d * 20, 2], d < 0 ? '#b4e2f6' : '#8dbfe6', { edge: 1.4 }).poly([d * 34, 0, d * 27, -29, d * 9, -45, d * 24, -27, d * 28, 0], '#ffffff', { edge: 0, flat: 1 }); prism(p, d * 39, 2, 10, 25, '#a9dcf2', d * 3); });
      p.poly([0, -58, 6, -48, 0, -38, -6, -48], '#e9f9ff', { edge: 1 }); drift(p, -44, 3, -16, 3, 5, 3); drift(p, 16, 3, 44, 3, 5, 3);
      p.line([0, -38, 0, -33], DEEP, 1.2); p.g.save(); p.g.shadowColor = '#ffb732'; p.g.shadowBlur = p.lit ? 20 : 8; p.poly([-4, -33, 4, -33, 5, -24, -5, -24], '#ffd45e', { edge: .7 }); p.g.restore();
    }
  };
  function riverLine(M) {
    if (M.river) return M.river;
    return (M.river = K.spline(M.wide ? [on(M, .60, .03), on(M, .57, .20), on(M, .655, .40), on(M, .67, .62), on(M, .60, .80), on(M, .64, .97)].concat() : [on(M, .60, .02), on(M, .625, .17), on(M, .535, .335), on(M, .68, .47), on(M, .735, .645), on(M, .60, .775), on(M, .30, .80), on(M, .15, .85), on(M, .03, .93)]));
  }
  /** Where the river spreads into a lake somebody skates on. */
  function lake(M) { var k = M.U, c = onLand(M, M.wide ? on(M, .69, .56) : on(M, .77, .655), 66 * k); return crag(T.blob(c[0], c[1], (M.wide ? 58 : 62) * k, (M.wide ? 40 : 38) * k, 19), 2, .08, 4); }
  Art.realm('ice', {
    kit: FROST,
    seeds: { tall: { temple: [.31, .265], home: [.83, .235], shop: [.155, .455], trader: [.845, .47], knight: [.425, .655], broker: [.80, .845], gate: [.47, .93] },
      wide: { temple: [.25, .40], home: [.45, .30], shop: [.45, .60], trader: [.86, .40], knight: [.235, .80], broker: [.85, .76], gate: [.50, .925] } },
    ground: function (g, M, dpr) {
      var k = M.U, u = M.u, b = M.book, land = { pts: M.land, c: M.c }, A = M.at, W = T.warp(M), pins = M.list.area.atlas.pins, size = M.list.area.width, river = riverLine(M), pond = lake(M), skin = ['#7f93bf', '#f3e8d2', 'rgba(130,120,140,.5)', '#dfe6f0'];
      M.kept = []; river.forEach(function (q, i) { if (i % 2 === 0) M.kept.push({ x: q[0] - 13 * k, y: q[1] - 11 * k, w: 26 * k, h: 24 * k }); }); var px = pond.map(function (q) { return q[0]; }), py = pond.map(function (q) { return q[1]; }); M.kept.push({ x: Math.min.apply(0, px), y: Math.min.apply(0, py) - 3 * k, w: Math.max.apply(0, px) - Math.min.apply(0, px), h: Math.max.apply(0, py) - Math.min.apply(0, py) + 6 * k });
      return T.surf(g, M, dpr, land.pts).concat([
        function () {   // floes broken off the shore, then the shelf itself
          g.save(); K.bookClip(g, M.L); g.clip();
          for (var i = 0; i < 26; i++) { var t = i / 26 * TAU, q = land.pts[Math.floor(i / 26 * land.pts.length)], x = q[0] + Math.cos(t) * (8 + hash(i) * 9) * u, y = q[1] + Math.sin(t) * (9 + hash(i + 4) * 12) * u + 5 * u, r = (3 + hash(i + 7) * 5) * u; K.trace(g, crag(T.blob(x, y, r, r * .55, i, 9), 1, .3, i), 0, 1.6 * u); g.fillStyle = '#6f9ccc'; g.fill(); K.trace(g, crag(T.blob(x, y, r, r * .55, i, 9), 1, .3, i)); g.fillStyle = '#eef8fe'; g.fill(); } g.restore();
          T.sheet(g, land.pts, 17, '#6f8fc4', '#eaf4fc', '#ffffff', u, dpr);
        },
        function () {   // snow in low drifts, one sheet on another
          g.save(); K.trace(g, land.pts); g.clip(); [[A.temple.x, A.temple.y - 18 * k, 92, 58, 5], [A.home.x, A.home.y - 12 * k, 54, 34, 4], [A.shop.x + 10 * k, A.shop.y - 6 * k, 62, 32, 4], [A.trader.x, A.trader.y - 8 * k, 56, 30, 4], [A.broker.x, A.broker.y - 6 * k, 56, 32, 4], [A.knight.x, A.knight.y - 12 * k, 90, 44, 5]].forEach(function (q, n) { T.sheet(g, T.blob(K.clamp(q[0], b.x + (q[2] * .8) * k, b.x + b.w - q[2] * .8 * k), Math.max(q[1], b.y + q[3] * k + 12 * u), q[2] * k, q[3] * k, n * 7 + 3), q[4], '#8fa9d6', '#f6fbff', '#ffffff', u, dpr); }); g.restore();
        },
        function () {
          g.save(); K.trace(g, land.pts); g.clip(); g.lineJoin = 'round';
          ribbon(g, river, 9 * k, 4); g.strokeStyle = '#7d9fd0'; g.lineWidth = 6 * k; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 3.4 * k; g.stroke(); g.fillStyle = '#5db4e2'; g.fill();
          K.trace(g, pond, 0, -2.5 * k); g.strokeStyle = '#7d9fd0'; g.lineWidth = 6 * k; g.stroke(); K.trace(g, pond); g.strokeStyle = '#ffffff'; g.lineWidth = 3.4 * k; g.stroke(); g.fillStyle = '#5db4e2'; g.fill(); ribbon(g, river, 8 * k, 4); g.fill();
          g.restore();
        },
        function () { T.pier(g, M); T.pave(g, M, dpr, skin); timber(g, M, crossings(M, river, 15 * k), dpr); T.plaza(g, A.knight.x, A.knight.y - 3 * k, 50 * k, ['#7f93bf', '#eef6fc', 'rgba(110,140,190,.5)'], 'ice', dpr); },
        function () { yards(); },
        function () { T.grow(g, M, dpr, land.pts, [['fir', ['#3f6f74', '#6a9a98', '#ffffff'], 7, 1], ['fir', ['#527f92', '#86afb6', '#ffffff'], 4, .84], ['peak', ['#8da2d4', '#c3d0ee', '#ffffff'], 2, .8], ['rock', ['#8c9cc4', '#c3d0ee', '#ffffff'], 2, .72]], { seed: 37, cap: 92, tries: 1300, room: 11.5 }); },
        function () { K.closeBook(g, M.L); }
      ]);
      /** The real slalom, depot, caverns and hamlets: drawn, never named. */
      function yards() {
        var taken = T.boxes(M);
        function put(pin, w, h, draw) { var p = W(pin[0] / size, pin[1] / size), dx = [0, 14, -14, 26, -26, 0, 0, 38, -38], dy = [0, 0, 0, 0, 0, 15, -15, 9, 9]; for (var i = 0; i < 9; i++) { var x = K.clamp(p[0] + dx[i] * k, b.x + (w / 2 + 18) * k, b.x + b.w - (w / 2 + 18) * k), y = p[1] + dy[i] * k; if (T.clear(M, x, y, w * k, h * k, taken.concat(M.kept)) && K.inside(land.pts, x, y + 6 * k)) { M.kept.push({ x: x - w * k / 2, y: y - h * k, w: w * k, h: h * k + 3 }); g.save(); g.translate(x, y); g.scale(k, k); draw(K.pen(g, dpr * k, { edge: 1.1 })); g.restore(); return; } } }
        put(pins.M, 34, 22, function (p) { p.path(function (g) { g.moveTo(-16, 0); g.bezierCurveTo(-8, -4, -12, -12, 0, -12); g.bezierCurveTo(10, -12, 6, -20, 16, -20); g.lineTo(18, -14); g.bezierCurveTo(12, -14, 14, -5, 2, -5); g.bezierCurveTo(-4, -5, -4, 2, -12, 3); g.closePath(); }, '#c4dff2', [-16, -20, 18, 3], { edge: .8 }); [[-13, -6, '#e2555a'], [4, -13, '#5a9fd4'], [15, -4, '#e2555a']].forEach(function (f) { p.flag(f[0], f[1] + 5, 13, f[2]); }); });
        put(pins.X, 34, 22, function (p) { p.rect(-15, -13, 30, 13, '#93a2bd').poly([-18, -12, 0, -21, 18, -12], '#4a6fae'); drift(p, -18, -12, 18, -12, 5, 5); p.rect(-6, -9, 12, 9, '#6a5a6a', { edge: .6 }).line([-6, -9, 6, 0], '#c9d6e6', 1).line([6, -9, -6, 0], '#c9d6e6', 1); });
        put(pins.B, 40, 28, function (p) { p.poly([-19, 0, -15, -15, -6, -26, 6, -23, 15, -13, 20, 0], '#a9bfe6').poly([6, -23, 15, -13, 20, 0, 8, 0], '#7d97cc', { edge: 0, flat: 1 }).arch(-2, 0, 15, 15, '#33426e'); drift(p, -15, -15, 8, -22, 6, 3); [-7, -2, 3].forEach(function (x) { p.poly([x - 1.4, -13, x + 1.4, -13, x, -7], '#e9f9ff', { edge: 0, flat: 1 }); }); });
        [pins.T, pins.U].forEach(function (pin) { put(pin, 38, 24, function (p) { [[-10, -3], [9, 0]].forEach(function (h) { p.g.save(); p.g.translate(h[0], h[1]); p.house(0, 0, 14, 9, '#c99a78', '#4a6fae'); drift(p, -10, -9, 10, -9, 5, 3); p.g.restore(); }); }); });
      }
    },
    extras: function (M, list) {
      var k = M.U, b = M.book, u = M.u, pond = lake(M), a = M.at;
      // A hand of blades opens behind the temple, the middle ones first.
      [[-2, .3], [2, .3], [-1, .1], [1, .1]].forEach(function (q) { list.push({ key: 'blade' + q[0], x: a.temple.x + q[0] * 27 * k, y: a.temple.y - 20 * k, box: [-34, -112, 34, 8], size: [0, 0], bare: false, fan: q[0] * .22, wait: q[1], order: 1 + Math.abs(q[0]) * -.1, draw: function (p) { blade(p, q[0]); } }); });
      // Clear blue sheets: the lake's own ice, and one long pane from each side. Whatever lies beneath shows through.
      var xs = pond.map(function (q) { return q[0]; }), ys = pond.map(function (q) { return q[1]; });
      list.push({ key: 'pane', x: Math.min.apply(0, xs), y: Math.min.apply(0, ys), bare: true, slide: 1, wait: .5, order: 3, size: [0, 0], page: [Math.min.apply(0, xs) - 6 * k, Math.min.apply(0, ys) - 6 * k, Math.max.apply(0, xs) + 6 * k, Math.max.apply(0, ys) + 6 * k], draw: function (g) { ice(g, M, pond); } });
      [[-1, .60], [1, .33]].forEach(function (q) {
        var p = M.sheet, d = q[0], x = d < 0 ? p.x + 4 * u : p.x + p.w - 4 * u, y = p.y + p.h * (M.wide ? q[1] + .08 : q[1]), w = (M.wide ? 74 : 40) * k, h = 92 * k;
        list.push({ key: 'sheet' + d, edge: true, x: x, y: y, bare: true, slide: d, wait: .1, order: 1e5, size: [0, 0], page: d < 0 ? [x, y - h, x + w, y + h] : [x - w, y - h, x, y + h], draw: function (g) { acetate(g, x, y, -d * w, h, M.u); } });
      });
    }
  });
  /** Timber bridges wherever a street meets the ice. */
  function timber(g, M, runs, dpr) {
    var k = M.U;
    runs.forEach(function (r) { g.save(); g.lineCap = 'butt'; g.lineJoin = 'round'; g.shadowColor = 'rgba(24,24,70,.5)'; g.shadowBlur = 4 * k * dpr; g.shadowOffsetY = 3 * k * dpr; T.stroke(g, r, INK, 15 * k); g.shadowColor = 'transparent'; T.stroke(g, r, CARD, 13.6 * k); T.stroke(g, r, '#8a5a3c', 11.4 * k); T.stroke(g, r, '#c98f5c', 9.4 * k); T.stroke(g, r, '#8a5a3c', 9.4 * k, [.9 * k, 2.8 * k]); g.restore(); });
  }
  function blade(p, n) { var d = n < 0 ? -1 : 1, h = Math.abs(n) > 1 ? 74 : 98, x = 0, l = d * (Math.abs(n) > 1 ? 21 : 9); p.poly([-11, 6, l - 9, -h * .74, l + d * 2, -h, l + 9, -h * .7, 11, 6], Math.abs(n) > 1 ? '#8dbfe6' : '#a3d3f0', { edge: 1.3 }).poly([l + d * 2, -h, l + 9, -h * .7, 11, 6, 2, 6, l + 1, -h * .66], '#6a9fd4', { edge: 0, flat: 1 }).poly([-7, 4, l - 6, -h * .7, l - 2, -h * .8, -3, 4], '#e4f7ff', { edge: 0, flat: 1 }); }
  function ice(g, M, pond) {
    var k = M.U, i, j, walks = [];
    T.streets(M).main.forEach(function (r) { var run = null; r.forEach(function (q) { if (K.inside(pond, q[0], q[1])) { if (!run) walks.push(run = []); run.push(q); } else run = null; }); });
    K.trace(g, pond); g.fillStyle = 'rgba(200,240,255,.55)'; g.fill(); g.save(); g.clip();
    var c = pond.reduce(function (s, p) { return [s[0] + p[0] / pond.length, s[1] + p[1] / pond.length]; }, [0, 0]); g.lineCap = 'round';
    for (i = 0; i < 7; i++) { var a = i / 7 * TAU + .4, pts = [[c[0] - 12 * k, c[1] + 4 * k]], x = pts[0][0], y = pts[0][1]; for (j = 0; j < 5; j++) { a += (hash(i * 5 + j) - .5) * .8; x += Math.cos(a) * 15 * k; y += Math.sin(a) * 8 * k; pts.push([x, y]); } T.stroke(g, pts, 'rgba(70,120,190,.55)', 1.6 * k); g.save(); g.translate(0, 1.2 * k); T.stroke(g, pts, 'rgba(255,255,255,.95)', 1 * k); g.restore(); }
    [[-26, -10, 20], [14, 9, 26], [22, -14, 12]].forEach(function (s) { g.beginPath(); g.ellipse(c[0] + s[0] * k, c[1] + s[1] * k, s[2] * k, 2 * k, -.35, 0, TAU); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); }); g.restore();
    [[8, 3, 13], [8, 3, 9]].forEach(function (q) { g.beginPath(); g.ellipse(c[0] + q[0] * k, c[1] + q[1] * k, q[2] * k, q[2] * .42 * k, 0, .4, 5.4); g.strokeStyle = '#ffffff'; g.lineWidth = 1.3 * k; g.stroke(); });   // somebody's skates
    timber(g, M, walks.filter(function (r) { return r.length > 1; }), 1);   // the street goes over the ice, not under it
  }
  /** Long panes of clear blue film pinned at the page edge, all lying the same way, darker where two overlap. */
  function acetate(g, x, y, w, h, u) {
    [[-.52, .78, .30], [.02, 1, .36], [.5, .7, .30]].forEach(function (q) {
      var cy = y + q[0] * h, len = w * q[1], r = h * q[2], up = h * .30;
      g.beginPath(); g.moveTo(x, cy - r * .35); g.lineTo(x + len * .62, cy - r * .55 - up * .6); g.lineTo(x + len, cy - up * 1.1); g.lineTo(x + len * .7, cy + r * .55 - up * .5); g.lineTo(x, cy + r); g.closePath();
      g.fillStyle = 'rgba(92,176,232,.46)'; g.fill(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.7 * u; g.stroke();
      g.beginPath(); g.moveTo(x, cy + r * .05); g.lineTo(x + len * .62, cy - r * .25 - up * .58); g.lineTo(x + len * .8, cy - up * .75); g.lineTo(x, cy + r * .4); g.closePath(); g.fillStyle = 'rgba(255,255,255,.42)'; g.fill();
    });
  }

  // ---- Zephyr Reach: timber, sailcloth and rope --------------------------------------------------------------------------------

  var SAIL = '#fff6e0', TEAL = '#3f93a0', CORAL = '#e8744c', TIMBER = '#a87146', LIME = '#e9d7a6';
  function kite(p, x, y, s, a, c1, c2) {
    p.g.save(); p.g.translate(x, y); p.g.rotate(a);
    p.poly([0, -15 * s, 10 * s, -2 * s, 0, 16 * s, -10 * s, -2 * s], c1, { edge: 1.1 }).poly([0, -15 * s, 10 * s, -2 * s, 0, -2 * s], c2, { edge: 0, flat: 1 }).poly([0, -2 * s, 0, 16 * s, -10 * s, -2 * s], c2, { edge: 0, flat: 1 }).line([0, -15 * s, 0, 16 * s], SAIL, .9).line([-10 * s, -2 * s, 10 * s, -2 * s], SAIL, .9);
    p.g.restore();
  }
  function bunting(p, x1, y1, x2, y2, sag, n) { p.g.beginPath(); p.g.moveTo(x1, y1); p.g.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag * 2, x2, y2); p.g.strokeStyle = '#6b4a34'; p.g.lineWidth = .9; p.g.stroke(); for (var i = 0; i < n; i++) { var t = (i + .5) / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t + sag * 4 * t * (1 - t); p.poly([x - 2.6, y, x + 2.6, y, x, y + 5.4], [CORAL, '#ffd45e', TEAL][i % 3], { edge: .4 }); } }
  var GALE = {
    temple: function (p, s, st) {   // Skyspire Temple: a needle of a tower with rings that turn round it
      p.path(function (g) { g.moveTo(-34, 0); g.quadraticCurveTo(-16, -14, -15, -30); g.lineTo(15, -30); g.quadraticCurveTo(16, -14, 34, 0); g.closePath(); }, LIME, [-34, -30, 34, 0], { edge: 1.4 }).bricks(-20, -2, 40, 24);
      p.poly([-14, -28, -9, -82, 9, -82, 14, -28], '#f6ead0', { edge: 1.4 }).poly([4, -28, 3, -82, 9, -82, 14, -28], '#d6bf90', { edge: 0, flat: 1 });
      [[-38, 26, 7], [-58, 21, 6], [-76, 16, 5]].forEach(function (q, i) { p.path(function (g) { g.ellipse(0, q[0], q[1], q[2], 0, 0, TAU); g.ellipse(0, q[0] - 1, q[1] - 5, q[2] - 2.6, 0, 0, TAU, true); }, [TEAL, CORAL, TEAL][i], [-q[1], q[0] - q[2], q[1], q[0] + q[2]], { edge: .9 }); var t = q[0] / -100, w = 14 - 5 * (-(q[0]) - 28) / 54; p.poly([-w, q[0] - 1, -w + .5, q[0] - 9, w - .5, q[0] - 9, w, q[0] - 1], '#f6ead0', { edge: 0, flat: 1 }); });
      p.cone(0, -82, 26, 24, TEAL).line([0, -106, 0, -114], '#6b4a34', 1.6).poly([0, -115, 13, -112, 0, -107], CORAL, { edge: .6 });
      [-1, 1].forEach(function (d) { p.path(function (g) { g.moveTo(d * 13, -34); g.quadraticCurveTo(d * 34, -52, d * 48, -46); g.quadraticCurveTo(d * 42, -40, d * 46, -35); g.quadraticCurveTo(d * 36, -33, d * 38, -26); g.quadraticCurveTo(d * 26, -27, d * 13, -22); g.closePath(); }, SAIL, [-48, -50, 48, -22], { edge: 1.2 }).line([d * 15, -30, d * 44, -44], '#c9b48a', 1).line([d * 15, -27, d * 42, -35], '#c9b48a', 1).line([d * 15, -25, d * 34, -28], '#c9b48a', 1); });
      p.win(0, -63, 4.4, 9).win(0, -44, 4.4, 8); T.doors(p, 0, 0, 17, 24, '#2f6f7c', st); T.pips(p, 0, -31.5, st);
    },
    shop: function (p) {   // a loft under one great kite, everything for sale tied down
      [-19, -7, 7, 19].forEach(function (x) { p.line([x, 1, x * .94, -11], '#7c5436', 2.4); });
      p.rect(-23, -30, 46, 22, LIME, { edge: 1.2 }); [-23, -11.5, 0, 11.5].forEach(function (x) { p.line([x, -9, x, -29], '#cdb27a', .8); }); p.rect(-26, -10, 52, 3.4, TIMBER, { edge: .5 });
      p.rect(-18, -25, 18, 12, p.lit ? '#ffe07a' : '#4a5a6a', { edge: .7 }); [[-14, CORAL], [-9, '#ffd45e'], [-4, TEAL]].forEach(function (f, i) { kite(p, f[0], -18, .32, .2 * (i - 1), f[1], SAIL); }); T.door(p, 12, -10, 10, 15, '#2f6f7c'); p.poly([8, -7, 16, -7, 19, 1, 5, 1], '#c98f58', { edge: .5 });
      p.poly([-33, -29, 0, -56, 33, -29, 0, -23], CORAL, { edge: 1.4 }).poly([0, -56, 33, -29, 0, -23], '#ffd45e', { edge: 0, flat: 1 }).line([0, -56, 0, -23], SAIL, 1.3).line([-33, -29, 0, -33, 33, -29], SAIL, 1.3); bunting(p, -33, -28, -26, -4, -3, 3); bunting(p, 33, -28, 27, -4, -3, 3);
    },
    broker: function (p) {   // a balloon at its mooring, with young Siegelings looking out of the basket
      p.path(function (g) { g.moveTo(-6, -19); g.bezierCurveTo(-26, -34, -23, -62, 0, -62); g.bezierCurveTo(23, -62, 26, -34, 6, -19); g.closePath(); }, SAIL, [-22, -62, 22, -19], { edge: 1.5 });
      p.path(function (g) { g.moveTo(-6, -19); g.bezierCurveTo(-26, -34, -23, -62, 0, -62); g.bezierCurveTo(-13, -58, -13, -34, -3, -19); g.closePath(); }, TEAL, null, { edge: 0, flat: 1 }).path(function (g) { g.moveTo(6, -19); g.bezierCurveTo(26, -34, 23, -62, 0, -62); g.bezierCurveTo(13, -58, 13, -34, 3, -19); g.closePath(); }, '#2f7785', null, { edge: 0, flat: 1 });
      p.circ(0, -43, 8, SAIL, { edge: .6 }); T.paw(p, 0, -43, 6, '#2f7785'); p.line([-6, -19, -8, -11], '#6b4a34', 1).line([6, -19, 8, -11], '#6b4a34', 1);
      [[-4, '#fff7e2'], [4, '#ffd9a0']].forEach(function (e) { p.oval(e[0], -11, 4, 5, e[1], { edge: .5 }); }); p.poly([-10, -10, 10, -10, 8, 1, -8, 1], TIMBER, { edge: 1.1 }).line([-9, -6, 9, -6], '#d9a566', 1.2).line([-8.4, -2, 8.4, -2], '#d9a566', 1.2); p.line([-9, 0, -22, 2], '#6b4a34', 1).line([9, 0, 22, 2], '#6b4a34', 1).rect(-24, -3, 3, 6, '#7c5436', { edge: .4 }).rect(21, -3, 3, 6, '#7c5436', { edge: .4 });
    },
    trader: function (p) {   // a land yacht: the shop goes where the wind does
      p.line([-1, -14, -1, -54], '#7c5436', 2.4); p.path(function (g) { g.moveTo(1, -52); g.quadraticCurveTo(30, -40, 27, -17); g.lineTo(1, -17); g.closePath(); }, SAIL, [1, -52, 28, -17], { edge: 1.3 }).path(function (g) { g.moveTo(1, -41); g.quadraticCurveTo(18, -38, 25, -31); g.lineTo(27, -23); g.quadraticCurveTo(14, -30, 1, -31); g.closePath(); }, CORAL, null, { edge: 0, flat: 1 });
      p.path(function (g) { g.moveTo(-4, -48); g.quadraticCurveTo(-22, -32, -26, -16); g.lineTo(-4, -18); g.closePath(); }, TEAL, [-26, -48, -4, -16], { edge: 1.1 }).poly([-1, -54, 9, -57, -1, -60], CORAL, { edge: .5 });
      p.path(function (g) { g.moveTo(-31, -15); g.lineTo(30, -15); g.quadraticCurveTo(27, -5, 18, -5); g.lineTo(-20, -5); g.quadraticCurveTo(-28, -6, -31, -15); }, TIMBER, [-31, -15, 30, -5], { edge: 1.3 }).line([-28, -11, 27, -11], '#d9a566', 1.2); [[-20, CORAL], [-13, '#ffd45e'], [14, TEAL], [21, '#ffd45e']].forEach(function (c) { p.rect(c[0] - 2.6, -20, 5.2, 5.4, c[1], { edge: .4 }); });
      [-16, 14].forEach(function (x) { p.circ(x, -3, 5.6, '#7c5436', { edge: .9 }).circ(x, -3, 3.4, '#e9c98a', { edge: 0, flat: 1 }).circ(x, -3, 1.2, '#7c5436', { edge: 0, flat: 1 }); });
    },
    home: function (p) {   // a round house on legs with a fan on the roof
      [-12, 0, 12].forEach(function (x) { p.line([x * 1.25, 1, x, -13], '#7c5436', 2.2); }); p.path(function (g) { g.moveTo(-17, -11); g.quadraticCurveTo(-20, -28, -14, -31); g.lineTo(14, -31); g.quadraticCurveTo(20, -28, 17, -11); g.closePath(); }, '#f6ead0', [-19, -31, 19, -11], { edge: 1.2 }).rect(-20, -13, 40, 3.2, TIMBER, { edge: .5 });
      p.path(function (g) { g.moveTo(-24, -28); g.quadraticCurveTo(-8, -36, 0, -47); g.quadraticCurveTo(8, -36, 24, -28); g.quadraticCurveTo(0, -23, -24, -28); }, '#5b9a86', [-24, -47, 24, -26], { edge: 1.3 }); T.door(p, -6, -13, 8, 12, CORAL); p.circ(8, -19, 3.8, p.lit ? '#ffe07a' : '#4a5a6a', { edge: .8 }); p.line([-6, -13, -14, 1], '#c98f58', 2).line([-2, -13, -10, 1], '#c98f58', 2);
      for (var i = 0; i < 3; i++) { p.g.save(); p.g.translate(0, -48); p.g.rotate(i / 3 * TAU + .4); p.path(function (g) { g.moveTo(0, 0); g.quadraticCurveTo(5, -6, 1.6, -12); g.quadraticCurveTo(-3, -7, 0, 0); }, SAIL, null, { edge: .5 }); p.g.restore(); } p.circ(0, -48, 1.8, '#ffd45e', { edge: .4 });
    },
    gate: function (p) {   // two masts and a sail between them, windsocks showing the way
      [-1, 1].forEach(function (d) { p.rect(d * 29 - 7, -8, 14, 9, LIME, { edge: 1 }).line([d * 29, -6, d * 27, -54], '#7c5436', 3.4); p.path(function (g) { g.moveTo(d * 27, -54); g.quadraticCurveTo(d * 38, -57, d * 46, -47); g.lineTo(d * 43, -43); g.quadraticCurveTo(d * 36, -49, d * 27, -46); g.closePath(); }, CORAL, null, { edge: .8 }); p.poly([d * 33, -55, d * 36, -54.6, d * 35, -47.4, d * 32, -47.4], SAIL, { edge: 0, flat: 1 }).circ(d * 27, -55, 2.4, '#ffd45e', { edge: .5 }); });
      p.path(function (g) { g.moveTo(-27, -47); g.quadraticCurveTo(0, -36, 27, -47); g.lineTo(27, -31); g.quadraticCurveTo(0, -20, -27, -31); g.closePath(); }, SAIL, [-27, -47, 27, -22], { edge: 1.2 }).path(function (g) { g.moveTo(-27, -42); g.quadraticCurveTo(0, -31, 27, -42); g.lineTo(27, -37); g.quadraticCurveTo(0, -26, -27, -37); g.closePath(); }, TEAL, null, { edge: 0, flat: 1 });
      if (p.lit) { p.g.save(); p.g.shadowColor = '#ffb732'; p.g.shadowBlur = 16; [-27, 27].forEach(function (x) { p.circ(x, -16, 3.2, '#ffd45e', { edge: .6 }); }); p.g.restore(); }
    }
  };
  /** The plateaus lifted off the island on stilts: one under each spot, and the two hamlets. */
  function isles(M) {
    if (M.isles) return M.isles;
    var k = M.U, b = M.book, list = [], S = T.streets(M), A = M.list.area, W = T.warp(M), taken = T.boxes(M);
    function isle(x, y, rx, ry, key) { var q = { key: key, x: x, y: y, rx: rx, ry: ry, pts: crag(T.blob(x, y, rx, ry, x * .3 + y, 34), 1, .05, x) }; list.push(q); return q; }
    M.list.forEach(function (p) { var a = M.at[p.key], r = { temple: [78, 28], knight: [48, 20], gate: [46, 16] }[p.kind] || [43, 18]; isle(a.x, a.y - (p.kind === 'temple' ? 10 : 5) * k, r[0] * k, r[1] * k, p.key); });
    function over(x, y, out) { return list.some(function (q) { return Math.pow((x - q.x) / (q.rx + out), 2) + Math.pow((y - q.y) / (q.ry + out * .6), 2) < 1; }); }
    [A.atlas.pins.T, A.atlas.pins.U].forEach(function (pin, n) { var p = W(pin[0] / A.width, pin[1] / A.height); for (var i = 0; i < 26; i++) { var x = K.clamp(p[0] + Math.cos(i * 2.4) * i * 4 * k, b.x + 32 * k, b.x + b.w - 32 * k), y = K.clamp(p[1] + Math.sin(i * 2.4) * i * 4 * k, b.y + 40 * k, b.y + b.h - 44 * k); if (T.clear(M, x, y + 8 * k, 48 * k, 42 * k, taken) && !over(x, y, 30 * k) && [-24, 24].every(function (d) { return K.inside(M.land, x + d * k, y + 24 * k); })) { isle(x, y, 25 * k, 11 * k, 'ham' + n).homes = true; return; } } });
    return (M.isles = list);
  }
  /** One plateau: a sheet of grass on timber stilts, its shadow on the island below. */
  function islet(g, M, q, dpr) {
    var k = M.U, u = M.u, i, rise = 15 * k;
    g.save(); g.translate(q.x + 5 * k, q.y + rise + 4 * k); g.scale(1, q.ry / q.rx); g.beginPath(); g.arc(0, 0, q.rx, 0, TAU); g.fillStyle = 'rgba(40,52,44,.34)'; g.fill(); g.restore();
    g.save(); g.lineCap = 'butt';
    for (i = 0; i < 6; i++) { var t = -.86 + i * .344, x = q.x + t * q.rx, y = q.y + q.ry * Math.sqrt(1 - t * t) * .94; T.stroke(g, [[x, y], [x, y + rise]], INK, 4.6 * k); T.stroke(g, [[x, y], [x, y + rise]], '#fff3d6', 3.6 * k); T.stroke(g, [[x, y], [x, y + rise]], '#a9713f', 2.4 * k); if (i) { var w = q.x + (t - .344) * q.rx, v = q.y + q.ry * Math.sqrt(1 - (t - .344) * (t - .344)) * .94; T.stroke(g, [[w, v + rise * .92], [x, y + rise * .3]], '#7c5436', 1.3 * k); } }
    g.restore();
    T.sheet(g, q.pts, 5, '#a9824e', '#a9cc80', '#e4f3bd', u, dpr);
    g.save(); K.trace(g, q.pts); g.clip(); for (i = 0; i < q.rx / k / 5; i++) { var a = q.x + (hash(i + q.x) - .5) * 1.7 * q.rx, b = q.y + (hash(i + q.y) - .5) * 1.7 * q.ry; g.beginPath(); g.moveTo(a - 3 * k, b); g.quadraticCurveTo(a, b - 3.4 * k, a + 4 * k, b - 3 * k); g.strokeStyle = i % 3 ? 'rgba(90,140,70,.5)' : 'rgba(255,255,255,.8)'; g.lineWidth = 1.1 * k; g.stroke(); } g.restore();
  }
  Art.realm('wind', {
    kit: GALE,
    seeds: { tall: { temple: [.53, .37], home: [.27, .27], trader: [.12, .37], broker: [.86, .32], knight: [.555, .72], shop: [.175, .80], gate: [.55, .93] },
      wide: { temple: [.23, .42], home: [.47, .33], trader: [.145, .70], broker: [.85, .47], knight: [.55, .755], shop: [.335, .83], gate: [.80, .89] } },
    ground: function (g, M, dpr) {
      var b = M.book, u = M.u, k = M.U, c = M.c, land = isles(M);
      function terrace(q, lo, hi) { return function () { T.sheet(g, M.land.map(function (p) { return [c.x + (p[0] - c.x) * q, c.y + (p[1] - c.y) * q - (1 - q) * 26 * u]; }), 7, '#b98f55', lo, hi, u, dpr); }; }
      return T.surf(g, M, dpr, M.land).concat([
        function () {   // the island itself, high out of the water, its cliff in bands
          T.sheet(g, M.land, 21, '#a87a48', '#b9b46c', '#dcd89a', u, dpr);
          g.save(); M.land.forEach(function (p, i) { var n = M.land[(i + 1) % M.land.length]; if (p[1] < c.y) return; [7, 13, 18].forEach(function (d, m) { T.stroke(g, [[p[0], p[1] + d * u], [n[0], n[1] + d * u]], m % 2 ? 'rgba(255,236,196,.5)' : 'rgba(90,56,38,.45)', 1.5 * u); }); }); g.restore();
        }, terrace(.93, '#c2c679', '#e6e6ae'), terrace(.8, '#b4c877', '#dbe7a6'),
        function () {   // wind combed into the grass, then the path from the gate to the bridge
          g.save(); K.trace(g, M.land); g.clip(); g.lineCap = 'round'; for (var i = 0; i < 40; i++) { var x = b.x + hash(i * 3) * b.w, y = b.y + hash(i * 7) * b.h, w = (12 + hash(i) * 26) * k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * .5, y - 5 * k, x + w, y); if (i % 3 === 0) g.arc(x + w, y - 4 * k, 4 * k, 1.5, 5.2, true); g.strokeStyle = i % 2 ? 'rgba(255,255,255,.55)' : 'rgba(110,140,70,.35)'; g.lineWidth = 1.5 * k; g.stroke(); } g.restore();
          T.pier(g, M, dpr); var S = T.streets(M); T.pave(g, Object.assign({}, M, { streets: { main: S.off, lanes: [] } }), dpr, ['#8f6238', '#f0d29a', 'rgba(140,88,46,.55)', '#d8c58a']);
        },
        function () { T.grow(g, M, dpr, M.land, [['poplar', ['#7ba068', '#b0cc88'], 5, .8], ['bush', ['#9dbb78', '#cbe0a2'], 4, .8], ['rock', ['#cdab72', '#ead3a0'], 3, .7]], { seed: 29, cap: 70, tries: 1300, room: 10, not: function (x, y) { return land.some(function (q) { return Math.abs(x - q.x) < q.rx + 6 * k && y > q.y - q.ry - 3 * k && y < q.y + q.ry + 30 * k; }); } }); },
        function () { K.closeBook(g, M.L); }]);
    },
    extras: function (M, list, add) {
      var k = M.U, b = M.book, u = M.u, land = isles(M), S = T.streets(M);
      function top(x, y) { return land.some(function (q) { return K.inside(q.pts, x, y); }); }
      land.forEach(function (q) { list.push({ key: 'isle-' + q.key, x: q.x, y: q.y + q.ry, order: 1 + q.y / 1e4, fly: 46 * k, wait: K.clamp((b.y + b.h - q.y) / b.h, 0, 1) * .7 - .35, bare: true, size: [0, 0], page: [q.x - q.rx - 8 * u, q.y - q.ry - 7 * u, q.x + q.rx + 12 * u + 6 * k, q.y + q.ry + 24 * k + 8 * u], draw: function (g) { islet(g, M, q, M.L.dpr || 2); } }); });
      list.push({ key: 'ropes', x: b.x, y: b.y, order: 5, pull: true, wait: .1, bare: true, size: [0, 0], page: [b.x, b.y, b.x + b.w, b.y + b.h], draw: function (g) {
        var seen = {}, runs = [];
        S.main.filter(function (r) { return S.off.indexOf(r) < 0; }).forEach(function (r) { var run = null, was = null; r.forEach(function (q, i) { var tag = Math.round(q[0] / 3) + ',' + Math.round(q[1] / 3), now = top(q[0], q[1]); if (seen[tag]) { if (run) run.pts.push(q); run = null; return; } seen[tag] = 1; if (!run || was !== now) { if (run) run.pts.push(q); runs.push(run = { on: now, pts: i ? [r[i - 1], q] : [q] }); } else run.pts.push(q); was = now; }); });
        runs = runs.filter(function (r) { return r.pts.length > 1; });
        runs.forEach(function (r) { if (r.on) { g.lineCap = g.lineJoin = 'round'; T.stroke(g, r.pts, '#a9824e', 10 * k); T.stroke(g, r.pts, '#fff3d6', 8.8 * k); T.stroke(g, r.pts, '#edd3a0', 6.8 * k); } });
        runs.forEach(function (r) { if (!r.on) bridge(g, r.pts, k); });
        T.grow(g, M, 2, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], [['poplar', ['#7ba068', '#b0cc88'], 5, .8], ['bush', ['#9dbb78', '#cbe0a2'], 3, .8], ['rock', ['#cdab72', '#ead3a0'], 1, .6]], { seed: 71, cap: 34, tries: 1200, room: 8, on: function (x, y) { return top(x - 6 * k, y) && top(x + 6 * k, y) && top(x, y + 3 * k); } });
        land.forEach(function (q) { if (!q.homes) return; [[-9, 0], [9, 3]].forEach(function (h, i) { g.save(); g.translate(q.x + h[0] * k, q.y + h[1] * k); g.scale(k, k); var p = K.pen(g, 2 * k, { edge: 1, lit: false }); p.house(0, 0, 13, 9, '#f6ead0', i ? CORAL : TEAL); g.restore(); }); });
      } });
      // Kites on real string, let up from the islands as the page opens.
      (M.wide ? [[.725, .16, 1.15, 0], [.95, .20, .9, 1], [.045, .28, .9, 2], [.665, .60, .8, 1]] : [[.545, .125, 1, 0], [.935, .60, .95, 1], [.065, .625, .8, 2], [.90, .80, .8, 0]]).forEach(function (q, n) {
        var at = on(M, q[0], q[1]), taken = T.boxes(M), mark = M.at.temple; if (!T.clear(M, at[0], at[1] + 14 * k, 26 * k, 40 * k, taken) || Math.abs(at[0] - mark.x) < 86 * k && at[1] > mark.y - 150 * k && at[1] < mark.y) return;
        var tie = land.slice().sort(function (a, c) { return Math.hypot(a.x - at[0], a.y - at[1]) - Math.hypot(c.x - at[0], c.y - at[1]); }).filter(function (i) { return i.y > at[1] - 20 * k; })[0]; if (!tie) return;
        var ex = (tie.x + (at[0] < tie.x ? -1 : 1) * tie.rx * .62 - at[0]) / k, ey = (tie.y - at[1]) / k;
        add('kite' + n, 'kite', at[0], at[1], [-26, -30, 26, 48], function (p) { flown(p, q[2], q[3], ex); }, { spot: null, after: function (g) { string(g, at, ex * k, ey * k, k); }, fly: 90 * k, wait: .5 + n * .1, order: 2e4 });
      });
    }
  });
  /** Drawn last and thin: a cut-out string would come as wide as a road. */
  function string(g, at, ex, ey, k) {
    g.save(); g.lineCap = 'round'; g.beginPath(); g.moveTo(at[0], at[1] + 10 * k); g.quadraticCurveTo(at[0] + ex * .3, at[1] + Math.max(ey, 20 * k) * .85, at[0] + ex, at[1] + ey); g.strokeStyle = 'rgba(255,248,230,.9)'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(at[0] + ex, at[1] + ey + 3 * k); g.lineTo(at[0] + ex, at[1] + ey - 4 * k); g.strokeStyle = '#7c5436'; g.lineWidth = 2.4 * k; g.stroke(); g.restore();
  }
  function flown(p, s, c, ex) {
    var d = ex < 0 ? 1 : -1;
    [[2, 20], [-2, 27], [3, 34]].forEach(function (t, i) { p.g.save(); p.g.translate(d * (t[0] + 5), t[1] * s); p.g.rotate(.5 * d * (i % 2 ? 1 : -1)); p.poly([-4.6, -2.4, 0, 0, -4.6, 2.4], ['#ffd45e', CORAL, TEAL][(i + c) % 3], { edge: .4 }).poly([4.6, -2.4, 0, 0, 4.6, 2.4], ['#ffd45e', CORAL, TEAL][(i + c) % 3], { edge: .4 }); p.g.restore(); });
    kite(p, 0, -4, s, .3 * d, [CORAL, TEAL, '#ffd45e'][c], ['#ffd45e', SAIL, CORAL][c]);
  }
  /** A rope bridge: planks slung between two hand-lines. */
  function bridge(g, pts, k) {
    var i; g.save(); g.lineJoin = 'round'; g.lineCap = 'butt';
    g.save(); g.shadowColor = 'rgba(50,70,120,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 14 * k; T.stroke(g, pts, INK, 9 * k); g.restore(); T.stroke(g, pts, '#7c5436', 9 * k); T.stroke(g, pts, '#f0cf9a', 7.6 * k); T.stroke(g, pts, '#7c5436', 7.6 * k, [.8 * k, 2.6 * k]);
    [-1, 1].forEach(function (d) { var rail = pts.map(function (q, n) { var a = pts[Math.max(0, n - 1)], c = pts[Math.min(pts.length - 1, n + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [q[0] - (c[1] - a[1]) / l * 5.4 * k * d, q[1] + (c[0] - a[0]) / l * 5.4 * k * d - 2 * k]; }); T.stroke(g, rail, CARD, 2.6 * k); T.stroke(g, rail, '#6b4a34', 1.3 * k); });
    g.restore();
  }

  // ---- The Wildlands: canvas, camp fires and everybody's roads ------------------------------------------------------------------

  function rockface(p, c, dark) { p.poly([-25, 0, -23, -15, -14, -29, -3, -33, 11, -30, 21, -16, 25, 0], c, { edge: 1.3 }).poly([-3, -33, 11, -30, 21, -16, 25, 0, 13, 0, 9, -21], dark, { edge: 0, flat: 1 }); }
  function fire(p, x, y, s) { p.line([x - 5 * s, y, x + 5 * s, y - 2.4 * s], '#6b4a34', 2 * s).line([x + 5 * s, y, x - 5 * s, y - 2.4 * s], '#6b4a34', 2 * s); flame(p, x, y - 1.5 * s, .72 * s); }
  var HAMLET = { pinecrest: 'ice', frostpine: 'ice', windrow: 'wind', galemoor: 'wind', ashgrove: 'fire', cinderrest: 'fire', mossbank: 'earth', harrow: 'earth', tinker: 'cart' };
  var ROAD = {
    village: function (p, s, key) {   // two roofs in the fashion of the nearest realm, and the fire that is really there
      var kind = Object.keys(HAMLET).filter(function (n) { return key.indexOf(n) === 0; }).map(function (n) { return HAMLET[n]; })[0], w = { ice: ['#c99a78', '#4a6fae'], wind: ['#f6ead0', '#3f93a0'], fire: ['#e0955a', '#8a3a2c'], earth: ['#ecd9a6', '#5f8f42'] }[kind] || ['#fbeed0', '#c9803a'];
      if (kind === 'cart') { [[-9, '#8c5fa8'], [8, '#3f93a0']].forEach(function (q) { p.path(function (g) { g.moveTo(q[0] - 7, -5); g.quadraticCurveTo(q[0] - 8, -19, q[0], -19); g.quadraticCurveTo(q[0] + 8, -19, q[0] + 7, -5); g.closePath(); }, q[1], [q[0] - 8, -19, q[0] + 8, -5], { edge: 1 }).circ(q[0] - 4, -2.6, 2.8, '#7c4b2c', { edge: .5 }).circ(q[0] + 4, -2.6, 2.8, '#7c4b2c', { edge: .5 }).win(q[0], -9, 4, 4, true); }); }
      else { p.house(-8, 0, 13, 9, w[0], w[1]).house(8, 1, 12, 8, w[0], w[1]); if (kind === 'ice') { drift(p, -17, -8.5, 1, -8.5, 4.4, 3); drift(p, 0, -6.5, 16, -6.5, 4, 3); } }
      fire(p, 0, 4, .62);
    },
    caravan: function (p) {   // the Caravan post: two great wagons drawn up round one fire, with every road's flag
      p.g.save(); p.g.translate(-13, -5); p.g.scale(.72, .72); T.KIT.trader(p, ['', '', '#a2643a', '#e6a23c']); p.g.restore(); p.g.save(); p.g.translate(17, -3); p.g.scale(-.72, .72); T.KIT.trader(p, ['', '', '#8a4a32', '#c4452f']); p.g.restore();
      p.line([0, -4, 0, -52], '#6b4a34', 2.2); ['#5a9fd4', '#e8744c', '#7fae55', '#ffd45e'].forEach(function (c, i) { p.flag(0, -50 + i * 8 + 8, 8, c, i % 2 ? -1 : 1); }); fire(p, 1, 5, 1.15);
    },
    'hollow-gaze': function (p) { rockface(p, '#9b9284', '#766d62'); [-9, 8].forEach(function (x) { p.oval(x, -15, 6.4, 8, '#cfc4a8', { edge: .5 }).oval(x, -14.4, 4.6, 6.2, '#352a3c', { edge: 0 }).circ(x + 1, -13, 1.5, '#ffe07a', { edge: 0, flat: 1 }); }); p.path(function (g) { g.moveTo(-5, 0); g.quadraticCurveTo(-1, -6, 4, 0); g.closePath(); }, '#352a3c', null, { edge: .5 }).poly([-22, -17, -14, -29, -3, -33, -8, -24, -14, -20], '#8fae5a', { edge: .5 }); },
    'cinder-maw': function (p) { rockface(p, '#6b4448', '#4a3038'); p.path(function (g) { g.moveTo(-15, 0); g.quadraticCurveTo(-15, -22, -1, -23); g.quadraticCurveTo(13, -22, 13, 0); g.closePath(); }, '#ff7a2a', [-15, -23, 13, 0], { edge: .8 }).path(function (g) { g.moveTo(-10, 0); g.quadraticCurveTo(-10, -14, -1, -15); g.quadraticCurveTo(8, -14, 8, 0); g.closePath(); }, '#ffd45e', null, { edge: 0, flat: 1 }); [-10, -4, 2, 8].forEach(function (x) { p.poly([x - 2.6, -20, x + 2.6, -20, x, -13], '#3b2228', { edge: 0, flat: 1 }); }); [-8, 0, 7].forEach(function (x) { p.poly([x - 2.6, 1, x + 2.6, 1, x, -6], '#3b2228', { edge: 0, flat: 1 }); }); },
    'frozen-gullet': function (p) { rockface(p, '#a9bfe6', '#7d97cc'); p.arch(-1, 0, 24, 22, '#e9f9ff').arch(-1, 0, 19, 19, '#33426e'); [-8, -3, 2, 6].forEach(function (x, i) { p.poly([x - 1.8, -17, x + 1.8, -17, x, -8 + (i % 2) * 3], '#dff6ff', { edge: 0, flat: 1 }); }); drift(p, -24, -15, 0, -34, 6, 3); drift(p, 0, -34, 22, -15, 6, 3); },
    'mossroot': function (p) { p.path(function (g) { g.moveTo(-26, 0); g.bezierCurveTo(-26, -24, -12, -33, 1, -33); g.bezierCurveTo(14, -33, 26, -22, 26, 0); g.closePath(); }, '#6f9a4a', [-26, -33, 26, 0], { edge: 1.3 }).path(function (g) { g.moveTo(-21, -8); g.bezierCurveTo(-18, -24, -8, -29, 2, -29); g.quadraticCurveTo(-8, -20, -12, -8); g.closePath(); }, '#a2c562', null, { edge: 0, flat: 1 }).arch(0, 0, 21, 20, '#2f2a30'); [[-9, -21, -11, 1], [-3, -22, -2, -6], [4, -22, 7, 1], [9, -20, 14, 1]].forEach(function (q) { p.g.beginPath(); p.g.moveTo(q[0], q[1]); p.g.quadraticCurveTo(q[0] + 2, -10, q[2], q[3]); p.g.strokeStyle = '#8a5f3e'; p.g.lineWidth = 2.6; p.g.lineCap = 'round'; p.g.stroke(); }); T.shroomAt(p, 20, 3, .5, ['#d0693f', '#fbeccb']); },
    'whisper-hollow': function (p) { p.path(function (g) { g.moveTo(-26, 0); g.quadraticCurveTo(-20, -14, -23, -24); g.quadraticCurveTo(-6, -37, 14, -31); g.quadraticCurveTo(27, -26, 21, -13); g.quadraticCurveTo(21, -6, 26, 0); g.closePath(); }, '#dcb97e', [-26, -34, 26, 0], { edge: 1.3 }); [[-21, -17, 20, -19], [-21, -9, 21, -10]].forEach(function (q) { p.g.beginPath(); p.g.moveTo(q[0], q[1]); p.g.quadraticCurveTo(0, q[1] - 5, q[2], q[3]); p.g.strokeStyle = '#b48c50'; p.g.lineWidth = 1.4; p.g.stroke(); }); p.arch(-3, 0, 17, 18, '#5a4440', { edge: .8 }).oval(14, -19, 3.6, 4.6, '#5a4440', { edge: .7 }).oval(-15, -21, 2.6, 3.2, '#5a4440', { edge: .6 }); },
    // the caves of further realms, each with its own sign beside the mouth
    tidewell: function (p) { rockface(p, '#8fc4cc', '#5f9db0'); p.arch(-2, 0, 24, 23, '#e2f6f4').arch(-2, 0, 18, 19, '#352a3c'); p.path(function (g) { g.moveTo(-26, 1); g.quadraticCurveTo(-13, -6, 0, 0); g.quadraticCurveTo(13, 6, 26, -1); g.lineTo(26, 5); g.lineTo(-26, 5); g.closePath(); }, '#4db3c4', null, { edge: .6 }).oval(17, -14, 5, 4.4, '#ffc9a8', { edge: .7 }); },
    ironvein: function (p) { p.poly([-26, 0, -21, -20, -8, -27, 14, -25, 25, -12, 26, 0], '#a5a29c', { edge: 1.3 }).poly([14, -25, 25, -12, 26, 0, 14, 0, 10, -18], '#7c7a7e', { edge: 0, flat: 1 }); p.rect(-15, -22, 26, 23, '#352a3c', { edge: 0, flat: 1 }).rect(-18, -24, 5, 25, '#c98d52', { edge: .8 }).rect(9, -24, 5, 25, '#c98d52', { edge: .8 }).rect(-21, -29, 38, 6, '#e0a868', { edge: .9 }).line([-22, 3, 24, 3], '#6b4a34', 1.6).line([-12, 0, -14, 6], '#6b4a34', 1.4).line([4, 0, 5, 6], '#6b4a34', 1.4).rect(-9, -9, 15, 8, '#e6a23c', { edge: .8 }).circ(-6, 0, 2.4, '#5a4440', { edge: .5 }).circ(3, 0, 2.4, '#5a4440', { edge: .5 }); },
    thunderburrow: function (p) { p.poly([-25, 0, -22, -18, -15, -21, -11, -36, -4, -22, 5, -41, 11, -24, 20, -28, 25, 0], '#8d92bc', { edge: 1.3 }).poly([5, -41, 11, -24, 20, -28, 25, 0, 13, 0, 8, -22], '#5f6498', { edge: 0, flat: 1 }).arch(-3, 0, 20, 20, '#dfe2f8').arch(-3, 0, 14, 16, '#352a3c').poly([19, -24, 11, -11, 16, -11, 12, 0, 25, -15, 18, -15, 23, -24], '#ffe650', { edge: .9 }); },
    mirefall: function (p) { rockface(p, '#a3a65e', '#6f7540'); p.arch(-2, 0, 24, 23, '#e8e6ba').arch(-2, 0, 18, 19, '#352a3c'); p.oval(15, 2, 11, 3.6, '#b8e05a', { edge: .7 }); [[12, -7, 2.6], [18, -12, 3.4], [15, -20, 1.9]].forEach(function (q) { p.circ(q[0], q[1], q[2], '#e2f79a', { edge: .5 }); }); },
    dawnlit: function (p) { rockface(p, '#ecd28e', '#c49f58'); p.arch(-2, 0, 24, 23, '#fffae0').arch(-2, 0, 18, 19, '#352a3c'); p.arch(-2, 0, 11, 13, '#fff0a0', { edge: 0, flat: 1 }); for (var i = 0; i < 8; i++) { var a = i / 8 * 6.283; p.line([17 + Math.cos(a) * 6, -16 + Math.sin(a) * 6, 17 + Math.cos(a) * 9, -16 + Math.sin(a) * 9], '#d98a2c', 1.4); } p.circ(17, -16, 4.4, '#ffd45e', { edge: .7 }); }
  };
  /** The flaps, one for each road: the neighbours' own coasts, turned out from the edges of the page. Scenery only: no landmark, town or name. */
  var HINGE = { ice: ['y', 0], wind: ['x', 0], fire: ['x', 1], earth: ['x', 1], sanctuary: ['y', 1] };
  function flaps(M) {
    var p = M.sheet;
    return T.nearby(M).filter(function (q) { return HINGE[q.id]; }).map(function (q) { var h = HINGE[q.id]; return { id: q.id, x: h[0] === 'x' ? p.x + p.w * h[1] : q.c.x, y: h[0] === 'y' ? p.y + p.h * h[1] : q.c.y, mid: q.c, hinge: h[0], c: K.stock(q.id), pts: q.pts }; });
  }
  Art.realm('wildlands', {
    kit: ROAD,
    mid: [84, 70],
    seeds: { tall: { caravan: [.74, .27], 'hollow-gaze': [.12, .82], 'cinder-maw': [.86, .15], 'frozen-gullet': [.76, .105], mossroot: [.90, .67], 'whisper-hollow': [.17, .15], tidewell: [.36, .93], ironvein: [.66, .37], thunderburrow: [.90, .37], mirefall: [.12, .94], dawnlit: [.30, .34] },
      wide: { caravan: [.70, .30], 'hollow-gaze': [.10, .85], 'cinder-maw': [.90, .24], 'frozen-gullet': [.62, .16], mossroot: [.93, .70], 'whisper-hollow': [.2, .13], tidewell: [.34, .93], ironvein: [.64, .40], thunderburrow: [.93, .45], mirefall: [.05, .93], dawnlit: [.30, .36] } },
    ground: function (g, M, dpr) {
      var b = M.book, u = M.u, k = M.U, land = M.land, W = T.warp(M), skin = ['#8f6238', '#f0d29a', 'rgba(140,88,46,.55)', '#d8c58a'];
      M.kept = M.mid ? [{ x: M.mid.x - 44 * k, y: M.mid.y - 74 * k, w: 88 * k, h: 80 * k }] : [];
      function meadow(from, to) { return function () { g.save(); K.trace(g, land); g.clip(); for (var i = from; i < to; i++) { var x = b.x + hash(i * 3.3) * b.w, y = b.y + hash(i * 7.1) * b.h, w = (20 + hash(i * 9) * 34) * u; K.trace(g, T.blob(x, y, w, w * .5, i, 22)); g.fillStyle = ['rgba(198,214,132,.5)', 'rgba(128,160,74,.32)', 'rgba(240,214,130,.42)'][i % 3]; g.fill(); } g.restore(); }; }
      return T.surf(g, M, dpr, land, Object.keys(HINGE)).concat([
        function () { T.sheet(g, land, 13, '#6b7f41', '#a5bd62', '#d2df92', u, dpr); }, meadow(0, 22), water,
        function () { T.pier(g, M, dpr); T.pave(g, M, dpr, skin); milestones(); },
        function () { T.grow(g, M, dpr, land, K.GROWS.wildlands.slice(0, 4), { seed: 5, cap: 110, tries: 1500, room: 9, size: .82 }); },
        function () {   // the long page folds four times, like a road map
          g.save(); K.bookClip(g, M.L); g.clip(); var p = M.sheet; [.25, .75].forEach(function (q) { var x = p.x + p.w * q, f = g.createLinearGradient(x - 26 * u, 0, x + 26 * u, 0); f.addColorStop(0, 'rgba(43,25,58,0)'); f.addColorStop(.49, 'rgba(43,25,58,.15)'); f.addColorStop(.5, 'rgba(255,252,236,.4)'); f.addColorStop(1, 'rgba(255,252,236,0)'); g.fillStyle = f; g.fillRect(x - 26 * u, p.y, 52 * u, p.h); }); g.restore(); K.closeBook(g, M.L);
        }
      ]);
      function water() {   // the two boating lakes, near where the boats are really tied
        var taken = T.boxes(M).concat(M.kept, T.huts(M).map(function (h) { return { x: h.x - 21 * k, y: h.y - 26 * k, w: 42 * k, h: 34 * k }; }));
        [[.44, .36, 30, 15], [.62, .82, 34, 16], [.30, .70, 26, 13]].forEach(function (q, n) {
          var c = W(q[0], q[1]);
          for (var i = 0; i < 60; i++) { var x = c[0] + Math.cos(i * 2.4) * i * 1.6 * k, y = c[1] + Math.sin(i * 2.4) * i * 1.6 * k; if (![[-1, 0], [1, 0], [0, -1], [0, 1.3]].every(function (e) { return K.inside(land, x + e[0] * q[2] * k, y + e[1] * q[3] * k); }) || !T.clear(M, x, y + q[3] * k, q[2] * 2 * k, q[3] * 2.2 * k, taken) || T.streets(M).main.some(function (r) { return r.some(function (w) { return Math.abs(w[0] - x) < (q[2] + 7) * k && Math.abs(w[1] - y) < (q[3] + 6) * k; }); })) continue;
            var pts = T.blob(x, y, q[2] * k, q[3] * k, n * 5 + 2, 30); K.trace(g, pts, 0, -2 * k); g.fillStyle = '#6b7f41'; g.fill(); K.trace(g, pts); g.strokeStyle = CARD; g.lineWidth = 2.4 * u; g.stroke(); g.fillStyle = '#4db3c4'; g.fill(); K.trace(g, pts, 0, 3 * k, .8, { x: x, y: y }); g.fillStyle = '#86d3d8'; g.fill();
            g.save(); g.translate(x, y + 2 * k); g.scale(k * .62, k * .62); var p = K.pen(g, dpr * k, { edge: 1 }); p.poly([-11, -3, 11, -3, 7, 4, -7, 4], '#a5653a').poly([0, -5, 0, -24, 11, -5], '#ffffff').poly([-1.6, -5, -1.6, -20, -8, -5], [CORAL, '#ffd45e', TEAL][n]); g.restore();
            M.kept.push({ x: x - q[2] * k, y: y - q[3] * k, w: q[2] * 2 * k, h: q[3] * 2 * k }); return; }
        });
      }
      function milestones() { T.streets(M).main.forEach(function (r, n) { for (var i = 9; i < r.length - 4; i += 11) { var q = r[i], d = (i + n) % 2 ? 1 : -1; if (!T.dry(M, q[0] + d * 9 * k, q[1], 8 * k, 16 * k)) continue; g.save(); g.translate(q[0] + d * 9 * k, q[1]); g.scale(k * .5, k * .5); K.pen(g, dpr * k, { edge: 1.4 }).arch(0, 0, 8, 12, '#efe6d2'); g.restore(); } }); }
    },
    extras: function (M, list, add) {
      var k = M.U, b = M.book, u = M.u, skin = ['#8f6238', '#f0d29a', 'rgba(140,88,46,.55)', '#d8c58a'];
      if (M.mid) { M.hero = { x: M.mid.x, y: M.mid.y, w: 84 * k }; list.push({ key: 'hero', spot: null, hero: true, x: M.mid.x, y: M.mid.y, landmark: 'wildlands', px: 84, size: [84, 80], wait: 0 }); }
      flaps(M).forEach(function (f, n) {
        var p = M.sheet, xs = f.pts.map(function (q) { return q[0]; }), ys = f.pts.map(function (q) { return q[1]; }), box = [Math.max(p.x + 4 * u, Math.min.apply(0, xs) - 6 * u), Math.max(p.y + 4 * u, Math.min.apply(0, ys) - 6 * u), Math.min(p.x + p.w - 4 * u, Math.max.apply(0, xs) + 8 * u), Math.min(p.y + p.h - 4 * u, Math.max.apply(0, ys) + 16 * u)];
        if (box[2] - box[0] < 6 || box[3] - box[1] < 6) return;
        list.push({ key: 'flap-' + f.id, edge: true, x: f.x, y: f.y, order: 1 + n * .1, fold: f.hinge, wait: n * .13 - .2, bare: true, size: [0, 0], /* room for treetops above the coast */ page: [Math.max(p.x + 4 * u, box[0] - 12 * k), Math.max(p.y + 4 * u, box[1] - 32 * k), Math.min(p.x + p.w - 4 * u, box[2] + 12 * k), box[3]], draw: function (g) {
          T.sheet(g, f.pts, 10, f.c[2], f.c[0], f.c[1], u, 2);
          g.save(); K.trace(g, f.pts); g.clip(); K.dress(g, M.L, f.id, f.mid); g.lineCap = g.lineJoin = 'round';
          T.ways(M).forEach(function (w) { if (w.from !== f.id) return; T.stroke(g, w.out, skin[0], 12 * u); T.stroke(g, w.out, '#fff3d6', 10.4 * u); T.stroke(g, w.out, skin[1], 8 * u); }); g.restore();
          T.grow(g, M, 2, f.pts, (K.GROWS[f.id] || K.GROWS.wildlands).filter(function (q) { return q[0] !== 'cottage'; }).slice(0, 4), { seed: 11 + n * 17, cap: 24, tries: 420, room: 11, size: .8, area: { x: box[0], y: box[1], w: box[2] - box[0], h: box[3] - box[1] } });
        } });
      });
      // Wagons out on the roads, where the walk has them.
      var taken = T.boxes(M).concat(M.kept || []);
      T.streets(M).main.forEach(function (r, n) { [.32, .68].forEach(function (t, m) { for (var i = 0; i < 26; i++) { var q = r[K.clamp(Math.floor(r.length * t) + (i % 2 ? -1 : 1) * (i >> 1), 0, r.length - 1)]; if (!T.dry(M, q[0], q[1] + 3 * k, 30 * k, 30 * k) || !T.clear(M, q[0], q[1] + 4 * k, 26 * k, 22 * k, taken)) continue; taken.push({ x: q[0] - 13 * k, y: q[1] - 20 * k, w: 26 * k, h: 26 * k }); add('cart' + n + m, 'cart', q[0], q[1] + 3 * k, [-34, -48, 36, 8], function (p) { T.KIT.trader(p, ['', '', '#a2643a', ['#e6a23c', '#5a9fd4', '#7fae55', '#e8744c', '#8c5fa8'][(n + m * 2) % 5]]); }, { spot: null, scale: .42, flip: (n + m) % 2 === 0, wait: .5 }); return; } }); });
    }
  });

  /* Shared with the Outer and Elder pages, which load after this file. */
  T.crag = crag; T.on = on; T.onLand = onLand; T.crossings = crossings; T.ribbon = ribbon;
  /** Unnamed scenery at the town's real corners: finds room near `pin`, stands the drawing there and keeps the woods off it. */
  T.lot = function (g, M, dpr) {
    var k = M.U, b = M.book, W = T.warp(M), A = M.list.area, pins = A.atlas.pins, taken = T.boxes(M); M.kept = M.kept || [];
    return function (pin, w, h, draw) {
      var z = pins[pin], q = z && W(z[0] / A.width, z[1] / A.height), dx = [0, 14, -14, 26, -26, 0, 0, 38, -38, 20, -20], dy = [0, 0, 0, 0, 0, 15, -15, 9, 9, -24, 24]; if (!q) return null;
      for (var i = 0; i < dx.length; i++) {
        var x = K.clamp(q[0] + dx[i] * k, b.x + (w / 2 + 12) * k, b.x + b.w - (w / 2 + 12) * k), y = q[1] + dy[i] * k;
        if (!T.clear(M, x, y, w * k, h * k, taken.concat(M.kept)) || !K.inside(M.land, x - w * .4 * k, y + 5 * k) || !K.inside(M.land, x + w * .4 * k, y + 5 * k)) continue;
        M.kept.push({ x: x - w * k / 2, y: y - h * k, w: w * k, h: h * k + 3 }); g.save(); g.translate(x, y); g.scale(k, k); draw(K.pen(g, dpr * k, { edge: 1.1, lit: M.won })); g.restore(); return [x, y];
      }
      return null;
    };
  };
  /** Draw something only on the island itself. */
  T.onto = function (g, M, draw) { g.save(); K.trace(g, M.land); g.clip(); draw(); g.restore(); };
})();
