/**
 * The element emblems of the walkable world: the element notches players know from the cards
 * (img/notches/notch-<element>.webp) redrawn as cut paper, with the same symbol, silhouette and colours.
 * The one source for floor seals, wall crests, banners and room rugs, in the 3D view and the flat fallback alike.
 * They are drawn, not loaded, so a floor or rug painted once at load never waits for (or misses) an image.
 */
(function (root) {
  'use strict';

  // rim: the notch's metal ring; field: its dark glass; main, light, extra: the symbol's own inks; cloth: a mid tone of
  // the field for banners and rugs, which would read as black holes in the notch's real field colour.
  var INKS = {
    fire: { rim: '#a9764a', field: '#3b120d', main: '#ee4d1c', light: '#ff9a35', extra: '#ffd35a', cloth: '#93301d' },
    earth: { rim: '#c39a3c', field: '#24330f', main: '#8cbf33', light: '#c4e06a', extra: '#d0a03c', cloth: '#4c6a26' },
    ice: { rim: '#9dbcd8', field: '#12335f', main: '#7cc8f4', light: '#e3f7ff', extra: '#4a9ad8', cloth: '#2f639b' },
    wind: { rim: '#7fae9a', field: '#0f4038', main: '#8fe8bb', light: '#dcfff0', extra: '#4fb58d', cloth: '#2b7565' },
    water: { rim: '#8fa6c0', field: '#0c3476', main: '#3aa8f4', light: '#d8f4ff', extra: '#1f74cf', cloth: '#22669f' },
    metal: { rim: '#b9b7b2', field: '#343b4d', main: '#aeb9cb', light: '#f2f6fc', extra: '#6d7890', cloth: '#56607a' },
    electric: { rim: '#bd8d45', field: '#17235c', main: '#ffc928', light: '#fff2a4', extra: '#4aa4ff', cloth: '#33478c' },
    poison: { rim: '#a87a48', field: '#3c1549', main: '#a9d832', light: '#e2f58a', extra: '#a955cc', cloth: '#643070' },
    light: { rim: '#d7a23c', field: '#b9760f', main: '#ffd85c', light: '#fffbe6', extra: '#ffeaa0', cloth: '#c98a24' },
    shadow: { rim: '#9a6f4c', field: '#25113f', main: '#8f55dc', light: '#d8b8ff', extra: '#5f33a0', cloth: '#54367f' },
    psychic: { rim: '#a9765a', field: '#6a1476', main: '#f45ce6', light: '#ffe0fc', extra: '#c22fc0', cloth: '#a246a6' },
    undead: { rim: '#ab8150', field: '#125450', main: '#3fc0a4', light: '#c4fff0', extra: '#1d7f70', cloth: '#357a74' }
  };

  function path(g, d) {   // [x,y] line, [cx,cy,x,y] curve, [ax,ay,bx,by,x,y] bezier; the first entry moves
    g.beginPath(); g.moveTo(d[0][0], d[0][1]);
    for (var i = 1; i < d.length; i++) {
      var p = d[i];
      if (p.length === 2) g.lineTo(p[0], p[1]);
      else if (p.length === 4) g.quadraticCurveTo(p[0], p[1], p[2], p[3]);
      else g.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
    }
    g.closePath();
  }
  /** One cut piece: a small shadow on the sheet below, the colour, then a pale cut edge. */
  function cut(g, d, fill, edge, w) {
    g.save(); g.translate(0.025, 0.035); path(g, d); g.fillStyle = 'rgba(0,0,0,.32)'; g.fill(); g.restore();
    path(g, d); g.fillStyle = fill; g.fill();
    if (edge) { g.strokeStyle = edge; g.lineWidth = w || 0.03; g.stroke(); }
  }
  function disc(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
  function turn(g, n, fn, a0) { for (var i = 0; i < n; i++) { g.save(); g.rotate((a0 || 0) + i * Math.PI * 2 / n); fn(i); g.restore(); } }
  function diamond(x, y, w, h) { return [[x, y - h], [x + w, y], [x, y + h], [x - w, y]]; }
  function line(g, c, w, fn) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); fn(); g.stroke(); }
  var DROP = [[0, -0.7], [0.1, -0.42, 0.52, -0.12, 0.52, 0.2], [0.52, 0.5, 0.28, 0.68, 0, 0.68], [-0.28, 0.68, -0.52, 0.5, -0.52, 0.2], [-0.52, -0.12, -0.1, -0.42, 0, -0.7]];

  /** The skull of the Poison and Undead notches, centred on 0,0 and about one unit tall. */
  function skull(g, fill, hole, edge, angry) {
    cut(g, [[0, -0.44], [0.34, -0.44, 0.44, -0.2, 0.42, 0.02], [0.4, 0.16, 0.26, 0.2], [0.22, 0.44], [0.08, 0.38], [0, 0.46], [-0.08, 0.38], [-0.22, 0.44], [-0.26, 0.2],
      [-0.4, 0.16, -0.42, 0.02], [-0.44, -0.2, -0.34, -0.44, 0, -0.44]], fill, edge, 0.04);
    g.fillStyle = hole;
    [-1, 1].forEach(function (s) {
      if (angry) { path(g, [[s * 0.06, 0.03], [s * 0.34, -0.12], [s * 0.3, 0.1, s * 0.15, 0.1]]); g.fill(); }
      else { g.beginPath(); g.ellipse(s * 0.18, -0.02, 0.11, 0.13, 0, 0, Math.PI * 2); g.fill(); }
    });
    path(g, [[0, 0.1], [0.05, 0.22], [-0.05, 0.22]]); g.fill();
  }

  var DRAW = {
    fire: function (g, k) {
      cut(g, [[0.06, -0.74], [-0.02, -0.5, 0.24, -0.38, 0.24, -0.1], [0.36, -0.16, 0.34, -0.3, 0.4, -0.36], [0.44, -0.12, 0.62, 0.04, 0.54, 0.32],
        [0.48, 0.58, 0.24, 0.72, 0, 0.72], [-0.28, 0.72, -0.52, 0.54, -0.54, 0.24], [-0.56, 0, -0.4, -0.1, -0.4, -0.34], [-0.26, -0.26, -0.24, -0.14, -0.22, -0.04], [-0.14, -0.22, -0.2, -0.52, 0.06, -0.74]], k.main, k.light, 0.035);
      cut(g, [[-0.04, -0.12], [0.06, 0.1, 0.3, 0.2, 0.26, 0.42], [0.22, 0.6, 0.06, 0.64, -0.02, 0.64], [-0.22, 0.62, -0.32, 0.46, -0.26, 0.28], [-0.22, 0.12, -0.04, 0.08, -0.04, -0.12]], k.light);
      cut(g, [[-0.02, 0.2], [0.04, 0.34, 0.16, 0.38, 0.12, 0.5], [0.08, 0.62, -0.1, 0.62, -0.13, 0.5], [-0.15, 0.4, -0.02, 0.36, -0.02, 0.2]], k.extra);
    },
    earth: function (g, k) {
      cut(g, [[-0.62, 0.3], [-0.38, 0.04], [-0.24, 0.12], [-0.02, -0.1], [0.24, 0.14], [0.36, 0.02], [0.62, 0.3]], k.extra, '#f0d488', 0.03);
      cut(g, [[-0.54, 0.38], [0.54, 0.38], [0.48, 0.48], [-0.48, 0.48]], k.extra);
      cut(g, [[-0.3, 0.56], [0.3, 0.56], [0, 0.74]], k.extra);
      line(g, k.light, 0.05, function () { g.moveTo(0, 0); g.lineTo(0, -0.3); });
      cut(g, [[0, -0.76], [0.26, -0.5, 0, -0.24], [-0.26, -0.5, 0, -0.76]], k.main, k.light);
      [-1, 1].forEach(function (s) { cut(g, [[0, -0.06], [s * 0.16, -0.44, s * 0.56, -0.44], [s * 0.46, -0.1, 0, -0.06]], k.main, k.light); });
    },
    ice: function (g, k) {
      turn(g, 6, function () {
        line(g, k.main, 0.09, function () { g.moveTo(0, 0); g.lineTo(0, -0.56); });
        [-1, 1].forEach(function (s) { cut(g, [[0, -0.28], [s * 0.2, -0.52], [s * 0.27, -0.38], [0, -0.17]], k.main); });
        cut(g, diamond(0, -0.58, 0.1, 0.18), k.light, k.extra, 0.02);
      });
      turn(g, 6, function () { cut(g, [[0, 0], [0.07, -0.13], [0, -0.26], [-0.07, -0.13]], k.light); });
    },
    wind: function (g, k) {
      // the notch's own three gusts: one that curls back on itself above two long leaves of air
      cut(g, [[-0.56, 0], [-0.58, -0.36, -0.3, -0.64, 0.02, -0.6], [0.34, -0.56, 0.38, -0.12, 0.1, -0.08], [-0.1, -0.06, -0.18, -0.28, -0.02, -0.34],
        [0.02, -0.24, 0.16, -0.24, 0.14, -0.36], [0.1, -0.52, -0.3, -0.46, -0.56, 0]], k.main, k.light);
      cut(g, [[-0.5, 0.28], [-0.36, 0.02, -0.04, 0.12, 0.14, 0.04], [0.36, -0.06, 0.5, -0.14, 0.6, -0.34], [0.64, 0.02, 0.42, 0.24, 0.12, 0.26], [-0.12, 0.28, -0.3, 0.18, -0.5, 0.28]], k.main, k.light);
      cut(g, [[-0.32, 0.62], [-0.2, 0.36, 0.06, 0.44, 0.24, 0.38], [0.42, 0.32, 0.52, 0.24, 0.62, 0.1], [0.62, 0.42, 0.4, 0.58, 0.14, 0.58], [-0.04, 0.58, -0.18, 0.52, -0.32, 0.62]], k.main, k.light);
    },
    water: function (g, k) {
      cut(g, DROP, k.extra, k.light, 0.05);
      // the wave that curls inside the drop
      cut(g, [[-0.42, 0.24], [-0.34, -0.1, 0.02, -0.22, 0.22, -0.02], [0.32, 0.1, 0.22, 0.24, 0.1, 0.18], [0.12, 0.06, -0.04, 0.02, -0.08, 0.16], [-0.12, 0.34, 0.14, 0.42, 0.4, 0.3], [0.3, 0.56, 0.12, 0.6, 0, 0.6],
        [-0.24, 0.6, -0.42, 0.44, -0.42, 0.24]], k.light);
      [-1, 1].forEach(function (s) {
        line(g, k.main, 0.07, function () { g.moveTo(s * 0.66, -0.04); g.quadraticCurveTo(s * 0.74, 0.3, s * 0.52, 0.54); });
        disc(g, s * 0.52, -0.26, 0.05, k.main);
      });
    },
    metal: function (g, k) {
      cut(g, [[0, -0.7], [0.24, -0.54, 0.54, -0.5], [0.56, 0.08, 0.4, 0.42, 0, 0.74], [-0.4, 0.42, -0.56, 0.08, -0.54, -0.5], [-0.24, -0.54, 0, -0.7]], k.main, k.light, 0.06);
      cut(g, [[0, -0.5], [0.18, -0.4, 0.38, -0.36], [0.38, 0.08, 0.26, 0.3, 0, 0.52], [-0.26, 0.3, -0.38, 0.08, -0.38, -0.36], [-0.18, -0.4, 0, -0.5]], k.extra);
      [-1, 1].forEach(function (s) { cut(g, [[s * 0.12, -0.14], [s * 0.31, -0.02], [s * 0.26, 0.18], [s * 0.12, 0.34]], k.main); });
      cut(g, [[-0.07, -0.18], [0.07, -0.18], [0.07, 0.3], [0, 0.46], [-0.07, 0.3]], k.light);
      cut(g, [[-0.2, -0.26], [0.2, -0.26], [0.2, -0.18], [-0.2, -0.18]], k.light);
      cut(g, [[-0.05, -0.46], [0.05, -0.46], [0.05, -0.26], [-0.05, -0.26]], k.light);
    },
    electric: function (g, k) {
      line(g, k.extra, 0.07, function () { g.arc(0, 0, 0.56, 0, Math.PI * 2); });
      turn(g, 4, function () { cut(g, [[0, -0.76], [0.09, -0.58], [0, -0.44], [-0.09, -0.58]], k.main, k.light, 0.02); });
      cut(g, [[0.2, -0.66], [-0.36, 0.08], [-0.06, 0.08], [-0.2, 0.66], [0.38, -0.14], [0.06, -0.14]], k.main, k.light, 0.05);
    },
    poison: function (g, k) {
      [-1, 1].forEach(function (s) { line(g, k.extra, 0.07, function () { g.moveTo(s * 0.4, -0.5); g.bezierCurveTo(s * 0.8, -0.34, s * 0.48, -0.1, s * 0.68, 0.1); g.bezierCurveTo(s * 0.8, 0.3, s * 0.6, 0.5, s * 0.44, 0.58); }); });
      cut(g, DROP, '#2c0f36', k.main, 0.075);
      g.save(); g.translate(0, 0.16); g.scale(0.86, 0.86); skull(g, k.main, '#2c0f36', k.light, true); g.restore();
    },
    light: function (g, k) {
      turn(g, 8, function (i) { var l = i % 2 ? 0.58 : 0.76; cut(g, [[-0.15, -0.28], [-0.05, -0.42, 0, -l], [0.05, -0.42, 0.15, -0.28]], k.main, k.light, 0.045); });
      disc(g, 0, 0, 0.35, k.light); disc(g, 0, 0, 0.29, k.main); disc(g, -0.04, -0.05, 0.18, k.extra);
    },
    shadow: function (g, k) {
      turn(g, 3, function () {
        cut(g, [[0.06, -0.56], [0.5, -0.5, 0.6, -0.04, 0.44, 0.24], [0.42, -0.08, 0.24, -0.26, -0.06, -0.26], [-0.26, -0.26, -0.42, -0.14, -0.5, 0.02], [-0.5, -0.32, -0.26, -0.56, 0.06, -0.56]], k.main, k.light, 0.03);
      });
      disc(g, 0, 0, 0.25, '#0c0518');
      turn(g, 4, function () { cut(g, diamond(0, -0.7, 0.06, 0.12), k.light); });
    },
    psychic: function (g, k) {
      line(g, k.main, 0.075, function () { g.moveTo(0.08, -0.32); g.bezierCurveTo(-0.06, -0.44, 0, -0.74, 0.12, -0.7); g.moveTo(-0.08, 0.32); g.bezierCurveTo(0.06, 0.44, 0, 0.74, -0.12, 0.7); });
      disc(g, 0.13, -0.66, 0.06, k.light); disc(g, -0.13, 0.66, 0.06, k.light);
      cut(g, [[-0.72, 0], [-0.36, -0.36, 0, -0.36], [0.36, -0.36, 0.72, 0], [0.36, 0.36, 0, 0.36], [-0.36, 0.36, -0.72, 0]], '#4a0c54', k.main, 0.085);
      line(g, k.light, 0.075, function () {   // the spiral iris
        for (var i = 0; i <= 40; i++) { var a = i / 40 * Math.PI * 4.2, r = 0.03 + i / 40 * 0.23; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      });
    },
    undead: function (g, k) {
      cut(g, [[0.02, -0.76], [0.0, -0.54, 0.2, -0.46, 0.2, -0.24], [0.28, -0.28, 0.26, -0.38, 0.28, -0.42], [0.42, -0.24, 0.5, -0.04, 0.48, 0.14], [0.2, 0.1, -0.2, 0.1, -0.46, 0.16], [-0.5, -0.12, -0.3, -0.24, -0.2, -0.36], [-0.12, -0.48, -0.12, -0.62, 0.02, -0.76]], k.extra, k.light, 0.05);
      g.save(); g.translate(0, 0.24); skull(g, k.main, k.field, k.light); g.restore();
    }
  };

  /** The whole emblem: a cut-paper seal of radius r, centred on x, y. */
  function paint(g, x, y, r, element) {
    var k = INKS[element];
    if (!k) return false;
    g.save(); g.translate(x, y); g.scale(r, r); g.lineCap = g.lineJoin = 'round';
    disc(g, 0, 0, 1, '#f6ead0'); disc(g, 0, 0, 0.955, k.rim);
    line(g, 'rgba(255,255,255,.4)', 0.025, function () { g.arc(0, 0, 0.9, Math.PI * 0.95, Math.PI * 1.75); });
    disc(g, 0, 0, 0.845, k.field);
    line(g, k.main, 0.018, function () { g.arc(0, 0, 0.8, 0, Math.PI * 2); });
    DRAW[element](g, k);
    g.restore();
    return true;
  }
  /** Just the symbol, for cloth: banners, pennants and signs whose own shape is the background. */
  function symbol(g, x, y, r, element) {
    var k = INKS[element];
    if (!k) return false;
    g.save(); g.translate(x, y); g.scale(r, r); g.lineCap = g.lineJoin = 'round'; DRAW[element](g, k); g.restore();
    return true;
  }

  root.CampaignEmblems = { INKS: INKS, paint: paint, symbol: symbol, has: function (e) { return !!INKS[e]; } };
})(window);
