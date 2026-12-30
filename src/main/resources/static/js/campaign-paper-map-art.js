/**
 * The art of the Adventure world map (campaign-paper-map.js): a pop-up atlas cut from paper, painted in code.
 * Nothing here knows the rules. It is given a size and, per place, how that place looks, and returns pixels:
 *   layout(w, h)            where the fourteen places stand on the page
 *   paintGround(...)        the still page: sea, realm terraces, roads, trees (drawn once per size and state)
 *   landmark(id, px, mode)  one place's pop-up as a canvas: 'open', 'lit' or 'blank' (uncoloured, for sealed realms)
 * Every shape is drawn here, so the page is crisp at any size and a realm can lose or gain its colour with the run.
 * Godot: the ground is one baked SubViewport texture; each landmark is a Sprite2D hinged at its base.
 */
(function () {
  'use strict';

  var INK = '#2b203a', CARD = '#fff8e6', TAU = Math.PI * 2;

  // ---- Small maths ------------------------------------------------------------

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) {
    var p = rgb(a), q = rgb(b);
    return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(p[i] + (q[i] - p[i]) * t).toString(16)).slice(-2); }).join('');
  }
  function alpha(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

  // ---- The fourteen places ----------------------------------------------------

  /* Positions are percent of the page: tall (phones) and wide (landscape, desktop). Compass truth holds for the Wildlands
     and the four core realms only; where the Outer and Elder realms sit is a drawing choice (owner question Q2). */
  var PLACES = [
    { id: 'sanctuary', ring: 'hub', tall: [50, 88], wide: [50, 87] },
    { id: 'wildlands', ring: 'hub', tall: [50, 66], wide: [50, 60] },
    { id: 'ice', ring: 'core', tall: [50, 45.8], wide: [50, 38.7] },
    { id: 'wind', ring: 'core', tall: [15.5, 59], wide: [25.4, 59.1] },
    { id: 'fire', ring: 'core', tall: [84.5, 59], wide: [73, 58] },
    { id: 'earth', ring: 'core', tall: [82, 81], wide: [73, 84] },
    { id: 'water', ring: 'outer', tall: [14.1, 34], wide: [9.3, 40.7] },
    { id: 'electric', ring: 'outer', tall: [38.1, 28], wide: [28.6, 36.6] },
    { id: 'metal', ring: 'outer', tall: [63.1, 28.9], wide: [71.1, 35.2] },
    { id: 'poison', ring: 'outer', tall: [88.2, 35.8], wide: [90.5, 43] },
    { id: 'light', ring: 'elder', tall: [12.4, 15.8], wide: [10.9, 16.7] },
    { id: 'shadow', ring: 'elder', tall: [37.8, 10.8], wide: [36.1, 16.7] },
    { id: 'psychic', ring: 'elder', tall: [62, 10.8], wide: [56.5, 16.7] },
    { id: 'undead', ring: 'elder', tall: [86.5, 18.6], wide: [88.8, 16.7] }
  ];
  var BY_ID = {};
  PLACES.forEach(function (p) { BY_ID[p.id] = p; });

  /* Paper stock per place: [top, light, cliff, accent]. The accents are the shared element colours (style.css :root),
     muted by the paper around them. */
  var STOCK = {
    sanctuary: ['#ecd29a', '#f8e9c0', '#b08350', '#e6b84e'],
    wildlands: ['#a5bd62', '#c6d684', '#6b7f41', '#c98f4e'],
    fire: ['#d2703a', '#eda354', '#5b3230', '#ff501e'],
    ice: ['#d3e7f4', '#f6fcff', '#6f86bb', '#76e6ff'],
    earth: ['#74a055', '#a0c46d', '#6a4a31', '#b48c50'],
    wind: ['#b3cd90', '#dcebb6', '#c0985a', '#96ffb4'],
    water: ['#efdcae', '#fbf0cf', '#b3986a', '#3296ff'],
    metal: ['#94a49a', '#bcc8b8', '#4b5557', '#a0aab4'],
    electric: ['#7384c0', '#a6b3e2', '#2f3a72', '#ffe63c'],
    poison: ['#94a552', '#bcc777', '#4d4a35', '#7ecb4d'],
    light: ['#f2d27c', '#fdeebb', '#c08e45', '#ffe59a'],
    shadow: ['#66508f', '#8b74b8', '#30244d', '#7832b4'],
    psychic: ['#dda5d2', '#f5d0ea', '#8d5f9f', '#c896ff'],
    undead: ['#a096ae', '#c9c0d2', '#584d6a', '#8c78a0']
  };
  var KRAFT = '#d9c49c';
  /** A sealed realm keeps only a breath of its colour: the page has not been painted yet. */
  function stock(id, blank) {
    var s = STOCK[id];
    if (!blank) return s;
    return [mix(mix(s[0], '#cdb996', .8), '#ffffff', .04), mix(mix(s[1], '#e8dabb', .82), '#ffffff', .05), mix(s[2], '#96805f', .78), mix(s[3], '#b9a27a', .7)];
  }

  function layout(w, h) {
    var wide = w / h > 1.05, key = wide ? 'wide' : 'tall';
    var u = wide ? Math.min(w / 860, h / 560) : Math.min(w / 384, h / 590);   // one "unit": a CSS pixel on a 390-wide phone
    var book = { x: 7 * u, y: 21 * u, w: w - 14 * u, h: h - 36 * u };
    var at = {};
    PLACES.forEach(function (p) {
      at[p.id] = { x: book.x + book.w * p[key][0] / 100, y: book.y + book.h * p[key][1] / 100 };
    });
    var size = (wide ? Math.min(book.w / 8.4, book.h / 4.6) : Math.min(book.w / 4.7, book.h / 6.6));
    // Names never go below 11px, so on a short page the landmarks give up the room a name needs between two rows.
    if (wide) size = Math.min(size, Math.max(book.h / 6.4, (book.h * .213 - 18) / .79));
    return { w: w, h: h, u: u, wide: wide, book: book, at: at, size: size };
  }
  function sizeOf(id, L) { return L.size * (id === 'sanctuary' ? 1.16 : BY_ID[id].ring === 'core' ? 1.06 : BY_ID[id].ring === 'elder' ? .96 : 1); }

  // ---- Paper pieces -----------------------------------------------------------

  /** A pen for one cutout: each piece gets a light-to-shade fill, a cream cut edge and a small shadow on the piece behind. */
  function pen(g, k, o) {
    o = o || {};
    var edge = o.edge == null ? 1.15 : o.edge, lit = !!o.lit;
    function bounds(pts) {
      var a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (var i = 0; i < pts.length; i += 2) { a = Math.min(a, pts[i]); c = Math.max(c, pts[i]); b = Math.min(b, pts[i + 1]); d = Math.max(d, pts[i + 1]); }
      return [a, b, c, d];
    }
    function finish(fill, box, p) {
      p = p || {};
      g.save();
      if (!p.flat) { g.shadowColor = 'rgba(38,20,48,.42)'; g.shadowBlur = 2.6 * k; g.shadowOffsetX = .9 * k; g.shadowOffsetY = 1.7 * k; }
      if (box) {
        var gr = g.createLinearGradient(box[0], box[1], box[2], box[3]);
        gr.addColorStop(0, mix(fill, '#ffffff', .2)); gr.addColorStop(.5, fill); gr.addColorStop(1, mix(fill, INK, .2));
        g.fillStyle = gr;
      } else g.fillStyle = fill;
      g.fill();
      g.restore();
      if (p.edge !== 0) { g.lineWidth = p.edge || edge; g.strokeStyle = p.card || CARD; g.lineJoin = 'round'; g.stroke(); }
    }
    var api = {
      g: g, lit: lit,
      poly: function (pts, fill, p) {
        g.beginPath(); g.moveTo(pts[0], pts[1]);
        for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.closePath(); finish(fill, bounds(pts), p); return api;
      },
      rect: function (x, y, w, h, fill, p) { return api.poly([x, y, x + w, y, x + w, y + h, x, y + h], fill, p); },
      circ: function (x, y, r, fill, p) { g.beginPath(); g.arc(x, y, r, 0, TAU); finish(fill, [x - r, y - r, x + r, y + r], p); return api; },
      oval: function (x, y, rx, ry, fill, p) { g.beginPath(); g.ellipse(x, y, rx, ry, (p && p.rot) || 0, 0, TAU); finish(fill, [x - rx, y - ry, x + rx, y + ry], p); return api; },
      path: function (fn, fill, box, p) { g.beginPath(); fn(g); finish(fill, box, p); return api; },
      line: function (pts, color, w) {
        g.beginPath(); g.moveTo(pts[0], pts[1]);
        for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.lineWidth = w || 1; g.strokeStyle = color; g.lineJoin = g.lineCap = 'round'; g.stroke(); return api;
      },
      /** An arched opening; windows glow from behind the paper once the realm has rallied. */
      arch: function (x, y, w, h, fill, p) {
        return api.path(function (c) { c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h + w / 2); c.arc(x, y - h + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w / 2, y); c.closePath(); },
          fill, [x - w / 2, y - h, x + w / 2, y], p);
      },
      win: function (x, y, w, h, square) {
        g.save();
        if (lit) { g.shadowColor = '#ffb732'; g.shadowBlur = 7 * k; }
        g.beginPath();
        if (square) g.rect(x - w / 2, y - h, w, h);
        else { g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h + w / 2); g.arc(x, y - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y); g.closePath(); }
        g.fillStyle = lit ? '#ffe07a' : '#54425a'; g.fill();
        if (lit) g.fill();
        g.restore();
        return api;
      },
      wall: function (x, y, w, h, fill, teeth) {   // a wall standing on y with cut battlements
        var pts = [x, y, x, y - h], n = teeth || Math.max(2, Math.round(w / 7)), s = w / (n * 2 - 1), i;
        for (i = 0; i < n; i++) { pts.push(x + s * 2 * i, y - h - s * .9, x + s * (2 * i + 1), y - h - s * .9, x + s * (2 * i + 1), y - h); if (i < n - 1) pts.push(x + s * (2 * i + 2), y - h); }
        pts.push(x + w, y); api.poly(pts, fill);
        return api.bricks(x, y, w, h);
      },
      bricks: function (x, y, w, h) {
        g.save(); g.globalAlpha = .22; g.fillStyle = INK;
        for (var i = 0; i < w * h / 42; i++) { g.fillRect(x + 1.5 + hash(x + i * 3.1) * (w - 6), y - 2 - hash(y + i * 7.7) * (h - 4), 3.4, .8); }
        g.restore(); return api;
      },
      cone: function (x, y, w, h, fill) { return api.poly([x - w / 2, y, x, y - h, x + w / 2, y], fill).poly([x, y - h, x + w / 2, y, x + w * .12, y], mix(fill, INK, .16), { edge: 0, flat: 1 }); },
      gable: function (x, y, w, h, fill) { return api.poly([x - w / 2 - 2, y, x - w / 2 + h * .55, y - h, x + w / 2 - h * .55, y - h, x + w / 2 + 2, y], fill); },
      flag: function (x, y, h, color, dir) {
        dir = dir || 1;
        api.line([x, y, x, y - h], '#6b4a34', 1.5);
        return api.poly([x, y - h, x + 11 * dir, y - h + 2.6, x + 7.6 * dir, y - h + 4.6, x + 11 * dir, y - h + 7.4, x, y - h + 7.6], color, { edge: .7 });
      },
      house: function (x, y, w, h, wall, roof) {
        api.rect(x - w / 2, y - h, w, h, wall).gable(x, y - h + 1.5, w + 3, h * .85, roof);
        return api.win(x, y - h * .22, w * .22, h * .45, true);
      },
      steps: function (x, y, w, h, n, fill) {
        for (var i = 0; i < n; i++) { var t = i / n; api.rect(x - w / 2 * (1 - t * .5), y - h * (i + 1) / n, w * (1 - t * .5), h / n + .6, mix(fill, '#ffffff', t * .3), { edge: .6 }); }
        return api;
      }
    };
    return api;
  }

  // ---- Trees and small scenery ---------------------------------------------------

  /** Scenery sprites stand on (0, 0) in a 40 x 46 unit box. `v` picks a variant. */
  var SCENERY = {
    round: function (p, c, v) {
      p.poly([-2.2, 0, -1.4, -14, 1.6, -14, 2.4, 0], '#7c5436', { edge: .8 });
      var r = 10 + v * 1.4;
      p.path(function (g) { [[-6, -19, r * .7], [6, -18, r * .72], [0, -25, r * .85]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, c[0], [-14, -34, 14, -10], { edge: 1.6 });
      p.path(function (g) { [[-6, -19, r * .7], [6, -18, r * .72], [0, -25, r * .85]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, c[0], [-14, -34, 14, -10], { edge: 0, flat: 1 });
      p.path(function (g) { [[-5, -22, r * .42], [2, -28, r * .46], [6, -20, r * .3]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, c[1], [-10, -33, 10, -16], { edge: 0, flat: 1 });
    },
    fir: function (p, c, v) {
      p.rect(-1.6, -7, 3.2, 7, '#6c4a3a', { edge: .6 });
      for (var i = 0; i < 3; i++) { var y = -5 - i * 9, w = 11.5 - i * 2.7 + v * .5; p.poly([-w, y, -w * .5, y - 1.5, 0, y + .8, w * .5, y - 1.5, w, y, 0, y - 14], mix(c[0], c[1], i * .28), { edge: 1.1 }); }
      if (c[2]) p.poly([-4.4, -29, 0, -38, 4.4, -29, 1.6, -30.4, 0, -28.4, -1.8, -30.4], c[2], { edge: 0, flat: 1 }).poly([-8, -10.5, -3, -14, -1, -11.5, 1, -13.4, 3, -11.2, 0, -10], c[2], { edge: 0, flat: 1 });
    },
    poplar: function (p, c, v) {   // leaning with the wind
      p.g.save(); p.g.transform(1, 0, -.2, 1, 0, 0);
      p.rect(-1.2, -8, 2.4, 8, '#7c5a3c', { edge: .6 });
      p.path(function (g) { g.moveTo(0, -5); g.bezierCurveTo(-8, -10, -7, -26, 0, -38 - v * 2); g.bezierCurveTo(8, -26, 7, -10, 0, -5); }, c[0], [-8, -38, 8, -5], { edge: 1.3 });
      p.path(function (g) { g.moveTo(-1, -9); g.bezierCurveTo(-5, -14, -4.4, -25, -.6, -33); g.quadraticCurveTo(0, -20, -1, -9); }, c[1], [-5, -33, 0, -9], { edge: 0, flat: 1 });
      p.g.restore();
    },
    dead: function (p, c, v) {
      p.path(function (g) {
        g.moveTo(-3, 0); g.quadraticCurveTo(-1, -10, -2, -17); g.lineTo(-10, -26); g.lineTo(-8.6, -27.4); g.lineTo(-1.6, -21); g.lineTo(-1, -33 - v); g.lineTo(1.2, -33);
        g.lineTo(1.4, -23); g.lineTo(9, -30); g.lineTo(10, -28.6); g.lineTo(2.6, -18); g.quadraticCurveTo(2, -8, 4, 0); g.closePath();
      }, c[0], [-10, -34, 10, 0], { edge: 1.1 });
    },
    hood: function (p, c, v) {   // a drooping, hooded crown
      p.poly([-2, 0, -1.4, -10, 1.6, -10, 2.4, 0], '#3b2c44', { edge: .7 });
      p.path(function (g) { g.moveTo(3 + v, -39); g.bezierCurveTo(-7, -35, -13, -20, -12, -7); g.lineTo(-7.5, -10); g.lineTo(-4, -6); g.lineTo(0, -10); g.lineTo(4, -6); g.lineTo(8, -10); g.lineTo(12, -7); g.bezierCurveTo(12, -21, 9, -31, 3 + v, -39); }, c[0], [-12, -39, 12, -6], { edge: 1.3 });
      p.path(function (g) { g.moveTo(1, -34); g.bezierCurveTo(-6, -29, -9, -20, -9, -13); g.quadraticCurveTo(-3, -22, 1, -34); }, c[1], [-9, -34, 1, -13], { edge: 0, flat: 1 });
    },
    shroom: function (p, c, v) {
      p.poly([-2.6, 0, -1.8, -13 - v, 1.8, -13 - v, 2.8, 0], '#f1e3c0', { edge: .7 });
      p.path(function (g) { g.moveTo(-11, -11 - v); g.bezierCurveTo(-10, -25 - v, 10, -25 - v, 11, -11 - v); g.quadraticCurveTo(0, -7 - v, -11, -11 - v); }, c[0], [-11, -24, 11, -8], { edge: 1.2 });
      p.circ(-4, -15 - v, 1.9, c[1], { edge: 0, flat: 1 }).circ(3, -18 - v, 1.5, c[1], { edge: 0, flat: 1 }).circ(6, -13 - v, 1.2, c[1], { edge: 0, flat: 1 });
    },
    facet: function (p, c, v) {   // a folded paper lollipop
      p.rect(-1.1, -14, 2.2, 14, '#8a6a92', { edge: .6 });
      var r = 10 + v, y = -23, i, a, b;
      p.path(function (g) { for (i = 0; i < 7; i++) { a = i / 7 * TAU - 1.57; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); }, c[0], [-r, y - r, r, y + r], { edge: 1.5 });
      for (i = 0; i < 7; i++) { a = i / 7 * TAU - 1.57; b = (i + 1) / 7 * TAU - 1.57; p.poly([0, y, Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(b) * r, y + Math.sin(b) * r], mix(c[0], c[1], hash(i + v * 5)), { edge: 0, flat: 1 }); }
    },
    rock: function (p, c, v) {
      p.poly([-10, 0, -8, -8, -2, -14 - v * 2, 5, -10, 10, 0], c[0], { edge: 1.2 }).poly([-2, -14 - v * 2, 5, -10, 10, 0, 1, 0], mix(c[0], INK, .25), { edge: 0, flat: 1 });
      if (c[2]) p.poly([-6, -9.5, -2, -14 - v * 2, 4, -10.4, 1, -9, -2, -10.4], c[2], { edge: 0, flat: 1 });
    },
    peak: function (p, c, v) {
      p.poly([-18, 0, -9, -19, -5, -17, 0, -36 - v * 3, 6, -21, 9, -24, 18, 0], c[0], { edge: 1.4 }).poly([0, -36 - v * 3, 6, -21, 9, -24, 18, 0, 3, 0, 1, -14], mix(c[0], INK, .24), { edge: 0, flat: 1 });
      if (c[2]) p.poly([-6, -21.4, 0, -36 - v * 3, 5, -23.6, 2, -20, 0, -24, -3, -19], c[2], { edge: 0, flat: 1 });
    },
    crystal: function (p, c, v) {
      p.poly([-8, 0, -10, -9, -6, -16, -3, -8, -3, 0], c[1], { edge: .9 }).poly([3, 0, 4, -11, 8, -17, 10, -9, 8, 0], mix(c[0], c[1], .4), { edge: .9 }).poly([-4.4, 0, -5, -20, 0, -29 - v * 2, 5, -20, 4.4, 0], c[0], { edge: 1.1 }).poly([0, -29 - v * 2, 5, -20, 4.4, 0, 0, 0], mix(c[0], INK, .22), { edge: 0, flat: 1 });
    },
    reed: function (p, c) {
      [[-6, -22, -2], [-2, -29, 0], [3, -25, 1], [7, -19, 3]].forEach(function (r, i) { p.line([r[0] * .6, 0, r[0], r[1]], c[0], 1.5); p.oval(r[0], r[1], 1.7, 4.6, i % 2 ? '#8b5a3a' : '#a06c42', { edge: .7 }); });
      p.poly([-8, 0, -11, -13, -5, 0], c[1], { edge: .6 }).poly([6, 0, 12, -14, 9, 0], c[1], { edge: .6 });
    },
    coral: function (p, c) {
      p.path(function (g) { g.moveTo(-2, 0); g.lineTo(-3, -9); g.lineTo(-10, -13); g.lineTo(-11, -20); g.lineTo(-8, -20); g.lineTo(-7, -15); g.lineTo(-2.6, -13); g.lineTo(-2, -26); g.lineTo(1.4, -26); g.lineTo(1.8, -15); g.lineTo(7, -18); g.lineTo(7.6, -24); g.lineTo(10.4, -23); g.lineTo(10, -15); g.lineTo(2.4, -9); g.lineTo(3, 0); g.closePath(); }, c[0], [-11, -26, 11, 0], { edge: 1.1 });
    },
    pipe: function (p, c) {
      p.rect(-7, -16, 6, 16, c[0]).rect(-8.4, -18, 8.8, 3.6, c[1]).rect(1, -10, 6, 10, mix(c[0], '#c07a4a', .6)).rect(0, -12, 8, 3, '#d9955e');
    },
    grave: function (p, c) { p.arch(-3, 0, 8, 13, c[0]).arch(6, 0, 6, 9, c[1]); p.line([-3, -8, -3, -4], mix(c[0], INK, .4), .9).line([-4.8, -6.8, -1.2, -6.8], mix(c[0], INK, .4), .9); },
    bush: function (p, c) { p.path(function (g) { [[-5, -4, 5], [5, -4, 5], [0, -7, 6]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, c[0], [-10, -13, 10, 0], { edge: 1.1 }).circ(-2, -8, 2.6, c[1], { edge: 0, flat: 1 }); },
    tulip: function (p, c) { [[-5, -10], [0, -14], [5, -9]].forEach(function (t, i) { p.line([t[0] * .4, 0, t[0], t[1]], '#7a9a4a', 1.2); p.path(function (g) { g.moveTo(t[0] - 3, t[1] - 5); g.lineTo(t[0] - 1, t[1] - 3); g.lineTo(t[0], t[1] - 6); g.lineTo(t[0] + 1, t[1] - 3); g.lineTo(t[0] + 3, t[1] - 5); g.quadraticCurveTo(t[0] + 3, t[1] + 1, t[0], t[1] + 1); g.quadraticCurveTo(t[0] - 3, t[1] + 1, t[0] - 3, t[1] - 5); }, i % 2 ? c[0] : c[1], [t[0] - 3, t[1] - 6, t[0] + 3, t[1] + 1], { edge: .7 }); }); },
    cottage: function (p, c) { p.house(0, 0, 16, 9, c[1], c[0]); p.rect(3.5, -20, 3, 6, mix(c[0], INK, .3), { edge: .5 }); }
  };

  /** What grows where: [scenery, colours, weight, size]. */
  var GROWS = {
    sanctuary: [['round', ['#7fa04e', '#a7c26a'], 3, .8], ['bush', ['#8fb05a', '#b9d07c'], 2, .8], ['cottage', ['#c4583a', '#fbeed0'], 2, .95]],
    wildlands: [['round', ['#6f9a45', '#9dc062'], 5, 1], ['round', ['#8caf4c', '#bed474'], 3, .85], ['fir', ['#4d7f4b', '#79a55e'], 3, .9], ['bush', ['#9cb856', '#c9d987'], 2, .8], ['cottage', ['#b9683c', '#f6e6bf'], 1, .9], ['rock', ['#a79b84', '#cfc4a8'], 1, .7]],
    fire: [['round', ['#c8452a', '#f08a3c'], 5, .95], ['round', ['#e2862f', '#ffc258'], 4, .9], ['peak', ['#4a3636', '#6b4a44'], 2, .85], ['rock', ['#5a4240', '#7c5a50'], 2, .8]],
    ice: [['fir', ['#3f6f74', '#6a9a98', '#ffffff'], 6, .95], ['peak', ['#8da2d4', '#c3d0ee', '#ffffff'], 3, 1], ['crystal', ['#9fdcf4', '#d8f5ff'], 2, .75]],
    earth: [['round', ['#4a7c40', '#7fae55'], 5, 1.1], ['round', ['#628f45', '#a2c562'], 3, .95], ['shroom', ['#c0693f', '#fbeccb'], 2, .75], ['fir', ['#3c6a42', '#639553'], 2, .95]],
    wind: [['poplar', ['#7ba068', '#b0cc88'], 5, .95], ['bush', ['#9dbb78', '#cbe0a2'], 2, .85], ['rock', ['#cdab72', '#ead3a0'], 3, .95]],
    water: [['coral', ['#ef7f63', '#ffb49a'], 3, .8], ['rock', ['#cfb98c', '#efe0b8'], 2, .8], ['bush', ['#4fa694', '#8fd3bd'], 3, .85], ['cottage', ['#2f98a2', '#fdf3d8'], 2, .85]],
    metal: [['pipe', ['#7d8a86', '#a9b5ac'], 3, .95], ['fir', ['#56675a', '#7f917d'], 4, .9], ['rock', ['#6f7a7c', '#98a3a0'], 3, .9]],
    electric: [['crystal', ['#ffd84a', '#fff2a8'], 3, .8], ['peak', ['#4a5697', '#8492cf'], 3, .9], ['fir', ['#3f4d88', '#6675b8'], 4, .85]],
    poison: [['shroom', ['#8c4a88', '#e3b8e0'], 4, .95], ['reed', ['#6f8240', '#a3b55c'], 3, .85], ['dead', ['#5f5638', '#7f7450'], 2, .85], ['round', ['#6f8a3e', '#a0b85a'], 3, .85]],
    light: [['tulip', ['#ffb43c', '#fff3c4'], 3, .85], ['round', ['#e2b23f', '#ffe48c'], 5, .9], ['poplar', ['#d9a63e', '#ffdf84'], 2, .8]],
    shadow: [['hood', ['#4b3870', '#7a62a6'], 6, 1], ['dead', ['#3c2d52', '#5a4776'], 2, .85], ['rock', ['#4e4268', '#75658f'], 1, .75]],
    psychic: [['facet', ['#c77fc4', '#ffd6f4'], 4, .9], ['facet', ['#8f86d8', '#cfcaff'], 3, .8], ['bush', ['#d79acb', '#fbd8f0'], 2, .8]],
    undead: [['dead', ['#5d5169', '#857891'], 4, .95], ['grave', ['#b9b0c2', '#d9d2de'], 3, .85], ['rock', ['#7c7189', '#a59bb0'], 2, .8], ['fir', ['#64597a', '#8b80a0'], 2, .8]]
  };

  var sprites = {}, spriteScale = 0;
  function scenery(name, colors, v, blank, k) {
    if (spriteScale !== k) { sprites = {}; spriteScale = k; }
    var key = name + colors[0] + v + (blank ? 'b' : '');
    if (sprites[key]) return sprites[key];
    var c = canvas(48 * k, 52 * k), g = c.getContext('2d');
    g.scale(k, k); g.translate(24, 47);
    SCENERY[name](pen(g, k, { edge: 1.2 }), colors, v);
    sprites[key] = blank ? unpaint(c, KRAFT) : c;
    return sprites[key];
  }

  /** Take the paint off a cutout: the same shape in bare card. */
  function unpaint(c) {
    var g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, lo = [122, 98, 70], hi = [255, 247, 226];
    for (var i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      var l = Math.pow((d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, .8);
      l = .12 + l * .88;
      for (var j = 0; j < 3; j++) d[i + j] = lo[j] + (hi[j] - lo[j]) * l;
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  // ---- The fourteen landmarks -----------------------------------------------------
  // Each stands on (0, 0), about 120 units wide and up to 118 tall, and must read as a silhouette at 60 px.

  var LANDMARKS = {
    sanctuary: function (p) {
      var stone = '#e9cf9c', roof = '#c4452f', blue = '#3f6fa8';
      p.rect(-15, -92, 30, 62, '#f2deb2').wall(-17, -86, 34, 6, '#e3c48c', 4).cone(0, -91, 26, 20, blue);
      p.flag(0, -110, 14, '#ffd84a');
      p.win(-6, -66, 5, 10).win(6, -66, 5, 10).win(0, -48, 7, 13);
      p.house(-33, -26, 25, 24, '#f6e6bf', '#d2693d').house(33, -26, 25, 24, '#f6e6bf', '#4d86a8').house(-16, -22, 17, 17, '#fbeed0', '#4d86a8').house(17, -22, 17, 17, '#fbeed0', '#d2693d');
      [[-49, 1], [49, -1]].forEach(function (t) { p.rect(t[0] - 9, -48, 18, 46, stone).bricks(t[0] - 9, -2, 18, 44).wall(t[0] - 10.5, -44, 21, 6, '#f2deb2', 3).cone(t[0], -49, 24, 23, roof).win(t[0], -28, 5, 9).flag(t[0], -70, 12, '#ffd84a', t[1]); });
      p.wall(-42, 0, 84, 24, stone, 9);
      p.arch(0, 0, 27, 31, '#c79a5c').arch(0, 0, 19, 25, '#6b4a34');
      if (p.lit) p.arch(0, 0, 13, 19, '#ffd15a', { edge: 0 });
      p.poly([-31, -19, -21, -19, -21, -5, -26, -9, -31, -5], roof, { edge: .8 }).poly([21, -19, 31, -19, 31, -5, 26, -9, 21, -5], roof, { edge: .8 });
      p.poly([-11, 0, 11, 0, 17, 6, -17, 6], '#f6e2b4', { edge: .8 });
    },
    wildlands: function (p) {
      var c = ['#5f8f42', '#9dc062'];
      p.g.save(); p.g.translate(-36, -3); p.g.scale(1.9, 2); SCENERY.round(p, c, 1); p.g.restore();
      p.g.save(); p.g.translate(40, -4); p.g.scale(1.75, 1.9); SCENERY.fir(p, ['#467a46', '#7fae5a'], 0); p.g.restore();
      p.g.save(); p.g.translate(20, 2); p.g.scale(1.3, 1.2); SCENERY.bush(p, ['#8fb05a', '#bdd681']); p.g.restore();
      p.rect(-6, -98, 9, 98, '#8a5a36').poly([-9, -97, -1.5, -108, 6, -97], '#c4452f');
      [[-93, -1, '#4f9fd0'], [-75, 1, '#d8552e'], [-57, -1, '#5fa06a'], [-39, 1, '#b07a3c']].forEach(function (b) {
        var y = b[0], d = b[1]; p.poly([-1.5 - d * 9, y, -1.5 + d * 32, y - 1, -1.5 + d * 43, y + 7, -1.5 + d * 32, y + 14, -1.5 - d * 9, y + 13], b[2], { edge: 1.6 });
        p.line([-1.5 + d * 3, y + 6.6, -1.5 + d * 26, y + 6.4], 'rgba(255,248,230,.8)', 2);
      });
      p.path(function (g) { g.ellipse(-3, -1, 13, 5, 0, 0, TAU); }, '#8aa34f', [-16, -6, 10, 4]);
    },
    fire: function (p) {
      var rock = '#4a3434', stair = '#e8b765', roof = '#b8402a';
      p.path(function (g) { [[-7, -108, 6], [2, -113, 8], [12, -110, 6], [19, -115, 4.5]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, '#fff0dc', [-14, -120, 24, -102], { edge: 0 });
      p.poly([-58, 0, -47, -26, -39, -30, -24, -66, -17, -70, -9, -99, 9, -99, 17, -72, 26, -62, 38, -32, 47, -27, 58, 0], rock);
      p.poly([9, -99, 17, -72, 26, -62, 38, -32, 47, -27, 58, 0, 22, 0, 13, -60], '#36272b', { edge: 0, flat: 1 });
      p.poly([-9, -99, 9, -99, 13, -84, 8, -76, 5, -88, 1, -70, -4, -86, -9, -78, -13, -86], '#ff7a2a', { edge: .8 }).poly([-5, -98, 6, -98, 6, -91, 1, -82, -3, -91], '#ffd45e', { edge: 0, flat: 1 });
      p.line([-24, -60, -31, -40, -27, -28, -36, -10], '#ff6a24', 2.6).line([27, -58, 33, -42, 30, -30, 41, -12], '#ff6a24', 2.6);
      p.rect(-19, -62, 38, 20, '#7a4f42').win(0, -42, 9, 15).win(-12, -45, 4.5, 9).win(12, -45, 4.5, 9);
      p.poly([-25, -61, -16, -73, 16, -73, 25, -61], roof).poly([-13, -72, -7, -83, 7, -83, 13, -72], roof).poly([-3, -82, 0, -91, 3, -82], '#ffd45e', { edge: .6 });
      p.steps(0, 0, 42, 42, 8, stair);
      [[-31, -7], [31, -7], [-27, -24], [27, -24]].forEach(function (b) { p.rect(b[0] - 3, b[1] - 9, 6, 9, '#6b4640', { edge: .8 }).path(function (g) { g.moveTo(b[0], b[1] - 20); g.quadraticCurveTo(b[0] + 6, b[1] - 11, b[0], b[1] - 8); g.quadraticCurveTo(b[0] - 6, b[1] - 11, b[0], b[1] - 20); }, '#ff9a34', [b[0] - 4, b[1] - 20, b[0] + 4, b[1] - 8], { edge: .6 }); });
    },
    earth: function (p) {
      var bark = '#7c5436', leaf = '#4f8142', hi = '#8dbb5a';
      p.path(function (g) { [[-34, -76, 18], [34, -74, 19], [-14, -94, 20], [15, -95, 19], [0, -78, 24], [-48, -60, 11], [50, -58, 11]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, leaf, [-58, -114, 58, -46], { edge: 2.4 });
      p.path(function (g) { [[-34, -76, 18], [34, -74, 19], [-14, -94, 20], [15, -95, 19], [0, -78, 24], [-48, -60, 11], [50, -58, 11]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, leaf, [-58, -114, 58, -46], { edge: 0, flat: 1 });
      p.path(function (g) { [[-37, -82, 9], [-17, -101, 11], [12, -103, 9], [30, -83, 9], [-3, -85, 10], [-50, -63, 5]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, hi, [-58, -112, 50, -58], { edge: 0, flat: 1 });
      p.path(function (g) {
        g.moveTo(-54, 0); g.bezierCurveTo(-48, -20, -35, -20, -29, -40); g.bezierCurveTo(-25, -56, -18, -62, -7, -66); g.lineTo(-13, -80); g.lineTo(-6, -82); g.lineTo(0, -69); g.lineTo(9, -83); g.lineTo(15, -80); g.lineTo(8, -66);
        g.bezierCurveTo(20, -61, 26, -55, 30, -40); g.bezierCurveTo(35, -20, 49, -19, 55, 0); g.lineTo(33, 0); g.bezierCurveTo(30, -11, 25, -13, 21, -16); g.lineTo(20, 0); g.lineTo(-20, 0); g.lineTo(-21, -16); g.bezierCurveTo(-26, -13, -30, -10, -33, 0); g.closePath();
      }, bark, [-54, -82, 55, 0]);
      p.line([-24, -36, -20, -22], '#5a3a26', 1.4).line([25, -36, 21, -22], '#5a3a26', 1.4).line([-14, -56, -4, -50], '#a9794e', 1.4).line([13, -57, 6, -50], '#a9794e', 1.4);
      p.arch(0, 0, 32, 40, '#ead89d').arch(0, 0, 25, 34, '#5a3a26').arch(0, 0, 20, 30, '#a9693c').line([0, 0, 0, -29], '#5a3a26', 1.1).circ(4, -13, 1.6, '#ffd45e', { edge: 0 });
      p.win(-29, -24, 6, 9).win(30, -25, 6, 9).win(0, -47, 9, 8);
      p.g.save(); p.g.translate(-42, 1); p.g.scale(.8, .8); SCENERY.shroom(p, ['#d0693f', '#fbeccb'], 0); p.g.translate(100, 0); p.g.scale(.8, .8); SCENERY.shroom(p, ['#d99a3c', '#fbeccb'], 1); p.g.restore();
    },
    ice: function (p) {
      var a = '#a7e3f6', b = '#6fb4dc', d = '#4d7fb4';
      function spire(x, y, w, h, f) { p.poly([x - w / 2, y, x - w / 2, y - h * .66, x, y - h, x + w / 2, y - h * .66, x + w / 2, y], f).poly([x, y - h, x + w / 2, y - h * .66, x + w / 2, y, x + w * .1, y], mix(f, '#2f4f94', .3), { edge: 0, flat: 1 }).line([x - w * .2, y - 4, x - w * .2, y - h * .62], 'rgba(255,255,255,.75)', 1.2); }
      p.poly([-60, 0, -44, -31, -36, -25, -26, -44, 26, -44, 36, -27, 45, -34, 60, 0], '#8fa3d6').poly([-49, -22, -44, -31, -36, -25, -39, -21, -43, -24], '#ffffff', { edge: 0, flat: 1 }).poly([40, -28, 45, -34, 51, -21, 46, -25], '#ffffff', { edge: 0, flat: 1 });
      spire(-34, -6, 13, 54, b); spire(35, -6, 13, 57, b); spire(-21, -6, 15, 78, a); spire(22, -6, 15, 75, a); spire(0, -6, 24, 112, '#c9f1fc');
      p.poly([-32, -4, -32, -26, -25, -33, -18, -26, -12, -33, -6, -26, 0, -36, 6, -26, 12, -33, 18, -26, 25, -33, 32, -26, 32, -4], '#e4f8ff');
      p.arch(0, 0, 22, 32, d).arch(0, 0, 15, 26, '#2f4f8a'); if (p.lit) p.arch(0, 0, 11, 21, '#ffe07a', { edge: 0 });
      p.win(-22, -9, 5, 11).win(22, -9, 5, 11).win(0, -56, 7, 17).win(-21, -44, 4, 10).win(22, -43, 4, 10);
      p.path(function (g) { g.moveTo(-60, 3); g.quadraticCurveTo(-46, -9, -33, -3); g.quadraticCurveTo(-24, -9, -14, -1); g.lineTo(-10, 5); g.lineTo(-58, 6); g.closePath(); }, '#ffffff', [-60, -8, -10, 5]).path(function (g) { g.moveTo(60, 3); g.quadraticCurveTo(46, -9, 33, -3); g.quadraticCurveTo(24, -9, 14, -1); g.lineTo(10, 5); g.lineTo(58, 6); g.closePath(); }, '#f2fbff', [10, -8, 60, 5]);
      p.g.save(); p.g.translate(-47, 1); p.g.scale(.95, .95); SCENERY.fir(p, ['#3f6f74', '#6a9a98', '#ffffff'], 0); p.g.translate(100, 0); SCENERY.fir(p, ['#3f6f74', '#6a9a98', '#ffffff'], 1); p.g.restore();
    },
    wind: function (p) {
      var sand = '#d9b878', sage = '#8cac7c';
      p.poly([-44, 0, -40, -21, -31, -24, -27, -39, 20, -39, 25, -27, 36, -24, 43, 0], sand).poly([25, -27, 36, -24, 43, 0, 14, 0, 17, -39, 20, -39], '#a98650', { edge: 0, flat: 1 });
      p.line([-38, -13, -12, -10, 8, -14], 'rgba(120,84,44,.5)', 1.1).line([-29, -28, -6, -25, 12, -29], 'rgba(120,84,44,.5)', 1.1);
      p.poly([-30, -38, -20, -44, 12, -44, 23, -38], '#c5dba6');
      p.poly([-17, -42, -11, -98, 5, -98, 11, -42], '#f7ecd0').poly([5, -98, 11, -42, 1, -42, -1, -98], '#dcc79c', { edge: 0, flat: 1 });
      p.rect(-17, -103, 28, 7, sage).cone(-3, -102, 27, 16, '#5f98b4').win(-3, -78, 6, 12).win(-3, -57, 6, 12).arch(-3, -42, 10, 13, '#7a5636');
      // The kite sail: a big folded diamond straining on its line.
      p.line([9, -92, 33, -84], '#7c5a3c', 1.2).line([10, -62, 34, -66], '#7c5a3c', 1.2);
      p.poly([37, -113, 55, -86, 38, -52, 24, -80], '#f08a6a').poly([37, -113, 55, -86, 38, -52], '#cc5f48', { edge: 0, flat: 1 }).poly([37, -113, 38, -52, 24, -80], '#ffb48e', { edge: .5, flat: 1 }).line([24, -80, 55, -86], CARD, 1.1);
      p.poly([38, -51, 45, -45, 36, -41, 44, -34, 34, -33, 39, -26, 32, -30, 33, -40], '#ffd45e', { edge: .7 });
      p.flag(-36, -23, 23, '#96c8a0', -1).flag(-24, -40, 19, '#f3c25a', -1);
      // Curls of wind, cut from pale card.
      [[-56, -84, 24], [-54, -62, 17]].forEach(function (w) {
        [[INK, 5.2], ['#ffffff', 3.4]].forEach(function (q) { p.g.beginPath(); p.g.moveTo(w[0], w[1]); p.g.lineTo(w[0] + w[2], w[1]); p.g.arc(w[0] + w[2], w[1] - 5, 5, 1.57, -2.6, true); p.g.strokeStyle = q[0]; p.g.lineWidth = q[1]; p.g.lineCap = 'round'; p.g.stroke(); });
      });
      p.steps(-3, 0, 17, 36, 6, '#f0dcae');
    },
    water: function (p) {
      var shell = '#f3b9a2', rose = '#e58a7a', teal = '#2f98a2';
      p.path(function (g) { g.moveTo(-60, 4); for (var i = 0; i < 6; i++) g.quadraticCurveTo(-55 + i * 20, -8, -50 + i * 20 + 10, 0); g.lineTo(60, 7); g.lineTo(-60, 7); g.closePath(); }, '#3fa9b8', [-60, -8, 60, 7]);
      p.poly([-48, 2, -45, -16, 47, -16, 51, 2], '#ecd9a8').bricks(-44, 0, 88, 15);
      // A great whelk shell: whorls from the tip down to the mouth, which is the way in.
      [[45, -104, 7, 9], [37, -96, 11, 13], [27, -85, 16, 18], [14, -70, 23, 25]].forEach(function (w, i) {
        p.g.save(); p.g.translate(w[0], w[1]); p.g.rotate(-.72);
        p.path(function (g) { g.ellipse(0, 0, w[2] * .78, w[3] * 1.22, 0, 0, TAU); }, i % 2 ? shell : '#f8d3bb', [-w[2], -w[3], w[2], w[3]], { edge: 1.5 });
        for (var q = -1; q < 2; q++) p.line([w[2] * .55, q * w[3] * .55, -w[2] * .4, q * w[3] * .62], rose, 1.7);
        p.g.restore();
      });
      p.path(function (g) { g.moveTo(-36, -15); g.bezierCurveTo(-54, -44, -34, -80, -3, -80); g.bezierCurveTo(26, -80, 45, -56, 40, -34); g.bezierCurveTo(38, -24, 34, -18, 28, -15); g.closePath(); }, shell, [-46, -80, 44, -15], { edge: 1.8 });
      [[33, -22, 41, -50, 14, -75], [24, -17, 32, -46, -2, -76], [-33, -20, -44, -52, -18, -73]].forEach(function (q) { p.g.beginPath(); p.g.moveTo(q[0], q[1]); p.g.quadraticCurveTo(q[2], q[3], q[4], q[5]); p.g.lineWidth = 2.8; p.g.strokeStyle = rose; p.g.stroke(); });
      p.path(function (g) { g.moveTo(-27, -15); g.bezierCurveTo(-36, -44, -14, -64, 3, -62); g.bezierCurveTo(21, -58, 26, -36, 20, -15); g.closePath(); }, '#fff0dc', [-30, -62, 24, -15], { edge: 1.3 });
      p.path(function (g) { g.moveTo(-18, -15); g.bezierCurveTo(-23, -36, -9, -50, 2, -49); g.bezierCurveTo(14, -46, 17, -30, 13, -15); g.closePath(); }, p.lit ? '#ffe07a' : '#2a6a80', [-20, -49, 16, -15], { edge: .8 });
      p.circ(-3, -29, 4.4, p.lit ? '#ffffff' : '#a9efe6', { edge: .8 });
      p.house(-40, -14, 19, 15, '#fdf3d8', teal).rect(38, -43, 11, 28, '#fdf3d8').cone(43.5, -42, 16, 13, teal).win(43.5, -26, 4.4, 8);
      [-30, -12, 10, 30].forEach(function (x) { p.rect(x - 2, -4, 4, 11, '#9a6b42', { edge: .6 }); });
      p.steps(1, 0, 17, 16, 4, '#fff0d0').flag(-52, -10, 22, '#ff7e5a', -1);
      p.poly([22, 6, 47, 6, 42, 13, 27, 13], '#a5653a').poly([35, 4, 35, -14, 48, 2], '#ffffff', { edge: .8 });
    },
    metal: function (p) {
      var iron = '#7f8d8b', dark = '#4f5a5d', cop = '#c67c48', i, a;
      p.path(function (g) { [[-29, -108, 6], [-21, -114, 7.5], [-11, -112, 5], [37, -96, 5], [45, -101, 6]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, '#f1ede2', [-34, -120, 50, -90], { edge: 0 });
      p.poly([-41, -20, -37, -98, -24, -98, -21, -20], '#8c5240').rect(-39, -102, 17, 6, cop).rect(-38, -82, 15.4, 4.4, cop, { edge: .6 });
      p.poly([30, -20, 33, -84, 44, -84, 48, -20], '#8c5240').rect(31, -88, 15, 6, cop).rect(32, -68, 13.4, 4.2, cop, { edge: .6 });
      // Half a gear rises over the hall like a sun.
      p.path(function (g) { for (i = 0; i <= 12; i++) { a = Math.PI + i / 12 * Math.PI; [[-.1, 27], [-.075, 35], [.075, 35], [.1, 27]].forEach(function (t) { g.lineTo(3 + Math.cos(a + t[0]) * t[1], -42 + Math.sin(a + t[0]) * t[1]); }); } g.closePath(); }, '#b9c3c0', [-34, -78, 38, -42], { edge: 1.4 });
      p.path(function (g) { g.arc(3, -42, 17, Math.PI, 0); g.closePath(); }, dark, [-14, -59, 20, -42]).path(function (g) { g.arc(3, -42, 9, Math.PI, 0); g.closePath(); }, cop, [-6, -51, 12, -42]);
      p.rect(-46, -43, 98, 43, iron).bricks(-46, 0, 98, 43).poly([-52, -42, -40, -53, -29, -42, -17, -53, -6, -42, 6, -53, 18, -42, 30, -53, 42, -42, 58, -42, 58, -38, -52, -38], '#5f8a7c');
      p.arch(3, 0, 28, 32, dark).arch(3, 0, 20, 26, p.lit ? '#ffb545' : '#33292f'); if (p.lit) p.arch(3, 0, 12, 17, '#fff0a8', { edge: 0 });
      [-36, -22, 28, 42].forEach(function (x) { p.win(x, -14, 8, 14, true); p.line([x, -28, x, -14], dark, 1).line([x - 4, -21, x + 4, -21], dark, 1); });
      p.rect(-56, -14, 14, 6, cop).rect(-58, -24, 7, 26, cop).rect(-60, -26, 11, 4, '#e0a06a', { edge: .6 });
      p.poly([-12, 0, 18, 0, 24, 6, -18, 6], '#a9b5ac', { edge: .8 });
    },
    electric: function (p) {
      var st = '#e2dfee', deep = '#3b4888', brass = '#f2b934', i;
      p.path(function (g) { [[-33, -94, 11], [-19, -101, 13], [-3, -97, 11], [14, -103, 13], [30, -96, 11], [42, -91, 7], [-44, -89, 7]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, '#8c97d0', [-52, -116, 50, -82], { edge: 1.6 });
      p.path(function (g) { [[-33, -94, 11], [-19, -101, 13], [-3, -97, 11], [14, -103, 13], [30, -96, 11], [42, -91, 7], [-44, -89, 7]].forEach(function (b) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }); }, '#8c97d0', [-52, -116, 50, -82], { edge: 0, flat: 1 });
      p.poly([-46, 0, -37, -21, -26, -19, -20, -32, 20, -32, 27, -18, 38, -22, 47, 0], '#5362a8').poly([20, -32, 27, -18, 38, -22, 47, 0, 14, 0, 10, -32], deep, { edge: 0, flat: 1 });
      p.poly([-14, -30, -5, -92, 5, -92, 14, -30], st).poly([1, -92, 5, -92, 14, -30, 3, -30], '#a9a8cc', { edge: 0, flat: 1 });
      p.line([-11, -38, 9, -52, -8, -58, 7, -70, -6, -76, 4, -88], deep, 1.8).line([11, -38, -9, -52, 8, -58, -7, -70, 6, -76, -4, -88], deep, 1.8);
      [[-46, 25], [-63, 21], [-79, 17]].forEach(function (r) { p.oval(0, r[0], r[1], 4.6, brass).oval(0, r[0] - 1.6, r[1] * .66, 2.1, '#8a5f1c', { edge: 0, flat: 1 }); });
      p.circ(0, -97, 8.5, p.lit ? '#fff6b0' : '#ffe05a');
      if (p.lit) { p.g.save(); p.g.shadowColor = '#ffe63c'; p.g.shadowBlur = 20; p.g.fillStyle = '#fff6b0'; p.g.beginPath(); p.g.arc(0, -97, 7, 0, TAU); p.g.fill(); p.g.restore(); }
      [1, -1].forEach(function (d) { p.poly([d * 35, -86, d * 22, -62, d * 30, -61, d * 21, -36, d * 44, -66, d * 35, -67, d * 45, -86], '#ffe04a', { edge: 1.3 }); });
      p.house(-31, 0, 23, 15, '#eceaf5', '#4a59a4').house(32, 0, 23, 15, '#eceaf5', '#4a59a4').arch(0, -2, 15, 21, deep).win(0, -4, 8, 15);
    },
    poison: function (p) {
      var glass = '#b9e0b4', bark = '#6d5a3a';
      p.path(function (g) { g.ellipse(0, 0, 57, 9, 0, 0, TAU); }, '#5f9f7c', [-57, -9, 57, 9]).path(function (g) { g.ellipse(-8, -1, 34, 4.4, 0, 0, TAU); }, '#8cc89a', [-42, -5, 26, 4], { edge: 0, flat: 1 });
      [-24, 0, 24].forEach(function (x) { p.rect(x - 2.4, -16, 4.8, 18, bark, { edge: .7 }); });
      p.poly([-38, -13, 38, -13, 42, -7, -42, -7], '#c79b62');
      // The glass bell house.
      p.path(function (g) { g.moveTo(-31, -13); g.bezierCurveTo(-24, -26, -27, -38, -24, -54); g.bezierCurveTo(-20, -76, -10, -86, 0, -87); g.bezierCurveTo(10, -86, 20, -76, 24, -54); g.bezierCurveTo(27, -38, 24, -26, 31, -13); g.closePath(); }, p.lit ? '#e9f39a' : glass, [-30, -87, 31, -13], { edge: 2 });
      p.path(function (g) { g.moveTo(-14, -20); g.bezierCurveTo(-13, -44, -18, -62, -4, -78); g.bezierCurveTo(-24, -72, -22, -40, -24, -20); g.closePath(); }, '#ffffff', [-24, -78, -4, -20], { edge: 0, flat: 1 });
      p.line([0, -87, 0, -13], '#55703e', 1.6).line([-26, -40, 26, -40], '#55703e', 1.6).line([-22, -62, 22, -62], '#55703e', 1.6); p.line([-13, -83, -15, -13], '#55703e', 1).line([13, -83, 15, -13], '#55703e', 1);
      p.rect(-5, -96, 10, 10, '#8c4a88').circ(0, -99, 5, '#c679c0');
      p.arch(0, -12, 15, 24, bark).win(0, -13, 9, 18);
      p.g.save(); p.g.translate(-42, 3); p.g.scale(1.65, 1.75); SCENERY.shroom(p, ['#9a4f95', '#f0c8ec'], 2); p.g.restore();
      p.g.save(); p.g.translate(43, 4); p.g.scale(1.25, 1.75); SCENERY.reed(p, ['#6f8240', '#a3b55c']); p.g.restore();
      p.g.save(); p.g.translate(27, 5); p.g.scale(.9, .95); SCENERY.shroom(p, ['#c679c0', '#fbe3f8'], 0); p.g.restore();
      p.circ(-24, -99, 3.4, '#a7d86a', { edge: .8 }).circ(17, -106, 2.6, '#a7d86a', { edge: .8 }).circ(-13, -110, 2, '#c4e88c', { edge: .7 });
    },
    light: function (p) {
      var gold = '#f0b83c', i, a;
      for (i = 0; i <= 12; i++) { a = Math.PI + i / 12 * Math.PI; var len = i % 2 ? 52 : 66, w = .075; p.poly([Math.cos(a - w) * 32, -46 + Math.sin(a - w) * 32, Math.cos(a) * len, -46 + Math.sin(a) * len, Math.cos(a + w) * 32, -46 + Math.sin(a + w) * 32], i % 2 ? '#ffe08a' : gold, { edge: 1.1 }); }
      p.path(function (g) { g.arc(0, -46, 37, Math.PI, 0); g.lineTo(37, -14); g.lineTo(-37, -14); g.closePath(); }, '#fbe6ae', [-37, -83, 37, -14], { edge: 1.8 });
      p.path(function (g) { g.arc(0, -46, 29, Math.PI, 0); g.lineTo(29, -14); g.lineTo(-29, -14); g.closePath(); }, '#e9a93a', [-29, -75, 29, -14]);
      p.path(function (g) { g.arc(0, -44, 21, Math.PI, 0); g.lineTo(21, -14); g.lineTo(-21, -14); g.closePath(); }, p.lit ? '#fff7c4' : '#8c5e34', [-21, -65, 21, -14]);
      p.circ(0, -45, 11, p.lit ? '#ffffff' : '#ffd45e');
      for (i = 0; i < 8; i++) { a = i / 8 * TAU; p.line([Math.cos(a) * 13.5, -45 + Math.sin(a) * 13.5, Math.cos(a) * 17.5, -45 + Math.sin(a) * 17.5], '#ffd45e', 1.8); }
      [-45, 45].forEach(function (x) { p.rect(x - 6, -46, 12, 34, '#f8e2b0').cone(x, -45, 17, 15, '#d98f3a').win(x, -23, 5, 11); });
      p.rect(-46, -15, 92, 5.6, '#fdf1cc').rect(-51, -10, 102, 5.6, '#f3d998').rect(-56, -5, 112, 6, '#e2bd70');
    },
    shadow: function (p) {
      var c1 = '#382a58', c2 = '#4f3d7a', c3 = '#6c5799';
      function crown(x, y, w, h, f, lean) {
        p.poly([x - w * .13, y, x - w * .07, y - h * .4, x + w * .07, y - h * .4, x + w * .13, y], '#4a3560');
        p.path(function (g) { g.moveTo(x + lean, y - h); g.bezierCurveTo(x - w * .34, y - h * .88, x - w * .56, y - h * .48, x - w * .54, y - h * .27); g.lineTo(x - w * .36, y - h * .35); g.lineTo(x - w * .2, y - h * .22); g.lineTo(x, y - h * .34); g.lineTo(x + w * .2, y - h * .22); g.lineTo(x + w * .36, y - h * .35); g.lineTo(x + w * .54, y - h * .27); g.bezierCurveTo(x + w * .54, y - h * .52, x + w * .32, y - h * .84, x + lean, y - h); }, f, [x - w / 2, y - h, x + w / 2, y], { edge: 1.6 });
        p.path(function (g) { g.moveTo(x + lean * .6, y - h * .88); g.bezierCurveTo(x - w * .3, y - h * .74, x - w * .4, y - h * .5, x - w * .4, y - h * .32); g.quadraticCurveTo(x - w * .12, y - h * .52, x + lean * .6, y - h * .88); }, mix(f, '#cdb6ff', .28), [x - w / 2, y - h, x, y - h * .3], { edge: 0, flat: 1 });
      }
      p.path(function (g) { g.arc(33, -95, 14, .5, 4.9); g.arc(39, -99, 12.5, 4.5, .9, true); g.closePath(); }, '#ffe9b0', [18, -110, 46, -80]);
      crown(-19, -8, 34, 98, c1, 10); crown(21, -8, 34, 90, c1, -8); crown(-41, 0, 34, 74, c2, 10); crown(43, 0, 33, 70, c2, -10); crown(1, -2, 42, 84, c3, 12);
      // One lantern, hung where the path goes in.
      p.line([4, -36, 13, -34, 13, -22], '#d9b878', 1.8);
      p.g.save(); p.g.shadowColor = '#ffb732'; p.g.shadowBlur = p.lit ? 26 : 9; p.g.fillStyle = '#ffd45e'; p.g.beginPath(); p.g.moveTo(9, -23); p.g.lineTo(17, -23); p.g.lineTo(19, -11); p.g.lineTo(7, -11); p.g.closePath(); p.g.fill(); if (p.lit) { p.g.fill(); p.g.fill(); } p.g.restore();
      if (p.lit) { p.win(-20, -20, 4, 5, true).win(24, -19, 4, 5, true).win(-34, -26, 3.6, 5, true).win(38, -27, 3.6, 5, true); }
      p.path(function (g) { g.moveTo(-9, 0); g.lineTo(11, 0); g.quadraticCurveTo(12, 4, 19, 7); g.lineTo(-17, 7); g.quadraticCurveTo(-10, 4, -9, 0); }, '#c3b2dd', [-17, 0, 19, 7], { edge: .7 });
    },
    psychic: function (p) {
      var cols = ['#c77fc4', '#eeb0df', '#9c86dc', '#f7cdec', '#b79af0', '#e298d4'], r = 41, cx = 0, cy = -16, i, j, a, b, n = 7;
      // A dome of folded facets.
      var rings = [[0, 1], [.36, .93], [.7, .66], [1, .16]].map(function (t, ri) { var row = []; for (i = 0; i <= n; i++) { a = Math.PI + (i / n) * Math.PI; row.push([cx + Math.cos(a) * r * (ri === 3 ? .16 : t[1]) , cy - r * 1.18 * t[0] * (1 - .12 * Math.abs(Math.cos(a)))]); } return row; });
      p.path(function (g) { g.moveTo(cx - r - 2, cy); g.bezierCurveTo(cx - r - 3, cy - 36, cx - 18, cy - 53, cx, cy - 53); g.bezierCurveTo(cx + 18, cy - 53, cx + r + 3, cy - 36, cx + r + 2, cy); g.closePath(); }, '#d58fcd', [-43, -69, 43, -16], { edge: 1.8 });
      for (j = 0; j < 3; j++) for (i = 0; i < n; i++) {
        var A = rings[j][i], B = rings[j][i + 1], C = rings[j + 1][i + 1], D = rings[j + 1][i];
        p.poly([A[0], A[1], B[0], B[1], C[0], C[1]], cols[(i + j * 2) % 6], { edge: .55, flat: 1 }).poly([A[0], A[1], C[0], C[1], D[0], D[1]], cols[(i * 2 + j + 3) % 6], { edge: .55, flat: 1 });
      }
      p.path(function (g) { g.arc(0, -91, 15, .35, 5.2); g.arc(6.5, -94, 13.4, 4.9, .72, true); g.closePath(); }, '#ffe08a', [-15, -106, 13, -76], { edge: 1.4 }).line([0, -76, 0, -66], '#8d5f9f', 1.8);
      p.rect(-46, -17, 92, 7, '#f7e3f4').rect(-51, -10, 102, 10, '#b98cc4');
      p.arch(0, -10, 21, 27, '#fdf0fa').arch(0, -10, 14, 21, p.lit ? '#ffe07a' : '#5a3f78');
      [[-49, -62, 8, -.3], [50, -70, 9, .4], [-38, -96, 6, .2], [36, -101, 5.4, -.5]].forEach(function (s, q) { p.g.save(); p.g.translate(s[0], s[1]); p.g.rotate(s[3]); p.poly([0, -s[2] * 1.4, s[2], 0, 0, s[2] * 1.4, -s[2], 0], cols[q + 1]).poly([0, -s[2] * 1.4, s[2], 0, 0, s[2] * 1.4], mix(cols[q + 1], INK, .22), { edge: 0, flat: 1 }); p.g.restore(); });
      p.win(-36, 0, 5, 7, true).win(36, 0, 5, 7, true).win(-22, 0, 5, 7, true).win(22, 0, 5, 7, true);
      p.steps(0, 6, 25, 15, 3, '#fbe3f6');
    },
    undead: function (p) {
      var post = '#6b5d78', stone = '#cfc7d6', i;
      p.g.save(); p.g.translate(-39, -4); p.g.scale(2.1, 2.5); SCENERY.dead(p, ['#554862'], 0); p.g.restore();
      p.path(function (g) { g.ellipse(4, -2, 52, 9, 0, 0, TAU); }, '#8a7e99', [-48, -11, 56, 7]);
      [[-39, -9, 9, 15], [-22, -13, 8, 13], [36, -12, 8, 15], [50, -6, 10, 18]].forEach(function (s) { p.arch(s[0], s[1] + 7, s[2], s[3], stone); });
      p.poly([-25, -2, -19, -84, -12, -84, -15, -2], post).poly([33, -2, 27, -84, 20, -84, 23, -2], post).line([-22, -34, 29, -34], '#4b3f58', 2.4);
      p.poly([-32, -82, 4, -108, 40, -82, 34, -78, 4, -98, -26, -78], '#4b3f58').rect(-25, -82, 58, 6, '#83738f').circ(4, -107, 4, '#e6b84e', { edge: .8 });
      p.path(function (g) { g.moveTo(-3, -75); g.lineTo(11, -75); g.bezierCurveTo(17, -64, 16, -52, 24, -43); g.lineTo(-16, -43); g.bezierCurveTo(-8, -52, -9, -64, -3, -75); }, p.lit ? '#ffe07a' : '#c7a050', [-16, -75, 24, -43], { edge: 1.5 }).circ(4, -41, 4.4, '#7c5a2c').rect(-17, -46, 42, 4, '#a07c36', { edge: .6 });
      p.arch(4, 2, 20, 24, '#e2dce6').arch(4, 2, 13, 18, '#3c3148'); if (p.lit) p.arch(4, 2, 9, 13, '#ffe07a', { edge: 0 });
      [[-31, 6, 9, 14], [-14, 9, 8, 11], [24, 9, 8, 12], [41, 6, 9, 14]].forEach(function (s) { p.arch(s[0], s[1], s[2], s[3], '#e2dce6'); });
      for (i = 0; i < (p.lit ? 4 : 0); i++) { var x = [-38, -8, 20, 47][i]; p.g.save(); p.g.shadowColor = '#ffb732'; p.g.shadowBlur = 12; p.g.fillStyle = '#ffe07a'; p.g.beginPath(); p.g.ellipse(x, 1, 1.7, 3, 0, 0, TAU); p.g.fill(); p.g.restore(); }
    }
  };

  /** Outline a finished cutout: a cream card border inside a thin ink line, like the stickers in the 3D world. */
  function cutout(src, card, ink) {
    var pad = Math.ceil(card + ink + 1), out = canvas(src.width + pad * 2, src.height + pad * 2), g = out.getContext('2d'), i, a;
    function tint(color) { var c = canvas(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.drawImage(src, 0, 0); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; }
    var dark = tint(INK), cream = tint(CARD);
    for (i = 0; i < 20; i++) { a = i / 20 * TAU; g.drawImage(dark, pad + Math.cos(a) * (card + ink), pad + Math.sin(a) * (card + ink)); }
    for (i = 0; i < 20; i++) { a = i / 20 * TAU; g.drawImage(cream, pad + Math.cos(a) * card, pad + Math.sin(a) * card); }
    g.drawImage(src, pad, pad);
    return { canvas: out, pad: pad, dark: dark };
  }

  /** A sprite as one of the map's paper stickers, `px` device pixels tall. */
  function sticker(img, px) {
    var k = px / img.naturalHeight, c = canvas(img.naturalWidth * k, px), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    var out = cutout(c, Math.max(1.6, px * .028), Math.max(1, px * .014));
    return { canvas: out.canvas, shade: out.dark, pad: out.pad, ax: out.canvas.width / 2, ay: out.canvas.height - out.pad, w: out.canvas.width, h: out.canvas.height };
  }

  /**
   * One landmark, `px` device pixels wide. Returns { canvas, ax, ay, w, h }: (ax, ay) is the hinge, the point on the
   * canvas that stands on the page.
   */
  function landmark(id, px, mode) {
    var k = px / 120, w = 140, h = 142, c = canvas(w * k, h * k), g = c.getContext('2d');
    g.scale(k, k); g.translate(70, 124);
    LANDMARKS[id](pen(g, k, { lit: mode === 'lit', edge: clamp(.75 / k, 1, 1.7) }));
    if (mode === 'blank') unpaint(c);
    var card = Math.max(1.2, 1.15 * k), ink = Math.max(.9, .6 * k), out = cutout(c, card, ink);
    return { canvas: out.canvas, shade: out.dark, pad: out.pad, ax: 70 * k + out.pad, ay: 124 * k + out.pad, w: out.canvas.width, h: out.canvas.height };
  }

  /** The all-black shape test from the design notes: does each landmark read with no colour at all? */
  function silhouette(id, px) {
    var s = landmark(id, px, 'open'), g = s.canvas.getContext('2d');
    g.globalCompositeOperation = 'source-in'; g.fillStyle = INK; g.fillRect(0, 0, s.w, s.h);
    return s;
  }

  // ---- The page ---------------------------------------------------------------

  /** Hand-cut outline of each realm: the ground nearer to it than to any neighbour, less a channel, cut in short snips. */
  function cells(L) {
    var ids = PLACES.map(function (p) { return p.id; }), b = L.book, u = L.u, N = 60;
    var inset = 9 * u, weight = { wildlands: 13 * u, sanctuary: 4 * u, ice: 2 * u }, gap = 6.5 * u;
    var centre = {};
    ids.forEach(function (id) { centre[id] = { x: L.at[id].x, y: L.at[id].y - 3 * u }; });
    var out = {};
    ids.forEach(function (id, n) {
      var c = centre[id], radii = [], i, j;
      for (i = 0; i < N; i++) {
        var a = i / N * TAU, dx = Math.cos(a), dy = Math.sin(a), t = 14 * u, ok = true, step = 2 * u, max = (L.wide ? 118 : 92) * u;
        while (ok && t < max) {
          t += step;
          var x = c.x + dx * t, y = c.y + dy * t;
          if (x < b.x + inset || x > b.x + b.w - inset || y < b.y + inset || y > b.y + b.h - inset - 6 * u) ok = false;
          for (j = 0; ok && j < ids.length; j++) {
            if (ids[j] === id) continue;
            var o = centre[ids[j]];
            if (t - (weight[id] || 0) > Math.hypot(x - o.x, y - o.y) - (weight[ids[j]] || 0) - gap * 2) ok = false;
          }
        }
        radii.push(t - step);
      }
      var pts = [];
      for (i = 0; i < N; i++) {
        var smooth = (radii[(i + N - 1) % N] + radii[i] * 2 + radii[(i + 1) % N]) / 4;
        var r = Math.min(radii[i], smooth) * (1 - .05 * hash(n * 91 + i)) - 3.5 * u * hash(n * 37 + (i >> 1) * 5), t2 = i / N * TAU;
        pts.push([c.x + Math.cos(t2) * r, c.y + Math.sin(t2) * r]);
      }
      out[id] = { pts: pts, c: c };
    });
    return out;
  }
  /* Every island's coast, once per sheet size: the world map and the regional pages draw from this one list. */
  var coastKey = '', coastList = null;
  function coasts(L) {
    var key = L.w + 'x' + L.h;
    if (key !== coastKey) { coastList = cells(L); coastKey = key; }
    return coastList;
  }
  /**
   * One island brought up close: the world map seen through one camera that fills the page with `id`. Same coast, same
   * proportions, never stretched. to(p) carries any point of the world map to the page, so neighbours, roads and the
   * opening all keep their true places round it. `room` is the sheet's margins, [left, top, bottom, right], and last how
   * much of the spare height goes above the island (a half unless told).
   */
  function closeUp(L, id, room) {
    var C = coasts(L), b = L.book, box = [1e9, 1e9, -1e9, -1e9];
    C[id].pts.forEach(function (p) { box = [Math.min(box[0], p[0]), Math.min(box[1], p[1]), Math.max(box[2], p[0]), Math.max(box[3], p[1])]; });
    var right = room[3] == null ? room[0] : room[3], above = room[4] == null ? .5 : room[4], w = b.w - room[0] - right, h = b.h - room[1] - room[2], s = Math.min(w / (box[2] - box[0]), h / (box[3] - box[1]));
    var dx = b.x + room[0] + w / 2 - (box[0] + box[2]) / 2 * s, dy = b.y + room[1] + (h - (box[3] - box[1]) * s) * above - box[1] * s;
    function to(p) { return [p[0] * s + dx, p[1] * s + dy]; }
    function island(n) { var c = to([C[n].c.x, C[n].c.y]); return { id: n, pts: C[n].pts.map(to), c: { x: c[0], y: c[1] } }; }
    return { id: id, s: s, dx: dx, dy: dy, to: to, island: island, world: C[id], land: island(id), box: { x: box[0] * s + dx, y: box[1] * s + dy, w: (box[2] - box[0]) * s, h: (box[3] - box[1]) * s } };
  }
  /** The ways that reach one island, each starting out at sea or on another shore: { from, pts, trail }. */
  function waysTo(L, id) {
    var R = roadPoints(L), out = [];
    Object.keys(R).forEach(function (n) { if (n === id) out.push({ from: 'wildlands', pts: R[n] }); else if (id === 'wildlands') out.push({ from: n, pts: R[n].slice().reverse() }); });
    trailPoints(L).forEach(function (t) { if (t.to === id) out.push({ from: t.from === 'caravan' ? 'wildlands' : t.from, pts: t.pts, trail: true }); });
    return out;
  }
  function trace(g, pts, dx, dy, s, c) {
    g.beginPath();
    pts.forEach(function (p, i) {
      var x = p[0], y = p[1];
      if (s != null) { x = c.x + (x - c.x) * s; y = c.y + (y - c.y) * s; }
      g[i ? 'lineTo' : 'moveTo'](x + (dx || 0), y + (dy || 0));
    });
    g.closePath();
  }
  function inside(pts, x, y) {
    var hit = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  }

  /* The real Wildlands roads (campaign-adventure-map.js WILD_ROADS, map pixels), so the page agrees with the walk. */
  var ROADS = {
    sanctuary: [[2500, 2100], [2480, 2500], [2545, 3000], [2500, 3600], [2500, 4126]],
    ice: [[2500, 2100], [2460, 1500], [2520, 900], [2500, 640], [2500, 320]],
    wind: [[2500, 2100], [2000, 2160], [1400, 2060], [900, 2200], [560, 2410], [330, 2420], [330, 2100]],
    fire: [[2500, 2100], [3100, 2050], [3700, 2150], [4100, 2200], [4440, 2410], [4670, 2420], [4670, 2100]],
    earth: [[2545, 3000], [3100, 3160], [3450, 3330], [3620, 3560], [3860, 3760], [4200, 3830], [4200, 3520]]
  };
  // Beyond the Wildlands there is no road, only the Caravan's stitched trail.
  var TRAILS = [['caravan', 'electric'], ['caravan', 'metal'], ['electric', 'water'], ['metal', 'poison'], ['electric', 'shadow'], ['metal', 'psychic'], ['water', 'light'], ['poison', 'undead']];

  function roadPoints(L, mapRoads) {
    var at = L.at, out = {}, roads = mapRoads || ROADS;
    function piece(v, a, av, b, bv, c, cv) { return v < b ? av + (v - a) / (b - a) * (bv - av) : bv + (v - b) / (c - b) * (cv - bv); }
    Object.keys(roads).forEach(function (id) {
      var raw = roads[id].map(function (p) {
        return [piece(p[0], 330, at.wind.x, 2500, at.wildlands.x, 4670, at.fire.x) + (p[0] - 2500 > -70 && p[0] - 2500 < 70 ? (p[0] - 2500) * .12 * L.u : 0), piece(p[1], 320, at.ice.y, 2100, at.wildlands.y, 4126, at.sanctuary.y)];
      });
      var end = raw[raw.length - 1], tx = at[id].x - end[0], ty = at[id].y - end[1], n = raw.length - 1;
      out[id] = spline(raw.map(function (p, i) { var t = i / n; return [p[0] + tx * t, p[1] + ty * t]; }));
    });
    return out;
  }
  function spline(p) {
    var out = [];
    for (var i = 0; i < p.length - 1; i++) {
      var a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (var s = 0; s < 10; s++) {
        var t = s / 10, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(function (k) { return .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3); }));
      }
    }
    out.push(p[p.length - 1]);
    return out;
  }
  function caravan(L) { var a = L.at; return { x: a.wildlands.x + (a.fire.x - a.wildlands.x) * (L.wide ? .5 : .47), y: a.ice.y + (a.wildlands.y - a.ice.y) * (L.wide ? .47 : .5) }; }
  function trailPoints(L) {
    var spot = function (id) { return id === 'caravan' ? caravan(L) : L.at[id]; };
    return TRAILS.map(function (t, i) {
      var a = spot(t[0]), b = spot(t[1]), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, bend = (i % 2 ? 1 : -1) * 9 * L.u, d = Math.hypot(b.x - a.x, b.y - a.y) || 1, pts = [];
      for (var s = 0; s <= 24; s++) { var q = s / 24, v = 1 - q; pts.push([v * v * a.x + 2 * v * q * (mx - (b.y - a.y) / d * bend) + q * q * b.x, v * v * a.y + 2 * v * q * (my + (b.x - a.x) / d * bend) + q * q * b.y]); }
      return { from: t[0], to: t[1], pts: pts };
    });
  }

  /** The way from one place to another: along the drawn roads where there are any, otherwise a paper glider's arc. */
  function route(L, from, to) {
    if (from === to || !L.at[from] || !L.at[to]) return null;
    var R = roadPoints(L), out;
    function leg(id) { return id === 'earth' ? R.sanctuary.slice(0, 20).concat(R.earth) : R[id]; }
    if ((from === 'wildlands' || R[from]) && (to === 'wildlands' || R[to])) {
      if (from === 'wildlands') out = leg(to);
      else if (to === 'wildlands') out = leg(from).slice().reverse();
      else if (from === 'sanctuary' && to === 'earth') out = R.sanctuary.slice(20).reverse().concat(R.earth);
      else if (from === 'earth' && to === 'sanctuary') out = R.earth.slice().reverse().concat(R.sanctuary.slice(20));
      else out = leg(from).slice().reverse().concat(leg(to));
      return { walk: true, pts: out };
    }
    var a = L.at[from], b = L.at[to], lift = Math.min(70 * L.u, 26 * L.u + Math.hypot(b.x - a.x, b.y - a.y) * .22), pts = [];
    for (var i = 0; i <= 40; i++) { var t = i / 40; pts.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * lift]); }
    return { walk: false, pts: pts };
  }

  var grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    var c = grainTile = canvas(180, 180), x = c.getContext('2d'), d = x.createImageData(180, 180), i, f;
    for (i = 0; i < d.data.length; i += 4) { var v = 200 + hash(i * .37) * 55; d.data[i] = v; d.data[i + 1] = v - 3; d.data[i + 2] = v - 9; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    x.lineWidth = .7;
    for (f = 0; f < 90; f++) { var fx = hash(f) * 180, fy = hash(f + 99) * 180, a = hash(f + 7) * TAU; x.strokeStyle = f % 3 ? 'rgba(110,90,80,.35)' : 'rgba(255,255,255,.6)'; x.beginPath(); x.moveTo(fx, fy); x.quadraticCurveTo(fx + Math.cos(a + 1) * 5, fy + Math.sin(a + 1) * 5, fx + Math.cos(a) * 11, fy + Math.sin(a) * 11); x.stroke(); }
    return c;
  }
  function line(g, pts, dy) { g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1] + (dy || 0)); }); }

  /**
   * The empty book: covers, page stack and a torn page of open water. Leaves the page clipped, for a caller to add its
   * shores and then restore(). The regional pages (campaign-region-map-art.js) are leaves of this same book.
   */
  /** The torn edge of the open spread, as a path. */
  function bookClip(g, L) {
    var u = L.u, b = L.book, e = 3.2 * u, pad = e + 2 * u, along;
    g.beginPath();
    // Each side starts and stops short of the corner; run right into it and the tears cross and leave spikes.
    for (along = pad; along < b.w - pad; along += 7 * u) g.lineTo(b.x + along, b.y + e + hash(along) * 2 * u);
    for (along = pad; along < b.h - pad; along += 7 * u) g.lineTo(b.x + b.w - e - hash(along + 3) * 2 * u, b.y + along);
    for (along = b.w - pad; along > pad; along -= 7 * u) g.lineTo(b.x + along, b.y + b.h - e - hash(along + 5) * 2 * u);
    for (along = b.h - pad; along > pad; along -= 7 * u) g.lineTo(b.x + e + hash(along + 9) * 2 * u, b.y + along);
    g.closePath();
  }
  /** The book and its sea as short steps, for a page that is printed while something moves. Each leaves `g` as it was. */
  function bookSteps(g, L, dpr) {
    var u = L.u, b = L.book, steps = [boards], i;
    for (i = 0; i < 30; i += 5) steps.push(waves.bind(null, i, i + 5));
    return steps;
    function boards() {
      // The book: cover boards, a block of pages, then the open spread.
      g.save();
      g.shadowColor = 'rgba(24,14,36,.6)'; g.shadowBlur = 16 * u * dpr; g.shadowOffsetY = 9 * u * dpr; g.fillStyle = '#7e2f2c'; round(g, b.x - 6 * u, b.y - 4 * u, b.w + 12 * u, b.h + 16 * u, 6 * u); g.fill(); g.restore();
      g.strokeStyle = 'rgba(255,205,120,.55)'; g.lineWidth = 1 * u; round(g, b.x - 4 * u, b.y - 2 * u, b.w + 8 * u, b.h + 12 * u, 5 * u); g.stroke();
      for (var i = 7; i >= 0; i--) { g.fillStyle = i % 2 ? '#d8c198' : '#fff3d6'; round(g, b.x - .3 * i * u, b.y, b.w + .6 * i * u, b.h + i * 1.05 * u, 4 * u); g.fill(); }
      var sea = g.createLinearGradient(0, b.y, 0, b.y + b.h);
      sea.addColorStop(0, '#5b7fb4'); sea.addColorStop(.35, '#3b93ac'); sea.addColorStop(1, '#2b7f95');
      g.fillStyle = CARD; round(g, b.x, b.y, b.w, b.h, 4 * u); g.fill();
      // The page edge is torn by hand, so the sea stops a little short of it.
      bookClip(g, L); g.fillStyle = sea; g.fill();
    }
    function waves(from, to) {   // sheets of cut waves
      g.save(); bookClip(g, L); g.clip();
      for (var i = from; i < to; i++) {
        var wy = b.y + b.h * i / 30, amp = (2 + hash(i) * 2) * u, len = (13 + hash(i + 4) * 9) * u;
        g.beginPath(); g.moveTo(b.x - 9, b.y + b.h + 9);
        for (var x = b.x - 9; x < b.x + b.w + len; x += len) { g.quadraticCurveTo(x + len * .25, wy - amp * 2, x + len * .5, wy); g.quadraticCurveTo(x + len * .75, wy + amp * 1.2, x + len, wy); }
        g.lineTo(b.x + b.w + 40, b.y + b.h + 9); g.closePath();
        g.save(); g.shadowColor = 'rgba(10,30,60,.3)'; g.shadowBlur = 2.5 * u * dpr; g.shadowOffsetY = -1 * u * dpr;
        g.fillStyle = mix(mix('#6d93c4', '#2f8ba0', clamp(i / 14, 0, 1)), i % 2 ? '#ffffff' : '#0c4a63', .07 + hash(i + 8) * .06); g.fill(); g.restore();
        g.strokeStyle = 'rgba(235,250,250,.32)'; g.lineWidth = .7 * u; g.stroke();
      }
      g.restore();
    }
  }
  /** All of it at once. Leaves `g` clipped to the spread; the caller restores. */
  function openBook(g, L, dpr) { bookSteps(g, L, dpr).forEach(function (f) { f(); }); g.save(); bookClip(g, L); g.clip(); }
  /** Last on every page: the crease, one lamp and the tooth of the paper. */
  function closeBook(g, L) {
    var u = L.u, b = L.book;
    // The spine: the page dips into it, and the light catches the far side.
    var mid = b.x + b.w / 2, sp = g.createLinearGradient(mid - 20 * u, 0, mid + 20 * u, 0);
    sp.addColorStop(0, 'rgba(43,25,58,0)'); sp.addColorStop(.47, 'rgba(43,25,58,.17)'); sp.addColorStop(.5, 'rgba(43,25,58,.3)'); sp.addColorStop(.53, 'rgba(255,250,230,.24)'); sp.addColorStop(1, 'rgba(255,250,230,0)');
    g.fillStyle = sp; g.fillRect(mid - 20 * u, b.y, 40 * u, b.h);

    // One lamp, upper left, over the whole page; then the tooth of the paper.
    g.save(); g.globalCompositeOperation = 'soft-light';
    var lamp = g.createRadialGradient(b.x + b.w * .26, b.y + b.h * .16, 0, b.x + b.w * .4, b.y + b.h * .45, Math.max(b.w, b.h) * .85);
    lamp.addColorStop(0, 'rgba(255,240,196,.72)'); lamp.addColorStop(.5, 'rgba(255,240,196,.05)'); lamp.addColorStop(1, 'rgba(34,16,62,.6)');
    g.fillStyle = lamp; g.fillRect(b.x, b.y, b.w, b.h); g.restore();
    g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .34; g.fillStyle = g.createPattern(grain(), 'repeat'); g.fillRect(b.x - 6 * u, b.y - 4 * u, b.w + 12 * u, b.h + 16 * u); g.restore();
  }

  /**
   * Paint the still page into `g` (CSS pixels). `blank(id)` says which realms are still sealed, `box(id)` is each
   * place's landmark and label rectangle, which scenery keeps clear of.
   */
  function paintGround(g, L, dpr, blank, box) {
    var u = L.u, b = L.book, C = coasts(L), order = PLACES.map(function (p) { return p.id; }).sort(function (a, c) { return L.at[a].y - L.at[c].y; });
    var roads = roadPoints(L), trails = trailPoints(L), i, j;
    function soft(blur, y, a, x) { g.shadowColor = 'rgba(24,14,36,' + a + ')'; g.shadowBlur = blur * u * dpr; g.shadowOffsetX = (x == null ? 3 : x) * u * dpr; g.shadowOffsetY = y * u * dpr; }

    openBook(g, L, dpr);
    // Shallows, then foam, round every shore.
    order.forEach(function (id) { trace(g, C[id].pts, 0, 5 * u); g.lineJoin = 'round'; g.strokeStyle = 'rgba(150,226,220,.34)'; g.lineWidth = 17 * u; g.stroke(); });
    order.forEach(function (id) { trace(g, C[id].pts, 0, 5 * u); g.strokeStyle = 'rgba(222,250,240,.5)'; g.lineWidth = 7.5 * u; g.stroke(); });
    g.restore();

    // Far mountains rise off the back of the page, behind the Elder realms.
    ranges(g, L, dpr);

    order.forEach(function (id) { terrace(g, L, dpr, C[id], id, blank(id)); });

    // Roads, then bridges wherever a road leaves the paper.
    function onLand(x, y) { return order.some(function (id) { return inside(C[id].pts, x, y); }); }
    trails.forEach(function (t) {
      g.save(); g.lineCap = 'round'; g.setLineDash([4 * u, 5 * u]);
      line(g, t.pts, 1.2 * u); g.strokeStyle = 'rgba(43,25,58,.4)'; g.lineWidth = 2.6 * u; g.stroke();
      line(g, t.pts); g.strokeStyle = '#fff3d0'; g.lineWidth = 1.9 * u; g.stroke(); g.restore();
    });
    Object.keys(roads).forEach(function (id) { g.save(); g.lineCap = g.lineJoin = 'round'; soft(3, 1.6, .4, 1); line(g, roads[id]); g.strokeStyle = '#a9794a'; g.lineWidth = 9.4 * u; g.stroke(); g.restore(); });
    Object.keys(roads).forEach(function (id) { g.lineCap = g.lineJoin = 'round'; line(g, roads[id]); g.strokeStyle = '#fff3d6'; g.lineWidth = 8 * u; g.stroke(); line(g, roads[id]); g.strokeStyle = '#e6bd82'; g.lineWidth = 6 * u; g.stroke(); });
    Object.keys(roads).forEach(function (id) { g.save(); g.setLineDash([1.6 * u, 6 * u]); line(g, roads[id]); g.strokeStyle = 'rgba(150,98,52,.55)'; g.lineWidth = 1.3 * u; g.stroke(); g.restore(); });
    Object.keys(roads).forEach(function (id) {
      var r = roads[id];
      for (i = 1; i < r.length; i++) {
        var seg = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]), steps = Math.max(1, Math.round(seg / (2.6 * u)));
        for (j = 0; j < steps; j++) {
          var q = j / steps, px = r[i - 1][0] + (r[i][0] - r[i - 1][0]) * q, py = r[i - 1][1] + (r[i][1] - r[i - 1][1]) * q;
          if (onLand(px, py)) continue;
          g.save(); g.translate(px, py); g.rotate(Math.atan2(r[i][1] - r[i - 1][1], r[i][0] - r[i - 1][0]));
          g.fillStyle = '#5a3a26'; g.fillRect(-1.3 * u, -6.4 * u, 2.6 * u, 13.4 * u); g.fillStyle = j % 2 ? '#c98f58' : '#b67c46'; g.fillRect(-1.1 * u, -6 * u, 2.1 * u, 12 * u); g.restore();
        }
      }
    });

    plant(g, L, dpr, C, order, roads, trails, blank, box);
    seaLife(g, L, dpr);
    boats(g, L, dpr, C, order, box);
    clouds(g, L, dpr);

    closeBook(g, L);
    return C;
  }
  function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function ranges(g, L, dpr) {
    var u = L.u, b = L.book, n, i;
    for (n = 0; n < 2; n++) {
      var base = b.y + (n ? 21 : 15) * u, step = (n ? 25 : 34) * u, pts = [], x = b.x + 3 * u;
      pts.push([x, base]);
      for (i = 0; x < b.x + b.w - step; i++) { x += step * (.72 + hash(i + n * 50) * .55); pts.push([Math.min(x - step * .45, b.x + b.w - 4 * u), base - (13 + hash(i * 3 + n * 9) * (n ? 9 : 15)) * u]); pts.push([Math.min(x, b.x + b.w - 3 * u), base - (3 + hash(i + 7) * 4) * u]); }
      pts.push([b.x + b.w - 3 * u, base]);
      g.save(); g.shadowColor = 'rgba(24,14,36,.35)'; g.shadowBlur = 5 * u * dpr; g.shadowOffsetY = 2 * u * dpr;
      trace(g, pts); g.fillStyle = n ? '#93a2cf' : '#b8bfe0'; g.fill(); g.restore();
      trace(g, pts); g.strokeStyle = CARD; g.lineWidth = 1.3 * u; g.lineJoin = 'round'; g.stroke();
      for (i = 1; i < pts.length - 1; i += 2) {   // each peak's shaded side and snow
        var p = pts[i], q = pts[i + 1];
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineTo(q[0], base); g.lineTo(p[0] + 1.5 * u, base); g.closePath(); g.fillStyle = 'rgba(60,60,130,.18)'; g.fill();
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + 4 * u, p[1] + 5 * u); g.lineTo(p[0] + 1 * u, p[1] + 4 * u); g.lineTo(p[0] - 1 * u, p[1] + 6 * u); g.lineTo(p[0] - 4.4 * u, p[1] + 5.4 * u); g.closePath(); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
      }
    }
  }

  /** One realm: a cliff of stacked card, its cut edge, the painted top and a smaller raised sheet for the landmark. */
  function terrace(g, L, dpr, cell, id, isBlank) {
    var u = L.u, s = stock(id, isBlank), pts = cell.pts, c = cell.c, lift = (id === 'wind' ? 10 : id === 'ice' || id === 'fire' ? 9 : id === 'water' ? 5 : 7.5) * u, i, d;
    if (isBlank) lift *= .55;
    g.save(); g.shadowColor = 'rgba(10,18,40,.5)'; g.shadowBlur = 9 * u * dpr; g.shadowOffsetX = 3 * u * dpr; g.shadowOffsetY = 4 * u * dpr;
    trace(g, pts, 0, lift); g.fillStyle = s[2]; g.fill(); g.restore();
    for (d = lift; d > 0; d -= Math.max(.7, u * .8)) { trace(g, pts, 0, d); g.fillStyle = mix(s[2], INK, .28 * d / lift); g.fill(); }
    // Folds in the cliff face.
    g.save(); g.lineWidth = .9 * u;
    pts.forEach(function (p, n) { if (p[1] < c.y) return; g.strokeStyle = n % 3 ? alpha(INK, .28) : alpha('#fff3d6', .34); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + (hash(n) - .5) * 2 * u, p[1] + lift - .5); g.stroke(); });
    g.restore();
    trace(g, pts); g.lineJoin = 'round'; g.strokeStyle = alpha(INK, .6); g.lineWidth = 3.4 * u; g.stroke(); g.strokeStyle = CARD; g.lineWidth = 2.5 * u; g.stroke();
    var top = g.createLinearGradient(c.x - 40 * u, c.y - 50 * u, c.x + 40 * u, c.y + 50 * u);
    top.addColorStop(0, s[1]); top.addColorStop(.6, s[0]); top.addColorStop(1, mix(s[0], s[2], .3));
    g.fillStyle = top; trace(g, pts); g.fill();

    g.save(); trace(g, pts); g.clip();
    // Patches of a second stock, glued on.
    for (i = 0; i < 9; i++) {
      var a = hash(i + id.length * 7) * TAU, r = (18 + hash(i * 5 + id.charCodeAt(0)) * 46) * u, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r * .9, w = (9 + hash(i * 9) * 15) * u;
      g.beginPath(); for (var j = 0; j < 9; j++) { var t = j / 9 * TAU, rr = w * (.72 + hash(i * 11 + j) * .4); g[j ? 'lineTo' : 'moveTo'](x + Math.cos(t) * rr, y + Math.sin(t) * rr * .55); } g.closePath();
      g.fillStyle = alpha(i % 3 ? s[1] : s[2], i % 3 ? .5 : .18); g.fill();
    }
    if (!isBlank) dress(g, L, id, c);
    else { g.strokeStyle = 'rgba(92,70,52,.3)'; g.lineWidth = .7 * u; for (i = -12; i < 13; i++) { g.beginPath(); g.moveTo(c.x + i * 9 * u - 40 * u, c.y + 90 * u); g.lineTo(c.x + i * 9 * u + 40 * u, c.y - 90 * u); g.stroke(); } }   // pencil hatching: not painted yet
    g.restore();

    // The raised sheet under the landmark.
    var k = .62, dy = -1.5 * u, lift2 = (isBlank ? 1.6 : 4) * u;
    g.save(); g.shadowColor = 'rgba(30,18,44,.42)'; g.shadowBlur = 5 * u * dpr; g.shadowOffsetX = 1.6 * u * dpr; g.shadowOffsetY = 2.4 * u * dpr;
    trace(g, pts, 0, dy + lift2, k, c); g.fillStyle = mix(s[2], s[0], .25); g.fill(); g.restore();
    trace(g, pts, 0, dy + lift2 / 2, k, c); g.fillStyle = mix(s[2], s[0], .35); g.fill();
    trace(g, pts, 0, dy, k, c); g.strokeStyle = CARD; g.lineWidth = 1.8 * u; g.stroke();
    var up = g.createLinearGradient(c.x - 26 * u, c.y - 34 * u, c.x + 26 * u, c.y + 34 * u); up.addColorStop(0, mix(s[1], '#ffffff', .25)); up.addColorStop(1, mix(s[0], s[1], .45)); g.fillStyle = up; g.fill();
  }

  /** Marks that belong to one realm's ground: lava, ice, tilled rows, tide pools. */
  function dress(g, L, id, c) {
    var u = L.u, i, x, y;
    g.save(); g.lineCap = g.lineJoin = 'round';
    function squiggle(col, w, seed, n, len) { for (i = 0; i < n; i++) { x = c.x + (hash(seed + i) - .5) * 150 * u; y = c.y + (hash(seed + i * 3 + 1) - .5) * 130 * u; g.beginPath(); g.moveTo(x, y); for (var j = 1; j < 5; j++) g.lineTo(x + j * len * u, y + (j % 2 ? -1 : 1) * 2.4 * u); g.strokeStyle = col; g.lineWidth = w * u; g.stroke(); } }
    if (id === 'fire') { [[-66, -30, -40, -6, -58, 26], [52, -52, 40, -20, 66, 14], [-20, 50, 10, 42, 40, 58]].forEach(function (q) { [['#7a2c22', 5], ['#ff7a2a', 3.2], ['#ffd45e', 1.2]].forEach(function (s) { g.beginPath(); g.moveTo(c.x + q[0] * u, c.y + q[1] * u); g.quadraticCurveTo(c.x + q[2] * u, c.y + q[3] * u, c.x + q[4] * u, c.y + q[5] * u); g.strokeStyle = s[0]; g.lineWidth = s[1] * u; g.stroke(); }); }); }
    else if (id === 'ice') { g.beginPath(); g.ellipse(c.x + 44 * u, c.y + 28 * u, 17 * u, 8 * u, -.1, 0, TAU); g.fillStyle = '#9fdcf4'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.6 * u; g.stroke(); squiggle('rgba(120,150,205,.5)', .9, 3, 12, 5); }
    else if (id === 'earth') { for (i = -9; i < 10; i++) { g.beginPath(); g.moveTo(c.x + i * 7 * u - 26 * u, c.y + 70 * u); g.quadraticCurveTo(c.x + i * 7 * u, c.y + 34 * u, c.x + i * 7 * u + 10 * u, c.y + 24 * u); g.strokeStyle = 'rgba(92,70,40,.34)'; g.lineWidth = 1.6 * u; g.stroke(); } }
    else if (id === 'water') { [[-28, 34, 15, 6], [30, -30, 13, 5], [34, 30, 11, 5], [-34, -26, 10, 4]].forEach(function (q) { g.beginPath(); g.ellipse(c.x + q[0] * u, c.y + q[1] * u, q[2] * u, q[3] * u, 0, 0, TAU); g.fillStyle = '#4bb7c0'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.4 * u; g.stroke(); }); }
    else if (id === 'metal') { for (i = -6; i < 7; i++) { g.strokeStyle = 'rgba(56,66,70,.32)'; g.lineWidth = 1 * u; g.beginPath(); g.moveTo(c.x - 90 * u, c.y + i * 13 * u); g.lineTo(c.x + 90 * u, c.y + i * 13 * u - 7 * u); g.stroke(); } }
    else if (id === 'electric') squiggle('rgba(255,226,74,.75)', 1.3, 21, 10, 5.4);
    else if (id === 'poison') { [[-32, 30, 16, 6], [34, 24, 13, 5], [-30, -32, 12, 5]].forEach(function (q) { g.beginPath(); g.ellipse(c.x + q[0] * u, c.y + q[1] * u, q[2] * u, q[3] * u, 0, 0, TAU); g.fillStyle = '#5f9f7c'; g.fill(); g.strokeStyle = '#d7e8a4'; g.lineWidth = 1.2 * u; g.stroke(); }); }
    else if (id === 'light') { for (i = 0; i < 22; i++) { var a = i / 22 * TAU; g.beginPath(); g.moveTo(c.x + Math.cos(a) * 30 * u, c.y + Math.sin(a) * 26 * u); g.lineTo(c.x + Math.cos(a) * 95 * u, c.y + Math.sin(a) * 82 * u); g.strokeStyle = 'rgba(255,250,220,.55)'; g.lineWidth = 2.2 * u; g.stroke(); } }
    else if (id === 'psychic') { for (i = 1; i < 6; i++) { g.beginPath(); g.ellipse(c.x, c.y, i * 17 * u, i * 14 * u, 0, 0, TAU); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 1.5 * u; g.stroke(); } }
    else if (id === 'undead' || id === 'shadow') squiggle(id === 'shadow' ? 'rgba(210,190,250,.3)' : 'rgba(80,66,96,.32)', 1.2, 33, 14, 5);
    else if (id === 'wind') { for (i = 0; i < 8; i++) { x = c.x + (hash(i + 71) - .5) * 120 * u; y = c.y + (hash(i + 90) - .5) * 110 * u; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 12 * u, y - 4 * u, x + 20 * u, y - 1 * u); g.arc(x + 20 * u, y - 4 * u, 3 * u, 1.5, 5, true); g.strokeStyle = 'rgba(255,255,255,.72)'; g.lineWidth = 1.3 * u; g.stroke(); } }
    else if (id === 'wildlands') { for (i = 0; i < 46; i++) { x = c.x + (hash(i + 5) - .5) * 190 * u; y = c.y + (hash(i + 61) - .5) * 130 * u; g.fillStyle = i % 4 ? 'rgba(96,124,58,.5)' : i % 8 ? '#fff3c4' : '#f29a6a'; g.beginPath(); if (i % 4) { g.moveTo(x - 2 * u, y); g.lineTo(x - 1 * u, y - 4 * u); g.lineTo(x, y); g.lineTo(x + 1.4 * u, y - 5 * u); g.lineTo(x + 2.4 * u, y); } else g.arc(x, y, 1.3 * u, 0, TAU); g.fill(); } }
    else if (id === 'sanctuary') { for (i = 0; i < 40; i++) { x = c.x + (hash(i + 15) - .5) * 160 * u; y = c.y + (hash(i + 44) - .5) * 100 * u; g.fillStyle = 'rgba(150,110,62,.22)'; g.fillRect(x, y, 5 * u, 2.2 * u); } }
    g.restore();
  }

  /** Scatter each realm's scenery near its shores, clear of roads, landmarks and labels, back to front. */
  function plant(g, L, dpr, C, order, roads, trails, blank, box) {
    var u = L.u, k = dpr * Math.min(2.2, Math.max(1, u)), put = [], paths = Object.keys(roads).map(function (id) { return roads[id]; });
    var boxes = order.map(box);
    boxes.push({ x: caravan(L).x - 11 * u, y: caravan(L).y - 13 * u, w: 22 * u, h: 18 * u });
    order.forEach(function (id, n) {
      var kinds = GROWS[id], total = kinds.reduce(function (s, q) { return s + q[2]; }, 0), c = C[id].c, tries = L.wide ? 420 : 300, own = 0, cap = id === 'wildlands' ? 40 : L.wide ? 34 : 24;
      for (var i = 0; i < tries && own < cap; i++) {
        var seed = n * 1000 + i, a = hash(seed) * TAU, r = (.25 + .75 * Math.sqrt(hash(seed + .3))) * 112 * u, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
        if (!inside(C[id].pts, x - 5 * u, y - 1 * u) || !inside(C[id].pts, x + 5 * u, y + 1.5 * u) || !inside(C[id].pts, x, y - 5 * u)) continue;
        var pick = hash(seed + .7) * total, m = 0; while (pick > kinds[m][2] && m < kinds.length - 1) { pick -= kinds[m][2]; m++; }
        var q = kinds[m], size = q[3] * (.62 + hash(seed + .9) * .2) * u, tall = (q[0] === 'bush' || q[0] === 'rock' || q[0] === 'tulip' ? 14 : 30) * size;
        if (boxes.some(function (z) { return x > z.x - 4 * u && x < z.x + z.w + 4 * u && y > z.y && y - tall * .72 < z.y + z.h; })) continue;
        if (put.some(function (o) { return Math.abs(o.x - x) < 7.6 * u && Math.abs(o.y - y) < 5 * u; })) continue;
        if (paths.some(function (p) { return p.some(function (w) { return Math.abs(w[0] - x) < 8 * u && w[1] - y < 5 * u && w[1] - y > -tall * .5; }); })) continue;
        put.push({ x: x, y: y, q: q, s: size, v: Math.floor(hash(seed + .11) * 3), flip: hash(seed + .5) > .5, blank: blank(id) }); own++;
      }
    });
    put.sort(function (a, b) { return a.y - b.y; });
    put.forEach(function (t) { g.fillStyle = 'rgba(34,20,50,.26)'; g.beginPath(); g.ellipse(t.x + 4 * t.s, t.y + .6 * t.s, 10 * t.s, 3.4 * t.s, .12, 0, TAU); g.fill(); });
    put.forEach(function (t) {
      var c = scenery(t.q[0], t.q[1], t.v, t.blank, k), w = 48 * t.s, h = 52 * t.s;
      g.save(); g.translate(t.x, t.y); if (t.flip) g.scale(-1, 1); g.rotate((hash(t.x) - .5) * .09); g.drawImage(c, -24 * t.s, -47 * t.s, w, h); g.restore();
    });
    // The Caravan post on the north-east road.
    var post = caravan(L), pn = pen(g, dpr, { edge: 1.1 });
    g.save(); g.translate(post.x, post.y); g.scale(.62 * u, .62 * u);
    pn.rect(-12, -12, 24, 8, '#a2643a').path(function (x) { x.moveTo(-14, -11); x.bezierCurveTo(-15, -31, 15, -31, 14, -11); x.closePath(); }, '#f8d27a', [-14, -29, 14, -11]).circ(-7, -3, 4.4, '#7c4b2c').circ(8, -3, 4.4, '#7c4b2c'); g.restore();
  }

  /** Company for the open water south of the realms: uncharted islets and something large and friendly. */
  function seaLife(g, L, dpr) {
    var u = L.u, b = L.book, wide = L.wide;
    function islet(fx, fy, s, kinds) {
      var x = b.x + b.w * fx, y = b.y + b.h * fy, pts = [], c = { x: x, y: y };
      for (var i = 0; i < 18; i++) { var a = i / 18 * TAU, r = s * u * (.85 + hash(i + fx * 90) * .3); pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * .55]); }
      trace(g, pts, 0, 4 * u); g.lineJoin = 'round'; g.strokeStyle = 'rgba(222,250,240,.45)'; g.lineWidth = 8 * u; g.stroke();
      g.save(); g.shadowColor = 'rgba(10,18,40,.5)'; g.shadowBlur = 6 * u * dpr; g.shadowOffsetY = 3 * u * dpr; trace(g, pts, 0, 4 * u); g.fillStyle = '#a5824f'; g.fill(); g.restore();
      trace(g, pts); g.strokeStyle = CARD; g.lineWidth = 2 * u; g.stroke(); g.fillStyle = '#ecd9a4'; g.fill(); trace(g, pts, 0, -1 * u, .66, c); g.fillStyle = '#b9cd78'; g.fill();
      var k = dpr * Math.min(2.2, Math.max(1, u));
      kinds.forEach(function (q) { var z = q[4] * u; g.drawImage(scenery(q[0], q[1], 1, false, k), x + q[2] * u - 24 * z, y + q[3] * u - 47 * z, 48 * z, 52 * z); });
    }
    var palm = ['#6f9a45', '#9dc062'], stone = ['#a79b84', '#cfc4a8'];
    if (wide) {
      islet(.07, .73, 17, [['round', palm, -5, 0, .62], ['rock', stone, 7, 3, .5]]); islet(.93, .79, 19, [['fir', ['#4d7f4b', '#79a55e'], -7, 1, .62], ['round', palm, 5, 2, .6]]); islet(.24, .93, 13, [['rock', stone, 0, 2, .6]]);
      whale(g, dpr, b.x + b.w * .14, b.y + b.h * .885, u * .95); coil(b.x + b.w * .33, b.y + b.h * .84, 15); coil(b.x + b.w * .925, b.y + b.h * .935, 12);
    } else {
      islet(.075, .80, 11, [['round', palm, -2, 1, .5]]); islet(.2, .955, 13, [['fir', ['#4d7f4b', '#79a55e'], -4, 1, .5], ['rock', stone, 6, 2, .42]]);
      whale(g, dpr, b.x + b.w * .135, b.y + b.h * .885, u * .72);
    }
    function coil(x, y, r) { g.save(); g.lineCap = 'round'; g.beginPath(); for (var i = 0; i < 60; i++) { var a = i / 60 * TAU * 2.4, q = r * u * (1 - i / 66); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q * .5); } g.strokeStyle = 'rgba(225,250,246,.6)'; g.lineWidth = 1.5 * u; g.stroke(); g.restore(); }
  }
  function whale(g, dpr, x, y, u) {
    var p = pen(g, dpr, { edge: 1.4 });
    g.save(); g.translate(x, y); g.scale(u, u);
    p.path(function (c) { c.moveTo(-13, -20); c.bezierCurveTo(-14, -31, -23, -32, -24, -26); c.bezierCurveTo(-20, -28, -17, -25, -15.6, -20); c.closePath(); }, '#ffffff', null, { edge: 0 }).path(function (c) { c.moveTo(-13, -20); c.bezierCurveTo(-12, -33, -3, -34, -2, -27); c.bezierCurveTo(-6, -29, -9, -26, -10.4, -20); c.closePath(); }, '#ffffff', null, { edge: 0 });
    p.path(function (c) { c.moveTo(24, -6); c.bezierCurveTo(28, -16, 25, -22, 18, -25); c.bezierCurveTo(26, -27, 31, -25, 33, -20); c.bezierCurveTo(36, -26, 42, -27, 47, -23); c.bezierCurveTo(40, -21, 38, -13, 32, -4); c.closePath(); }, '#34598f', [18, -27, 47, -4]);
    p.path(function (c) { c.moveTo(-32, 3); c.bezierCurveTo(-36, -14, -20, -21, -6, -20); c.bezierCurveTo(12, -19, 20, -9, 30, -7); c.bezierCurveTo(31, -1, 28, 2, 26, 3); c.closePath(); }, '#4a78b5', [-34, -21, 30, 3]).path(function (c) { c.moveTo(-31, 3); c.bezierCurveTo(-31, -4, -14, -3, -4, 3); c.closePath(); }, '#e9f3fb', [-31, -4, -4, 3], { edge: .6 });
    p.circ(-18, -7, 1.9, INK, { edge: 0, flat: 1 });
    [[-40, 5, 78, 1], [-32, 10, 60, .6]].forEach(function (w) { g.beginPath(); g.moveTo(w[0], w[1]); for (var i = 0; i < 6; i++) g.quadraticCurveTo(w[0] + (i + .25) * w[2] / 6, w[1] - 5, w[0] + (i + .5) * w[2] / 6, w[1]), g.quadraticCurveTo(w[0] + (i + .75) * w[2] / 6, w[1] + 4, w[0] + (i + 1) * w[2] / 6, w[1]); g.strokeStyle = 'rgba(240,253,250,' + w[3] + ')'; g.lineWidth = 2.2; g.lineCap = 'round'; g.stroke(); });
    g.restore();
  }
  /** Loose clouds hung over the far edge of the page. The side ones keep clear of the canvas edge, which would cut them. */
  function clouds(g, L, dpr) {
    var u = L.u, b = L.book;
    (L.wide ? [[.25, .012, 1], [.5, .02, .8], [.755, .008, 1.05], [.945, .30, .8], [.055, .315, .75]] : [[.27, .012, .62], [.745, .014, .66], [.955, .235, .55], [.045, .245, .5]]).forEach(function (q) {
      var x = b.x + b.w * q[0], y = b.y + b.h * q[1], s = u * q[2];
      function puff(c) { [[-22, 0, 9], [-9, -6, 13], [8, -4, 11], [21, 1, 8]].forEach(function (p) { c.moveTo(x + (p[0] + p[2]) * s, y + p[1] * s); c.arc(x + p[0] * s, y + p[1] * s, p[2] * s, 0, TAU); }); }
      g.save(); g.shadowColor = 'rgba(24,14,40,.38)'; g.shadowBlur = 8 * u * dpr; g.shadowOffsetX = 5 * u * dpr; g.shadowOffsetY = 9 * u * dpr; g.beginPath(); puff(g); g.fillStyle = '#fffdf4'; g.fill(); g.restore();
      g.save(); g.beginPath(); puff(g); g.clip(); g.fillStyle = 'rgba(150,165,215,.32)'; g.fillRect(x - 40 * s, y + 2 * s, 80 * s, 20 * s); g.restore();
    });
  }

  function boats(g, L, dpr, C, order, box) {
    var u = L.u, b = L.book, n = 0, boxes = order.map(box), done = [];
    for (var i = 0; i < 1400 && n < (L.wide ? 7 : 4); i++) {
      var fx = .05 + .9 * hash(i * 1.7), fy = .12 + .84 * hash(i * 2.3 + 5), x = b.x + fx * b.w, y = b.y + fy * b.h, clear = true;
      if (L.wide ? fx < .28 && fy > .66 || fx > .88 && fy > .7 : fx < .27 && fy > .76) continue;   // the whale's water
      for (var a = 0; a < 8 && clear; a++) { var px = x + Math.cos(a / 8 * TAU) * 8 * u, py = y + Math.sin(a / 8 * TAU) * 7 * u - 3 * u; clear = !order.some(function (id) { return inside(C[id].pts, px, py) || inside(C[id].pts, px, py - 8 * u); }); }
      if (!clear || done.some(function (o) { return Math.hypot(o[0] - x, o[1] - y) < 34 * u; }) || boxes.some(function (z) { return x > z.x - 9 * u && x < z.x + z.w + 9 * u && y > z.y - 4 * u && y < z.y + z.h + 12 * u; })) continue;
      var p = pen(g, dpr, { edge: 1 }); g.save(); g.translate(x, y); g.scale((n % 2 ? -.62 : .62) * u, .62 * u);
      p.poly([-10, -3, 10, -3, 6, 4, -7, 4], '#a5653a').poly([0, -5, 0, -23, 10, -5], '#ffffff').poly([-1.6, -5, -1.6, -19, -8, -5], ['#ff8a6a', '#ffd45e', '#8fd3bd'][n % 3]);
      g.beginPath(); g.moveTo(-14, 5); g.quadraticCurveTo(-8, 2, -3, 5); g.quadraticCurveTo(3, 8, 9, 5); g.quadraticCurveTo(12, 3, 15, 5); g.strokeStyle = 'rgba(240,253,250,.9)'; g.lineWidth = 1.6; g.stroke();
      g.restore(); done.push([x, y]); n++;
    }
  }

  /** Element marks for seals and stamps, cut from one colour inside a unit circle. */
  function glyph(g, id, r, color) {
    var i;
    g.save(); g.scale(r, r); g.fillStyle = g.strokeStyle = color; g.lineWidth = .19; g.lineCap = g.lineJoin = 'round';
    function shape(fn, stroke) { g.beginPath(); fn(); g[stroke ? 'stroke' : 'fill'](); }
    function spin(n, fn) { for (i = 0; i < n; i++) { g.save(); g.rotate(i / n * TAU); fn(i); g.restore(); } }
    ({
      fire: function () { shape(function () { g.moveTo(.05, -1); g.bezierCurveTo(.2, -.4, .8, -.2, .66, .4); g.bezierCurveTo(.5, 1, -.5, 1, -.66, .4); g.bezierCurveTo(-.76, 0, -.4, -.2, -.36, -.5); g.bezierCurveTo(-.1, -.3, -.1, -.6, .05, -1); }); },
      ice: function () { spin(6, function () { shape(function () { g.moveTo(0, 0); g.lineTo(0, -.95); g.moveTo(-.24, -.72); g.lineTo(0, -.46); g.lineTo(.24, -.72); }, 1); }); },
      earth: function () { shape(function () { g.moveTo(0, .9); g.lineTo(0, -.1); }, 1); [[-.4, -.2, -.7], [.4, -.35, .7], [0, -.66, 0]].forEach(function (l) { shape(function () { g.ellipse(l[0], l[1], .24, .4, l[2], 0, TAU); }); }); },
      wind: function () { [[-.35, .55], [.12, .8], [.55, .4]].forEach(function (w) { shape(function () { g.moveTo(-.85, w[0]); g.lineTo(w[1] - .3, w[0]); g.arc(w[1] - .3, w[0] - .22, .22, 1.57, -2.4, true); }, 1); }); },
      water: function () { shape(function () { g.moveTo(0, -1); g.bezierCurveTo(.2, -.5, .7, -.1, .7, .3); g.arc(0, .3, .7, 0, Math.PI); g.bezierCurveTo(-.7, -.1, -.2, -.5, 0, -1); }); },
      electric: function () { shape(function () { [[.25, -1], [-.6, .15], [-.05, .15], [-.25, 1], [.6, -.2], [.05, -.2]].forEach(function (p, n) { g[n ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.closePath(); }); },
      metal: function () { spin(8, function () { g.fillRect(-.16, -.95, .32, .5); }); shape(function () { g.arc(0, 0, .68, 0, TAU); g.arc(0, 0, .28, 0, TAU, true); }); },
      poison: function () { shape(function () { g.arc(-.2, .25, .6, 0, TAU); }); shape(function () { g.arc(.5, -.35, .32, 0, TAU); }); shape(function () { g.arc(-.1, -.75, .2, 0, TAU); }); },
      light: function () { shape(function () { g.arc(0, 0, .42, 0, TAU); }); spin(8, function () { shape(function () { g.moveTo(0, -.65); g.lineTo(0, -.95); }, 1); }); },
      shadow: function () { shape(function () { g.arc(0, 0, .9, .6, 5.1); g.arc(.3, -.18, .72, 4.7, 1, true); g.closePath(); }); },
      psychic: function () { shape(function () { g.moveTo(-.95, 0); g.quadraticCurveTo(0, -.95, .95, 0); g.quadraticCurveTo(0, .95, -.95, 0); }, 1); shape(function () { g.arc(0, 0, .3, 0, TAU); }); },
      undead: function () { shape(function () { g.moveTo(-.5, -.75); g.arc(0, -.55, .5, Math.PI, 0); g.quadraticCurveTo(.5, .2, .85, .5); g.lineTo(-.85, .5); g.quadraticCurveTo(-.5, .2, -.5, -.75); }); shape(function () { g.arc(0, .72, .2, 0, TAU); }); }
    }[id] || function () {})();
    g.restore();
  }

  // ---- Small stage pieces drawn over the page ------------------------------------

  var PIECES = {
    /** Wax seal, r in CSS px. */
    seal: function (g, x, y, r, id) {
      g.save(); g.translate(x, y);
      g.beginPath(); for (var i = 0; i < 26; i++) { var a = i / 26 * TAU, rr = r * (.94 + hash(i * 7.3) * .2); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath();
      g.save(); g.shadowColor = 'rgba(40,10,20,.55)'; g.shadowBlur = r * .5; g.shadowOffsetY = r * .28; g.fillStyle = '#a8242c'; g.fill(); g.restore();
      var gr = g.createRadialGradient(-r * .35, -r * .4, r * .05, 0, 0, r * 1.1); gr.addColorStop(0, '#f0726a'); gr.addColorStop(.4, '#c4343a'); gr.addColorStop(1, '#7e1824'); g.fillStyle = gr; g.fill();
      g.beginPath(); g.arc(0, 0, r * .7, 0, TAU); g.fillStyle = '#a8242c'; g.fill(); g.strokeStyle = 'rgba(80,8,20,.55)'; g.lineWidth = r * .1; g.stroke();
      g.beginPath(); g.arc(0, r * .05, r * .7, .3, 2.6); g.strokeStyle = 'rgba(255,170,150,.7)'; g.lineWidth = r * .07; g.stroke();
      g.save(); g.translate(0, r * .05); glyph(g, id, r * .42, 'rgba(255,176,160,.55)'); g.restore(); glyph(g, id, r * .42, '#6b0f1c');
      g.restore();
    },
    /** Gold foil stamp for an earned Sigil, round the same emblem the realm's seal, gate and flags wear (campaign-emblems.js). */
    foil: function (g, x, y, r, id) {
      g.save(); g.translate(x, y); g.rotate(-.14);
      g.beginPath(); for (var i = 0; i < 32; i++) { var a = i / 32 * TAU, rr = i % 2 ? r * .86 : r * 1.08; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath();
      g.save(); g.shadowColor = 'rgba(60,30,0,.5)'; g.shadowBlur = r * .4; g.shadowOffsetY = r * .2; g.fillStyle = '#d99a22'; g.fill(); g.restore();
      var gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(.35, '#f1bd3e'); gr.addColorStop(.52, '#fff2ac'); gr.addColorStop(.7, '#d18f1c'); gr.addColorStop(1, '#ffe28a'); g.fillStyle = gr; g.fill();
      g.strokeStyle = INK; g.lineWidth = Math.max(.7, r * .07); g.stroke();
      if (!window.CampaignEmblems || !window.CampaignEmblems.paint(g, 0, 0, r * .84, id)) glyph(g, id, r * .42, '#8a4b06');
      g.restore();
    },
    /** Small pennant for a beaten rival, its foot at (x, y). */
    pennant: function (g, x, y, u, color) {
      var p = pen(g, 2, { edge: 1.2 });
      g.save(); g.translate(x, y); g.scale(u, u);
      p.line([0, 0, 0, -25], INK, 3.6).line([0, 0, 0, -25], '#a87146', 2);
      p.poly([0, -25, 17, -19.2, 0, -13], color);
      g.restore();
    },
    /**
     * A rallied realm's banner, hung from a gold rail centred on (x, y). `drop` 0..1 unrolls it.
     * Cream edge, rail and tick carry the meaning: a grey Metal cloth on a grey forge cannot rely on its colour.
     */
    banner: function (g, x, y, w, color, drop) {
      var full = w * 1.5, h = full * Math.max(.12, drop);
      function cloth() { g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.lineTo(w / 2, h); g.lineTo(0, h * .77); g.lineTo(-w / 2, h); g.closePath(); }
      function line(style, width) { g.strokeStyle = style; g.lineWidth = width; g.stroke(); }
      function rail() { g.beginPath(); g.moveTo(-w * .64, 0); g.lineTo(w * .64, 0); }
      function tick() { g.beginPath(); g.moveTo(-w * .23, full * .33); g.lineTo(-w * .05, full * .47); g.lineTo(w * .24, full * .18); }
      g.save(); g.translate(x, y); g.lineJoin = g.lineCap = 'round';
      g.save(); g.shadowColor = 'rgba(24,14,36,.5)'; g.shadowBlur = w * .3; g.shadowOffsetX = w * .1; g.shadowOffsetY = w * .14; cloth(); line(INK, w * .27); g.restore();
      line(CARD, w * .17); g.fillStyle = color; g.fill();
      g.save(); cloth(); g.clip(); g.fillStyle = 'rgba(30,16,44,.2)'; g.fillRect(0, 0, w, full); g.restore();
      if (drop > .9) { tick(); line(INK, w * .27); line('#ffffff', w * .14); }
      rail(); line(INK, w * .3); line('#ffd45e', w * .16);
      g.restore();
    },
    /** Paper glider for far travel, nose along `a`. */
    glider: function (g, x, y, u, a) {
      var p = pen(g, 2, { edge: .9 });
      g.save(); g.translate(x, y); g.scale(u * (Math.cos(a) < 0 ? -1 : 1), u); g.rotate(Math.cos(a) < 0 ? Math.PI - a : a);
      p.poly([26, 0, -18, -14, -9, -1], '#ffffff').poly([26, 0, -9, -1, -13, 11], '#d7e4f2').poly([26, 0, -9, -1, -11, 5], '#b7c8de', { edge: 0, flat: 1 });
      g.restore();
    }
  };

  window.CampaignPaperMapArt = {
    PLACES: PLACES, STOCK: STOCK, INK: INK, CARD: CARD, layout: layout, sizeOf: sizeOf, landmark: landmark, sticker: sticker, silhouette: silhouette,
    paintGround: paintGround, route: route, coasts: coasts, closeUp: closeUp, waysTo: waysTo, pieces: PIECES, canvas: canvas,
    /** The paper tools, shared with the regional pages so both are cut by the same hand. */
    kit: { pen: pen, scenery: scenery, SCENERY: SCENERY, GROWS: GROWS, stock: stock, dress: dress, openBook: openBook, bookSteps: bookSteps, bookClip: bookClip, closeBook: closeBook, clouds: clouds, whale: whale, trace: trace, inside: inside, spline: spline, round: round,
      cutout: cutout, unpaint: unpaint, glyph: glyph, mix: mix, alpha: alpha, hash: hash, clamp: clamp },
    /** Drop cached scenery; Safari holds canvas memory until the size goes to zero. */
    release: function () { Object.keys(sprites).forEach(function (k) { sprites[k].width = sprites[k].height = 1; }); sprites = {}; spriteScale = 0; }
  };
})();
