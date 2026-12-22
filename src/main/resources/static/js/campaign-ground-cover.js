/**
 * What lies on open ground: flowers in drifts, clover, tall grass, and a stump or a few stones with green round them.
 * Things stand in groups with bare ground between, never one at a time. Three places use them: the open Wildlands
 * (each region has its own set), the lawns of a realm city, and the strip of land outside every city and hamlet gate.
 *
 * Nothing here can be bumped into: it never touches the world's `kinds`, `solid` or `circles`, and stays under Bob's waist.
 * Each group shape is built once per page and copied, turned and tinted, into one mesh per 16x16 tiles.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;
  var CELL = 16, PX = 40, EYE = [0, 0.76, 0.65];   // EYE: toward the camera, which never turns
  var CREAM = '#f6ead0';

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash(str) { var h = 7, i; for (i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h; }
  var seenCol = {};
  function col(hex) { return seenCol[hex] || (seenCol[hex] = new THREE.Color(hex)); }
  function mix(a, b, t) { return new THREE.Color().copy(a).lerp(b, t); }

  // ------------------------------------------------------------------ shapes
  /* A shape is a flat list of triangles. Every corner has a place, a normal, a role (which colour of the set) and a shade.
     Paper on the ground is lit like the ground (normal straight up); solid things keep their own faces. */
  var PATCH = 0, GRASS = 1, BLOOM = 2, DOT = 3, MAIN = 4, TOP = 5, DARK = 6;
  function Shape(seed) { this.p = []; this.n = []; this.r = []; this.s = []; this.rnd = rng(seed); }
  Shape.prototype.tri = function (a, b, c, role, shade, shadeTop) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    this.r.push(role, role, role); this.s.push(shade, shade, shadeTop || shade); return this;
  };
  Shape.prototype.solid = function (geo, x, y, z, role, turn, scale) {
    var g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4(), i;
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(turn ? turn[0] : 0, turn ? turn[1] : 0, turn ? turn[2] : 0)), new THREE.Vector3().fromArray(scale || [1, 1, 1]));
    g.applyMatrix4(m); g.computeVertexNormals();
    for (i = 0; i < g.attributes.position.count; i++) {
      var nz = g.attributes.normal.getZ(i);
      this.p.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
      this.n.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), nz);
      this.r.push(role); this.s.push(1 + Math.max(0, nz) * 0.5);   // the sun stands behind the land: fronts would go dull
    }
    g.dispose(); if (g !== geo) geo.dispose(); return this;
  };
  /** An uneven disc of card on the ground. */
  Shape.prototype.disc = function (x, z, rx, rz, y, role, shade, sides) {
    var pts = [], i; sides = sides || 9;
    for (i = 0; i < sides; i++) { var a = i / sides * 6.2832, k = 0.82 + this.rnd() * 0.3; pts.push([x + Math.cos(a) * rx * k, y, z + Math.sin(a) * rz * k]); }
    for (i = 1; i < sides - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], role, shade);
    return this;
  };
  /** Blades fanning from one foot. */
  Shape.prototype.tuft = function (x, z, n, h, spread) {
    for (var i = 0; i < n; i++) {
      var u = n > 1 ? i / (n - 1) - 0.5 : 0, hh = h * (1 - Math.abs(u) * 0.7) * (0.85 + this.rnd() * 0.3), w = 0.035 + h * 0.035, bx = x + u * spread * 0.4;
      this.tri([bx - w, 0.01, z], [bx + w, 0.01, z], [bx + u * spread, hh, z + (this.rnd() - 0.5) * 0.12], GRASS, 0.78 + (i % 2) * 0.14, 1.12);
    }
    return this;
  };
  /** A flower: thin stem, five flat petals round a dot, tilted toward the camera. */
  Shape.prototype.bloom = function (x, z, h, r) {
    var i, ty = 0.55, cx = x, cy = h, cz = z, spin = this.rnd() * 6;
    function at(a, d) { var u = Math.cos(a) * d, v = Math.sin(a) * d; return [cx + u, cy + v * ty, cz - v * 0.83]; }
    this.tri([x - 0.016, 0.01, z], [x + 0.016, 0.01, z], [x, h, z - 0.01], GRASS, 0.8);
    for (i = 0; i < 5; i++) { var a = spin + i * 1.2566; this.tri([cx, cy, cz], at(a - 0.42, r * 0.66), at(a, r), BLOOM, 0.94); this.tri([cx, cy, cz], at(a, r), at(a + 0.42, r * 0.66), BLOOM, 1.04); }
    var d = r * 0.3; cy += 0.012; cz += 0.012;
    this.tri(at(0, d), at(2.09, d), at(4.19, d), DOT, 1);
    return this;
  };
  Shape.prototype.scatter = function (n, rx, rz, fn) {
    for (var i = 0; i < n; i++) { var a = i * 2.39996 + this.rnd() * 0.5, d = Math.sqrt((i + 0.5) / n); fn.call(this, Math.cos(a) * d * rx, Math.sin(a) * d * rz, i); }
    return this;
  };
  function skirt(s, blooms) {   // the green at an anchor's foot
    s.tuft(-0.62, 0.3, 5, 0.34, 0.5).tuft(0.66, 0.16, 5, 0.3, 0.45).tuft(0.1, 0.56, 4, 0.24, 0.4);
    if (blooms !== 0) s.bloom(-0.32, 0.62, 0.2, 0.12).bloom(0.5, 0.56, 0.24, 0.13).bloom(-0.9, 0.05, 0.22, 0.11);
    return s;
  }
  function can(r0, r1, h, sides) { return new THREE.CylinderGeometry(r1, r0, h, sides); }
  var MAKE = {
    drift: function (s) { s.disc(0, 0, 1.35, 0.95, 0.012, PATCH, 1).scatter(11, 1.15, 0.8, function (x, z) { this.bloom(x, z, 0.16 + this.rnd() * 0.16, 0.13 + this.rnd() * 0.04); }); s.tuft(-1.05, 0.1, 5, 0.3, 0.42).tuft(0.95, -0.25, 5, 0.32, 0.42).tuft(0.2, -0.7, 4, 0.26, 0.4); },
    ribbon: function (s) { s.disc(0, 0, 1.75, 0.62, 0.012, PATCH, 1); for (var i = 0; i < 11; i++) { var u = i / 10 - 0.5; s.bloom(u * 3 + (s.rnd() - 0.5) * 0.2, Math.sin(u * 5) * 0.3 + (s.rnd() - 0.5) * 0.4, 0.16 + s.rnd() * 0.14, 0.13 + s.rnd() * 0.035); } s.tuft(-1.45, 0.25, 5, 0.28, 0.4).tuft(1.4, -0.15, 5, 0.3, 0.4); },
    clover: function (s) {
      s.disc(0, 0, 1.3, 0.95, 0.012, PATCH, 1).disc(0.25, 0.1, 0.7, 0.5, 0.02, PATCH, 1.1, 7);
      s.scatter(13, 1.05, 0.75, function (x, z, i) { for (var k = 0; k < 3; k++) { var a = i + k * 2.094, r = 0.13; this.tri([x, 0.05, z], [x + Math.cos(a - 0.6) * r, 0.07, z - Math.sin(a - 0.6) * r], [x + Math.cos(a + 0.6) * r, 0.07, z - Math.sin(a + 0.6) * r], GRASS, 0.9 + (i % 3) * 0.1); } });
      s.bloom(-0.4, 0.3, 0.17, 0.11).bloom(0.55, -0.2, 0.19, 0.11).bloom(0.1, 0.55, 0.16, 0.1);
    },
    tall: function (s) { s.disc(0, 0, 1.15, 0.8, 0.012, PATCH, 0.95).scatter(9, 0.95, 0.6, function (x, z, i) { var h = 0.5 + this.rnd() * 0.22; this.tuft(x, z, 7, h, 0.5); this.tri([x - 0.05, h * 0.8, z + 0.03], [x + 0.05, h * 0.8, z + 0.03], [x + (i % 2 ? 0.07 : -0.05), h * 1.1, z + 0.02], DOT, 1); }); },
    stump: function (s) { s.disc(0, 0.05, 1.05, 0.8, 0.012, PATCH, 0.96).solid(can(0.4, 0.32, 0.38, 8), 0, 0.19, 0, MAIN).solid(can(0.29, 0.29, 0.03, 8), 0, 0.39, 0, TOP).solid(can(0.13, 0.13, 0.02, 7), 0, 0.41, 0, MAIN); skirt(s); },
    rocks: function (s) { s.disc(0, 0.06, 1.05, 0.8, 0.012, PATCH, 0.96).disc(0, 0.05, 0.75, 0.48, 0.02, DARK, 1).solid(new THREE.DodecahedronGeometry(0.4, 0), -0.12, 0.2, 0, MAIN, [0.4, 0.7, 0], [1.1, 0.85, 0.9]).solid(new THREE.DodecahedronGeometry(0.22, 0), 0.42, 0.11, 0.2, TOP, [0.2, 0.1, 0.5]); skirt(s); },
    mushrooms: function (s) { s.disc(0, 0.06, 1.05, 0.8, 0.012, PATCH, 0.96); [[-0.16, 0, 0.42, 0.34], [0.3, 0.2, 0.26, 0.22], [-0.5, 0.28, 0.17, 0.16]].forEach(function (m) { s.solid(can(m[3] * 0.34, m[3] * 0.26, m[2], 5), m[0], m[2] / 2, m[1], TOP).solid(new THREE.ConeGeometry(m[3], m[3] * 0.72, 8), m[0], m[2] + m[3] * 0.25, m[1], MAIN); }); s.tuft(-0.75, 0.2, 5, 0.34, 0.5).tuft(0.7, 0.05, 5, 0.32, 0.45).bloom(0.05, 0.62, 0.2, 0.12).bloom(0.75, 0.45, 0.22, 0.12); },
    shards: function (s) { s.disc(0, 0.05, 1.05, 0.8, 0.012, PATCH, 1); [[0, 0, 0.72, 0.2, 0.05], [-0.28, 0.08, 0.48, 0.16, 0.35], [0.3, 0.06, 0.54, 0.17, -0.3], [0.08, 0.3, 0.3, 0.13, -0.1]].forEach(function (q, i) { s.solid(new THREE.ConeGeometry(q[3], q[2], 5), q[0], q[2] / 2 - 0.03, q[1], i % 2 ? TOP : MAIN, [0, i, q[4]]); }); skirt(s); },
    hay: function (s) { s.disc(0, 0.06, 1.1, 0.8, 0.012, PATCH, 1).disc(0, 0.12, 0.7, 0.4, 0.02, DARK, 1).solid(can(0.36, 0.36, 0.72, 10), 0, 0.35, 0, MAIN, [0, 0.25, 1.5708]).solid(can(0.27, 0.27, 0.74, 8), 0, 0.35, 0, TOP, [0, 0.25, 1.5708]); skirt(s); },
    crate: function (s) { s.disc(0, 0.06, 1.05, 0.8, 0.012, PATCH, 1).disc(0, 0.12, 0.62, 0.42, 0.02, DARK, 1).solid(new THREE.BoxGeometry(0.62, 0.44, 0.5), 0, 0.22, 0, MAIN, [0, 0.35, 0]).solid(new THREE.BoxGeometry(0.68, 0.07, 0.56), 0, 0.46, 0, TOP, [0, 0.35, 0]).solid(new THREE.BoxGeometry(0.3, 0.26, 0.28), 0.55, 0.13, 0.28, TOP, [0, -0.4, 0]); skirt(s); },
    ribbons: function (s) { s.disc(0, 0.05, 1.05, 0.75, 0.012, PATCH, 1); [[-0.3, 0.72, 0], [0.22, 0.6, 0.12]].forEach(function (q, i) { s.solid(new THREE.BoxGeometry(0.05, q[1], 0.05), q[0], q[1] / 2, q[2], MAIN); for (var k = 0; k < 3; k++) { var y = q[1] - 0.06 - k * 0.14; s.tri([q[0], y, q[2] + 0.03], [q[0], y - 0.1, q[2] + 0.03], [q[0] + 0.42 - k * 0.06, y - 0.02 + i * 0.05, q[2] + 0.05], k % 2 ? DOT : BLOOM, 1.05); } }); skirt(s); }
  };
  var ANCHOR = { stump: 1, rocks: 1, mushrooms: 1, shards: 1, hay: 1, crate: 1, ribbons: 1 };
  var made = null;
  function shapes() {   // two cuts of each, so neighbours are not twins
    if (!made) { made = {}; Object.keys(MAKE).forEach(function (k) { made[k] = [0, 1].map(function (v) { var s = new Shape(hash(k) + v * 97); MAKE[k](s); return { p: new Float32Array(s.p), n: new Float32Array(s.n), r: s.r, s: s.s }; }); }); }
    return made;
  }

  // ------------------------------------------------------------------ sets
  /* blooms: one drift uses one of these. grass: two greens, picked per group. patch is mixed into the ground it lies on.
     kinds: how the ground groups share out; anchors: what stands in a third of them. main/top colour an anchor. */
  var SETS = {
    home: { blooms: ['#fdf4e2', '#f4cd52', '#ef93ac'], dot: '#e8a838', grass: ['#6c9c42', '#8db653'], patch: '#6f9f44', kinds: ['drift', 'clover', 'ribbon', 'clover', 'tall'], anchors: ['stump', 'rocks'] },
    sanctuary: { blooms: ['#f2ae2e', '#fff1d4', '#e4654a'], dot: '#8a5a2c', grass: ['#86a540', '#a9bd52'], patch: '#d6d06c', kinds: ['ribbon', 'clover', 'drift', 'ribbon'], anchors: ['hay', 'stump'] },
    ice: { blooms: ['#8fb4ea', '#ffffff', '#b99fe0'], dot: '#f0cf72', grass: ['#6f9fb8', '#8fb9cc'], patch: '#b4cfe6', kinds: ['drift', 'tall', 'clover', 'drift'], anchors: ['shards', 'rocks'], main: { shards: ['#bfe0f4', '#90c0e4'], rocks: ['#8a98ae', '#f4f9ff'] } },
    wind: { blooms: ['#ee7a62', '#fffaf0', '#f3a9b6'], dot: '#f0b84a', grass: ['#e6dba0', '#c9cf85'], patch: '#e3e2a2', kinds: ['tall', 'ribbon', 'drift', 'ribbon', 'clover'], anchors: ['ribbons', 'rocks'] },
    fire: { blooms: ['#f8c63e', '#a53238', '#ffe2ae'], dot: '#5a2a28', grass: ['#a5502a', '#c6763a'], patch: '#a4553a', kinds: ['tall', 'drift', 'ribbon', 'drift', 'clover'], anchors: ['stump', 'rocks'], main: { stump: ['#4c3230', '#e07a34'], rocks: ['#5c4448', '#8a5a4e'] } },
    earth: { blooms: ['#fbeac2', '#f0893a', '#d8628a'], dot: '#c9862e', grass: ['#3f7a34', '#62973e'], patch: '#4f7d38', kinds: ['clover', 'tall', 'clover', 'drift', 'ribbon'], anchors: ['mushrooms', 'stump'] },
    caravan: { blooms: ['#c4508f', '#3f98a4', '#f2ab34'], dot: '#fbe6b0', grass: ['#8b9a48', '#a8a850'], patch: '#c9a468', kinds: ['ribbon', 'clover', 'drift'], anchors: ['crate', 'rocks'] }
  };
  var MAINS = { stump: ['#8f6540', '#e6c48e'], rocks: ['#9d978c', '#b9b3a6'], mushrooms: ['#d2553a', '#f6e8cc'], shards: ['#bfe0f4', '#90c0e4'], hay: ['#dcb04a', '#f0d078'], crate: ['#a9774a', '#cf9d64'], ribbons: ['#94683e', '#94683e'] };
  var TOWN_ANCHORS = { fire: ['rocks', 'stump'], earth: ['mushrooms', 'stump'], ice: ['shards', 'rocks'], wind: ['ribbons', 'rocks'], water: ['rocks', 'ribbons'], metal: ['crate', 'rocks'], electric: ['shards', 'crate'], poison: ['mushrooms', 'stump'],
    light: ['hay', 'ribbons'], shadow: ['mushrooms', 'rocks'], psychic: ['shards', 'rocks'], undead: ['stump', 'rocks'] };
  var TOWN_MAIN = { fire: ['#6a4440', '#c06a3a'], ice: ['#b4d6ee', '#eef7ff'], electric: ['#6d7ac4', '#e8c84a'], poison: ['#8d3f8a', '#f0e6c4'], shadow: ['#7d5fc0', '#e9ddf6'], psychic: ['#e58fc8', '#8fa8ee'], undead: ['#7a6c80', '#d6cddc'], metal: ['#7a6450', '#d8803c'] };
  /** The plants of a realm city or hamlet: its own cloth and goods as flowers, its own lawn as grass. */
  function townSet(id, style, look) {
    var g = look.grass, s = { blooms: [style.cloth, style.goods[1], style.goods[0]], dot: style.glow, grass: [g[1], g[3]], patch: g[1], kinds: ['drift', 'clover', 'ribbon', 'tall', 'drift'], anchors: TOWN_ANCHORS[id] || ['stump', 'rocks'], main: {} };
    if (TOWN_MAIN[id]) s.anchors.forEach(function (a) { s.main[a] = TOWN_MAIN[id]; });
    return s;
  }

  // ------------------------------------------------------------------ copying
  function Bag() { this.cells = {}; this.groups = []; }
  /** Copy one group in. g: { kind, x, z, set, name, bloom (index), ground (THREE.Color), r (rng) } */
  Bag.prototype.add = function (g) {
    var sh = shapes()[g.kind][g.r() < 0.5 ? 0 : 1], yaw = ANCHOR[g.kind] ? (g.r() - 0.5) * 0.6 : g.r() * 6.2832, k = (ANCHOR[g.kind] ? 0.95 : 1.05) + g.r() * 0.3, c = Math.cos(yaw), s = Math.sin(yaw), set = g.set;
    var key = Math.floor(g.x / CELL) + ',' + Math.floor(g.z / CELL), out = this.cells[key] || (this.cells[key] = { p: [], n: [], c: [] }), main = (set.main && set.main[g.kind]) || MAINS[g.kind] || MAINS.rocks;
    var paint = [mix(g.ground, col(set.patch), 0.36), mix(col(set.grass[g.r() < 0.5 ? 0 : 1]), g.ground, 0.12), col(set.blooms[g.bloom]), col(set.dot), col(main[0]), col(main[1]), mix(g.ground, col('#2a2430'), 0.32)];
    for (var i = 0; i < sh.r.length; i += 3) {
      var q = [], j, o = i * 3;
      for (j = 0; j < 3; j++) { var px = sh.p[o + j * 3] * k, py = sh.p[o + j * 3 + 1] * k, pz = sh.p[o + j * 3 + 2] * k; q.push([g.x + px * c + pz * s, py, g.z - px * s + pz * c]); }
      // Card lit like the ground must face the camera after the turn: a back face would be drawn with its normal upside down.
      var flat = sh.n[o + 1] === 1 && sh.n[o] === 0, a = q[0], b = q[1], d = q[2], swap = false;
      if (flat) { var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; swap = (uz * vx - ux * vz) * EYE[1] + (ux * vy - uy * vx) * EYE[2] < 0; }
      for (j = 0; j < 3; j++) {
        var w = swap ? (3 - j) % 3 : j, v = q[w], nx = sh.n[o + w * 3], nz = sh.n[o + w * 3 + 2], tone = paint[sh.r[i + w]], f = sh.s[i + w];
        out.p.push(v[0], v[1], v[2]); out.n.push(nx * c + nz * s, sh.n[o + w * 3 + 1], -nx * s + nz * c); out.c.push(tone.r * f, tone.g * f, tone.b * f);
      }
    }
    this.groups.push({ x: g.x, z: g.z, kind: g.kind, anchor: !!ANCHOR[g.kind], set: g.name, colour: set.blooms[g.bloom] });
  };
  Bag.prototype.flower = function (x, z, color) {
    var f = this.one || (this.one = flowerGeometry()), key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL), out = this.cells[key] || (this.cells[key] = { p: [], n: [], c: [] }), p = f.attributes.position.array, n = f.attributes.normal.array, c = f.attributes.color.array;
    for (var i = 0; i < p.length; i += 3) { out.p.push(p[i] + x, p[i + 1], p[i + 2] + z); out.n.push(n[i], n[i + 1], n[i + 2]); out.c.push(c[i] * color.r, c[i + 1] * color.g, c[i + 2] * color.b); }
  };
  /** A flat scrap of card, corners in order. */
  Bag.prototype.scrap = function (pts, y, color) {
    var key = Math.floor(pts[0][0] / CELL) + ',' + Math.floor(pts[0][1] / CELL), out = this.cells[key] || (this.cells[key] = { p: [], n: [], c: [] }), i;
    for (i = 1; i < pts.length - 1; i++) {
      var a = pts[0], b = pts[i], d = pts[i + 1], up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0;
      (up ? [a, b, d] : [a, d, b]).forEach(function (v) { out.p.push(v[0], y, v[1]); out.n.push(0, 1, 0); out.c.push(color.r, color.g, color.b); });
    }
  };
  Bag.prototype.build = function (parent) {
    var cells = this.cells, mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    Object.keys(cells).forEach(function (k) {
      var g = new THREE.BufferGeometry(), c = cells[k];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(c.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c.c), 3));
      var m = new THREE.Mesh(g, mat); m.name = 'ground-cover'; m.receiveShadow = true; m.userData.noInk = true; parent.add(m);
    });
  };

  // ------------------------------------------------------------------ the open Wildlands
  /** A slow wave over the map, 0..1: groups near each other get the same kind and colour. */
  function broad(x, z, k) { return (Math.sin(x * 0.17 + k * 1.7 + 1.3 * Math.sin(z * 0.11 + k)) + Math.sin(z * 0.15 - k * 0.9 + 1.1 * Math.sin(x * 0.09 + k * 2.1)) + 2) / 4; }
  function choose(bag, set, name, x, z, r, n, ground) {
    var kind = n % 3 === 1 ? set.anchors[Math.floor(broad(x, z, 5) * 2.999) % 2] : set.kinds[Math.min(set.kinds.length - 1, Math.floor(broad(x, z, 2) * set.kinds.length * 0.999 + (r() - 0.5) * 1.2 + 0.0001 < 0 ? 0 : broad(x, z, 2) * set.kinds.length * 0.999 + (r() - 0.5) * 1.2))];
    bag.add({ kind: kind || set.kinds[0], x: x, z: z, set: set, name: name, bloom: Math.floor(broad(x + 40, z, 8) * 2.999), ground: ground, r: r });
  }
  /** The colour of a wild meadow's flower: patches of one colour, from its region's own three. */
  function flowerAt(world, x, z) { var o = world._wild, G = root.CampaignWorldGround; return SETS[G.region((x - o.x) * PX, (z - o.z) * PX, 0.5)].blooms[Math.floor(broad(x * 3, z * 3, 4) * 2.999)]; }
  /** keep: [[x, z, clear]...] in tiles. caravan: [x, z] or null. */
  function openLand(world, keep, caravan, meadow) {   // meadow: [[x, z]...] loose flowers
    var G = root.CampaignWorldGround, o = world._wild, W = world.mapW, H = world.mapH, r = rng(808), bag = new Bag(), STEP = 3.3, n = 0;
    function wrong(x, z) {
      var i, a, k;
      if (x < 2 || z < 2 || x > W - 2 || z > H - 2 || world.isBlocked(x, z, 0.75)) return true;
      for (i = 0; i < 8; i++) for (k = 1; k < 3; k++) { a = i * 0.7854; var t = world.kinds[Math.floor(z + Math.sin(a) * k * 0.95) * W + Math.floor(x + Math.cos(a) * k * 1.1)]; if (t === 'road' || t === 'water') return true; }
      return keep.some(function (q) { return Math.hypot(q[0] - x, q[1] - z) < q[2]; });
    }
    for (var gz = 0; gz * STEP < H; gz++) for (var gx = 0; gx * STEP < W; gx++) {
      if (r() < 0.14) continue;   // rests: one spot in seven stays bare on purpose
      for (var t = 0; t < 6; t++) {
        var x = (gx + 0.5 + (gz % 2 ? 0.25 : -0.25) + (r() - 0.5) * 0.7) * STEP, z = (gz + 0.5 + (r() - 0.5) * 0.7) * STEP;
        if (wrong(x, z)) continue;
        var mx = (x - o.x) * PX, mz = (z - o.z) * PX, id = caravan && Math.hypot(caravan[0] - x, caravan[1] - z) < 13 ? 'caravan' : G.region(mx, mz, r());
        choose(bag, SETS[id], id, x, z, r, n++, G.groundAt(mx, mz));
        break;
      }
    }
    meadow.forEach(function (f) { bag.flower(f[0], f[1], col(flowerAt(world, f[0], f[1]))); });
    bag.build(world.scene); world.cover = bag.groups;
    return bag.groups;
  }

  // ------------------------------------------------------------------ lawns and gates of a town
  /** Groups on a town's own ground, wherever a lawn is big enough to hold one. ground: hex of the lawn. */
  function lawns(world, id, style, look, ground, keep) {
    var W = world.mapW, H = world.mapH, r = rng(hash(id) + 5), bag = new Bag(), set = townSet(id, style, look), base = col(ground), n = 0, STEP = 3.1;
    var stood = world.buildings.concat(world._popOnly || []), used = world._cityUsed || [];
    function wrong(x, z) {
      if (x < 1.5 || z < 1.5 || x > W - 1.5 || z > H - 1.2) return true;
      for (var dx = -1.3; dx <= 1.31; dx += 0.65) for (var dz = -0.95; dz <= 0.96; dz += 0.63) { var k = world.kinds[Math.floor(z + dz) * W + Math.floor(x + dx)]; if (k !== 'grass' && k !== 'sand') return true; }
      return stood.some(function (b) { return x > b.x0 - 1.1 && x < b.x1 + 1.1 && z > b.z0 - 0.9 && z < b.z1 + 1; }) || used.some(function (u) { return Math.abs(u[0] - x) < u[2] + 1 && Math.abs(u[1] - z) < u[2] + 0.8; }) ||
        world.circles.some(function (c) { return Math.hypot(c.x - x, c.z - z) < c.r + 0.6; }) || keep.some(function (q) { return Math.hypot(q[0] - x, q[1] - z) < q[2]; });
    }
    for (var gz = 0; gz * STEP < H; gz++) for (var gx = 0; gx * STEP < W; gx++) for (var t = 0; t < 6; t++) {
      var x = (gx + r()) * STEP, z = (gz + r()) * STEP;
      if (wrong(x, z) || bag.groups.some(function (g) { return Math.hypot(g.x - x, g.z - z) < 2.5; })) continue;
      choose(bag, set, id, x, z, r, n++, base); break;
    }
    bag.build(world.scene); world.cover = bag.groups;
  }

  var AHEAD = 14, SIDE = 10;   // how far the land outside a gate runs, in tiles: past the bottom and the sides of any screen
  /** Middle of the road outside a gate, z tiles past the map's edge. */
  function roadX(gate, z, id) { var u = Math.max(0, z) / 9; return gate + (hash(id) % 2 ? 1 : -1) * u * u * 2.4 / (1 + u * 0.35); }
  /**
   * The land a player sees below the gate: the town's own ground ends in a torn edge, and a road runs on through open
   * country in a neighbouring colour. A picture only: the map stops where it always did.
   * o: { id, style, look, ground, gate (x, tiles), felt, kraft, paving (hex) }
   */
  function apron(world, o) {
    var G = root.CampaignWorldGround, H = world.mapH, W = world.mapW + SIDE * 2, L = o.look, r = rng(hash(o.id) + 19), S = o.style, group = new THREE.Group(), x, z, i;
    var out = mix(col(o.ground), col('#a5bd62'), 0.28), kinds = [], tiles = [], dirt = L.dirt[0];
    group.position.set(-SIDE, 0, H); group.name = 'outside-gate'; world.scene.add(group);
    for (z = 0; z < AHEAD; z++) for (x = 0; x < W; x++) {
      var mid = roadX(o.gate, z + 0.5, o.id) + SIDE, edge = 1.7 + Math.sin(x * 0.9 + o.gate) * 0.8 + Math.sin(x * 0.37) * 0.7;
      kinds.push(Math.abs(x + 0.5 - mid) < (z < 1 ? 1.5 : 1.2) ? 'road' : z < edge ? 'sand' : 'grass'); tiles.push([x, z]);
    }
    var hex = '#' + out.getHexString();
    G.build({ renderer: world.renderer, scene: group }, { tiles: tiles, kinds: kinds, W: W, H: AHEAD, look: { grass: [hex], sand: [o.ground], dirt: [dirt] }, wild: null, felt: o.felt, kraft: o.kraft });
    var bag = new Bag(), set = townSet(o.realm || o.id, S, L), rut = mix(col(dirt), col('#3a2c30'), 0.2), pale = mix(col(dirt), col(CREAM), 0.45), stone = col(o.paving);
    // the middle of the road as its tiles lie, so wheel marks and stones stay on it
    var mids = []; for (z = 0; z < AHEAD; z++) { var sum = 0, cnt = 0; for (x = 0; x < W; x++) if (kinds[z * W + x] === 'road') { sum += x + 0.5; cnt++; } mids.push(sum / cnt - SIDE); }
    function at(zz, side) { var t = Math.max(0, Math.min(AHEAD - 1.001, zz - 0.5)), a = Math.floor(t); return mids[a] + (mids[a + 1] - mids[a]) * (t - a) + side; }
    // wheel marks, broken where the ground was hard
    [-0.55, 0.55].forEach(function (s) { for (z = 1.6; z < AHEAD - 1; z += 1.25) { var l = 0.55 + r() * 0.5; if (r() < 0.16) continue; bag.scrap([[at(z, s - 0.07), H + z], [at(z, s + 0.07), H + z], [at(z + l, s + 0.06), H + z + l], [at(z + l, s - 0.06), H + z + l]], 0.014, rut); } });
    function chip(cx, cz, size, y, color) { var pts = [], a0 = r() * 6, k = 5 + Math.floor(r() * 2); for (var j = 0; j < k; j++) { var a = a0 + j / k * 6.2832, d = size * (0.75 + r() * 0.4); pts.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d]); } bag.scrap(pts, y, color); }
    // the paving breaks up into the road: big pieces by the gate, then stray ones
    for (i = 0; i < 30; i++) { var u = r(); u = u * u * 3.4 + 0.25; chip(at(u, (r() - 0.5) * 2), H + u, 0.23 - u * 0.035 + r() * 0.04, 0.016 + i * 0.0002, mix(stone, col(dirt), 0.12 + u * 0.13 + r() * 0.12)); }
    for (i = 0; i < 26; i++) { z = 2.4 + r() * (AHEAD - 3); chip(at(z, (r() - 0.5) * 2), H + z, 0.05 + r() * 0.07, 0.016, r() < 0.6 ? pale : rut); }
    // groups, left and right in turn
    for (i = 0, z = 1.3; z < AHEAD - 1.5; z += 0.95, i++) [0, 1].forEach(function (far) {
      var side = (i % 2 ? 1 : -1) * (far ? -1 : 1), gx = at(z, side * (2.2 + r() * 0.5 + far * 2.1)), gz = H + z + far * 0.4;
      if (gz - H < 1.2 || world.trees.some(function (t) { return Math.hypot(t.x - gx, t.z - gz) < 0.7; })) return;
      choose(bag, set, o.id, gx, gz, r, i + far, z < 2.4 ? col(o.ground) : out);
    });
    bag.build(world.scene); world.apron = bag.groups;
    // a sill across the road where the map ends, and a low fence each side, the second one stopping early
    var P = new root.CampaignCity.Card(), long = hash(o.id) % 2 ? 1 : -1;
    P.box(3.3, 0.07, 0.3, o.gate, 0, H + 0.02, S.wood); [-1.72, 1.72].forEach(function (s) { P.can(0.2, 0.15, 0.3, o.gate + s, 0, H + 0.05, S.stone, 6); });
    [[long, 7.2], [-long, 3.6]].forEach(function (f) {
      for (var zz = 0.9, last = null; zz < f[1]; zz += 1.05) {
        var px = at(zz, f[0] * 1.62), pz = H + zz; P.box(0.11, 0.5, 0.11, px, 0, pz, S.wood, null, { glow: 0.62 });
        if (last) [0.2, 0.38].forEach(function (y) { P.box(0.05, 0.07, 1.08, (px + last[0]) / 2, y, (pz + last[1]) / 2, S.wood, [0, Math.atan2(px - last[0], pz - last[1]), 0], { glow: 0.72, ink: false }); });
        last = [px, pz];
      }
    });
    P.mesh(world.scene).name = 'gate-fence';
  }

  /** One flower to be tinted per copy (loose flowers beside houses): petals white, stem and heart left darker. */
  function flowerGeometry() {
    var s = new Shape(3), g = new THREE.BufferGeometry(), c = [], i; s.bloom(0, 0, 0.2, 0.14);
    for (i = 0; i < s.r.length; i++) { var t = s.r[i] === GRASS ? [0.42, 0.55, 0.32] : s.r[i] === DOT ? [0.95, 0.75, 0.4] : [s.s[i], s.s[i], s.s[i]]; c.push(t[0], t[1], t[2]); }
    for (i = 0; i < s.r.length; i += 3) { var p = s.p, o = i * 3, n = (p[o + 5] - p[o + 2]) * (p[o + 6] - p[o]) - (p[o + 3] - p[o]) * (p[o + 8] - p[o + 2]), m = (p[o + 3] - p[o]) * (p[o + 7] - p[o + 1]) - (p[o + 4] - p[o + 1]) * (p[o + 6] - p[o]);
      if (n * EYE[1] + m * EYE[2] < 0) for (var j = 0; j < 3; j++) { var h = p[o + 3 + j]; p[o + 3 + j] = p[o + 6 + j]; p[o + 6 + j] = h; h = c[o + 3 + j]; c[o + 3 + j] = c[o + 6 + j]; c[o + 6 + j] = h; } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  }

  root.CampaignGroundCover = { SETS: SETS, shapes: shapes, openLand: openLand, lawns: lawns, apron: apron, roadX: roadX, flowerGeometry: flowerGeometry };
})(window);
