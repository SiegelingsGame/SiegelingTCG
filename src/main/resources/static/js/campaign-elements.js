/**
 * What makes a room belong to its element (used by campaign-rooms-kit.js for every shop, broker, trader and home, and by
 * campaign-temple-hall.js for the temples).
 *
 * Each realm brings the same five things, each in its own shape: a frieze painted on the walls, a pillar, a garland along
 * the wall tops, a channel of the element itself running through the floor, and what drifts in the air. The still pieces go
 * into the room's one merged mesh, so a room pays for its element with one channel mesh and one cloud of points.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;
  var TAU = Math.PI * 2;

  function each(n, f) { for (var i = 0; i < n; i++) f(i); }
  function ring(P, r, t, c, x, y, z, rot, n) { P.add(new THREE.TorusGeometry(r, t, 5, n || 12), c, x, y, z, rot || [Math.PI / 2, 0, 0], true); }
  function gem(P, r, c, x, y, z, tall, rot, noInk) { var g = new THREE.OctahedronGeometry(r); g.scale(1, tall || 1, 1); P.add(g, c, x, y, z, rot, noInk); }
  function cone(P, r, h, c, x, y, z, rot, n, noInk) { P.add(new THREE.ConeGeometry(r, h, n || 6), c, x, y, z, rot, noInk); }
  function lump(P, r, c, x, y, z, noInk) { P.add(new THREE.DodecahedronGeometry(r, 0), c, x, y, z, [x, z, 0], noInk); }
  function flame(G, x, y, z, s, a, b, c) { cone(G, 0.2 * s, 0.62 * s, a, x, y + 0.31 * s, z, null, 6, true); cone(G, 0.13 * s, 0.42 * s, b, x + 0.03 * s, y + 0.2 * s, z + 0.09 * s, null, 5, true); cone(G, 0.07 * s, 0.24 * s, c, x, y + 0.12 * s, z + 0.17 * s, null, 5, true); }
  function gear(P, r, c, x, y, z, side) { var rot = side ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]; P.add(new THREE.CylinderGeometry(r, r, 0.1, 14), c, x, y, z, rot); each(8, function (i) { var a = i * TAU / 8, u = Math.cos(a) * r * 1.12, v = Math.sin(a) * r * 1.12; P.add(new THREE.BoxGeometry(0.1, r * 0.34, r * 0.34), c, side ? x : x + u, y + v, side ? z + u : z, side ? [a, 0, 0] : [0, Math.PI / 2, 0], true); }); }

  // ---- pillars: (P, G, x, z, h). P is card, G glows. All stand inside a radius of about 0.45 tiles. ---------------------
  var PILLAR = {
    fire: function (P, G, x, z, h) {   // basalt, cracked, with a fire on top
      each(4, function (i) { var a = h * 0.8 / 4; P.can(x + (i % 2 ? 0.03 : -0.03), z, 0.42 - i * 0.04, 0.38 - i * 0.04, a, i % 2 ? '#5a4143' : '#463236', i * a, 6); G.can(x, z, 0.4 - i * 0.04, 0.4 - i * 0.04, 0.045, '#ff8a35', (i + 1) * a - 0.03, 6, true); });
      P.can(x, z, 0.2, 0.44, 0.26, '#6d4a42', h * 0.8, 8); flame(G, x, h * 0.8 + 0.2, z, 1.35, '#ff6a26', '#ffa53c', '#ffe79a');
    },
    ice: function (P, G, x, z, h) {   // a stand of ice, snow at its foot
      P.can(x, z, 0.46, 0.36, 0.2, '#f2f8fc', 0, 8); [[0, 0, 0.3, 1, '#cfeaf8', 0], [-0.24, 0.12, 0.19, 0.62, '#a8d4ee', 0.14], [0.25, 0.1, 0.18, 0.5, '#e4f5fd', -0.16], [0.05, 0.26, 0.13, 0.34, '#8fc4e6', 0]].forEach(function (s) { P.add(new THREE.CylinderGeometry(s[2] * 0.55, s[2], h * s[3] * 0.8, 6), s[4], x + s[0], h * s[3] * 0.4, z + s[1], [0, 0, s[5]]); cone(P, s[2] * 0.55, h * s[3] * 0.2, '#ffffff', x + s[0] - s[5] * h * s[3] * 0.5, h * s[3] * 0.9, z + s[1], [0, 0, s[5]]); });
      gem(G, 0.09, '#bff0ff', x, h * 0.5, z + 0.24, 1.6);
    },
    wind: function (P, G, x, z, h) {   // a mast wound with ribbons, chimes hanging from its ring
      P.can(x, z, 0.36, 0.28, 0.18, '#94794d', 0, 8); P.can(x, z, 0.07, 0.05, h, '#b89a63', 0.1, 7);
      each(9, function (i) { var a = i * 0.95, y = 0.4 + i * (h - 0.8) / 9; P.add(new THREE.BoxGeometry(0.46, 0.13, 0.03), ['#4fa08c', '#f7f0d8', '#e4b04f'][i % 3], x + Math.cos(a) * 0.17, y, z + Math.sin(a) * 0.17, [0, -a, 0.38], true); });
      ring(P, 0.36, 0.035, '#caa75e', x, h - 0.1, z); each(5, function (i) { var a = i * TAU / 5; P.can(x + Math.cos(a) * 0.36, z + Math.sin(a) * 0.36, 0.035, 0.035, 0.34 + (i % 3) * 0.1, i % 2 ? '#dfeee4' : '#8fc7b6', h - 0.56 - (i % 3) * 0.1, 5, true); });
    },
    earth: function (P, G, x, z, h) {   // a living trunk, roots gripping the floor, leaves at the top
      P.can(x, z, 0.36, 0.2, h * 0.55, '#6b4c2e', 0, 7); P.add(new THREE.CylinderGeometry(0.16, 0.21, h * 0.5, 7), '#7d5a36', x + 0.05, h * 0.76, z, [0, 0, -0.1]);
      each(5, function (i) { var a = i * TAU / 5 + 0.3; cone(P, 0.13, 0.7, '#6b4c2e', x + Math.cos(a) * 0.36, 0.1, z + Math.sin(a) * 0.36, [Math.sin(a) * 1.35, 0, -Math.cos(a) * 1.35], 5); });
      [[0, 0, 0.42, '#6f9d43'], [-0.3, 0.12, 0.3, '#588637'], [0.3, 0.14, 0.32, '#83b153']].forEach(function (l) { lump(P, l[2], l[3], x + l[0], h - 0.04 + l[1] * 0.4, z + l[1]); });
      [[0.28, 0.75], [0.3, 1.15]].forEach(function (m, i) { P.can(x + (i ? -0.2 : 0.22), z + m[0], 0.15, 0.04, 0.09, i ? '#d9824a' : '#c9553c', m[1], 7); }); G.add(new THREE.IcosahedronGeometry(0.06, 0), '#f7ff9e', x - 0.3, h * 0.62, z + 0.26, null, true);
    },
    water: function (P, G, x, z, h) {   // coral, shells, a bowl of light
      P.can(x, z, 0.44, 0.3, 0.24, '#e8d5a8', 0, 9); each(5, function (i) { P.can(x + Math.sin(i * 1.3) * 0.05, z, 0.24 - i * 0.012, 0.29 - i * 0.012, h * 0.16, i % 2 ? '#f3a793' : '#e58a78', 0.2 + i * h * 0.155, 9, i % 2 === 0); });
      [[-0.3, 0.9, 0.5], [0.32, 1.3, -0.5], [-0.26, 1.75, 0.6]].forEach(function (b) { P.add(new THREE.CylinderGeometry(0.05, 0.09, 0.5, 5), '#f7bfae', x + b[0], b[1] * h / 2.4, z + 0.06, [0, 0, b[2]]); });
      P.can(x, z, 0.16, 0.44, 0.24, '#fff0dc', h - 0.36, 10); G.add(new THREE.SphereGeometry(0.2, 8, 6), '#c9fbff', x, h - 0.02, z, null, true);
    },
    metal: function (P, G, x, z, h) {   // a boiler pipe with collars, a gear and a gauge
      P.can(x, z, 0.44, 0.44, 0.18, '#4c5659', 0, 12); P.can(x, z, 0.25, 0.25, h - 0.2, '#a9713f', 0.16, 12); [0.3, 0.62, 0.96].forEach(function (f) { P.can(x, z, 0.33, 0.33, 0.13, '#5d696c', f * (h - 0.1), 12); });
      gear(P, 0.3, '#c98f55', x, h * 0.5, z + 0.3); P.can(x + 0.34, z, 0.07, 0.07, h * 0.62, '#707c7e', 0.1, 7); P.add(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12), '#f4efdc', x, h * 0.78, z + 0.28, [Math.PI / 2, 0, 0]); G.box(x - 0.012, z + 0.31, x + 0.012, z + 0.33, 0.1, '#ff7a3a', h * 0.78, true);
    },
    electric: function (P, G, x, z, h) {   // a coil with a live ball
      P.can(x, z, 0.44, 0.36, 0.3, '#343f73', 0, 8); P.can(x, z, 0.12, 0.09, h - 0.5, '#7d83ac', 0.3, 8);
      each(6, function (i) { ring(P, 0.33 - i * 0.03, 0.05, i % 2 ? '#d9ad45' : '#c08b36', x, 0.55 + i * (h - 1.1) / 6, z); });
      G.add(new THREE.IcosahedronGeometry(0.25, 0), '#fff0a0', x, h - 0.1, z, null, true); each(3, function (i) { var a = i * 2.1 + 0.6; [0, 1].forEach(function (j) { G.add(new THREE.BoxGeometry(0.3, 0.035, 0.035), '#ffe45a', x + Math.cos(a) * (0.32 + j * 0.2), h - 0.02 + (j ? 0.03 : 0.1), z + Math.sin(a) * (0.32 + j * 0.2), [0, -a, j ? -0.8 : 0.7], true); }); });
    },
    poison: function (P, G, x, z, h) {   // one tall mushroom, weeping
      P.can(x, z, 0.3, 0.17, h * 0.78, '#e6dcc0', 0, 8); each(3, function (i) { ring(P, 0.2 - i * 0.012, 0.045, '#cfc39c', x, h * (0.56 + i * 0.05), z); });
      var g = new THREE.SphereGeometry(0.56, 10, 5, 0, TAU, 0, Math.PI / 2); g.scale(1, 0.82, 1); P.add(g, '#7c4685', x, h * 0.74, z); [[0.1, 0.36], [2, 0.42], [4, 0.38], [5.2, 0.2]].forEach(function (d) { G.add(new THREE.IcosahedronGeometry(0.085, 0), '#c8f26a', x + Math.sin(d[0]) * d[1], h * 0.74 + 0.34 - d[1] * 0.2, z + Math.cos(d[0]) * d[1], null, true); });
      each(5, function (i) { var a = i * TAU / 5; cone(G, 0.05, 0.26, '#a6dd4c', x + Math.cos(a) * 0.48, h * 0.74 - 0.1, z + Math.sin(a) * 0.48, [Math.PI, 0, 0], 5, true); }); P.can(x - 0.34, z + 0.22, 0.07, 0.05, 0.4, '#e6dcc0', 0, 6); cone(P, 0.2, 0.18, '#a4568e', x - 0.34, 0.46, z + 0.22, null, 8);
    },
    light: function (P, G, x, z, h) {   // a fluted column of gold, a prism turning the sun
      P.can(x, z, 0.44, 0.38, 0.22, '#f7ead0', 0, 10); P.can(x, z, 0.24, 0.21, h - 0.75, '#fff6df', 0.2, 10); each(6, function (i) { var a = i * TAU / 6; P.can(x + Math.cos(a) * 0.23, z + Math.sin(a) * 0.23, 0.035, 0.03, h - 0.8, '#e2b350', 0.22, 4, true); });
      P.can(x, z, 0.24, 0.42, 0.18, '#e2b350', h - 0.58, 10); gem(G, 0.24, '#fff4bd', x, h - 0.08, z, 1.35); each(8, function (i) { var a = i * TAU / 8; cone(P, 0.05, 0.22, '#f0c257', x + Math.cos(a) * 0.4, h - 0.08 + Math.sin(a) * 0.4, z - 0.05, [0, 0, a - Math.PI / 2], 4, true); });
    },
    shadow: function (P, G, x, z, h) {   // a dark needle holding a moon, its lantern below
      P.can(x, z, 0.44, 0.36, 0.2, '#3c2f55', 0, 6); P.can(x, z, 0.28, 0.12, h * 0.8, '#55427a', 0.18, 6); G.add(new THREE.TorusGeometry(0.27, 0.06, 5, 14, 4.2), '#ffd989', x, h * 0.8 + 0.42, z, [0, 0, 0.9], true);
      [0.3, 0.5].forEach(function (f, i) { gem(P, 0.06, '#b9a2ea', x + (i ? 0.1 : -0.12), h * f + 0.2, z + 0.23, 1.5, null, true); }); P.box(x + 0.14, z - 0.02, x + 0.42, z + 0.02, 0.05, '#3c2f55', h * 0.62, true); G.can(x + 0.38, z, 0.1, 0.1, 0.17, '#ffbf62', h * 0.62 - 0.24, 6, true); P.can(x + 0.38, z, 0.14, 0.03, 0.1, '#d39b46', h * 0.62 - 0.07, 6, true);
    },
    psychic: function (P, G, x, z, h) {   // blocks that have forgotten to fall
      P.can(x, z, 0.44, 0.34, 0.18, '#8f6bab', 0, 4); var n = 5; each(n, function (i) { var s = 0.46 - i * 0.055; P.add(new THREE.BoxGeometry(s, h / n * 0.62, s), ['#e3a3d8', '#b7b4f2', '#f5d9ee', '#c78fd2', '#a9d3ec'][i], x + (i % 2 ? 0.07 : -0.07), 0.42 + i * (h - 0.6) / n, z, [0.06 * (i % 2 ? 1 : -1), i * 0.45, 0.07 * (i % 2 ? -1 : 1)]); });
      gem(G, 0.17, '#ffd0f2', x, h - 0.02, z, 1.5);
    },
    undead: function (P, G, x, z, h) {   // an old tomb post, half candle wax, burning cold
      P.box(x - 0.42, z - 0.36, x + 0.42, z + 0.36, 0.2, '#6b6673'); P.box(x - 0.27, z - 0.23, x + 0.27, z + 0.23, h * 0.72, '#a9a29a', 0.2); P.box(x - 0.36, z - 0.31, x + 0.36, z + 0.31, 0.12, '#857f84', h * 0.72 + 0.16); P.add(new THREE.TorusGeometry(0.13, 0.035, 4, 10), '#6b6673', x, h * 0.54, z + 0.24, null, true); P.box(x - 0.025, z + 0.22, x + 0.025, z + 0.26, 0.36, '#6b6673', h * 0.54 - 0.48, true);
      [[-0.2, 0.1, 0.24], [0.04, 0, 0.4], [0.22, 0.12, 0.18]].forEach(function (c) { P.can(x + c[0], z + c[1], 0.085, 0.07, c[2], '#f1e6c8', h * 0.72 + 0.28, 7, true); flame(G, x + c[0], h * 0.72 + 0.28 + c[2], z + c[1], 0.42, '#4fc9bd', '#9ff0df', '#ffffff'); });
    }
  };

  // ---- garlands: one piece of what hangs along the top of a wall. `s` faces it into the room when it hangs on a side wall --
  var HANG = {
    fire: function (P, G, x, y, z, i) { P.box(x - 0.02, z - 0.02, x + 0.02, z + 0.02, 0.32, '#3b2a2a', y - 0.32, true); P.can(x, z, 0.08, 0.15, 0.14, '#5a4143', y - 0.46, 7, true); flame(G, x, y - 0.36, z, 0.42 + (i % 2) * 0.1, '#ff7a2c', '#ffb545', '#fff0b0'); },
    ice: function (P, G, x, y, z, i) { [[-0.2, 0.34], [-0.06, 0.6], [0.1, 0.42], [0.23, 0.26]].forEach(function (c, j) { cone(P, 0.075, c[1] * (0.8 + (i * 7 + j * 3) % 5 * 0.12), j % 2 ? '#e8f7ff' : '#b9dff4', x + c[0], y - c[1] / 2 + 0.03, z, [Math.PI, 0, 0], 5, j !== 1); }); P.box(x - 0.34, z - 0.09, x + 0.34, z + 0.1, 0.1, '#ffffff', y - 0.02, true); },
    wind: function (P, G, x, y, z, i) { var c = ['#4fa08c', '#f7f0d8', '#e4b04f', '#d8745a'][i % 4]; P.add(new THREE.BoxGeometry(0.34, 0.34, 0.02), c, x, y - 0.3, z, [0, 0, Math.PI / 4]); P.box(x - 0.012, z, x + 0.012, z + 0.02, 0.34, '#f3e6c8', y - 0.86, true); [0.62, 0.78].forEach(function (d) { P.add(new THREE.BoxGeometry(0.15, 0.06, 0.02), '#f7f0d8', x, y - d, z, [0, 0, 0.4], true); }); },
    earth: function (P, G, x, y, z, i) { var n = 2 + (i * 5) % 3; P.box(x - 0.015, z, x + 0.015, z + 0.03, n * 0.2 + 0.1, '#5d7a35', y - n * 0.2 - 0.1, true); each(n, function (j) { [-1, 1].forEach(function (d) { P.add(new THREE.OctahedronGeometry(0.11), j % 2 ? '#7fb04c' : '#5f8f3a', x + d * 0.1, y - 0.14 - j * 0.2, z + 0.03, [0.5, 0, d * 0.7], true); }); }); lump(P, 0.16, '#6b9a42', x, y, z, true); if (i % 3 === 1) P.add(new THREE.IcosahedronGeometry(0.07, 0), '#f0b94e', x, y - n * 0.2 - 0.14, z + 0.03, null, true); },
    water: function (P, G, x, y, z, i) { P.add(new THREE.BoxGeometry(0.02, 0.52, 0.02), '#c9b078', x - 0.12, y - 0.24, z, [0, 0, 0.5], true); P.add(new THREE.BoxGeometry(0.02, 0.52, 0.02), '#c9b078', x + 0.12, y - 0.24, z, [0, 0, -0.5], true); if (i % 2) P.add(new THREE.SphereGeometry(0.15, 8, 6), i % 4 === 1 ? '#8fd6d0' : '#e58a78', x, y - 0.5, z + 0.03, null, true); else { P.add(new THREE.CylinderGeometry(0.17, 0.03, 0.05, 8, 1, false, -1.4, 2.8), '#ffe3cf', x, y - 0.5, z + 0.03, [Math.PI / 2, 0, 0], true); G.add(new THREE.IcosahedronGeometry(0.055, 0), '#ffffff', x, y - 0.44, z + 0.08, null, true); } },
    metal: function (P, G, x, y, z, i) { P.add(new THREE.CylinderGeometry(0.075, 0.075, 0.92, 7), '#a9713f', x, y - 0.12, z, [0, 0, Math.PI / 2], true); P.add(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 8), '#5d696c', x - 0.4, y - 0.12, z, [0, 0, Math.PI / 2], true); if (i % 2) gear(P, 0.22, i % 4 === 1 ? '#c98f55' : '#7d898b', x, y - 0.42, z); else { P.can(x, z, 0.03, 0.03, 0.2, '#5d696c', y - 0.36, 5, true); G.add(new THREE.IcosahedronGeometry(0.09, 0), '#ffb469', x, y - 0.42, z, null, true); } },
    electric: function (P, G, x, y, z, i) { P.add(new THREE.BoxGeometry(0.5, 0.03, 0.03), '#2f3868', x - 0.23, y - 0.14, z, [0, 0, -0.3], true); P.add(new THREE.BoxGeometry(0.5, 0.03, 0.03), '#2f3868', x + 0.23, y - 0.14, z, [0, 0, 0.3], true); P.can(x, z, 0.06, 0.05, 0.1, '#2f3868', y - 0.32, 6, true); G.add(new THREE.IcosahedronGeometry(0.11, 0), i % 3 ? '#ffe45a' : '#9fd4ff', x, y - 0.4, z, null, true); },
    poison: function (P, G, x, y, z, i) { P.can(x, z, 0.02, 0.03, 0.24, '#6d7d38', y - 0.24, 5, true); cone(P, 0.2, 0.24, i % 2 ? '#7c4685' : '#a4568e', x, y - 0.3, z, null, 8, i % 2 === 0); each(3, function (j) { cone(G, 0.03, 0.12 + j * 0.05, '#b9ea5c', x - 0.12 + j * 0.12, y - 0.5, z + 0.05, [Math.PI, 0, 0], 4, true); }); },
    light: function (P, G, x, y, z, i) { P.box(x - 0.01, z, x + 0.01, z + 0.02, 0.4, '#d9a441', y - 0.4, true); if (i % 2) gem(G, 0.12, ['#ffe9a6', '#ffd2c4', '#cfeaff'][i % 3], x, y - 0.5, z, 1.5, null, true); else { P.add(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), '#f0bd4c', x, y - 0.48, z, [Math.PI / 2, 0, 0]); P.add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), '#fff6da', x, y - 0.48, z + 0.01, [Math.PI / 2, 0, 0], true); } },
    shadow: function (P, G, x, y, z, i) { var d = 0.24 + (i * 5 % 4) * 0.12; P.box(x - 0.01, z, x + 0.01, z + 0.02, d, '#3c2f55', y - d, true); if (i % 3 === 0) G.add(new THREE.TorusGeometry(0.13, 0.035, 5, 12, 4.2), '#ffd989', x, y - d - 0.12, z, [0, 0, 0.9], true); else if (i % 3 === 1) { P.can(x, z, 0.13, 0.03, 0.08, '#d39b46', y - d - 0.04, 6, true); G.can(x, z, 0.09, 0.09, 0.16, '#ffb650', y - d - 0.2, 6, true); } else gem(G, 0.07, '#cbb6ff', x, y - d - 0.06, z, 1.4, null, true); },
    psychic: function (P, G, x, y, z, i) { gem(P, 0.15 + (i % 3) * 0.03, ['#e79ad4', '#a9b0f0', '#f3cf82', '#9fdcd8'][i % 4], x, y - 0.3 - (i * 7 % 5) * 0.07, z + 0.05, 1.5, [0, i, 0.2]); if (i % 2) gem(G, 0.06, '#ffe2f8', x + 0.24, y - 0.2 - (i % 3) * 0.12, z + 0.05, 1.3, null, true); },
    undead: function (P, G, x, y, z, i) { P.add(new THREE.BoxGeometry(0.5, 0.025, 0.025), '#59525c', x - 0.23, y - 0.12, z, [0, 0, -0.25], true); P.add(new THREE.BoxGeometry(0.5, 0.025, 0.025), '#59525c', x + 0.23, y - 0.12, z, [0, 0, 0.25], true); if (i % 2) { cone(P, 0.14, 0.24, '#c9b06a', x, y - 0.38, z, null, 8); P.add(new THREE.IcosahedronGeometry(0.05, 0), '#8b7842', x, y - 0.52, z, null, true); } else { P.box(x - 0.13, z - 0.05, x + 0.13, z + 0.07, 0.05, '#59525c', y - 0.36, true); P.can(x, z, 0.06, 0.05, 0.16, '#f1e6c8', y - 0.31, 6, true); flame(G, x, y - 0.15, z, 0.3, '#4fc9bd', '#9ff0df', '#ffffff'); } }
  };

  // ---- the element itself, as a strip that runs through the floor ------------------------------------------------------
  // [base, darker, lighter, brightest], how it is drawn, whether it shines by itself, how fast it moves (texture lengths a second),
  // and for the two that hardly flow, how deeply they breathe
  var FLOW = {
    fire: { c: ['#ff7a24', '#6b2a22', '#ffb13d', '#ffeb9c'], how: 'crust', lit: 1, v: 0.018 }, ice: { c: ['#a9d8f0', '#7fb6dc', '#d9f1fc', '#ffffff'], how: 'cracks', v: 0.004, pulse: 0.16 },
    wind: { c: ['#bfe5e2', '#97cfc9', '#e6f7f0', '#ffffff'], how: 'swirl', v: 0.09 }, earth: { c: ['#5d8a3b', '#4a3a26', '#83b04f', '#f2d36b'], how: 'moss', v: 0.003, pulse: 0.13 },
    water: { c: ['#3fa3c4', '#2a7ba6', '#7fd0dc', '#eafcff'], how: 'waves', v: 0.05 }, metal: { c: ['#3d474b', '#252d31', '#c17a3c', '#ffb469'], how: 'belt', v: 0.04 },
    electric: { c: ['#2b3570', '#1d2452', '#7f8fe0', '#fff07a'], how: 'bolts', lit: 1, v: 0.12 }, poison: { c: ['#8bbf3a', '#5b7a2c', '#b9e25a', '#eaff9c'], how: 'bubbles', lit: 1, v: 0.014 },
    light: { c: ['#ffd978', '#e8b34a', '#fff0b8', '#ffffff'], how: 'rays', lit: 1, v: 0.03 }, shadow: { c: ['#2d2350', '#1c1638', '#4b3a80', '#d9c8ff'], how: 'stars', lit: 1, v: 0.008 },
    psychic: { c: ['#d79ae0', '#a78ae6', '#f3c3e8', '#fff3fc'], how: 'rings', lit: 1, v: 0.03 }, undead: { c: ['#5fa39c', '#3f6a70', '#9ad6c9', '#e6fff6'], how: 'mist', lit: 1, v: 0.02 }
  };
  function flowTexture(realm, kit, narrow) {
    var F = FLOW[realm], c = F.c, W = 128, H = 256, r = kit.rng(realm.length * 131 + 7);
    var t = kit.canvas(W, H, function (g) {
      g.fillStyle = c[0]; g.fillRect(0, 0, W, H);
      // drawn three times over, one length apart, so the strip can run without a seam
      function wrap(f) { [-H, 0, H].forEach(function (dy) { g.save(); g.translate(0, dy); f(); g.restore(); }); }
      function blob(x, y, a, b, col, n) { var q = []; each(n || 9, function (i) { q.push(0.75 + r() * 0.45); }); wrap(function () { g.fillStyle = col; g.beginPath(); q.forEach(function (d, i) { var w = i / q.length * TAU; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(w) * a * d, y + Math.sin(w) * b * d); }); g.fill(); }); }
      function line(pts, col, w) { wrap(function () { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.stroke(); }); }
      var n = F.how, i, x, y, p;
      if (n === 'crust') { for (i = 0; i < 26; i++) blob(r() * W, r() * H, 14 + r() * 13, 12 + r() * 12, i % 3 ? c[2] : c[3]); for (i = 0; i < 20; i++) if (!narrow || i % 5 === 1) blob((i % 4 + 0.5 + r() * 0.3) * W / 4, Math.floor(i / 4) * H / 5 + r() * 18, narrow ? 9 : 13, narrow ? 24 : 15, c[1], 7); }
      else if (n === 'cracks') { for (i = 0; i < 9; i++) blob(r() * W, r() * H, 28, 24, i % 2 ? c[1] : c[2], 6); for (i = 0; i < 12; i++) { x = r() * W; y = r() * H; p = [[x, y]]; each(4, function () { x += (r() - 0.5) * 56; y += (r() - 0.3) * 42; p.push([x, y]); }); line(p, i % 3 ? c[2] : c[3], i % 3 ? 2 : 3); } }
      else if (n === 'swirl') for (i = 0; i < 18; i++) { x = r() * W; y = r() * H; p = []; each(12, function (j) { p.push([x + Math.sin(j / 3 + i) * 9, y + j * 6]); }); line(p, i % 3 ? c[2] : i % 2 ? c[1] : c[3], 2 + r() * 4); }
      else if (n === 'moss') { g.fillStyle = c[1]; g.fillRect(0, 0, W, H); for (i = 0; i < 60; i++) blob(r() * W, r() * H, 9 + r() * 12, 8 + r() * 10, i % 3 ? c[0] : c[2], 8); for (i = 0; i < 16; i++) blob(r() * W, r() * H, 4, 4, i % 2 ? c[3] : '#fff6e2', 6); }
      else if (n === 'waves') for (i = 0; i < 16; i++) { y = i * H / 16; p = []; each(9, function (j) { p.push([j * W / 8, y + Math.sin(j * 1.5 + i * 2.2) * 5]); }); line(p, i % 4 === 0 ? c[3] : i % 2 ? c[1] : c[2], i % 4 === 0 ? 3 : 5); }
      else if (n === 'belt') for (i = 0; i < 8; i++) { y = i * H / 8; g.fillStyle = i % 2 ? c[1] : c[0]; g.fillRect(0, y, W, H / 8); g.fillStyle = '#6c787b'; g.fillRect(0, y, W, 3); g.fillStyle = c[2]; [18, W - 18].forEach(function (q) { g.beginPath(); g.arc(q, y + 16, 6, 0, 7); g.fill(); }); if (i % 4 === 1) { g.fillStyle = c[3]; g.fillRect(W / 2 - 17, y + 8, 34, 16); } }
      else if (n === 'bolts') { for (i = 0; i < 6; i++) blob(r() * W, r() * H, 30, 26, i % 2 ? c[1] : '#38438a', 6); for (i = 0; i < 5; i++) { x = (i + 0.5) * W / 5; y = r() * H; p = [[x, y]]; each(6, function (j) { p.push([x + (j % 2 ? 11 : -11), y += 16]); }); line(p, c[2], 7); line(p, c[3], 3); } }
      else if (n === 'bubbles') { for (i = 0; i < 16; i++) blob(r() * W, r() * H, 20, 17, i % 2 ? c[1] : c[2]); for (i = 0; i < 26; i++) { x = r() * W; y = r() * H; p = 3 + r() * 8; (function (x, y, p) { wrap(function () { g.fillStyle = c[2]; g.beginPath(); g.arc(x, y, p, 0, 7); g.fill(); g.strokeStyle = c[3]; g.lineWidth = 2; g.stroke(); }); })(x, y, p); } }
      else if (n === 'rays') { for (i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c[2] : c[1]; g.fillRect(i * W / 8 + 3, 0, W / 8 - 7, H); } for (i = 0; i < 16; i++) blob(r() * W, r() * H, 5, 9, c[3], 4); }
      else if (n === 'stars') { for (i = 0; i < 9; i++) blob(r() * W, r() * H, 32, 26, i % 2 ? c[1] : c[2]); for (i = 0; i < 44; i++) blob(r() * W, r() * H, 1.6 + r() * 2.4, 1.6 + r() * 2.4, i % 5 ? c[3] : '#ffd989', 4); }
      else if (n === 'rings') for (i = 0; i < 11; i++) { x = r() * W; y = r() * H; (function (x, y, i) { wrap(function () { for (var q = 4; q > 0; q--) { g.fillStyle = q % 2 ? c[(i + q) % 3] : c[3]; g.beginPath(); g.ellipse(x, y, q * 9, q * 7, i, 0, 7); g.fill(); } }); })(x, y, i); }
      else for (i = 0; i < 26; i++) { x = r() * W; y = r() * H; p = []; each(8, function (j) { p.push([x - 30 + j * 9, y + Math.sin(j + i) * 6]); }); line(p, i % 4 === 0 ? c[3] : i % 2 ? c[1] : c[2], 6 + r() * 8); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  /** One mesh for all of a room's channels: [x0, z0, x1, z1] in tiles, lying at height y. */
  function flow(world, realm, kit, rects, y) {
    var pos = [], uv = [], F = FLOW[realm], t = flowTexture(realm, kit), g = new THREE.BufferGeometry();
    rects.forEach(function (q) { [[0, 1], [2, 1], [2, 3], [0, 1], [2, 3], [0, 3]].forEach(function (c, i) { pos.push(q[c[0]], y, q[c[1]]); uv.push(q[c[0]] / 1.6, -q[c[1]] / 3.2); }); });
    for (var i = 0; i < pos.length; i += 9) for (var k = 0; k < 3; k++) { var s = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = s; }   // face up
    for (i = 0; i < uv.length; i += 6) for (k = 0; k < 2; k++) { s = uv[i + 2 + k]; uv[i + 2 + k] = uv[i + 4 + k]; uv[i + 4 + k] = s; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    var m = new THREE.Mesh(g, F.lit ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshLambertMaterial({ map: t }));
    m.name = 'element-channel'; m.userData.noInk = true; m.receiveShadow = !F.lit; world.scene.add(m);
    return drift(m, F, 1);
  }
  function drift(m, F, speed) {
    return function (now) {
      m.material.map.offset.y = now / 1000 * F.v * speed % 1;
      if (F.pulse) m.material.color.setScalar(1 + F.pulse * Math.sin(now / 1100));
    };
  }

  /**
   * A town's gutters: the element runs down both sides of the high street and once round the seal. One mesh, laid flush, so
   * nothing trips over it. `way` is the street in tiles, `half` how far out the gutters lie, `ring` [x, z, r].
   */
  function gutters(world, realm, kit, way, half, ring) {
    var F = FLOW[realm], pos = [], uv = [], tint = [], WIDE = 0.38, RIM = 0.09, y = 0.03;
    function quad(a, b, c, d, w, len0, len1, dark) {   // a,b at the start and c,d at the end; a and c on the left
      // always wound to face up: the two gutters and the ring run opposite ways, and a face lit from below is black
      var up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0, A = [a, 0, len0], B = [b, w, len0], C = [c, 0, len1], D = [d, w, len1];
      (up ? [A, B, D, A, D, C] : [A, D, B, A, C, D]).forEach(function (q) {
        pos.push(q[0][0], dark ? y - 0.006 : y, q[0][1]); uv.push(q[1], -q[2] / 1.9); tint.push(dark ? 0.3 : 1, dark ? 0.26 : 1, dark ? 0.3 : 1);
      });
    }
    function strip(line) {   // line: [x, z, nx, nz] with the normal already mitred at the corners
      [[WIDE + RIM * 2, true], [WIDE, false]].forEach(function (s) {
        for (var i = 1, len = 0; i < line.length; i++) {
          var p = line[i - 1], q = line[i], h = s[0] / 2, run = Math.hypot(q[0] - p[0], q[1] - p[1]);
          quad([p[0] - p[2] * h, p[1] - p[3] * h], [p[0] + p[2] * h, p[1] + p[3] * h], [q[0] - q[2] * h, q[1] - q[3] * h], [q[0] + q[2] * h, q[1] + q[3] * h], 0.5, len, len + run, s[1]);
          len += run;
        }
      });
    }
    [-1, 1].forEach(function (side) {
      var line = [];
      way.forEach(function (p, i) {
        var a = way[i - 1] || p, b = way[i + 1] || p, d1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, d2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
        var n1 = [-(p[1] - a[1]) / d1, (p[0] - a[0]) / d1], n2 = [-(b[1] - p[1]) / d2, (b[0] - p[0]) / d2];
        if (i === 0) n1 = n2; if (i === way.length - 1) n2 = n1;
        var m = n1[0] === n2[0] && n1[1] === n2[1] ? n1 : [n1[0] + n2[0], n1[1] + n2[1]];   // square corners only
        line.push([p[0] + m[0] * half * side, p[1] + m[1] * half * side, m[0], m[1]]);
      });
      // both stop where the ring takes over
      var e = line[line.length - 1], w = line[line.length - 2], dx = e[0] - w[0], dz = e[1] - w[1], full = Math.hypot(dx, dz), cut = Math.max(0.05, full - Math.sqrt(Math.max(0, ring[2] * ring[2] - half * half)));
      line[line.length - 1] = [w[0] + dx / full * cut, w[1] + dz / full * cut, e[2], e[3]];
      strip(line);
    });
    var circle = [];
    for (var i = 0; i <= 48; i++) { var t = i / 48 * TAU, c = Math.cos(t), s = Math.sin(t); circle.push([ring[0] + c * ring[2], ring[1] + s * ring[2], c, s]); }
    strip(circle);
    var g = new THREE.BufferGeometry(), map = flowTexture(realm, kit, true), o = { map: map, vertexColors: true };
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map(function (v, i) { return i % 3 === 1 ? 1 : 0; }), 3));
    var m = new THREE.Mesh(g, F.lit ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o));
    m.name = 'element-channel'; m.userData.noInk = true; m.receiveShadow = !F.lit; world.scene.add(m);
    return drift(m, F, 5);   // open ground: a current that can be seen from across the street
  }

  // ---- what drifts in the air: colour, size, how fast it climbs (below 0 it falls), sway ---------------------------------
  var AIR = {
    fire: ['#ffb050', 0.085, 0.55, 0.25], ice: ['#ffffff', 0.1, -0.32, 0.35], wind: ['#f4ffe2', 0.09, 0.05, 1.5], earth: ['#d8ef7a', 0.08, 0.1, 0.4], water: ['#e0fbff', 0.09, 0.4, 0.2], metal: ['#ffbd70', 0.065, -0.5, 0.15],
    electric: ['#fff27a', 0.08, 0.2, 0.9], poison: ['#c9f266', 0.095, 0.22, 0.4], light: ['#fff2b8', 0.09, 0.12, 0.3], shadow: ['#d8c2ff', 0.085, 0.07, 0.5], psychic: ['#ffd3f4', 0.1, 0.16, 0.8], undead: ['#a6f2e2', 0.095, 0.18, 0.5]
  };
  function air(world, realm, box, count, top) {
    var A = AIR[realm], g = new THREE.BufferGeometry(), seed = [], p = [], i;
    for (i = 0; i < count; i++) { seed.push([box[0] + (i * 0.618 % 1) * (box[2] - box[0]), (i * 0.377 % 1) * top, box[1] + (i * 0.729 % 1) * (box[3] - box[1]), i * 1.7]); p.push(0, 0, 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    var m = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(A[0]), size: A[1], transparent: true, opacity: 0.85, depthWrite: false })), at = g.attributes.position; m.name = 'element-air'; m.frustumCulled = false; world.scene.add(m);
    function step(now) {
      var t = now / 1000;
      for (var j = 0; j < count; j++) { var s = seed[j], y = ((s[1] + t * A[2] * (0.7 + (j % 5) * 0.14)) % top + top) % top; at.setXYZ(j, s[0] + Math.sin(t * 0.7 + s[3]) * A[3], y + 0.15, s[2] + Math.cos(t * 0.5 + s[3]) * A[3] * 0.6); }
      at.needsUpdate = true;
    }
    step(0); return step;
  }

  // ---- the frieze: a band painted on the wall over its dado. (g, w, y, h, ink, bright) with y the foot of the band --------
  var FRIEZE = {
    fire: function (g, w, y, h, a, b) { for (var x = -10, i = 0; x < w; x += 34, i++) [[a, 1], [b, 0.62]].forEach(function (c) { var t = h * (0.55 + (i * 7 % 5) * 0.11) * c[1], s = 24 * c[1]; g.fillStyle = c[0]; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.7, y - t * 0.6, x + 4, y - t); g.quadraticCurveTo(x + 2, y - t * 0.55, x + s * 0.9, y - t * 0.4); g.quadraticCurveTo(x + s, y - t * 0.15, x + s, y); g.fill(); }); },
    ice: function (g, w, y, h, a, b) { for (var x = 0, i = 0; x < w + 60; x += 46, i++) { var t = h * (0.55 + (i * 3 % 4) * 0.15); g.fillStyle = a; g.beginPath(); g.moveTo(x - 46, y); g.lineTo(x, y - t); g.lineTo(x + 46, y); g.fill(); g.fillStyle = b; g.beginPath(); g.moveTo(x - 17, y - t * 0.62); g.lineTo(x, y - t); g.lineTo(x + 17, y - t * 0.62); g.lineTo(x + 6, y - t * 0.7); g.lineTo(x - 5, y - t * 0.56); g.fill(); } },
    wind: function (g, w, y, h, a, b) { g.lineCap = 'round'; for (var x = 20, i = 0; x < w; x += 78, i++) [[a, 6, 0], [b, 3, 9]].forEach(function (c) { var q = y - h * 0.45 - (i % 2) * 12 + c[2]; g.strokeStyle = c[0]; g.lineWidth = c[1]; g.beginPath(); g.moveTo(x - 44, q + 10); g.quadraticCurveTo(x, q + 14, x + 16, q); g.arc(x + 8, q - 4, 9, 0.4, 4.8, true); g.stroke(); }); },
    earth: function (g, w, y, h, a, b) { for (var x = 6, i = 0; x < w; x += 21, i++) { var t = h * (0.35 + (i * 5 % 7) * 0.09); g.strokeStyle = a; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y - t * 0.5, x, y - t); g.stroke(); [0.35, 0.65, 0.95].forEach(function (f, j) { g.fillStyle = (i + j) % 3 ? a : b; g.beginPath(); g.ellipse(x + (j % 2 ? 8 : -6), y - t * f, 8, 4, j % 2 ? -0.6 : 0.6, 0, 7); g.fill(); }); } },
    water: function (g, w, y, h, a, b) { [[a, 0.62, 0], [b, 0.34, 26]].forEach(function (c) { g.fillStyle = c[0]; for (var x = c[2] - 60; x < w + 40; x += 56) { g.beginPath(); g.moveTo(x - 30, y); g.quadraticCurveTo(x - 14, y - h * c[1] * 1.35, x + 16, y - h * c[1]); g.quadraticCurveTo(x + 2, y - h * c[1] * 0.75, x + 12, y - h * c[1] * 0.45); g.quadraticCurveTo(x + 24, y - 8, x + 34, y); g.fill(); } }); },
    metal: function (g, w, y, h, a, b) { for (var x = 28, i = 0; x < w + 20; x += 58, i++) { var r = i % 2 ? 17 : 24, cy = y - h * 0.4; g.fillStyle = i % 2 ? b : a; g.beginPath(); for (var k = 0; k < 32; k++) { var d = Math.floor(k / 2) % 2 ? r : r * 1.24, t = k * TAU / 32; g.lineTo(x + Math.cos(t) * d, cy + Math.sin(t) * d); } g.arc(x, cy, r * 0.4, 0, 7, true); g.fill('evenodd'); } },
    electric: function (g, w, y, h, a, b) { [[a, 8, 0], [b, 3.5, 0]].forEach(function (c) { g.strokeStyle = c[0]; g.lineWidth = c[1]; g.lineJoin = 'miter'; g.beginPath(); for (var x = -20, i = 0; x < w + 40; x += i % 2 ? 14 : 32, i++) g[i ? 'lineTo' : 'moveTo'](x, y - h * (i % 2 ? 0.8 : 0.18)); g.stroke(); }); },
    poison: function (g, w, y, h, a, b) { g.fillStyle = a; g.fillRect(0, y - h, w, 9); for (var x = 8, i = 0; x < w; x += 22, i++) { var t = h * (0.25 + (i * 7 % 6) * 0.11); g.fillStyle = i % 4 === 1 ? b : a; g.fillRect(x - 5, y - h, 10, t); g.beginPath(); g.arc(x, y - h + t, 6.5, 0, 7); g.fill(); } },
    light: function (g, w, y, h, a, b) { for (var x = 40; x < w + 40; x += 92) { g.fillStyle = a; for (var k = 0; k < 9; k++) { var t = Math.PI + (k + 0.5) * Math.PI / 9; g.beginPath(); g.moveTo(x + Math.cos(t - 0.1) * 22, y + Math.sin(t - 0.1) * 22); g.lineTo(x + Math.cos(t) * h * 0.95, y + Math.sin(t) * h * 0.95); g.lineTo(x + Math.cos(t + 0.1) * 22, y + Math.sin(t + 0.1) * 22); g.fill(); } g.fillStyle = b; g.beginPath(); g.arc(x, y, 18, Math.PI, 0); g.fill(); } },
    shadow: function (g, w, y, h, a, b) { for (var x = 14, i = 0; x < w; x += 27, i++) { var q = y - h * (0.2 + (i * 5 % 6) * 0.14); g.fillStyle = b; if (i % 5 === 2) { g.beginPath(); g.arc(x, q, 11, 0.6, 5.6); g.arc(x + 5, q, 8.5, 5.3, 0.9, true); g.fill(); } else { g.beginPath(); [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (k) { var d = k % 2 ? 1.8 : 5.5, t = k * TAU / 8; g.lineTo(x + Math.cos(t) * d, q + Math.sin(t) * d); }); g.fill(); } } g.fillStyle = a; for (x = 0; x < w + 60; x += 70) { g.beginPath(); g.ellipse(x, y + 4, 48, h * 0.3, 0, Math.PI, 0); g.fill(); } },
    psychic: function (g, w, y, h, a, b) { for (var x = 34, i = 0; x < w + 30; x += 68, i++) { var q = y - h * 0.45; g.strokeStyle = a; g.lineWidth = 4; g.beginPath(); g.ellipse(x, q, 29, 15, 0, 0, 7); g.stroke(); g.fillStyle = b; g.beginPath(); g.arc(x, q, 10, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(x, q, 4.5, 0, 7); g.fill(); } },
    undead: function (g, w, y, h, a, b) { for (var x = 26, i = 0; x < w + 20; x += 50, i++) { var t = h * (i % 2 ? 0.62 : 0.85); g.fillStyle = a; g.beginPath(); g.moveTo(x - 17, y); g.lineTo(x - 17, y - t + 17); g.arc(x, y - t + 17, 17, Math.PI, 0); g.lineTo(x + 17, y); g.fill(); g.fillStyle = b; g.fillRect(x - 2.5, y - t + 10, 5, 24); g.fillRect(x - 8, y - t + 16, 16, 5); } }
  };

  /** Hang a realm's garland along a wall: from a to b along x (or z, for a side wall at x = at). */
  function garland(P, G, realm, a, b, y, at, side) {
    var f = HANG[realm], step = realm === 'metal' ? 0.92 : realm === 'ice' ? 0.62 : 0.92, n = Math.max(1, Math.round((b - a) / step));
    each(n, function (i) { var u = a + (i + 0.5) * (b - a) / n; if (!side) return f(P, G, u, y, at, i); turned(P, G, function (A, B) { f(A, B, 0, y, 0, i); }, at, u, side); });
  }
  /** The same piece facing in from a side wall: cut flat into sheets of its own, then swung round. */
  function turned(P, G, make, x, z, side) {
    [P, G].forEach(function (S) { S.mark = [S.pos.length, S.nor.length, S.ink.length]; }); make(P, G);
    [P, G].forEach(function (S) {
      function swing(list, from, move) { for (var i = from; i < list.length; i += 3) { var u = list[i], w = list[i + 2]; list[i] = side * w + (move ? x : 0); list[i + 2] = -side * u + (move ? z : 0); } }
      swing(S.pos, S.mark[0], true); swing(S.nor, S.mark[1], false); swing(S.ink, S.mark[2], true);
    });
  }

  root.CampaignElements = { PILLAR: PILLAR, HANG: HANG, FLOW: FLOW, FRIEZE: FRIEZE, AIR: AIR, garland: garland, flow: flow, gutters: gutters, air: air, flame: flame,
    /** Run a room's moving parts from the frame loop; with reduced motion they are set once and left. */
    run: function (world, steps) { world._roomStep = function (now) { steps.forEach(function (f) { f(now); }); }; world._roomStep(0); } };
})(window);
