/**
 * What stands along the roads of the Wildlands: small wonders, the twelve hamlets (outside and inside), the four realm
 * gates and the cave mouths. Positions and footprints are plain data (WONDERS, near(), hamletProps()), read by both
 * views, and each thing is drawn once from the same short list of card pieces: as a mesh in 3D (Card in
 * campaign-world-city.js), and from the front on a small canvas for the flat view (Sketch, below).
 */
(function (root) {
  'use strict';
  var CREAM = '#f3e6c8', S0 = 40, BOB = 10.4;   // map px per tile; his collision radius, 0.26 of a tile
  var REALM = { ice: '#4f8fc8', wind: '#5da08d', fire: '#d9552e', earth: '#5f8a3c', water: '#2f8fa8', metal: '#6f8088', electric: '#e6b52e', poison: '#7d3f7c', light: '#f0a445', shadow: '#54438c', psychic: '#e07ebc', undead: '#8f86a0' };

  // Sanctuary's own colours, for the hamlets that belong to no realm.
  var HOME = { house: 'plain', wall: '#f7ecd2', dado: '#b5835a', roof: ['#b8462f', '#cf6142'], cloth: '#3f74b8', wood: '#7a5436', glow: '#ffdf90', stone: '#dcc8a0',
    leaf: ['#6f9f45', '#93ba58', '#e8a0a8'], plaza: ['#f3e2b8', '#e0c690', '#a87a4c', '#3f74b8'], goods: ['#d8583a', '#f0c04a', '#7aa04a', '#c98a5a'] };
  // style: whose card the hamlet is cut from; the rest is its own. trade: what people do there, seen from the road.
  var HAMLETS = {
    dewmoor: { style: 'earth', house: 'crooked', roof: ['#2f7f78', '#46988e'], cloth: '#e0803a', trade: 'ferry', side: ['cart', 'tub'] },
    fernhollow: { style: 'earth', house: 'round', roof: ['#5f8a3c', '#7aa650'], cloth: '#c9508a', trade: 'loom', side: ['sig', 'bed'] },
    crossgate: { roof: ['#b8462f', '#cf6142'], trade: 'well', side: ['stall', 'crates'] },
    windrow: { style: 'wind', trade: 'kites', side: ['sig', 'bed'] },
    pinecrest: { style: 'ice', trade: 'lanterns', side: ['sig', 'crates'] },
    ashgrove: { style: 'fire', trade: 'kiln', side: ['crates', 'stall'] },
    tinker: { house: 'plain', roof: ['#d9982e', '#ecb44c'], cloth: '#b03a5a', wall: '#fff2d2', trade: 'wagon', side: ['stall', 'cart'] },
    harrow: { roof: ['#3f6fa8', '#5888c0'], cloth: '#d8583a', trade: 'orchard', side: ['cart', 'bed'] },
    mossbank: { style: 'earth', house: 'cap', roof: ['#b8863a', '#d0a24e'], cloth: '#3f8fa0', trade: 'hives', side: ['bed', 'sig'] },
    galemoor: { style: 'wind', house: 'plain', roof: ['#c9654c', '#de7f60'], cloth: '#2f7f86', trade: 'windmill', side: ['crates', 'bed'] },
    cinderrest: { style: 'fire', house: 'plain', roof: ['#5b3230', '#7a3f36'], cloth: '#e8b43c', trade: 'brazier', side: ['sig', 'bench'] },
    frostpine: { style: 'ice', house: 'steep', roof: ['#5b4f94', '#7468ac'], cloth: '#e0a23c', trade: 'telescope', side: ['tub', 'sig'] }
  };
  // A hamlet from the road, in tiles about its middle: half as wide as this each way, homes behind, its open gate in front.
  var TOWN = { half: 4, back: 4.2, front: 1.45 };
  function hamletStyle(id) {
    var h = HAMLETS[id] || {}, base = h.style ? root.CampaignCity.STYLE[h.style] : HOME, out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    ['house', 'roof', 'cloth', 'wall'].forEach(function (k) { if (h[k]) out[k] = h[k]; });
    return out;
  }

  // kind, x, y (map px, the foot), radius it blocks. Beside the road, never on it: the drawn road ends 52 px from its line.
  var WONDERS = [
    // Sanctuary to the crossroads, the first road anyone walks
    ['orchard', 2408, 3800, 20], ['hives', 2596, 3650, 20], ['pinwheel', 2422, 3420, 16], ['picnic', 2632, 3190, 24], ['signpost', 2454, 2934, 14, 'fork'],
    ['mailbox', 2606, 2760, 16], ['scarecrow', 2396, 2600, 14], ['well', 2578, 2380, 22], ['windmill', 2396, 2235, 26], ['signpost', 2598, 2012, 14, 'cross'],
    // on to Frostveil: autumn field, then the snow line
    ['boat', 2392, 1780, 26], ['wagon', 2562, 1610, 24], ['signpost', 2372, 1430, 14, 'ice'], ['sled', 2592, 1190, 24], ['snowman', 2418, 1010, 18], ['lanterns', 2612, 820, 16], ['icearch', 2410, 540, 22],
    // west to Zephyr Reach
    ['kites', 2230, 2040, 16], ['pinwheel', 1660, 2010, 16], ['ribbons', 1180, 1990, 14], ['chimes', 770, 2170, 20], ['ribbons', 520, 2196, 14],
    // east to Emberfall
    ['orchard', 2860, 1976, 20], ['signpost', 3420, 2010, 14, 'fire'], ['kiln', 3720, 2056, 24], ['brazier', 4180, 2140, 16], ['basalt', 4230, 2400, 24],
    // south-east to Rootwild
    ['picnic', 2820, 2994, 24], ['boat', 3140, 3286, 24], ['mushrooms', 3470, 3230, 24], ['rootarch', 3980, 3680, 24],
    // the ice road's branch to the Caravan
    ['telescope', 2770, 1290, 18], ['wagon', 3180, 1130, 24], ['flags', 3440, 1010, 24]
  ];

  function wonders() { return WONDERS.map(function (w) { return { x: w[1], y: w[2], r: w[3], art: 'wayside', kind: w[0], to: w[4], w: 90, h: 130 }; }); }

  /** The Wildlands' scenery for describeArea(): wonders, each hamlet's trade, the landmark behind each gate, the caves. */
  function wildProps(villages, roads, doors) {
    var out = wonders();
    villages.forEach(function (v) {   // the trade a hair in front, so the flat view draws it on the square and not under it
      out.push({ x: v.x, y: v.y, rect: [-TOWN.half * S0, -TOWN.back * S0, TOWN.half * S0, TOWN.front * S0], art: 'hamlet-front', village: v.id, w: TOWN.half * 2 * S0, h: 260 });
      out.push({ x: v.x, y: v.y + 2, r: 20, art: 'wayside', kind: HAMLETS[v.id].trade, w: 90, h: 130 });
    });
    roads.forEach(function (r) { var F = root.CampaignCityScape.FACE; out.push({ x: r.x, y: r.y, rect: [-F.half * S0, -F.depth * S0, F.half * S0, 5], art: 'gate-landmark', realm: r.id, w: F.half * 2 * S0, h: 330 }); });
    Object.keys(doors).forEach(function (id) { if (doors[id].cave) out.push({ x: doors[id].x, y: doors[id].y - 42, art: 'cave-front', cave: id, rect: [-136, -140, 136, 0], w: 300, h: 170 }); });
    return out;
  }
  /** Where Bob may not stand because of one of these. */
  function blocks(p, x, y) {
    if (p.rect) { var dx = Math.max(p.x + p.rect[0] - x, 0, x - p.x - p.rect[2]), dy = Math.max(p.y + p.rect[1] - y, 0, y - p.y - p.rect[3]); return dx < BOB && dy < BOB; }
    return !!p.r && Math.hypot(x - p.x, y - p.y) < p.r + BOB;
  }
  /** What stands in a hamlet's own map (800 x 640) besides its houses: the trade, two things of its realm, light and green. */
  function hamletProps(id, plan) {
    var h = HAMLETS[id], L = plan.lamps;
    return [[h.trade, plan.trade, 24], [h.side[0], plan.sides[0], 24], [h.side[1], plan.sides[1], 22], ['lamp', L[0], 9], ['lamp', L[1], 9], ['tub', plan.tub, 15], ['bench', plan.bench, 18], ['notice', plan.notice, 18]].concat((plan.extra || []).map(function (e) { return [e[0], [e[1], e[2]], e[3]]; }))
      .map(function (t) { return { x: t[1][0], y: t[1][1], r: t[2], art: 'wayside', kind: t[0], hamlet: id, w: 80, h: 110 }; });
  }

  // ---- the things --------------------------------------------------------------------------------------------------
  function wheel(P, x, y, z, r, c) { P.can(r, r, 0.09, x, y - 0.045, z, c, 10, [1.5708, 0, 0]); P.can(r * 0.35, r * 0.35, 0.12, x, y - 0.06, z, CREAM, 8, [1.5708, 0, 0], { ink: false }); }
  function tree(P, x, z, h, leaf, fruit) {
    P.can(0.13, 0.09, h, x, 0, z, '#7a5436', 6); P.ball(0.62, x, h + 0.35, z, leaf[0], [1.1, 0.95, 1], { ink: true }); P.ball(0.44, x + 0.36, h + 0.62, z + 0.12, leaf[1], [1, 0.9, 1]); P.ball(0.4, x - 0.36, h + 0.55, z + 0.2, leaf[1], [1, 0.9, 1]);
    if (fruit) [[-0.4, 0.2], [0.1, 0.05], [0.42, 0.3], [-0.05, 0.6], [0.3, 0.75]].forEach(function (q) { P.ball(0.1, x + q[0], h + q[1], z + 0.56, fruit, null, { glow: 0.62, fine: 1 }); });
  }
  function board(P, y, dir, color, w) { var a = [[-w / 2, 0], [w / 2 - 0.16, 0], [w / 2 + 0.06, 0.14], [w / 2 - 0.16, 0.28], [-w / 2, 0.28]]; if (dir < 0) a = a.map(function (p) { return [-p[0], p[1]]; }).reverse(); P.poly(a, 0.07, color, dir * 0.3, y, 0.06); P.poly(a.map(function (p) { return [p[0] * 0.72, 0.14 + (p[1] - 0.14) * 0.3]; }), 0.02, CREAM, dir * 0.3, y, 0.13, null, { ink: false }); }
  var DRAW = {
    signpost: function (P, o) {
      P.can(0.32, 0.26, 0.14, 0, 0, 0, '#b9a98a', 7); P.box(0.13, 2.1, 0.13, 0, 0.1, 0, '#8a6038'); P.can(0.16, 0.02, 0.2, 0, 2.2, 0, '#7a5436', 4, [0, 0.785, 0]);
      var to = { fork: [[1, 'earth'], [-1, 'wind'], [1, 'fire']], cross: [[1, 'fire'], [-1, 'wind'], [1, 'ice']], ice: [[1, 'light'], [-1, 'ice']], fire: [[1, 'fire'], [-1, 'wind']] }[o.to] || [[1, 'earth'], [-1, 'wind']];
      to.forEach(function (t, i) { board(P, 1.72 - i * 0.42, t[0], REALM[t[1]], 1.05); });
    },
    pinwheel: function (P) { P.can(0.3, 0.2, 0.2, 0, 0, 0, '#c9a866', 8); P.box(0.1, 2.0, 0.1, 0, 0.1, 0, '#b07a48'); [-0.3, 0.32].forEach(function (x, i) { P.ball(0.12, x, 0.1, 0.16, i ? '#e0604a' : '#f0c04a'); }); },
    windmill: function (P) {
      P.can(0.78, 0.5, 1.7, 0, 0, 0, '#f7ecd2', 8); P.can(0.82, 0.8, 0.2, 0, 0, 0, '#a87a4c', 8); P.can(0.66, 0.02, 0.62, 0, 1.7, 0, '#c0482f', 8); P.can(0.68, 0.68, 0.07, 0, 1.68, 0, CREAM, 8);
      P.poly([[-0.2, 0], [0.2, 0], [0.2, 0.44], [0, 0.6], [-0.2, 0.44]], 0.1, '#3f74b8', 0, 0, 0.68); P.box(0.22, 0.26, 0.06, 0, 1.12, 0.6, '#ffdf90', null, { glow: 0.9 });
    },
    hives: function (P) {
      P.box(1.5, 0.1, 0.5, 0, 0.26, 0, '#a87848'); [-0.6, 0.6].forEach(function (x) { P.box(0.1, 0.26, 0.42, x, 0, 0, '#7a5436'); });
      [[-0.45, 1], [0.08, 1.2], [0.56, 0.82]].forEach(function (h) { for (var i = 0; i < 4; i++) P.can((0.27 - i * 0.045) * h[1], (0.235 - i * 0.055) * h[1], 0.15 * h[1], h[0], 0.36 + i * 0.145 * h[1], 0, i % 2 ? '#f2c65a' : '#e0a83c', 9); P.ball(0.06 * h[1], h[0], 0.46, 0.25 * h[1], '#5a3a20', [1, 0.8, 0.5]); });
      [[-0.75, 1.15], [0.35, 1.4], [0.8, 1.05]].forEach(function (b) { P.ball(0.055, b[0], b[1], 0.3, '#ffcf3a', [1.4, 1, 1], { glow: 0.85 }); });
    },
    orchard: function (P) { tree(P, -0.1, -0.1, 1.05, ['#5f9440', '#86b352'], '#e04a34'); [[0.5, 0.24], [0.72, 0.42]].forEach(function (b, i) { P.can(0.17, 0.21, 0.2, b[0], 0, b[1], '#c08a50', 8); [0, 1, 2].forEach(function (k) { P.ball(0.08, b[0] - 0.07 + k * 0.07, 0.23, b[1], i ? '#f0b83c' : '#e04a34', null, { fine: 1 }); }); }); },
    picnic: function (P) {
      P.box(1.5, 0.03, 0.95, 0, 0, 0.1, '#e0604a', [0, 0.12, 0]); [-0.42, 0.02, 0.46].forEach(function (x) { P.box(0.16, 0.035, 0.95, x, 0.005, 0.1, CREAM, [0, 0.12, 0], { ink: false }); });
      P.box(0.05, 1.5, 0.05, -0.35, 0, -0.22, '#8a6038', [0, 0, 0.1]); P.can(0.82, 0.03, 0.42, -0.5, 1.4, -0.22, '#3f93a8', 10, [0, 0, 0.1], { tones: ['#3f93a8', '#3f93a8', CREAM, CREAM] }); P.box(0.4, 0.26, 0.28, 0.4, 0.03, 0.05, '#c08a50'); P.box(0.42, 0.06, 0.3, 0.4, 0.27, 0.05, '#8a5a30'); P.can(0.12, 0.12, 0.09, 0.05, 0.03, 0.32, '#fff6e4', 9); P.ball(0.07, 0.05, 0.16, 0.32, '#e04a34', null, { fine: 1 });
    },
    // What a quest sends Bob to find. The gold pennant is used for nothing else, so it can be learned once and spotted from far.
    parcel: function (P) {
      P.can(0.66, 0.62, 0.02, 0.02, 0, 0.04, CREAM, 9, [0, 0.3, 0], { scale: [1, 1, 0.74], ink: false });   // the torn scrap it was left on
      P.box(0.64, 0.4, 0.46, 0, 0.02, 0, '#c98d52'); P.box(0.7, 0.09, 0.52, 0, 0.42, 0, '#e8bd80');
      [-0.27, 0.27].forEach(function (x) { P.box(0.09, 0.41, 0.49, x, 0.02, 0.01, '#6b3f2a', null, { ink: false }); });
      P.box(0.1, 0.5, 0.54, 0, 0.025, 0, '#cf3f38', null, { ink: false }); P.poly([[0, 0], [-0.17, 0.13], [-0.15, -0.05]], 0.05, '#e4574a', 0, 0.55, 0.2); P.poly([[0, 0], [0.15, -0.05], [0.17, 0.13]], 0.05, '#e4574a', 0, 0.55, 0.2);
      P.box(0.05, 0.95, 0.05, 0.25, 0.4, -0.2, '#6b3f2a'); P.poly([[0, 0], [0.6, -0.2], [0, -0.42]], 0.04, '#ffcc3c', 0.27, 1.34, -0.2, null, { glow: 2.2 });
    },
    mailbox: function (P) {
      P.box(0.12, 1.0, 0.12, 0, 0, 0, '#8a6038'); P.box(0.72, 0.46, 0.5, 0, 0.98, 0, '#d8482f'); P.poly([[-0.42, 0], [0.42, 0], [0, 0.3]], 0.58, '#a83424', 0, 1.42, -0.29); P.box(0.46, 0.06, 0.04, 0, 1.22, 0.26, '#3a2420', null, { ink: false }); P.box(0.38, 0.26, 0.03, 0.02, 1.2, 0.29, '#fffdf4', [0, 0, 0.1]);
      P.box(0.05, 0.36, 0.05, 0.42, 1.12, 0, '#f0c04a'); P.box(0.18, 0.12, 0.05, 0.5, 1.4, 0, '#f0c04a'); [[-0.36, 0.22, 0.2], [0.34, 0.3, -0.3]].forEach(function (l) { P.box(0.34, 0.03, 0.24, l[0], 0, l[1], '#fff6e0', [0, l[2], 0]); P.ball(0.05, l[0], 0.05, l[1], '#d8482f'); });
    },
    scarecrow: function (P) {
      P.box(0.09, 1.7, 0.09, 0, 0, -0.04, '#8a6038'); P.box(1.4, 0.09, 0.09, 0, 1.16, -0.04, '#8a6038'); P.poly([[-0.34, 0], [0.34, 0], [0.24, 0.72], [-0.24, 0.72]], 0.16, '#4f7fb0', 0, 0.56, -0.06); [-1, 1].forEach(function (s) { P.box(0.46, 0.22, 0.14, s * 0.42, 1.08, 0, '#4f7fb0'); P.can(0.02, 0.1, 0.2, s * 0.7, 1.0, 0, '#f0cc6a', 5); });
      P.box(0.16, 0.16, 0.02, 0.08, 0.78, 0.12, '#e8b43c', null, { ink: false }); P.ball(0.22, 0, 1.52, 0, '#f0dcae', null, { fine: 1 }); P.can(0.4, 0.38, 0.05, 0, 1.64, 0, '#c9984a', 9); P.can(0.24, 0.12, 0.28, 0, 1.68, 0, '#c9984a', 7); [-0.08, 0.08].forEach(function (x) { P.ball(0.03, x, 1.54, 0.21, '#2b2233'); });
      [-0.75, -0.5, 0.55, 0.8].forEach(function (x, i) { P.can(0.03, 0.02, 0.5, x, 0, 0.18, '#7a9a3c', 4, null, { ink: false }); P.ball(0.09, x, 0.52 + (i % 2) * 0.08, 0.18, '#f0c04a', [1, 1.5, 1]); });
    },
    well: function (P) {
      P.can(0.52, 0.5, 0.5, 0, 0, 0, '#c9bda4', 10); P.can(0.56, 0.56, 0.09, 0, 0.48, 0, CREAM, 10); P.can(0.4, 0.4, 0.02, 0, 0.56, 0, '#3f86b0', 10, null, { ink: false }); [-0.46, 0.46].forEach(function (x) { P.box(0.09, 1.3, 0.09, x, 0.3, 0, '#8a6038'); });
      P.poly([[-0.78, 0], [0.78, 0], [0, 0.55]], 0.9, '#3f6fa8', 0, 1.5, -0.45); P.poly([[-0.56, 0.05], [0.56, 0.05], [0, 0.42]], 0.03, CREAM, 0, 1.5, 0.45); P.can(0.07, 0.07, 0.92, 0, 0.92, 0, '#a87848', 6, [0, 0, 1.5708]); P.box(0.02, 0.4, 0.02, 0.1, 0.98, 0, '#5a4030', null, { ink: false }); P.can(0.12, 0.15, 0.2, 0.1, 0.8, 0, '#c08a50', 8);
    },
    boat: function (P) {
      P.can(0.95, 0.95, 0.03, 0, 0, 0.05, CREAM, 11, null, { scale: [1, 1, 0.72] }); P.can(0.84, 0.84, 0.045, 0, 0, 0.05, '#58b0cc', 11, null, { scale: [1, 1, 0.7] }); [[-0.4, 0.3], [0.36, 0.42]].forEach(function (q) { P.box(0.3, 0.05, 0.03, q[0], 0.01, q[1], '#d8f2f8', null, { ink: false }); });
      P.poly([[-0.42, 0], [0.42, 0], [0.72, 0.34], [-0.72, 0.34]], 0.34, '#fffaf0', 0, 0.07, -0.12); P.poly([[-0.4, 0], [0.4, 0], [0, 0.72]], 0.1, '#f4e2c4', 0, 0.36, 0); P.poly([[0, 0], [0.4, 0], [0, 0.72]], 0.04, '#ffffff', 0, 0.36, 0.1); P.poly([[0, 0], [0.26, 0.08], [0, 0.18]], 0.03, '#e0604a', 0, 1.06, 0.04);
    },
    wagon: function (P) {
      P.box(1.35, 0.42, 0.72, 0, 0.36, 0, '#b8462f'); P.box(1.42, 0.07, 0.8, 0, 0.76, 0, '#f0c04a'); [-0.62, 0.62].forEach(function (x) { P.box(0.07, 0.62, 0.07, x, 0.8, 0.32, '#7a5436'); });
      var T = ['#fff2d2', '#e8a43a']; for (var i = 0; i < 6; i++) { var a = (i + 0.5) / 6 * 3.1416; P.box(1.5, 0.06, 0.3, 0, 1.2 + Math.sin(a) * 0.42, -Math.cos(a) * 0.42, T[i % 2], [a - 1.5708, 0, 0]); } P.box(1.36, 0.34, 0.03, 0, 0.98, 0.05, '#5a3a30', null, { ink: false });
      [-0.44, 0.44].forEach(function (x) { wheel(P, x, 0.3, 0.42, 0.3, '#7a5436'); }); P.box(0.7, 0.05, 0.06, 1.0, 0.3, 0.1, '#8a6038', [0, 0, -0.2]); [-0.3, 0.3].forEach(function (x, k) { P.can(0.1, 0.1, 0.18, x, 0.58, 0.42, k ? '#5da08d' : '#f0c04a', 7); });
    },
    sled: function (P) { [-0.26, 0.26].forEach(function (z) { P.box(1.35, 0.06, 0.06, 0, 0.02, z, '#7a5436'); P.box(0.06, 0.32, 0.06, 0.68, 0.02, z, '#7a5436', [0, 0, -0.5]); }); P.box(1.2, 0.07, 0.66, -0.04, 0.24, 0, '#d0593c'); P.box(0.42, 0.4, 0.42, -0.32, 0.31, 0, '#4f8fc8'); P.box(0.1, 0.42, 0.44, -0.32, 0.305, 0.01, '#ffe08a'); P.box(0.34, 0.28, 0.34, 0.16, 0.31, 0.06, '#5f9a5a'); P.box(0.08, 0.3, 0.36, 0.16, 0.305, 0.07, CREAM); P.box(0.3, 0.24, 0.3, -0.28, 0.71, 0, '#e0a23c', [0, 0.4, 0]); },
    snowman: function (P) { P.ball(0.46, 0, 0.38, 0, '#ffffff', null, { fine: 1, ink: false }); P.ball(0.33, 0, 0.98, 0, '#fbfdff', null, { fine: 1 }); P.ball(0.23, 0, 1.44, 0, '#ffffff', null, { fine: 1 }); P.can(0.05, 0.005, 0.24, 0.0, 1.42, 0.24, '#e8883a', 5, [1.4, 0, 0]); P.can(0.29, 0.29, 0.12, 0, 1.17, 0, '#d0593c', 10); P.box(0.13, 0.42, 0.06, 0.2, 0.8, 0.28, '#d0593c'); P.can(0.3, 0.3, 0.05, 0, 1.6, 0, '#2f5f95', 10); P.can(0.2, 0.18, 0.28, 0, 1.63, 0, '#2f5f95', 9); [-0.08, 0.08].forEach(function (x) { P.ball(0.035, x, 1.5, 0.21, '#2b2233'); }); [0.86, 1.02].forEach(function (y) { P.ball(0.04, 0, y, 0.33, '#2b2233'); }); [-1, 1].forEach(function (s) { P.box(0.5, 0.05, 0.05, s * 0.5, 1.02, 0, '#7a5436', [0, 0, s * 0.45]); }); },
    lanterns: function (P) { [[-0.42, 0.9], [0.05, 1.5], [0.46, 0.7]].forEach(function (l) { P.box(0.4, l[1] - 0.42, 0.36, l[0], 0, 0, '#cfe4f2'); P.box(0.46, 0.08, 0.42, l[0], l[1] - 0.44, 0, '#ffffff'); P.box(0.3, 0.32, 0.28, l[0], l[1] - 0.36, 0, '#ffc861', null, { glow: 1.0 }); P.can(0.32, 0.03, 0.26, l[0], l[1] - 0.04, 0, '#ffffff', 4, [0, 0.785, 0]); }); },
    icearch: function (P) { [-1, 1].forEach(function (s) { [[0.62, 1.5, 0.2], [0.92, 0.95, 0.15], [0.42, 0.7, 0.14]].forEach(function (c, i) { P.can(c[2], 0.02, c[1], s * c[0], 0, i * 0.12 - 0.1, i % 2 ? '#e8f8ff' : '#9fd0ee', 5, [0, s, -s * 0.12]); }); }); P.ball(0.24, 0, 0.32, 0.1, '#ffffff', null, { fine: 1 }); P.ball(0.16, 0, 0.66, 0.1, '#a8e4ff', null, { glow: 0.95, fine: 1 }); },
    kites: function (P) { P.can(0.12, 0.08, 1.5, 0, 0, 0, '#8a6038', 6); [[-0.4, 1.35, 0.8], [0.42, 1.5, -0.7], [0.1, 1.75, -0.1]].forEach(function (b) { P.can(0.05, 0.02, 0.8, b[0] * 0.6, b[1] - 0.35, 0, '#8a6038', 5, [0, 0, b[2]]); }); P.poly([[0, 0.55], [0.4, 0.05], [0, -0.6], [-0.4, 0.05]], 0.04, '#e0604a', 0.55, 1.85, 0.12, [0, 0, -0.35]); P.poly([[0, 0.5], [0.36, 0.05], [0, 0.05]], 0.03, '#ffe08a', 0.55, 1.85, 0.17, [0, 0, -0.35], { ink: false }); [0, 1, 2].forEach(function (i) { P.poly([[-0.1, 0], [0.1, 0], [0, 0.14]], 0.02, i % 2 ? '#3f93a8' : '#f0c04a', 0.3 - i * 0.1, 1.12 - i * 0.24, 0.16); }); P.poly([[0, 0.4], [0.28, 0], [0, -0.42], [-0.28, 0]], 0.04, '#3f93a8', -0.6, 1.35, 0.1, [0, 0, 0.4]); },
    ribbons: function (P) { P.can(0.26, 0.2, 0.16, 0, 0, 0, '#ddd3aa', 8); P.box(0.09, 2.5, 0.09, 0, 0.1, 0, '#c9a866'); P.ball(0.12, 0, 2.66, 0, '#ffd56a', null, { fine: 1 }); [['#e0604a', 2.5, 0.95], ['#2f9a98', 2.24, 0.8], ['#f0c04a', 1.98, 0.62]].forEach(function (r) { P.poly([[0, 0], [r[2] * 0.4, 0.14], [r[2], -0.02], [r[2] * 0.86, -0.14], [r[2], -0.26], [r[2] * 0.4, -0.1], [0, -0.2]], 0.03, r[0], 0.05, r[1], 0); }); },
    chimes: function (P) { [-0.72, 0.72].forEach(function (x) { P.box(0.11, 1.75, 0.11, x, 0, 0, '#c9a866'); }); P.poly([[-0.98, 0], [0.98, 0], [0.8, 0.16], [0, 0.32], [-0.8, 0.16]], 0.2, '#2f7f86', 0, 1.7, -0.1); [0.62, 0.86, 1.0, 0.8, 0.56].forEach(function (h, i) { P.can(0.06, 0.06, h, -0.46 + i * 0.23, 1.62 - h, 0.02, ['#f0c04a', CREAM, '#e0604a', CREAM, '#f0c04a'][i], 6); }); P.ball(0.1, 0, 0.42, 0.02, '#e0604a', null, { fine: 1 }); },
    kiln: function (P) { P.can(0.68, 0.6, 0.6, 0, 0, 0, '#b8684a', 9); P.can(0.62, 0.3, 0.55, 0, 0.6, 0, '#c97c58', 9); P.can(0.18, 0.15, 0.5, 0, 1.12, 0, '#8f4a38', 7); P.can(0.64, 0.64, 0.06, 0, 0.58, 0, '#f0d3a6', 9); P.poly([[-0.24, 0], [0.24, 0], [0.24, 0.3], [0, 0.48], [-0.24, 0.3]], 0.05, '#4b3034', 0, 0.1, 0.6); P.poly([[-0.16, 0], [0.16, 0], [0.16, 0.2], [0, 0.34], [-0.16, 0.2]], 0.03, '#ff8a2e', 0, 0.1, 0.65, null, { glow: 1.1, ink: false }); [[-0.72, 0.34, '#2e8c86'], [0.7, 0.36, '#f0d3a6'], [0.86, 0.1, '#e0803a']].forEach(function (p) { P.can(0.1, 0.16, 0.18, p[0], 0, p[1], p[2], 8); P.can(0.16, 0.09, 0.12, p[0], 0.18, p[1], p[2], 8); }); },
    brazier: function (P) { [0.5, 2.6, 4.7].forEach(function (a) { P.box(0.08, 0.8, 0.08, Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24, '#4a2c28', [Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2]); }); P.can(0.24, 0.44, 0.28, 0, 0.68, 0, '#6b3a34', 9); P.can(0.47, 0.47, 0.07, 0, 0.94, 0, '#e8b860', 9); P.can(0.32, 0.02, 0.8, 0, 1.0, 0, '#ff8a2e', 6, null, { glow: 1.1, ink: false }); P.can(0.18, 0.01, 0.52, 0.05, 1.02, 0.14, '#ffd56a', 5, null, { glow: 1.15, ink: false }); P.can(0.36, 0.3, 0.1, 0, 0, 0, '#cfae8c', 8); },
    basalt: function (P) { [[-0.55, 0.8, 0.26], [-0.18, 1.45, 0.3], [0.26, 1.05, 0.28], [0.6, 0.6, 0.24], [0.02, 0.62, 0.26]].forEach(function (c, i) { var z = i === 4 ? 0.38 : (i % 2) * -0.1; P.can(c[2], c[2], c[1], c[0], 0, z, i % 2 ? '#6d4a4c' : '#5b3a40', 6); P.can(c[2] * 0.92, c[2] * 0.92, 0.05, c[0], c[1], z, '#a06a5a', 6); }); P.poly([[0, 0], [0.09, 0.3], [0, 0.55], [0.12, 0.95], [-0.05, 0.6], [0.02, 0.3]], 0.03, '#ff8a2e', -0.2, 0.08, 0.24, null, { glow: 1.15, ink: false }); P.ball(0.12, 0.62, 0.66, 0.02, '#ffb04a', null, { glow: 1.0 }); },
    mushrooms: function (P) { [[-0.4, 0, 0.5, 1.25, '#d8452f'], [0.42, 0.16, 0.36, 0.8, '#e8a43a'], [0.02, 0.44, 0.22, 0.42, '#d8452f']].forEach(function (m) { P.can(m[2] * 0.3, m[2] * 0.22, m[3], m[0], 0, m[1], '#f4e6c8', 7); P.can(m[2], m[2] * 0.62, m[2] * 0.4, m[0], m[3] * 0.86, m[1], m[4], 10); P.can(m[2] * 0.62, m[2] * 0.12, m[2] * 0.26, m[0], m[3] * 0.86 + m[2] * 0.4, m[1], m[4], 10); [[-0.5, 0.2], [0.1, 0.42], [0.55, 0.16]].forEach(function (d) { P.ball(m[2] * 0.16, m[0] + d[0] * m[2], m[3] * 0.86 + m[2] * (0.1 + d[1]), m[1] + m[2] * 0.72, '#fff6e4', [1, 1, 0.5]); }); }); P.box(0.2, 0.28, 0.04, -0.4, 0.05, 0.14, '#8a5a30'); P.ball(0.05, -0.4, 0.62, 0.16, '#ffd98a', null, { glow: 0.95 }); },
    rootarch: function (P) { [-1, 1].forEach(function (s) { P.can(0.3, 0.17, 1.2, s * 0.72, 0, 0, '#8a5e3a', 7, [0, 0, s * 0.18]); P.can(0.2, 0.05, 0.6, s * 1.0, 0, 0.16, '#75502f', 5, [0, 0, s * 0.8]); }); [[-0.42, 1.18, -0.95], [0, 1.34, -1.5708], [0.42, 1.18, -2.19]].forEach(function (b) { P.can(0.18, 0.18, 0.62, b[0], b[1] - 0.31, 0, '#8a5e3a', 7, [0, 0, b[2]]); }); [[-0.55, 1.42, 0], [0, 1.6, 1], [0.52, 1.44, 0], [0.86, 1.02, 1]].forEach(function (l) { P.ball(0.3, l[0], l[1], 0, l[2] ? '#93ba4c' : '#5f9440', [1.3, 0.7, 1]); }); P.box(0.02, 0.3, 0.02, 0, 0.98, 0.05, '#5a4030', null, { ink: false }); P.can(0.13, 0.13, 0.24, 0, 0.76, 0.05, '#ffd98a', 6, null, { glow: 1.0 }); P.can(0.16, 0.02, 0.12, 0, 1.0, 0.05, '#7a5436', 6); },
    telescope: function (P) { P.can(0.5, 0.42, 0.2, 0, 0, 0, '#b9c6da', 9); [0.4, 2.5, 4.6].forEach(function (a) { P.box(0.07, 0.95, 0.07, Math.sin(a) * 0.2, 0.15, Math.cos(a) * 0.2, '#7a5436', [Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22]); }); P.can(0.2, 0.15, 1.35, 0.02, 0.8, 0, '#d8a23c', 9, [0, 0, -0.95]); P.can(0.23, 0.23, 0.13, 0.56, 1.78, 0, '#5b4f94', 9, [0, 0, -0.95]); P.can(0.1, 0.1, 0.22, -0.56, 0.98, 0, '#5b4f94', 8, [0, 0, -0.95]); [[-0.5, 1.8, 0.1], [0.1, 2.15, 0.07], [0.95, 1.5, 0.08]].forEach(function (q) { P.poly([[0, q[2] * 2], [q[2] * 0.5, q[2] * 0.5], [q[2] * 2, 0], [q[2] * 0.5, -q[2] * 0.5], [0, -q[2] * 2], [-q[2] * 0.5, -q[2] * 0.5], [-q[2] * 2, 0], [-q[2] * 0.5, q[2] * 0.5]], 0.02, '#ffe9a0', q[0], q[1], 0.1, null, { glow: 0.95, ink: false }); }); },
    flags: function (P) { ['water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'].forEach(function (id, i) { var x = -1.05 + (i % 4) * 0.62 + (i > 3 ? 0.3 : 0), z = i > 3 ? 0.24 : -0.16, h = i > 3 ? 1.3 : 2.0; P.box(0.06, h, 0.06, x, 0, z, '#8a6038'); P.poly([[0, 0], [0.44, 0], [0.32, -0.17], [0.44, -0.34], [0, -0.34]], 0.03, REALM[id], x + 0.02, h, z); P.ball(0.06, x, h + 0.05, z, '#ffd56a'); }); },
    ferry: function (P) { P.can(1.0, 1.0, 0.04, 0, 0, 0.1, '#58b0cc', 11, null, { scale: [1.05, 1, 0.72] }); P.poly([[-0.62, 0], [0.62, 0], [0.86, 0.36], [-0.86, 0.36]], 0.5, '#b8683c', 0, 0.06, -0.12); P.poly([[-0.86, 0], [0.86, 0], [0.9, 0.08], [-0.9, 0.08]], 0.54, CREAM, 0, 0.4, -0.14); P.box(0.08, 1.4, 0.08, -0.1, 0.4, 0.1, '#7a5436'); P.poly([[0, 0], [0.72, 0.1], [0, 1.05]], 0.03, '#fff6e4', -0.04, 0.62, 0.12); P.poly([[0, 0.36], [0.5, 0.42], [0, 0.62]], 0.02, '#e0803a', -0.04, 0.62, 0.16, null, { ink: false }); P.box(1.0, 0.04, 0.06, -0.86, 0.5, 0.3, '#8a6038', [0, 0, 0.5]); },
    loom: function (P) { [-0.62, 0.62].forEach(function (x) { P.box(0.11, 1.65, 0.14, x, 0, 0, '#7a5436'); P.box(0.12, 0.09, 0.7, x, 0, 0.1, '#7a5436'); }); [1.55, 0.35].forEach(function (y) { P.box(1.44, 0.12, 0.14, 0, y, 0, '#a87848'); }); ['#c9508a', CREAM, '#5f9a5a', '#f0c04a', CREAM, '#3f93a8'].forEach(function (c, i) { P.box(1.06, 0.17, 0.05, 0, 0.47 + i * 0.17, 0.05, c, null, { ink: false }); }); [[-0.8, 0.42, '#c9508a'], [0.84, 0.4, '#f0c04a']].forEach(function (b) { P.ball(0.16, b[0], 0.15, b[1], b[2], null, { fine: 1 }); }); },
    // from the towns' own set (THINGS in campaign-world-city.js)
    towns: function (P, o, S, id) { root.CampaignCity.THINGS[o.kind][1](P, S, 0, 0, id, root.CampaignCity.kit.rng(o.x * 7 + 3)); }
  };
  // Turning parts: where the hub is, one blade, how many, turns.
  var TURNS = {
    pinwheel: { at: [0, 2.1, 0.12], n: 6, blade: function (P, a, i) { P.poly([[0, 0], [0.86, 0.1], [0.5, 0.5]], 0.03, ['#e0604a', '#ffd56a', '#3f93a8', CREAM, '#f08a4a', '#7aa04a'][i], 0, 0, 0, [0, 0, a], { glow: 1.25 }); }, hub: '#ffd56a', speed: 0.0011 },
    windmill: { at: [0, 1.72, 0.72], n: 4, blade: function (P, a) { P.box(0.05, 1.15, 0.04, -Math.sin(a) * 0.575, Math.cos(a) * 0.575 - 0.575, 0, '#8a6038', [0, 0, a]); P.poly([[0.04, 0.24], [0.36, 0.3], [0.36, 1.12], [0.04, 1.12]], 0.03, '#fff2d2', 0, 0, 0.02, [0, 0, a], { glow: 0.85 }); }, hub: '#8a6038', speed: 0.0006 }
  };
  function draw(P, o) {
    var town = !DRAW[o.kind], S = o.hamlet ? hamletStyle(o.hamlet) : HOME;
    DRAW[town ? 'towns' : o.kind](P, o, S, o.hamlet && HAMLETS[o.hamlet].style || 'earth');
  }
  function blades(P, t, x, y, z) { for (var i = 0; i < t.n; i++) { var Q = new P.constructor(); t.blade(Q, i / t.n * 6.2832 + 0.2, i); P.join(Q, x, y, z); } P.ball(0.1, x, y, z + 0.05, t.hub, null, { fine: 1 }); }

  // ---- flat view: the same pieces, seen from the front ---------------------------------------------------------------
  function Sketch() { this.list = []; }
  Sketch.prototype = {
    constructor: Sketch,
    put: function (z, color, pts, o) { this.list.push({ z: z, color: color, pts: pts, ink: !o || o.ink !== false }); return this; },
    turned: function (pts, rot) { var a = (rot && rot[2]) || 0, c = Math.cos(a), s = Math.sin(a); return a ? pts.map(function (p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }) : pts; },
    at: function (pts, x, y, rot) { return this.turned(pts, rot).map(function (p) { return [p[0] + x, p[1] + y]; }); },
    box: function (w, h, d, x, y, z, c, rot, o) { h = Math.max(h, 0.04); return this.put(z + d / 2, c, this.at([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], x, y + h / 2, rot), o); },
    can: function (r0, r1, h, x, y, z, c, n, rot, o) {
      if (rot && Math.abs(rot[0]) > 1) return this.ball(r0, x, y + h / 2, z, c, null, o);
      var k = o && o.scale ? o.scale[0] : 1, t = h < 0.1 && r0 > 0.4 ? r0 * 0.34 : 0; r0 *= k; r1 *= k;
      if (t) { var p = []; for (var i = 0; i < 16; i++) { var a = i / 16 * 6.2832; p.push([Math.cos(a) * r0, Math.sin(a) * t]); } return this.put(z - r0, c, this.at(p, x, y + h), o); }
      return this.put(z + r0 * (o && o.scale ? o.scale[2] / k : 1), c, this.at([[-r0, -h / 2], [r0, -h / 2], [r1, h / 2], [-r1, h / 2]], x, y + h / 2, rot), o);
    },
    ball: function (r, x, y, z, c, s, o) { var p = [], i; s = s || [1, 1, 1]; for (i = 0; i < 14; i++) { var a = i / 14 * 6.2832; p.push([Math.cos(a) * r * s[0], Math.sin(a) * r * s[1]]); } return this.put(z + r, c, this.at(p, x, y), { ink: r > 0.14 }); },
    poly: function (pts, d, c, x, y, z, rot, o) { if (rot && Math.abs(rot[1]) > 1) return this; return this.put(z + d, c, this.at(pts, x, y, rot), o); },
    slab: function (shape, d, c, x, y, z, rot, o) { return this.poly(shape.getPoints(6).map(function (p) { return [p.x, p.y]; }), d, c, x, y, z, rot, o); },
    add: function (geo, c, x, y, z, rot, o) { geo.computeBoundingBox(); var b = geo.boundingBox, s = (o && o.scale) || [1, 1, 1], w = (b.max.x - b.min.x) * s[0], h = (b.max.y - b.min.y) * s[1]; geo.dispose(); if (rot && Math.abs(rot[0]) > 1) return this.ball(w / 2, x, y, z, c, null, o); return this.put(z + 0.1, c, this.at([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], x, y, rot), o); },
    fresh: function () { return new Sketch(); },
    join: function (Q, x, y, z) { Q.list.forEach(function (q) { this.list.push({ z: q.z + z, color: q.color, ink: q.ink, pts: q.pts.map(function (p) { return [p[0] + x, p[1] + y]; }) }); }, this); return this; },
    /** The drawing, `px` to a tile, foot at (ax, ay). */
    canvas: function (px) {
      var x0 = 1e9, x1 = -1e9, y0 = 0, y1 = -1e9; this.list.forEach(function (q) { q.pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
      var m = 4, c = document.createElement('canvas'), g; c.width = Math.ceil((x1 - x0) * px) + m * 2; c.height = Math.ceil((y1 - y0) * px) + m * 2; g = c.getContext('2d'); g.lineJoin = 'round'; g.lineWidth = 2; g.strokeStyle = '#3a2c36';
      this.list.map(function (q, i) { return [q, i]; }).sort(function (a, b) { return a[0].z - b[0].z || a[1] - b[1]; }).forEach(function (q) { q = q[0]; g.fillStyle = q.color; g.beginPath(); q.pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo']((p[0] - x0) * px + m, (y1 - p[1]) * px + m); }); g.closePath(); g.fill(); if (q.ink) g.stroke(); });
      return { canvas: c, ax: -x0 * px + m, ay: y1 * px + m };
    }
  };
  var sketches = {};
  function flat(ctx, p, x, y) {
    var key = p.art === 'cave-front' ? p.cave : p.art === 'gate-landmark' ? 'gate-' + p.realm : p.art === 'hamlet-front' ? 'front-' + p.village : [p.kind, p.to, p.hamlet].join(), d = sketches[key];
    if (!d) { var P = new Sketch(), t = TURNS[p.kind]; if (p.art === 'cave-front') caveCard(P, p.cave); else if (p.art === 'hamlet-front') front(P, p.village); else if (p.art === 'gate-landmark') { var Q = new Sketch(); root.CampaignCity.LANDMARKS[p.realm](Q, root.CampaignCity.STYLE[p.realm]); P.join(Q, 0, 1.6, -5); root.CampaignCityScape.face(P, p.realm); } else { draw(P, p); if (t) blades(P, t, t.at[0], t.at[1], t.at[2]); } d = sketches[key] = P.canvas(p.art === 'cave-front' ? 42 : 50); }
    ctx.drawImage(d.canvas, Math.round(x - d.ax), Math.round(y - d.ay + 8));
  }

  // ---- 3D ----------------------------------------------------------------------------------------------------------
  function build(world, p, x, z) {
    var THREE = root.THREE, g = new THREE.Group(), t = TURNS[p.kind];
    g.position.set(x, 0, z); g.name = 'wayside'; g.userData.kind = p.kind; world.scene.add(g); root.CampaignCity.put(g, ['way', p.kind, p.to || '', p.hamlet || ''].join('-'), function (P) { draw(P, p); });
    if (t) { var Q = new root.CampaignCity.Card(), hub = new THREE.Group(); blades(Q, t, 0, 0, 0); hub.position.set(t.at[0], t.at[1], t.at[2]); g.add(hub); Q.mesh(hub); world.paperSpin.push({ mesh: hub, axis: 'z', speed: t.speed }); }
    if (p.rect) world._solidRect(x + p.rect[0] / S0, z + p.rect[1] / S0, x + p.rect[2] / S0, z + p.rect[3] / S0); else world.circles.push({ x: x, z: z, r: p.r / S0 });
    if (p.kind === 'hovel') hides(world, g.children[0], 'hovel-' + p.roomId, x, z, 2.2, -2.2, 0.2, 2.0);
    if (root.CampaignSpots) root.CampaignSpots.dress(world, p, x, z);
    if (/^(brazier|lanterns|lamp|kiln|rootarch|basalt)$/.test(p.kind)) world.lampSpots.push({ x: x, y: 1.2, z: z + 0.3, color: '#ffc070', i: 0.7, d: 5 });
  }

  /** Tell the renderer this mesh is tall enough to hide Bob, so it thins out round him as every building does. */
  function hides(world, mesh, id, x, z, hw, z0, z1, h) { world._register({ id: id }, [mesh], [x - hw, z + z0, x + hw, z + z1, h], [x, z + z1 + 0.5]); world._popOnly.push(world.buildings.pop()); }

  function cottage(S, w, d, H, k, P) {
    var K = root.CampaignCity.kit, f = d / 2;
    P.box(w, H, d, 0, 0, 0, S.wall); P.box(w + 0.07, 0.26, d + 0.07, 0, 0, 0, S.dado); K.doorway(P, k % 2 ? w * 0.2 : -w * 0.2, 0, f, 0.42, 0.72, CREAM, S.cloth); K.win(P, k % 2 ? -w * 0.24 : w * 0.24, 0.4, f + 0.02, 0.3, 0.42, S.glow);
    if (!P.fresh) roof(P, S, w, d, H);
    else {   // the card roofs are cut to be seen from above; drawn from the front they need their slope turned to the eye
      var e = w / 2 + 0.14, t = 0.62 + d * 0.22;
      P.poly([[-e, 0], [e, 0], [e - 0.2, t], [-e + 0.2, t]], 0.1, S.roof[0], 0, H - 0.06, f + 0.05);
      P.poly([[-e + 0.07, t * 0.34], [e - 0.07, t * 0.34], [e - 0.13, t * 0.66], [-e + 0.13, t * 0.66]], 0.02, S.roof[1], 0, H - 0.06, f + 0.15, null, { ink: false });
      P.box(0.22, 0.4, 0.2, w * 0.28, H + t * 0.72, f + 0.16, S.dado);
    }
    return P;
  }
  function roof(P, S, w, d, H) {
    var C = root.CampaignCity; if (C.ROOF[S.house]) return C.ROOF[S.house](P, S, w, d, H);
    var rise = Math.min(1.6, d * 0.52); C.kit.pitched(P, w, d, H, rise, S.roof, w > 2 ? 0.3 : 0.16); var c = w > 2 ? 0.36 : 0.2; P.box(c, rise * 0.8, c, w * 0.3, H + rise * 0.35, -d * 0.1, S.dado); P.box(c + 0.1, 0.08, c + 0.1, w * 0.3, H + rise * 1.13, -d * 0.1, CREAM);
  }

  /** A hamlet by the road: the same three footprints and corner trees as ever, cut from its own card. */
  // [x, z, width, depth, wall height]: three homes along the back, the middle one tallest, and one down each side of the square.
  var HOMES = [[-2.5, -3.0, 1.75, 1.5, 1.15], [0, -3.2, 2.1, 1.5, 1.6], [2.5, -3.0, 1.75, 1.5, 1.05], [-2.95, -0.75, 1.4, 1.35, 0.95], [2.95, -0.75, 1.4, 1.35, 1.0]];
  /** A hamlet as the road meets it, all but its trade: homes round a paved square, behind a fence with an open gate. */
  function front(P, id) {
    var h = HAMLETS[id], S = hamletStyle(id), K = root.CampaignCity.kit, Z = TOWN.front - 0.15, W = TOWN.half - 0.15, i;
    [[4.5, S.plaza[2], 0.03], [4.38, S.plaza[0], 0.045], [1.75, S.plaza[1], 0.06], [1.2, S.plaza[0], 0.066]].forEach(function (q, k) { P.can(q[0], q[0], q[2], 0, 0, k < 2 ? -1.35 : 0, q[1], 18, [0, 0.17, 0], { scale: [1, 1, 0.78], ink: k < 1 }); });
    P.box(1.5, 0.058, 2.0, 0, 0, 0.95, S.plaza[0], null, { ink: false });
    HOMES.forEach(function (b, k) { P.join(cottage(S, b[2], b[3], b[4], k, P.fresh ? P.fresh() : new root.CampaignCity.Card()), b[0], P.fresh ? -b[1] * 0.55 : 0.03, b[1], 0); });   // seen from the front, what is further back stands higher
    // the fence: low enough to see the square over, with a post every tile or so
    function rail(x0, x1) {
      var n = Math.round((x1 - x0) / 0.72), c = (x0 + x1) / 2;
      [0.24, 0.5].forEach(function (y) { P.box(x1 - x0, 0.09, 0.07, c, y, Z, S.wood, null, { ink: false }); });
      for (var k = 0; k <= n; k++) P.box(0.13, 0.72, 0.13, x0 + (x1 - x0) * k / n, 0, Z, S.wood);
    }
    rail(-W, -1.15); rail(1.15, W);
    [-1, 1].forEach(function (s) {
      P.box(0.07, 0.09, 1.3, s * W, 0.5, Z - 0.65, S.wood, null, { ink: false }); P.box(0.13, 0.72, 0.13, s * W, 0, Z - 1.3, S.wood);
      P.can(0.3, 0.25, 0.4, s * 0.98, 0, Z, S.stone, 7); P.box(0.17, 2.3, 0.17, s * 0.98, 0.1, Z, S.wood); P.ball(0.12, s * 0.98, 2.48, Z, '#ffd56a'); K.torch(P, s * 1.36, 0, Z + 0.12, S.glow, 0.95);
      if (/ice/.test(h.style || '')) K.fir(P, s * 3.75, -2.0, 1.25, S.leaf[0], '#f4faff');
      else { P.can(0.12, 0.08, 0.8, s * 3.75, 0, -2.0, S.wood, 5); P.ball(0.55, s * 3.75, 1.2, -2.0, S.leaf[0], [1, 1.1, 1], { ink: true }); P.ball(0.33, s * 3.75 + 0.24, 1.5, -1.8, S.leaf[1]); }
      for (var n = 0; n < 5; n++) P.ball(0.1, s * (1.7 + n * 0.3), 0.14, Z - 0.35 + (n % 2) * 0.12, [S.cloth, S.leaf[2], S.goods[1]][n % 3]);
    });
    P.box(2.3, 0.15, 0.13, 0, 2.12, Z, S.wood);
    for (i = 0; i < 7; i++) P.poly([[-0.13, 0], [0.13, 0], [0, -0.3]], 0.02, [S.cloth, CREAM, S.roof[1]][i % 3], -0.78 + i * 0.26, 2.1, Z + 0.05, null, { ink: false, glow: 1.4 });
  }
  function hamlet(world, def) {
    var g = new root.THREE.Group(), x = def.x, z = def.z, City = root.CampaignCity, key = 'hamlet-' + def.village, S = hamletStyle(def.village);
    function draw(P) { front(P, def.village); }
    g.position.set(x, 0, z); g.name = 'hamlet'; world.scene.add(g);
    // Solid ground comes in whole tiles, which would stop Bob up to a tile short of the fence: the last stretch is posts.
    world._solidRect(x - TOWN.half, z - TOWN.back, x + TOWN.half, Math.floor(z + TOWN.front));
    for (var i = -8; i <= 8; i++) world.circles.push({ x: x + i * 0.47, z: z + TOWN.front - 0.27, r: 0.27 });
    world._approaches.push({ x: x, z: z + 1.5, reach: 8, back: 0.2, north: 1.5 });
    world.popups.push({ make: { prepare: function (until) { return City.prepare(key, draw, until); }, build: function () { hides(world, City.put(g, key, draw), key, x, z, TOWN.half, -TOWN.back, TOWN.front, 3); } },
      pieces: [{ g: g, delay: 0 }], x: x, z: z, t0: -1, reach: 15, done: false }); g.scale.y = 0.02;
    world.lampSpots.push({ x: x, y: 2.2, z: z + 0.8, color: S.glow, i: 0.8, d: 8 });
  }

  /** The Caravan's camp, where the road ends and eight realms' flags fly: the old camp's footprints, as wagons and a big tent. */
  function caravan(world, def, seed) {
    var THREE = root.THREE, C = root.CampaignCity, S = hamletStyle('tinker'), P = new C.Card(), r = C.kit.rng(seed), g = new THREE.Group(), x = def.x, z = def.z, W = 7.4, D = 5.4, k = 0.62, sx = W / 2 - 1.7, sz = D / 2 - 1.15, i;
    g.position.set(x, 0, z); g.name = 'caravan'; world.scene.add(g);
    [[4.1, S.plaza[2], 0.03], [4.0, S.plaza[0], 0.045], [2.2, S.plaza[1], 0.06]].forEach(function (q, n) { P.can(q[0], q[0], q[2], 0, 0, 0.1, q[1], 16, [0, 0.2, 0], { scale: [1, 1, 0.74], ink: n < 1 }); });
    [[-sx, -sz + 0.2], [sx, -sz + 0.2], [-sx, sz - 0.2], [sx, sz - 0.2]].forEach(function (p, n) {
      var w = 1.5 + r() * 0.7, d = 1.3 + r() * 0.5, Q = new C.Card(); r(); r(); DRAW.wagon(Q); P.join(Q, p[0], 0.03, p[1], (n % 2 ? -1 : 1) * 0.22, 0.86);
      world._solidRect(x + p[0] - w * k / 2 - 0.1, z + p[1] - d * k / 2 - 0.1, x + p[0] + w * k / 2 + 0.1, z + p[1] + d * k / 2 + 0.1);
    });
    var tz = -D / 2 + 1.0, T = [S.cloth, CREAM]; P.can(1.12, 1.0, 1.0, 0, 0, tz, CREAM, 12, null, { tones: [T[0], T[0], T[1], T[1]] }); P.can(1.3, 0.04, 1.15, 0, 1.0, tz, CREAM, 12, null, { tones: [T[0], T[0], T[1], T[1]] }); P.can(1.32, 1.32, 0.1, 0, 0.97, tz, '#ecb44c', 12);
    P.poly([[-0.34, 0], [0.34, 0], [0, 0.92]], 0.06, '#4a2c38', 0, 0, tz + 1.08, null, { ink: false }); C.kit.flag(P, 0, 2.1, tz, '#ecb44c', 0.7, 1); world._solidRect(x - 1.1, z - D / 2, x + 1.1, z - D / 2 + 2.0);
    [[-W / 2 + 0.35, 0.1], [W / 2 - 0.35, 0.2], [-W / 2 + 0.5, D / 2 - 0.35], [W / 2 - 0.5, D / 2 - 0.4], [-1.5, D / 2 - 0.35]].forEach(function (t, n) { P.can(0.09, 0.06, 0.5, t[0], 0, t[1], S.wood, 5); P.ball(0.36, t[0], 0.84, t[1], S.leaf[n % 2], [1, 1.1, 1], { ink: true }); world.circles.push({ x: x + t[0], z: z + t[1], r: 0.22 }); });
    // a string of eight flags, one for each realm the wagons go to
    [-1, 1].forEach(function (s) { P.box(0.08, 2.3, 0.08, s * 1.9, 0, D / 2 - 0.3, S.wood); P.ball(0.1, s * 1.9, 2.36, D / 2 - 0.3, '#ffd56a'); });
    ['water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'].forEach(function (id, n) { var u = (n + 0.5) / 8; P.poly([[-0.17, 0], [-0.17, -0.42], [0, -0.32], [0.17, -0.42], [0.17, 0]], 0.02, REALM[id], -1.9 + u * 3.8, 2.24 - Math.sin(u * 3.14) * 0.25, D / 2 - 0.3, null, { ink: false, glow: 1.3 }); });
    hides(world, P.mesh(g), 'caravan-camp', x, z, 3, -2.7, 1.8, 2.4); world.popups.push({ pieces: [{ g: g, delay: 0 }], x: x, z: z, t0: -1, reach: 12.7, done: false }); g.scale.y = 0.02;
    world.lampSpots.push({ x: x, y: 2.2, z: z + 0.4, color: S.glow, i: 0.5, d: 7 });
    return world._register(def, [], [x - W / 2, z - D / 2, x + W / 2, z + D / 2, 2.6], [x, z + D / 2 + 0.9]);
  }

  /** The hamlet's own map: a round green where its lanes cross, in its own card. The rest are props (hamletProps). */
  function green(world, id, x, z) {
    var C = root.CampaignCity, S = hamletStyle(id), P = new C.Card(), i;
    [[1.95, S.plaza[2], 0.012], [1.86, S.plaza[0], 0.018], [1.2, S.plaza[1], 0.024], [0.62, S.plaza[3], 0.03], [0.5, S.plaza[0], 0.036]].forEach(function (q) { P.can(q[0], q[0], q[2], x, 0, z, q[1], 20, null, { ink: false }); });
    for (i = 0; i < 12; i++) { var a = i / 12 * 6.2832; P.box(0.34, 0.03, 0.12, x + Math.cos(a) * 1.55, 0, z + Math.sin(a) * 1.55, i % 2 ? S.plaza[3] : S.plaza[2], [0, -a, 0], { ink: false }); }
    [-1, 1].forEach(function (s) { P.box(0.09, 2.7, 0.09, x + s * 1.95, 0, z + 1.9, S.wood); P.ball(0.1, x + s * 1.95, 2.78, z + 1.9, '#ffd56a'); world.circles.push({ x: x + s * 1.95, z: z + 1.9, r: 0.1 }); });
    for (i = 0; i < 11; i++) { var u = (i + 0.5) / 11; P.poly([[-0.13, 0], [0.13, 0], [0, -0.32]], 0.02, [S.cloth, CREAM, S.roof[1], S.goods[1]][i % 4], x - 1.95 + u * 3.9, 2.6 - Math.sin(u * 3.1416) * 0.45, z + 1.9, null, { ink: false, glow: 1.5 }); }
    P.mesh(world.scene).name = 'hamlet-green';
  }

  /** The hill over a cave mouth, in the sheets of rock you will walk between inside. */
  function caveCard(P, id) {
    var L = root.CampaignCaves.LOOK[id], q = L.sheets.slice().reverse(), i, y = 0, tiers = [[2.5, 0.62, -1.0], [2.12, 0.62, -1.15], [1.62, 0.6, -1.3], [1.05, 0.55, -1.45]];
    tiers.forEach(function (t, k) { P.can(t[0], t[0] * 0.95, t[1], k % 2 ? 0.12 : -0.08, y, t[2], q[k], 10, [0, 0.3 + k * 0.5, 0], { scale: [1.32, 1, 0.66] }); [[0.975, 0.03, L.cut], [0.93, 0.05, q[k]]].forEach(function (e) { P.can(t[0] * e[0], t[0] * e[0], e[1], k % 2 ? 0.12 : -0.08, y + t[1] - 0.01, t[2], e[2], 10, [0, 0.3 + k * 0.5, 0], { scale: [1.32, 1, 0.66], ink: false }); }); y += t[1]; });
    var hole = [[-0.72, 0], [0.72, 0], [0.72, 0.85], [0.42, 1.28], [0, 1.44], [-0.42, 1.28], [-0.72, 0.85]], big = hole.map(function (p) { return [p[0] * 1.4, p[1] * 1.26]; });
    P.poly(big, 0.62, L.sheets[1], 0, 0, 0.2); P.poly(hole.map(function (p) { return [p[0] * 1.14, p[1] * 1.08]; }), 0.05, L.cut, 0, 0, 0.82); P.poly(hole, 0.04, '#1c1626', 0, 0, 0.86, null, { ink: false }); P.poly(hole.map(function (p) { return [p[0] * 0.66, p[1] * 0.6]; }), 0.02, L.sheets[3], 0, 0, 0.9, null, { ink: false }); P.poly(hole.map(function (p) { return [p[0] * 0.36, p[1] * 0.34]; }), 0.02, L.glow, 0, 0, 0.92, null, { ink: false, glow: 0.8 });
    [[-1.5, 0.95, 0.42, L.glow], [1.55, 0.9, 0.36, L.glow2]].forEach(function (c) { P.can(0.16, 0.01, c[2] * 1.9, c[0], 0, c[1], c[3], 5, null, { glow: 0.95 }); P.can(0.11, 0.01, c[2] * 1.15, c[0] + 0.24, 0, c[1] + 0.06, c[3], 5, [0, 0, -0.25], { glow: 0.85 }); });
    [[-2.75, 0.55, 0.3], [2.8, 0.6, 0.34]].forEach(function (r) { P.ball(r[2], r[0], r[2] * 0.6, r[1], L.sheets[0], [1.2, 0.8, 1], { ink: true }); });
    return L;
  }
  function caveFront(world, id, x, z) {
    var THREE = root.THREE, L = root.CampaignCaves.LOOK[id], g = new THREE.Group();
    g.position.set(x, 0, z); g.name = 'cave-front'; world.scene.add(g);
    hides(world, root.CampaignCity.put(g, 'cave-' + id, function (P) {
      caveCard(P, id);
      // the cave's own mark beside its mouth, so they can be told apart from the road
      [[-1.35, 0.42, -0.25], [1.4, 0.5, -0.3]].forEach(function (m) { var Q = new root.CampaignCity.Card(); root.CampaignCaves.MARKS[L.mark](Q, L, 0, 0, 0.5); P.join(Q, m[0], 0.3, m[2] + 0.35, 0, 0.72); });
    }), 'cave-' + id, x, z, 3.3, -2.8, 0.7, 2.4); world.lampSpots.push({ x: x, y: 1.0, z: z + 1.6, color: L.glow, i: 0.9, d: 7 });
    world._solidRect(x - 3.4, z - 2.8, x + 3.4, z + 0.7); world.circles.push({ x: x - 3, z: z + 0.8, r: 0.5 }, { x: x + 3, z: z + 0.9, r: 0.5 });
  }

  if (root.CampaignCity) root.CampaignCity.ROOF.plain = function (P, S, w, d, y) { roof(P, { roof: S.roof, dado: S.dado }, w, d, y); };
  root.CampaignWayside = { cottage: cottage, DRAW: DRAW, HAMLETS: HAMLETS, WONDERS: WONDERS, hamletStyle: hamletStyle, wildProps: wildProps, hamletProps: hamletProps, blocks: blocks, flat: flat, build: build, hamlet: hamlet, caravan: caravan, green: green, caveFront: caveFront, roof: roof };
})(window);
