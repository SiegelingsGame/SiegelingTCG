/**
 * City art for the walkable world (called from World3D.loadArea in campaign-world3d.js).
 *
 * Each realm city gets its landmark from the paper map, built where the arena stood, and a town centre laid out round its
 * seal: a paved square in the realm's own pattern, stalls, planting, lamps and houses. Nothing here adds collision:
 * every piece stands on ground the street plan already blocks (place() refuses anything else), so the flat view needs no
 * second copy of the furniture and no route can be shut. A building is one card mesh plus its fold lines.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;

  var CREAM = '#f3e6c8', PLAZA_R = 3.1;

  // wall, dado: house card; roof: two shingle tones; cloth: the accent that is NOT the realm's own hue, so stalls, doors and
  // signs separate from ground and roofs; leaf: planting; plaza: [paving, second tone, line, band].
  var STYLE = {
    fire: { house: 'flat', wall: '#f0d3a6', dado: '#8f4a38', roof: ['#5b3230', '#7a3f36'], cloth: '#2e8c86', wood: '#5e3a30', glow: '#ffb04a', stone: '#cfae8c',
      leaf: ['#8f2f2a', '#b5452e', '#e0a03a'], plaza: ['#f0dcb8', '#dfbf96', '#8a4a38', '#2e8c86'], goods: ['#e0803a', '#f2c463', '#4b3632', '#c9beae'] },
    earth: { house: 'round', wall: '#efe0b8', dado: '#7a5a3a', roof: ['#8a5a36', '#a5713f'], cloth: '#c9482f', wood: '#6a4a2e', glow: '#ffd98a', stone: '#b9a67e',
      leaf: ['#4f8a34', '#6fa844', '#c9d060'], plaza: ['#e6cf9c', '#d2b27e', '#7a5a3a', '#5f8a3c'], goods: ['#d8583a', '#e8b84a', '#74934a', '#a86a3c'] },
    ice: { house: 'steep', wall: '#e9f2f8', dado: '#6c93bd', roof: ['#2f5f95', '#3f74ab'], cloth: '#d0593c', wood: '#6b7f96', glow: '#ffc861', stone: '#b8cfe0',
      leaf: ['#2f6f78', '#3f8488', '#e9f4fa'], plaza: ['#e4eef6', '#b7d0e4', '#4f7fae', '#e0a23c'], goods: ['#b7614f', '#e9f3f8', '#94bfda', '#d9c08a'] },
    wind: { house: 'sail', wall: '#f7f0da', dado: '#c9a866', roof: ['#2f7f86', '#419aa0'], cloth: '#e0604a', wood: '#9a7848', glow: '#ffe6a0', stone: '#ddd3aa',
      leaf: ['#9fc25c', '#c2d878', '#e9a9b8'], plaza: ['#f5edd6', '#dfd7ac', '#3f8f8c', '#e0604a'], goods: ['#5da08d', '#f0e8cc', '#e2b45c', '#c9654c'] },
    water: { house: 'shell', wall: '#fbf1de', dado: '#e79a84', roof: ['#1f7f95', '#3098ac'], cloth: '#f0785c', wood: '#8a7358', glow: '#ffe0a0', stone: '#e8dcc0',
      leaf: ['#3f9a70', '#63b684', '#f0a0b0'], plaza: ['#fbf3e0', '#a9dad6', '#2f7fa0', '#f0785c'], goods: ['#e58a70', '#f6eddb', '#4e9db4', '#e9c777'] },
    metal: { house: 'saw', wall: '#cdd2cb', dado: '#4e5a5e', roof: ['#3a6b72', '#4c7f86'], cloth: '#d8803c', wood: '#4a5356', glow: '#ff9a44', stone: '#a9b2b2',
      leaf: ['#5f8f5a', '#7aa868', '#d8a03c'], plaza: ['#c2c9c8', '#a3adae', '#3f4a50', '#d8803c'], goods: ['#c07f49', '#808b8c', '#dadccf', '#3f4a50'] },
    electric: { house: 'hip', wall: '#e6e3f2', dado: '#55609a', roof: ['#2f3f86', '#41549e'], cloth: '#f2c230', wood: '#454c78', glow: '#ffe760', stone: '#b9bbd8',
      leaf: ['#3f8f9a', '#55a8ac', '#a58fe0'], plaza: ['#dedcee', '#b0b6de', '#2f3a72', '#f2c230'], goods: ['#e6bf3c', '#dfe2f0', '#8a6fb8', '#5f9fc4'] },
    poison: { house: 'cap', wall: '#f0e6c4', dado: '#6a4a3a', roof: ['#7d3f7c', '#955292'], cloth: '#8cc63f', wood: '#6a5138', glow: '#e0f27a', stone: '#b9ad84',
      leaf: ['#6f9a3c', '#8db84c', '#a0549a'], plaza: ['#dcc498', '#bc9d70', '#5a4434', '#7d3f7c'], goods: ['#7ab04a', '#b4708f', '#dcd3a4', '#a9c65a'] },
    light: { house: 'barrel', wall: '#fffaea', dado: '#e8b34a', roof: ['#e08a2e', '#f0a445'], cloth: '#3f93c8', wood: '#a8743a', glow: '#ffe28a', stone: '#f0dfb4',
      leaf: ['#8fbf62', '#b5d070', '#fff3e0'], plaza: ['#fff7e2', '#f4dca2', '#d98f34', '#3f93c8'], goods: ['#e2a93c', '#9cc3da', '#d0744c', '#fbf3da'] },
    shadow: { house: 'hood', wall: '#bcaada', dado: '#4b3a78', roof: ['#3d2f70', '#54438c'], cloth: '#f0a53c', wood: '#43345e', glow: '#ffb648', stone: '#9488b8',
      leaf: ['#3f7288', '#548c9c', '#8a6fc0', '#548c9c', '#3f7288', '#4a8092'], plaza: ['#b4a9d4', '#8f83b8', '#3d2f70', '#f0a53c'], goods: ['#e0a045', '#b29ad0', '#7c4a8c', '#d8cfe4'] },
    psychic: { house: 'fold', wall: '#fdf0f8', dado: '#b98ad0', roof: ['#7f8ee6', '#e07ebc'], cloth: '#2faea4', wood: '#8a68a4', glow: '#ffe08a', stone: '#e6cfe6',
      leaf: ['#e58fc8', '#8fa8ee', '#7fd0c4'], plaza: ['#fdf2fa', '#e2c9ee', '#9a5fc0', '#2faea4'], goods: ['#c77ac4', '#8fa2e4', '#f0c46c', '#a9d6dc'] },
    undead: { house: 'crooked', wall: '#e6dfcf', dado: '#6f7c84', roof: ['#3f5f68', '#527680'], cloth: '#e08a3c', wood: '#5a4e5e', glow: '#ffb85c', stone: '#b9b2b4',
      leaf: ['#9fae8a', '#bcc4a4', '#d99a56'], plaza: ['#dcd5ca', '#b9b2b6', '#5f5a6c', '#3a8a80'], goods: ['#6f8a86', '#d9d2bd', '#b98d58', '#8c7f9c'] }
  };

  function col(c) { return new THREE.Color(c); }
  function mix(a, b, t) { return '#' + col(a).lerp(col(b), t).getHexString(); }
  function rng(seed) { var t = seed >>> 0; return function () { t = Math.imul(t, 1664525) + 1013904223 >>> 0; return t / 4294967296; }; }

  // One sheet of paper fibre for every card piece in every city: near white, so the vertex colour is the card's own.
  var grainMap = null;
  function grain() {
    if (grainMap) return grainMap;
    var c = document.createElement('canvas'), g, r = rng(77), i; c.width = c.height = 256; g = c.getContext('2d');
    g.fillStyle = '#f6f6f6'; g.fillRect(0, 0, 256, 256);
    for (i = 0; i < 1500; i++) { g.fillStyle = r() < 0.55 ? 'rgba(60,45,50,.06)' : 'rgba(255,255,255,.5)'; g.fillRect(r() * 256, r() * 256, 2 + r() * 9, 1 + r()); }
    for (i = 0; i < 40; i++) { g.fillStyle = 'rgba(80,60,60,.022)'; g.beginPath(); g.arc(r() * 256, r() * 256, 12 + r() * 26, 0, 7); g.fill(); }
    grainMap = new THREE.CanvasTexture(c); grainMap.wrapS = grainMap.wrapT = THREE.RepeatWrapping; grainMap.anisotropy = 4;
    grainMap.userData.shared = true;   // _disposeScene leaves shared textures alone
    return grainMap;
  }

  /** Still pieces collected into one vertex-coloured mesh and one mesh of fold lines. */
  function Card() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.ink = []; }
  /** o: { ink: false } no fold lines, { glow: n } brighter than any light makes it, { tones: [..] } a colour per face, { scale: [x,y,z] } */
  Card.prototype.add = function (geo, color, x, y, z, rot, o) {
    o = o || {}; rot = rot || [0, 0, 0];
    var g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4(), s = o.scale || [1, 1, 1], i, k;
    m.compose(new THREE.Vector3(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(s[0], s[1], s[2]));
    g.applyMatrix4(m); g.computeVertexNormals();
    var p = g.attributes.position, n = g.attributes.normal, base = col(color), tones = o.tones && o.tones.map(col), under = col(CREAM);
    for (i = 0; i < p.count; i++) {
      var px = p.getX(i), py = p.getY(i), pz = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), c = tones ? tones[Math.floor(i / 3) % tones.length] : base;
      // The sun stands behind the town, so fronts would be the dullest faces on screen; card near the ground is a step darker.
      k = o.glow ? o.glow * 1.55 : (1 + Math.max(0, nz) * 0.6) * (0.84 + 0.16 * Math.min(1, Math.max(0, py) / 0.7));
      // The foot of a piece is seen for a moment as the town unfolds, and nothing lights it: bare card, not a black hole.
      if (ny < -0.9 && py < 0.06 && !o.glow) { c = under; k = 2.4; }
      this.pos.push(px, py, pz); this.nor.push(nx, ny, nz); this.col.push(c.r * k, c.g * k, c.b * k);
      var ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay >= ax && ay >= az) this.uv.push(px * 0.3, pz * 0.3); else if (az >= ax) this.uv.push(px * 0.3, py * 0.3); else this.uv.push(pz * 0.3, py * 0.3);
    }
    if (o.ink !== false) { var e = new THREE.EdgesGeometry(g, 32), a = e.attributes.position.array; for (i = 0; i < a.length; i++) this.ink.push(a[i]); e.dispose(); }
    g.dispose(); if (g !== geo) geo.dispose();
    return this;
  };
  /** A box by its middle and its foot. */
  Card.prototype.box = function (w, h, d, x, y, z, color, rot, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, rot, o); };
  Card.prototype.can = function (r0, r1, h, x, y, z, color, sides, rot, o) { return this.add(new THREE.CylinderGeometry(r1, r0, h, sides || 8), color, x, y + h / 2, z, rot, o); };
  Card.prototype.ball = function (r, x, y, z, color, scale, o) { o = o || {}; o.scale = scale; if (o.ink == null) o.ink = false; return this.add(new THREE.IcosahedronGeometry(r, o.fine || 0), color, x, y, z, [0, o.turn || 0, 0], o); };
  Card.prototype.slab = function (shape, depth, color, x, y, z, rot, o) { return this.add(new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: 7 }), color, x, y, z, rot, o); };
  Card.prototype.poly = function (pts, depth, color, x, y, z, rot, o) { return this.slab(shapeOf(pts), depth, color, x, y, z, rot, o); };
  /** Another card's pieces, moved to (x, y, z), turned and scaled. */
  Card.prototype.join = function (Q, x, y, z, yaw, k) {
    var c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), i; k = k || 1;
    function put(a, out, scale, dx, dy, dz) { for (i = 0; i < a.length; i += 3) out.push((a[i] * c + a[i + 2] * s) * scale + dx, a[i + 1] * scale + dy, (a[i + 2] * c - a[i] * s) * scale + dz); }
    put(Q.pos, this.pos, k, x, y, z); put(Q.nor, this.nor, 1, 0, 0, 0); put(Q.ink, this.ink, k, x, y, z);
    for (i = 0; i < Q.uv.length; i++) this.uv.push(Q.uv[i]); for (i = 0; i < Q.col.length; i++) this.col.push(Q.col[i]);
    return this;
  };
  Card.prototype.geometry = function () {
    var g = new THREE.BufferGeometry();
    [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]].forEach(function (a) { g.setAttribute(a[0], new THREE.Float32BufferAttribute(a[1], a[2])); });
    return g;
  };
  Card.prototype.mesh = function (parent) { return lay(parent, whole(this)); };
  function whole(P) {
    var out = { geo: P.geometry(), ink: null };
    if (P.ink.length) { out.ink = new THREE.BufferGeometry(); out.ink.setAttribute('position', new THREE.Float32BufferAttribute(P.ink, 3)); }
    return out;
  }
  function lay(parent, cut) {
    var m = new THREE.Mesh(cut.geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: grain() }));
    m.castShadow = m.receiveShadow = true; m.userData.noInk = true;
    if (cut.ink) {
      var line = new THREE.LineSegments(cut.ink, new THREE.LineBasicMaterial({ color: col('#2b2233'), transparent: true, opacity: 0.62 }));
      line.raycast = function () {}; m.add(line);
    }
    parent.add(m); return m;
  }

  // ---- cards kept between scenes -----------------------------------------------------------------------------------
  // A big card (a city's front, a hamlet, a cave's hill) comes out the same every time and takes a phone a tenth of a second
  // or more. So it is cut once and kept by name, and it can be cut a few milliseconds a frame while Bob is still on his way.
  // A scene that is thrown away frees only the GPU's copy (geometry.dispose); three.js uploads the kept arrays again.
  /** Takes a drawing down instead of cutting it: the same calls as a Card, done later by work(). */
  function Pen() { this.list = []; }
  ['add', 'box', 'can', 'ball', 'slab', 'poly', 'join'].forEach(function (k) { Pen.prototype[k] = function () { this.list.push([k, arguments]); return this; }; });
  var takeDown = Pen.prototype.join;
  Pen.prototype.join = function (Q) {   // a drawing joined to a drawing (new P.constructor()) is cut when its turn comes
    if (Q instanceof Pen) { var C = new Card(); C.todo = Q.list; arguments[0] = C; }
    return takeDown.apply(this, arguments);
  };
  var kept = {}, jobs = {};
  /** Does a job's pieces until the clock passes `until`; true once it is whole. A joined card with work left (todo) comes first. */
  function work(P, until) {
    while (P.todo.length) {
      var op = P.todo[0], Q = op[0] === 'join' && op[1][0];
      if (Q && Q.todo) { if (!work(Q, until)) return false; }
      P[op[0]].apply(P, op[1]); P.todo.shift();
      if (performance.now() > until) break;
    }
    if (P.todo.length) return false;
    P.todo = null; return true;
  }
  /** Moves a kept card on by a slice of time. draw(P) must not touch the world: it runs once, whenever the card is first wanted. */
  function prepare(key, draw, until) {
    if (kept[key]) return true;
    var P = jobs[key];
    if (!P) { var pen = new Pen(); draw(pen); P = jobs[key] = new Card(); P.todo = pen.list; }
    if (P.todo && !work(P, until)) return false;
    kept[key] = whole(P); delete jobs[key];
    return true;
  }
  /** The kept card as a mesh, cut on the spot if nobody prepared it. */
  function put(parent, key, draw) { prepare(key, draw, Infinity); return lay(parent, kept[key]); }

  function shapeOf(pts) { var s = new THREE.Shape(); pts.forEach(function (p, i) { s[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); s.closePath(); return s; }
  function arch(w, h) { var s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s; }
  function crescent(r) { var s = new THREE.Shape(); s.absarc(0, 0, r, 0.9, 5.4, false); s.absarc(r * 0.42, 0, r * 0.76, 4.95, 1.33, true); return s; }
  function lathe(pts, n) { return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), n); }
  function win(P, x, y, z, w, h, glow, rot, frame) {
    var c = Math.cos((rot || [0, 0])[1] || 0), s = Math.sin((rot || [0, 0])[1] || 0);
    P.slab(arch(w + 0.12, h + 0.1), 0.05, frame || CREAM, x, y - 0.05, z, rot);
    P.slab(arch(w, h), 0.03, glow, x + s * 0.05, y, z + c * 0.05, rot, { glow: 1.12, ink: false });
  }
  /** A framed arched doorway with warm light in it; the leaves are hung separately (see landmark()). */
  function doorway(P, x, y, z, w, h, frame, glow) {
    P.slab(arch(w + 0.34, h + 0.2), 0.16, frame, x, y, z);
    P.slab(arch(w, h), 0.02, glow, x, y, z + 0.16, null, { glow: 0.95, ink: false });
  }
  function stairs(P, w, z0, z1, h, n, a, b, x) {
    P.flight = { w: w, x: x || 0, steps: [] }; for (var j = 0; j < n; j++) P.flight.steps.push([z0 - (z0 - z1) / n * j, h * (j + 1) / n]);   // what Bob climbs (landmark)
    for (var i = 0; i < n; i++) { var d = (z0 - z1) / n; P.box(w, h * (i + 1) / n, d, x || 0, 0, z0 - d * (i + 0.5), i % 2 ? a : b); }
  }
  function mushroom(P, x, z, r, h, cap, stem) {
    P.can(r * 0.28, r * 0.2, h, x, 0, z, stem || '#f2e3c6', 7);
    P.add(new THREE.SphereGeometry(r, 9, 4, 0, 6.2832, 0, 1.5708), cap, x, h * 0.86, z, null, { scale: [1, 0.72, 1], ink: false });
    [[0.1, 0.62], [2.1, 0.55], [4.0, 0.6]].forEach(function (d) { P.ball(r * 0.17, x + Math.sin(d[0]) * r * d[1], h * 0.86 + r * 0.58, z + Math.cos(d[0]) * r * d[1], '#fff3e2', [1, 0.5, 1]); });
  }
  function fir(P, x, z, s, green, snow) {
    P.can(0.1 * s, 0.08 * s, 0.35 * s, x, 0, z, '#6b4a34', 5);
    [0, 1, 2].forEach(function (i) { P.can((0.55 - i * 0.13) * s, 0.05 * s, 0.55 * s, x, (0.28 + i * 0.36) * s, z, green, 7); if (snow) P.can((0.3 - i * 0.07) * s, 0.03 * s, 0.3 * s, x, (0.56 + i * 0.36) * s, z, snow, 7, null, { ink: false }); });
  }
  function torch(P, x, y, z, glow, h) { h = h || 0.7; P.box(0.1, h, 0.1, x, y, z, '#4a2c28'); P.can(0.09, 0.18, 0.14, x, y + h, z, '#e8b860', 6); P.can(0.13, 0.01, 0.38, x, y + h + 0.12, z, glow, 5, null, { glow: 1.25, ink: false }); }
  function flag(P, x, y, z, color, h, dir) { P.box(0.05, h, 0.05, x, y, z, '#7a5a3a'); P.poly([[0, 0], [0.55 * (dir || 1), -0.16], [0, -0.34]], 0.03, color, x, y + h, z); }

  // ---- the twelve landmarks ----------------------------------------------------------------------------------------
  // Built round (0, 0) facing south, inside a 4.8 x 4.6 footprint and about 5 high: what a phone standing on the seal can
  // see. Each returns { door: [x, y, z, w, h], leaf, crest: [x, y, z, r], moves: [{ at, make(card), step(group, t) }] }.
  var LANDMARKS = {
    fire: function (P, S) {
      var rock = ['#4b3034', '#5b383a', '#6d443e', '#7f5042'], y = 0;
      [[2.45, 2.0, 0.85, 0], [1.95, 1.5, 0.85, -0.12], [1.45, 0.98, 0.95, -0.25], [0.95, 0.62, 0.95, -0.35]].forEach(function (t, i) {
        P.can(t[0], t[1], t[2], 0, y, t[3], rock[i], 9, [0, 0.35, 0]); y += t[2];
        if (i < 3) P.can(t[1] + 0.05, t[1] + 0.05, 0.07, 0, y - 0.05, t[3], '#e6b888', 9, [0, 0.35, 0]);
        [-0.95, 0.95, -2.2, 2.2].forEach(function (a, j) {   // lava runs down the folds, one tier at a time
          var r = (t[0] + t[1]) / 2 + 0.02, lean = Math.atan2(t[0] - t[1], t[2]);
          P.add(new THREE.BoxGeometry(j > 1 ? 0.2 : 0.3, t[2] * 1.12, 0.09), j % 2 ? '#ff8a2e' : '#ff6a22', Math.sin(a) * r, y - t[2] / 2, t[3] + Math.cos(a) * r, [-lean, a, 0], { glow: 1.25, ink: false });
        });
      });
      P.can(0.72, 0.66, 0.14, 0, y - 0.06, -0.35, '#ffb347', 9, null, { glow: 1.3 }); P.can(0.5, 0.4, 0.1, 0, y + 0.03, -0.35, '#fff0b0', 9, null, { glow: 1.2, ink: false });
      stairs(P, 1.5, 2.75, 1.62, 1.44, 8, '#f1d9ae', '#dfbf92'); P.box(1.5, 1.44, 0.5, 0, 0, 1.37, '#f1d9ae'); [-1, 1].forEach(function (s) { P.box(0.24, 1.42, 1.3, s * 0.87, 0, 1.72, '#8f4a38'); P.box(0.24, 0.7, 0.42, s * 0.87, 0, 2.58, '#8f4a38'); torch(P, s * 0.87, 1.42, 2.2, S.glow); torch(P, s * 1.45, 0.85, 1.35, S.glow); });
      P.box(2.3, 0.14, 1.3, 0, 1.3, 0.85, CREAM); P.box(1.9, 1.15, 1.0, 0, 1.44, 0.75, '#efcf9f');
      [-0.92, -0.62, 0.62, 0.92].forEach(function (x) { P.can(0.1, 0.09, 1.15, x, 1.44, 1.32, '#fbeccb', 7); });
      P.add(new THREE.CylinderGeometry(0.5, 1.75, 0.7, 4, 1, false, Math.PI / 4), '#a8332a', 0, 2.94, 0.8, null, { scale: [1, 1, 0.72] }); P.box(2.62, 0.1, 1.9, 0, 2.55, 0.8, CREAM); P.box(0.9, 0.16, 0.5, 0, 3.26, 0.8, '#c8452f');
      doorway(P, 0, 1.44, 1.24, 0.66, 0.98, CREAM, '#ffc66a');
      return { door: [0, 1.44, 1.42, 0.66, 0.94], leaf: '#8f3a2a', crest: [0, 3.0, 1.62, 0.27], moves: [{ at: [0, y + 0.5, -0.35], make: function (Q) { [[0, 0, 0, 0.42], [0.42, 0.28, 0.05, 0.34], [-0.34, 0.32, 0, 0.32], [0.12, 0.55, 0, 0.36]].forEach(function (b) { Q.ball(b[3], b[0], b[1], b[2], '#f6e8dc', null, { fine: 1 }); }); },
        step: function (g, t) { g.position.y = Math.sin(t * 0.9) * 0.08; g.rotation.y = Math.sin(t * 0.4) * 0.3; } }, { at: [0, 4.6, 0.3], notice: 1.2, make: function (Q) { Q.add(new THREE.TorusGeometry(0.55, 0.17, 6, 12), '#fff3e0', 0, 0, 0, [1.25, 0, 0], { glow: 1 }); },
        step: function (g, t, k) { g.visible = k >= 0; if (k < 0) return; var u = 1 - (1 - k) * (1 - k); g.position.y = u * 1.7; g.scale.setScalar(Math.max(0.01, k < 0.75 ? 0.35 + u * 0.95 : (1 - k) * 4 * 1.25)); } }] };
    },
    earth: function (P, S) {
      var bark = '#7d5738', dark = '#5f4029';
      P.can(2.1, 1.5, 0.5, 0, 0, -0.1, dark, 9); P.can(1.5, 1.02, 2.6, 0, 0.35, -0.15, bark, 9);
      [0.75, -0.75, 1.7, -1.7].forEach(function (a, i) { P.can(0.46, 0.12, 1.9, Math.sin(a) * 1.55, -0.1, Math.cos(a) * 1.5 - 0.1, i % 2 ? dark : bark, 6, [-0.6 * Math.cos(a), 0, 0.6 * Math.sin(a)]); });
      [-0.55, 0.2, 0.75, -1.05].forEach(function (a) { P.add(new THREE.BoxGeometry(0.1, 1.9, 0.07), dark, Math.sin(a) * 1.27, 1.7, Math.cos(a) * 1.27 - 0.15, [-0.2, a, 0], { ink: false }); });
      [[0, 4.05, -0.3, 1.3], [-1.35, 3.45, -0.1, 1.05], [1.4, 3.5, -0.1, 1.05], [-0.75, 4.35, -0.7, 0.85], [0.85, 4.4, -0.6, 0.85], [-0.55, 3.25, 0.65, 0.66], [0.75, 3.2, 0.6, 0.62], [-1.95, 2.95, 0.15, 0.55], [2.0, 2.95, 0.2, 0.55]].forEach(function (b, i) {
        P.ball(b[3], b[0], b[1], b[2], '#5f9d3f', [1, 0.86, 1], { fine: 1, turn: i, tones: [['#4c8a36', '#5c9a3e'], ['#5f9d3f', '#6dab45'], ['#73b048', '#86c054']][i % 3] });
      });
      [[-0.9, 4.0, 0.72], [0.35, 4.35, 0.9], [1.5, 3.7, 0.86], [-1.7, 3.5, 0.84], [0.1, 3.5, 1.22]].forEach(function (b) { P.ball(0.15, b[0], b[1], b[2], '#e2523a'); });   // fruit, so the crown is not one green
      P.can(1.62, 1.62, 0.12, 0, 2.3, -0.1, '#c9985a', 12); for (var i = 0; i < 9; i++) { var a = (i - 4) * 0.33; P.box(0.06, 0.4, 0.06, Math.sin(a) * 1.55, 2.42, Math.cos(a) * 1.55 - 0.1, CREAM); P.box(0.54, 0.06, 0.06, Math.sin(a) * 1.55, 2.8, Math.cos(a) * 1.55 - 0.1, CREAM, [0, a, 0], { ink: false }); }
      win(P, 0, 2.52, 0.92, 0.34, 0.5, S.glow); [-1, 1].forEach(function (s) { win(P, s * 0.98, 1.25, 0.83, 0.3, 0.42, S.glow, [0, s * 0.72, 0]); });
      doorway(P, 0, 0.12, 1.26, 0.86, 1.36, CREAM, '#ffcf7a'); P.box(1.5, 0.12, 0.6, 0, 0, 1.75, '#c9a06a');
      mushroom(P, -1.75, 1.6, 0.4, 0.5, '#d8452f'); mushroom(P, 1.85, 1.45, 0.34, 0.42, '#e8a43a'); mushroom(P, 2.2, 1.0, 0.22, 0.28, '#d8452f');
      return { walk: { w: 1.5, steps: [[2.05, 0.12]] }, door: [0, 0.12, 1.44, 0.86, 1.3], leaf: '#a85f34', crest: [0, 1.96, 1.36, 0.28], moves: [{ at: [-1.15, 2.3, 1.05], make: function (Q) { Q.box(0.02, 0.35, 0.02, 0, -0.35, 0, dark, null, { ink: false }); Q.can(0.12, 0.12, 0.26, 0, -0.6, 0, '#ffd98a', 6, null, { glow: 1.25 }); Q.can(0.17, 0.05, 0.1, 0, -0.35, 0, '#c9482f', 6); },
        step: function (g, t) { g.rotation.z = Math.sin(t * 1.3) * 0.16; } }] };
    },
    ice: function (P, S) {
      P.can(2.4, 2.3, 0.3, 0, 0, 0, '#f6fbff', 6); P.can(2.2, 2.15, 0.12, 0, 0.3, 0, '#c5ddf0', 6);
      [[0, -0.55, 0.78, 5.0], [-0.98, -0.45, 0.56, 3.9], [0.98, -0.45, 0.56, 3.9], [-1.68, -0.1, 0.42, 2.8], [1.68, -0.1, 0.42, 2.8], [-0.55, 0.15, 0.36, 2.7], [0.55, 0.15, 0.36, 2.7]].forEach(function (s, i) {
        var body = s[3] * 0.52, tones = [['#8fc6ec', '#d8eefb', '#eef8ff', '#8fc6ec', '#5f9fd4', '#5f9fd4'], ['#74b2e2', '#c2e2f7', '#e2f3fe', '#7ab6e4', '#4f8ec8', '#4f8ec8']][i % 2], t2 = [];
        tones.forEach(function (c) { t2.push(c, c); });
        P.add(new THREE.CylinderGeometry(s[2], s[2] * 0.94, body, 6, 1, true), '#fff', s[0], 0.4 + body / 2, s[1], [0, 0.52 + Math.PI, 0], { tones: t2 }); P.add(new THREE.CylinderGeometry(0.01, s[2], s[3] - body, 6, 1, true), '#fff', s[0], 0.4 + body + (s[3] - body) / 2, s[1], [0, 0.52 + Math.PI, 0], { tones: t2 });
        win(P, s[0], 0.4 + body * (i < 3 ? 0.72 : 0.6), s[1] + s[2] * 0.88, i < 3 ? 0.24 : 0.16, i < 3 ? 0.5 : 0.32, '#ffc24a');
      });
      P.box(3.7, 1.15, 0.7, 0, 0.42, 0.75, '#dcebf6'); for (var i = -4; i <= 4; i++) if (Math.abs(i) > 1) P.poly([[-0.2, 0], [0.2, 0], [0, 0.42]], 0.5, i % 2 ? '#bcd9ee' : '#eaf5fd', i * 0.42, 1.57, 0.5);
      P.poly([[-0.85, 0], [0.85, 0], [0.85, 1.6], [0, 2.3], [-0.85, 1.6]], 0.7, '#eef7fe', 0, 0.42, 0.62); [-1.3, 1.3].forEach(function (x) { win(P, x, 0.7, 1.1, 0.26, 0.46, '#ffc24a'); });
      doorway(P, 0, 0.42, 1.32, 0.8, 1.2, '#6fa3d2', '#ffd58a'); stairs(P, 1.3, 2.3, 1.75, 0.42, 3, '#ffffff', '#cfe3f2');
      fir(P, -1.95, 1.35, 0.95, '#2f7078', '#f4faff'); fir(P, 2.0, 1.25, 0.85, '#2f7078', '#f4faff'); [[-1.2, 1.7, 0.5], [1.25, 1.75, 0.45], [2.2, 0.4, 0.4], [-2.2, 0.3, 0.45]].forEach(function (b) { P.ball(b[2], b[0], 0.28, b[1], '#ffffff', [1.4, 0.45, 1]); });
      return { door: [0, 0.42, 1.5, 0.8, 1.16], leaf: '#2f5f9c', crest: [0, 2.06, 1.38, 0.3], moves: [{ at: [0, 5.75, -0.55], make: function (Q) { Q.add(new THREE.OctahedronGeometry(0.24), '#bfeaff', 0, 0, 0, null, { scale: [0.7, 1.3, 0.7], glow: 1.15 }); }, step: function (g, t) { g.rotation.y = t * 0.7; g.position.y = Math.sin(t * 1.2) * 0.07; } }] };
    },
    wind: function (P, S) {
      var R = [0, 0.39, 0];
      P.can(2.4, 1.75, 1.15, 0, 0, -0.1, '#cda263', 8, R); P.can(1.85, 1.75, 0.16, 0, 1.12, -0.1, '#b9cf86', 8, R); [0.35, 0.7].forEach(function (y, i) { P.can(2.28 - i * 0.2, 2.2 - i * 0.2, 0.06, 0, y, -0.1, '#a87f47', 8, R, { ink: false }); });
      stairs(P, 0.95, 2.4, 1.15, 1.25, 7, '#f7edd2', '#e2d2a6');
      P.can(1.02, 0.72, 2.5, 0, 1.25, -0.2, '#fbf4de', 8, R); P.can(0.93, 0.9, 0.2, 0, 2.05, -0.2, '#e0604a', 8, R); P.can(0.8, 0.78, 0.14, 0, 3.0, -0.2, '#e8b84a', 8, R);
      P.can(0.72, 1.05, 0.18, 0, 3.68, -0.2, '#7fae7a', 8, R); P.can(1.05, 1.05, 0.08, 0, 3.86, -0.2, CREAM, 8, R); P.can(0.62, 0.62, 0.4, 0, 3.94, -0.2, '#fbf4de', 8, R); P.can(1.0, 0.02, 1.0, 0, 4.3, -0.2, '#2f7f9a', 8, R);
      win(P, 0, 3.12, 0.55, 0.2, 0.36, S.glow); doorway(P, 0, 1.25, 0.76, 0.6, 0.92, CREAM, '#ffe0a0');
      flag(P, -1.5, 1.2, 0.5, '#f0b84a', 1.3); flag(P, -1.95, 0.7, 1.0, '#6fbf9a', 1.2, 1); flag(P, 1.5, 1.2, 0.6, '#e0604a', 1.0, 1);
      P.can(0.05, 0.05, 1.5, 1.25, 2.55, -0.1, '#8a6a42', 5, [0, 0, -1.1]);
      return { door: [0, 1.25, 0.94, 0.6, 0.88], leaf: '#8a5a34', crest: [0, 2.6, 0.74, 0.27], moves: [{ at: [1.95, 3.55, 0.35], make: function (Q) {
        Q.poly([[0, -0.95], [0.6, 0.15], [0, 0.85], [-0.6, 0.15]], 0.06, CREAM, 0, 0, -0.03, null, { scale: [1.12, 1.1, 1] }); Q.poly([[0, -0.92], [0, 0.82], [-0.56, 0.15]], 0.05, '#e8705a', 0, 0, 0.04); Q.poly([[0, -0.92], [0.56, 0.15], [0, 0.82]], 0.05, '#c94a3c', 0, 0, 0.04);
        [0, 1, 2].forEach(function (i) { Q.poly([[-0.2, 0.1], [0.2, 0.1], [0.05, -0.18]], 0.04, '#f5c84a', (i % 2 ? 0.12 : -0.1), -1.15 - i * 0.3, 0); }); }, step: function (g, t) { g.rotation.z = -0.25 + Math.sin(t * 1.1) * 0.14; g.position.y = Math.sin(t * 0.8) * 0.12; } }] };
    },
    water: function (P, S) {
      P.can(2.45, 2.4, 0.16, 0, 0, 0, '#5fc0cc', 16); P.can(2.2, 2.15, 0.34, 0, 0, -0.05, '#e8d6aa', 12); P.can(2.18, 2.18, 0.06, 0, 0.34, -0.05, CREAM, 12);
      function whorl(r, x, y, z, n) { for (var i = 0; i < n; i++) P.add(new THREE.SphereGeometry(r, 2, 8, i / n * 6.2832, 6.2832 / n), i % 2 ? '#fde7d6' : '#f0937e', x, y, z, [0.25, 0.2, -0.75], { ink: false }); }
      whorl(1.55, -0.12, 1.35, -0.35, 14); whorl(1.05, 0.78, 2.5, -0.55, 12); whorl(0.7, 1.32, 3.35, -0.62, 10); whorl(0.44, 1.68, 3.95, -0.66, 8); P.can(0.26, 0.02, 0.6, 1.98, 4.1, -0.68, '#fde7d6', 7, [0, 0, -0.75], { ink: false });
      P.slab(arch(1.75, 2.05), 0.3, '#fdf1e2', -0.05, 0.38, 0.95); P.slab(arch(1.42, 1.82), 0.08, '#1f7f95', -0.05, 0.38, 1.25);
      doorway(P, -0.05, 0.38, 1.3, 0.78, 1.2, '#fbe3d2', '#ffe0a0');
      [[-1.8, 0.45, 1.25], [1.72, 0.7, 1.55]].forEach(function (t) { P.can(0.42, 0.38, t[2], t[0], 0.36, t[1], '#fff6e6', 8); P.can(0.6, 0.02, 0.72, t[0], 0.36 + t[2], t[1], '#1f8ca0', 8); win(P, t[0], 0.75, t[1] + 0.36, 0.2, 0.36, S.glow); });
      stairs(P, 1.2, 2.3, 1.75, 0.38, 3, '#fff6e2', '#ecd9b2'); flag(P, -1.8, 2.1, 0.45, '#f0785c', 0.9, -1);
      [[-2.05, 1.35], [2.1, 1.5], [1.35, 1.95]].forEach(function (p) { P.can(0.09, 0.08, 0.75, p[0], 0, p[1], '#8a6a4a', 6); P.can(0.11, 0.11, 0.1, p[0], 0.55, p[1], '#f6efe0', 6); });
      return { door: [-0.05, 0.38, 1.48, 0.78, 1.16], leaf: '#17697f', crest: [-0.05, 2.06, 1.36, 0.24], moves: [{ at: [-1.35, 0.2, 1.95], make: function (Q) { Q.box(0.8, 0.2, 0.34, 0, 0, 0, '#c8653c'); Q.box(0.04, 0.95, 0.04, 0, 0.15, 0, '#7a5a3a'); Q.poly([[0.05, 0], [0.5, 0], [0.05, 0.85]], 0.03, '#ffffff', 0, 0.28, 0); Q.poly([[-0.05, 0], [-0.34, 0], [-0.05, 0.6]], 0.03, '#f0785c', 0, 0.28, 0); }, step: function (g, t) { g.rotation.z = Math.sin(t * 1.4) * 0.07; g.position.y = Math.sin(t * 1.4 + 1) * 0.04; } }] };
    },
    metal: function (P, S) {
      P.box(4.7, 0.22, 3.5, 0, 0, -0.2, '#59656a'); P.box(4.3, 1.75, 2.7, 0, 0.2, -0.35, '#98a4a5'); P.box(4.36, 0.45, 2.76, 0, 0.2, -0.35, '#56646a'); P.box(4.4, 0.1, 2.8, 0, 1.88, -0.35, CREAM);
      for (var i = 0; i < 4; i++) { P.poly([[-0.53, 0], [0.53, 0], [0.53, 0.78]], 2.86, i % 2 ? '#5f9c88' : '#4a8674', -1.6 + i * 1.07, 1.96, -1.78); P.poly([[-0.53, 0], [0.53, 0.78], [0.53, 0.86], [-0.57, 0.04]], 2.96, '#8fc0aa', -1.6 + i * 1.07, 1.97, -1.83, null, { ink: false }); }
      [[-1.72, 3.9], [1.72, 3.4]].forEach(function (c) { P.can(0.36, 0.27, c[1], c[0], 0.2, -1.25, '#b0573c', 8); P.can(0.4, 0.4, 0.2, c[0], c[1], -1.25, '#e09a5a', 8); P.can(0.38, 0.36, 0.14, c[0], c[1] * 0.72, -1.25, '#e09a5a', 8); [[0, 0.35, 0.3], [0.3, 0.72, 0.36], [0.05, 1.05, 0.26]].forEach(function (b) { P.ball(b[2], c[0] + b[0], c[1] + 0.2 + b[1] * 0.75, -1.25, '#f2f0ea', null, { fine: 1 }); }); });
      [-1.55, 1.55].forEach(function (x) { [-0.24, 0.24].forEach(function (o) { P.box(0.36, 0.62, 0.06, x + o, 0.85, 1.0, CREAM); P.box(0.27, 0.5, 0.08, x + o, 0.91, 1.0, '#ffb45a', null, { glow: 1.15 }); }); });
      P.poly([[-0.95, 0], [0.95, 0], [0.95, 1.75], [0, 2.35], [-0.95, 1.75]], 0.5, '#aab5b4', 0, 0.2, 0.72); doorway(P, 0, 0.22, 1.2, 0.96, 1.3, '#d8803c', '#ff9a3c'); P.box(1.6, 0.14, 0.7, 0, 0, 1.75, '#c9cfc9');
      P.can(0.14, 0.14, 1.5, -2.32, 0.15, 0.7, '#d08048', 8); P.can(0.2, 0.2, 0.14, -2.32, 1.1, 0.7, '#e8a868', 8); P.add(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 8), '#d08048', -2.14, 1.62, 0.7, [0, 0, 1.5708]); P.can(0.2, 0.2, 0.5, 2.25, 0.2, 0.9, '#d08048', 8); P.can(0.24, 0.1, 0.16, 2.25, 0.7, 0.9, '#e8a868', 8);
      return { walk: { w: 1.6, steps: [[2.1, 0.14], [1.4, 0.22]] }, door: [0, 0.22, 1.38, 0.96, 1.24], leaf: '#46545a', crest: [0, 1.98, 1.26, 0.28], moves: [{ at: [0, 2.35, -0.15], make: function (Q) {
        for (var k = 0; k < 14; k++) { var a = k / 14 * 6.2832; Q.add(new THREE.BoxGeometry(0.3, 0.4, 0.26), '#c4cccb', Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0, [0, 0, a + 1.5708]); } Q.add(new THREE.CylinderGeometry(1.36, 1.36, 0.24, 20), '#d3d9d6', 0, 0, 0, [1.5708, 0, 0]); Q.add(new THREE.CylinderGeometry(0.98, 0.98, 0.28, 20), '#7f8c90', 0, 0, 0, [1.5708, 0, 0]); Q.add(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), '#e08a44', 0, 0, 0, [1.5708, 0, 0]);
        [0, 1, 2].forEach(function (n) { Q.add(new THREE.BoxGeometry(1.9, 0.18, 0.3), '#b4bebd', 0, 0, 0, [0, 0, n * 1.0472]); }); }, step: function (g, t) { g.rotation.z = t * 0.16; } }] };
    },
    electric: function (P, S) {
      P.can(2.3, 2.2, 0.24, 0, 0, 0, '#c9c9e4', 8, [0, 0.39, 0]); P.can(1.75, 1.05, 1.5, 0, 0.24, -0.15, '#3c509c', 4, [0, 0.785, 0]); P.can(1.15, 1.1, 0.14, 0, 1.7, -0.15, CREAM, 4, [0, 0.785, 0]);
      [-1, 1].forEach(function (s) { P.box(1.05, 0.85, 1.05, s * 1.72, 0.2, 0.45, '#f3f0fb'); P.can(0.92, 0.3, 0.6, s * 1.72, 1.05, 0.45, '#33479a', 4, [0, 0.785, 0]); win(P, s * 1.72, 0.42, 0.98, 0.26, 0.4, S.glow); P.box(0.04, 0.5, 0.04, s * 1.72, 1.6, 0.45, '#d8b04a'); P.ball(0.1, s * 1.72, 2.14, 0.45, '#ffe04a', null, { glow: 1.2 }); });
      [-0.36, 0.36].forEach(function (x) { P.box(0.1, 2.4, 0.1, x, 1.8, -0.15, '#55609a', [0, 0, x > 0 ? 0.09 : -0.09]); }); for (var i = 0; i < 4; i++) { P.box(0.95, 0.07, 0.07, 0, 2.1 + i * 0.55, -0.12, '#6a78c0', [0, 0, i % 2 ? 0.6 : -0.6]); }
      P.can(0.24, 0.2, 2.5, 0, 1.8, -0.2, '#dcdcf0', 6);
      [[-1.25, 4.3, 0.62], [-0.55, 4.7, 0.72], [0.35, 4.75, 0.74], [1.2, 4.35, 0.64], [-1.75, 4.05, 0.4], [1.75, 4.1, 0.4]].forEach(function (b, k) { P.ball(b[2], b[0], b[1], -0.75, '#a9aee6', [1.05, 0.72, 0.8], { fine: 1, tones: k % 2 ? ['#b7bbee', '#a5aae2'] : ['#959cda', '#a5aae2'] }); });
      [-1, 1].forEach(function (s) { var pts = [[0.16, 0.95], [-0.3, 0.05], [0, 0.05], [-0.2, -0.85], [0.32, 0.22], [0.02, 0.22], [0.36, 0.95]].map(function (p) { return [p[0] * s, p[1]]; }); P.poly(pts, 0.12, '#ffd93a', s * 1.45, 3.1, -0.2, null, { glow: 1.1 }); });
      doorway(P, 0, 0.24, 0.98, 0.76, 1.2, CREAM, '#ffe88a'); stairs(P, 1.2, 2.1, 1.5, 0.24, 2, '#ffffff', '#cfcfe8');
      return { door: [0, 0.24, 1.16, 0.76, 1.14], leaf: '#26357a', crest: [0, 1.84, 0.98, 0.26], moves: [{ at: [0, 0, -0.2], make: function (Q) { [[0.95, 2.25], [0.8, 2.95], [0.66, 3.6]].forEach(function (r) { Q.add(new THREE.TorusGeometry(r[0], 0.1, 5, 18), '#f0b83c', 0, r[1], 0, [1.5708, 0, 0], { ink: false }); Q.add(new THREE.CylinderGeometry(r[0] - 0.08, r[0] - 0.08, 0.05, 18), '#8a6a2c', 0, r[1], 0, null, { ink: false }); }); Q.ball(0.42, 0, 4.4, 0.1, '#ffe04a', null, { fine: 1, glow: 1.2 }); }, step: function (g, t) { g.position.y = Math.sin(t * 1.1) * 0.12; g.rotation.y = t * 0.3; } }] };
    },
    poison: function (P, S) {
      P.can(2.45, 2.4, 0.12, 0, 0, 0, '#6fb88a', 14); P.box(3.6, 0.12, 3.0, 0.1, 0.38, 0, '#b98a58'); for (var i = 0; i < 9; i++) P.box(0.36, 0.05, 3.1, -1.5 + i * 0.4, 0.5, 0, i % 2 ? '#cfa06a' : '#bd8d58'); [[-1.5, 1.35], [0, 1.4], [1.6, 1.35]].forEach(function (p) { P.box(0.16, 0.5, 0.16, p[0], 0, p[1], '#5a4030'); });
      P.add(lathe([[1.32, 0], [1.38, 0.8], [1.24, 1.7], [0.88, 2.5], [0.36, 3.0]], 8), '#c4ecb8', 0.15, 0.55, -0.25, [0, 0.39, 0], { tones: ['#bfeab4', '#bfeab4', '#d9f6cd', '#d9f6cd', '#a9dda6', '#a9dda6'] });
      [[1.4, 0.55, 0.14], [1.4, 1.35, 0.09], [1.26, 2.25, 0.09], [0.9, 3.05, 0.09]].forEach(function (r) { P.can(r[0] + 0.02, r[0] + 0.02, r[2], 0.15, r[1], -0.25, '#4b7a3e', 8, [0, 0.39, 0]); });
      for (i = 0; i < 8; i++) { var a = i * 0.7854 + 0.39; P.add(new THREE.BoxGeometry(0.07, 1.75, 0.07), '#5a8a48', 0.15 + Math.sin(a) * 1.36, 1.45, -0.25 + Math.cos(a) * 1.36, [0, a, 0], { ink: false }); }
      P.can(0.42, 0.34, 0.5, 0.15, 3.5, -0.25, '#8a3f86', 8); P.ball(0.34, 0.15, 4.2, -0.25, '#c06ab4', null, { fine: 1 });
      doorway(P, 0.15, 0.55, 1.02, 0.74, 1.2, '#7a5236', '#e8f59a'); stairs(P, 1.0, 2.35, 1.55, 0.5, 3, '#d8ac74', '#b98a58', 0.15);
      mushroom(P, -1.85, 1.0, 0.82, 1.25, '#8d3f8a'); mushroom(P, 1.95, 1.55, 0.46, 0.62, '#a8529e'); mushroom(P, -1.35, 1.95, 0.28, 0.36, '#c86ab0');
      [[1.75, -0.2, 2.1], [2.05, 0.2, 1.7], [1.6, 0.35, 1.45], [2.2, -0.5, 1.9]].forEach(function (b) { P.can(0.04, 0.03, b[2], b[0], 0.05, b[1], '#6f9a3c', 5, [0, 0, -0.06]); P.can(0.1, 0.1, 0.45, b[0] + b[2] * 0.03, b[2] * 0.82, b[1], '#7a4a2c', 6); });
      return { door: [0.15, 0.55, 1.2, 0.74, 1.14], leaf: '#5a3a2a', crest: [0.15, 2.24, 1.16, 0.28], moves: [{ at: [0.15, 4.5, -0.25], make: function (Q) { [[-0.6, 0.1, 0.18], [0.5, 0.3, 0.14], [0, 0.55, 0.11], [0.85, -0.2, 0.1]].forEach(function (b) { Q.ball(b[2], b[0], b[1], 0.1, '#b8e85a', null, { fine: 1, glow: 1.1 }); }); }, step: function (g, t) { g.position.y = Math.sin(t * 0.8) * 0.16; g.rotation.y = Math.sin(t * 0.3) * 0.5; } }] };
    },
    light: function (P, S) {
      [[4.7, 3.9, '#fff6dc'], [4.2, 3.3, '#f3dca4'], [3.7, 2.7, '#fff6dc']].forEach(function (s, i) { P.box(s[0], 0.22, s[1], 0, i * 0.22, 0.05, s[2]); });
      P.slab(arch(3.3, 3.2), 1.1, '#fdeec4', 0, 0.66, -0.75); P.slab(arch(2.86, 2.95), 0.16, '#f2b544', 0, 0.66, 0.35); P.slab(arch(2.4, 2.7), 0.12, '#fff3d0', 0, 0.66, 0.5); P.slab(arch(2.05, 2.5), 0.08, '#c9822e', 0, 0.66, 0.62);
      P.add(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 18), '#ffd84a', 0, 2.3, 0.78, [1.5708, 0, 0], { glow: 1.15 }); for (var i = 0; i < 10; i++) { var a = i / 10 * 6.2832; P.add(new THREE.BoxGeometry(0.1, 0.24, 0.07), '#ffe894', Math.sin(a) * 0.74, 2.3 + Math.cos(a) * 0.74, 0.74, [0, 0, -a], { glow: 1.1, ink: false }); }
      [-1, 1].forEach(function (s) { P.can(0.5, 0.45, 1.7, s * 1.95, 0.44, 0.35, '#fffaea', 8); P.can(0.52, 0.52, 0.12, s * 1.95, 1.2, 0.35, '#3f93c8', 8); P.can(0.68, 0.02, 0.8, s * 1.95, 2.14, 0.35, '#e08a2e', 8); win(P, s * 1.95, 1.42, 0.78, 0.2, 0.4, '#ffd46a'); });
      doorway(P, 0, 0.66, 0.68, 0.72, 1.02, '#fffaea', '#fff0b0'); P.box(1.1, 0.24, 0.3, 0, 0, 2.05, '#3f93c8'); P.box(1.1, 0.46, 0.3, 0, 0, 1.78, '#4fa3d4');
      return { walk: { w: 1.1, steps: [[2.2, 0.24], [1.93, 0.46], [1.4, 0.66]] }, door: [0, 0.66, 0.86, 0.72, 0.98], leaf: '#e0a03c', crest: [0, 2.3, 0.84, 0.4], moves: [{ at: [0, 2.15, -0.95], make: function (Q) { for (var k = 0; k < 13; k++) { var a = -1.75 + k * 3.5 / 12, L = k % 2 ? 2.45 : 3.05; Q.poly([[-0.2, 1.2], [0.2, 1.2], [0, L]], 0.1, k % 2 ? '#fff0b8' : '#f6b83c', 0, 0, k % 2 ? 0.02 : 0.08, [0, 0, -a], { glow: 1.08 }); } }, step: function (g, t) { g.rotation.z = Math.sin(t * 0.35) * 0.09; } }] };
    },
    shadow: function (P, S) {
      P.can(2.4, 2.3, 0.2, 0, 0, 0, '#8d80bc', 10); P.can(1.5, 1.4, 0.16, 0, 0.2, 0.9, '#c9bfe6', 10); P.can(1.1, 1.0, 0.14, 0, 0.36, 0.95, '#f0e8fb', 10); P.can(2.52, 2.52, 0.07, 0, 0, 0, '#ffd79a', 10, null, { glow: 1.05 });   // lamplight on the ground round the foot
      function hood(x, z, y, s, tones) {
        P.can(0.3 * s, 0.24 * s, y + 0.5, x, 0.1, z, '#3a2c56', 7);
        P.add(lathe([[0.42, -0.12], [0.98, 0], [1.02, 0.5], [0.78, 1.35], [0.4, 2.15], [0.02, 2.95]], 7), '#fff', x, y, z, [0, x, x * -0.05], { scale: [s, s, s], tones: tones, glow: z > -0.06 ? (x ? 1.05 : 1.2) : 0 });   // the front crowns stand clear of the dusk behind them
        // lamplight caught along the fold that faces the square
        if (z > -1) [[0.98, 0, 1.02, 0.5], [1.02, 0.5, 0.78, 1.35], [0.78, 1.35, 0.4, 2.15]].forEach(function (f) { var dz = f[2] - f[0], dy = f[3] - f[1]; P.add(new THREE.BoxGeometry(0.06 * s, Math.hypot(dz, dy) * s, 0.03), '#ffd79a', x, y + (f[1] + f[3]) / 2 * s, z + (f[0] + f[2]) / 2 * s + 0.02, [Math.atan2(dz, dy), 0, 0], { ink: false, glow: 0.95 }); });
      }
      var A = ['#a48fdc', '#a48fdc', '#7b64b8', '#7b64b8', '#5d489a'], B = ['#7c67b6', '#7c67b6', '#5d4a98', '#5d4a98', '#8a75c0'];
      hood(-0.8, -1.15, 1.95, 0.98, B); hood(0.85, -1.2, 1.75, 0.98, B); hood(-1.6, 0, 1.25, 0.8, A); hood(1.6, 0, 1.25, 0.8, A);
      P.can(0.95, 0.78, 1.85, 0, 0.3, -0.05, '#54427f', 8); hood(0, -0.05, 1.85, 1.02, ['#c4b2f0', '#c4b2f0', '#8f79cc', '#8f79cc', '#6d57ae']);
      doorway(P, 0, 0.42, 0.7, 0.76, 1.12, '#d9cdf2', '#ffb648'); [-1, 1].forEach(function (s) { win(P, s * 1.6, 0.62, 0.32, 0.22, 0.4, S.glow); P.box(0.08, 1.15, 0.08, s * 1.12, 0.1, 1.45, '#3a2c56'); P.can(0.16, 0.16, 0.32, s * 1.12, 1.2, 1.45, '#ffb648', 6, null, { glow: 1.25 }); P.can(0.24, 0.03, 0.16, s * 1.12, 1.52, 1.45, '#3a2c56', 6); });
      P.slab(crescent(0.62), 0.12, '#ffd67a', 1.65, 4.3, -1.1, [0, 0, 0.3], { glow: 2 });
      stairs(P, 1.3, 2.3, 1.6, 0.42, 3, '#8f79cc', '#7b64b8'); P.box(1.3, 0.42, 0.85, 0, 0, 1.18, '#8f79cc');
      return { door: [0, 0.42, 0.88, 0.76, 1.08], leaf: '#3a2c60', crest: [0, 2.2, 1.06, 0.3], moves: [{ at: [0.72, 2.0, 0.95], make: function (Q) { Q.box(0.03, 0.4, 0.03, 0, -0.4, 0, '#e0a53c', null, { ink: false }); Q.box(0.3, 0.42, 0.3, 0, -0.82, 0, '#ffb23c', null, { glow: 1.3 }); Q.can(0.28, 0.05, 0.16, 0, -0.42, 0, '#d8963a', 4, [0, 0.785, 0]); }, step: function (g, t) { g.rotation.z = Math.sin(t * 1.2) * 0.18; } }].concat([[-1.12, 1.36, 1.45], [1.12, 1.36, 1.45], [0.72, 1.42, 0.95]].map(function (at, i) {   // the lanterns swell in turn and stay lit while he is there
        return { at: at, glow: true, make: function (Q) { Q.ball(0.27, 0, 0, 0, '#ffd070', null, { fine: 1, glow: 1.5 }); Q.ball(0.4, 0, 0, -0.1, '#ff9f3a', null, { fine: 1, glow: 1 }); }, step: function (g, t, k, near, still) {
          var m = g.userData; if (near && m.since == null) m.since = t; if (!near) m.since = null; var u = !near ? 0 : still ? 1 : Math.max(0, Math.min(1, (t - m.since - i * 0.25) / 0.5)); g.visible = u > 0; g.scale.setScalar(0.4 + 0.6 * u * (2 - u) + (still ? 0 : Math.sin(u * 3.1416) * 0.3)); } };
      })) };
    },
    psychic: function (P, S) {
      P.can(2.3, 2.25, 0.2, 0, 0, 0, '#f6e6f6', 12); P.can(2.05, 2.0, 0.72, 0, 0.2, -0.05, '#c69ade', 12); P.can(2.12, 2.12, 0.12, 0, 0.9, -0.05, '#fff2fa', 12);
      P.add(new THREE.IcosahedronGeometry(1.86, 1), '#fff', 0, 0.92, -0.05, [0, 0.3, 0], { tones: ['#f3a6d6', '#c69af0', '#fbd3ec', '#a9a2f4', '#e88cc8', '#ffe3f4', '#8fc6ea', '#d8b2f4'] });
      P.can(0.07, 0.05, 0.55, 0, 2.72, -0.05, '#d8b04a', 6); P.slab(crescent(0.5), 0.12, '#ffd36a', 0, 3.75, -0.1, [0, 0, 0.35], { glow: 1.1 });
      P.box(1.35, 1.35, 0.8, 0, 0.2, 1.5, '#f3e2f7'); P.poly([[-0.85, 0], [0.85, 0], [0, 0.7]], 0.95, '#7f8ee6', 0, 1.55, 1.05);
      doorway(P, 0, 0.22, 1.86, 0.7, 1.08, '#ffffff', '#ffdf9a'); [-1, 1].forEach(function (s) { win(P, s * 1.2, 0.4, 1.62, 0.22, 0.36, S.glow, [0, s * 0.62, 0]); P.add(new THREE.OctahedronGeometry(0.3), '#fff', s * 1.95, 0.75, 1.35, null, { scale: [0.8, 1.4, 0.8], tones: ['#2faea4', '#6fd4c8', '#a6ece2', '#2faea4'] }); P.can(0.2, 0.26, 0.3, s * 1.95, 0.1, 1.35, '#d9b8ea', 6); });
      stairs(P, 1.2, 2.75, 2.3, 0.22, 2, '#ffffff', '#e9d2f0'); P.box(1.2, 0.22, 0.4, 0, 0, 2.1, '#ffffff');
      return { door: [0, 0.22, 2.04, 0.7, 1.04], leaf: '#8a4fb4', crest: [0, 1.82, 2.02, 0.22], moves: [{ at: [0, 3.1, 0], make: function (Q) { [[-1.75, 0.35, 0.3, 0.4], [1.8, 0.1, 0.3, 0.46], [-1.3, 1.15, -0.3, 0.3], [1.25, 1.1, -0.3, 0.32]].forEach(function (d, i) { Q.add(new THREE.OctahedronGeometry(d[3]), '#fff', d[0], d[1], d[2], [0, i, 0.2], { scale: [0.68, 1.2, 0.68], tones: i % 2 ? ['#9a8cf0', '#c3b8fa', '#7f70e0', '#b0a4f6'] : ['#f3a6d6', '#fbd3ec', '#e07ebc', '#f7bce0'] }); }); }, step: function (g, t) { g.position.y = Math.sin(t * 0.9) * 0.16; g.rotation.y = Math.sin(t * 0.25) * 0.35; } }] };
    },
    undead: function (P, S) {
      P.can(2.45, 2.3, 0.24, 0, 0, 0, '#a59caf', 10); P.can(1.75, 1.7, 0.14, 0, 0.24, 0.05, '#d3cad6', 10);
      [[-1.05, 0.75], [1.05, 0.75], [-1.05, -0.85], [1.05, -0.85]].forEach(function (p) { P.box(0.26, 2.75, 0.26, p[0], 0.3, p[1], '#54465f', [0, 0, p[0] > 0 ? 0.07 : -0.07]); });
      P.box(2.5, 0.18, 0.2, 0, 1.55, 0.78, '#6a5a74'); P.box(2.6, 0.2, 1.4, 0, 3.1, -0.2, CREAM); [-1, 1].forEach(function (s) { P.box(0.16, 1.0, 0.14, s * 0.72, 2.25, 0.78, '#6a5a74', [0, 0, s * 0.75]); });
      P.poly([[-1.75, 0], [1.75, 0], [0, 1.15]], 1.5, '#3f6670', 0, 3.3, -0.95); P.poly([[-1.82, -0.02], [-1.62, -0.02], [0, 1.04], [1.62, -0.02], [1.82, -0.02], [0, 1.22]], 0.12, CREAM, 0, 3.3, 0.52); P.box(0.4, 0.05, 0.6, -0.9, 3.78, 0.1, '#b98d58', [0, 0, 0.58]); P.box(0.34, 0.05, 0.5, 0.75, 3.9, -0.3, '#8c7f9c', [0, 0, -0.58]);
      P.ball(0.17, 0, 4.58, -0.2, '#f0c04a', null, { fine: 1 });
      P.box(1.7, 1.25, 0.6, 0, 0.36, 1.05, '#d6cddc'); P.box(1.84, 0.12, 0.72, 0, 1.6, 1.05, '#f0e9f2'); doorway(P, 0, 0.36, 1.3, 0.72, 1.02, '#8d8199', '#ffc67a');
      [[-1.85, 1.35, 0.42, 0.75], [-1.4, 1.75, 0.34, 0.55], [1.5, 1.7, 0.36, 0.6], [1.95, 1.2, 0.44, 0.8], [2.1, 0.5, 0.36, 0.6], [2.0, -0.5, 0.4, 0.7]].forEach(function (s, i) { P.slab(arch(s[2], s[3]), 0.18, i % 2 ? '#e2dae6' : '#c9bfd0', s[0], 0.12, s[1], [0, i * 0.4 - 0.8, i % 2 ? 0.08 : -0.06]); P.can(0.07, 0.1, 0.06, s[0] + 0.05, 0.12, s[1] + 0.32, '#e08a3c', 6, null, { glow: 1.2, ink: false }); });
      P.can(0.26, 0.14, 2.3, -1.95, 0.1, -0.4, '#7a6c80', 6, [0, 0, 0.05]); [[-0.6, 0.3, 1.0, 1.95], [0.55, -0.25, 0.9, 2.1], [-0.25, 0.1, 1.0, 2.3], [-0.9, 0.35, 0.6, 1.6]].forEach(function (b) { P.can(0.09, 0.03, b[2], -1.95 - b[1], b[3], -0.4, '#7a6c80', 5, [0, 0, -b[0] * 1.15]); });
      [[-1.55, 3.0], [-2.35, 2.95], [-1.9, 3.35]].forEach(function (l) { P.ball(0.2, l[0], l[1], -0.35, '#e0a05a'); });
      return { walk: { w: 1.3, steps: [[2.4, 0.24], [1.72, 0.36]] }, door: [0, 0.36, 1.48, 0.72, 0.98], leaf: '#4d5f68', crest: [0, 1.62, 1.44, 0.26], moves: [{ at: [0, 3.05, 0.45], make: function (Q) { Q.box(0.1, 0.25, 0.1, 0, -0.25, 0, '#54465f'); Q.add(lathe([[0.02, 0.98], [0.34, 0.94], [0.44, 0.7], [0.5, 0.35], [0.74, 0]], 12), '#e6b648', 0, -1.2, 0, null, { tones: ['#f0c65c', '#f0c65c', '#d8a03c', '#d8a03c'] }); Q.can(0.78, 0.78, 0.09, 0, -1.26, 0, '#f6d880', 12); Q.ball(0.15, 0, -1.34, 0, '#8a5a2c'); }, notice: 1.6, shown: true, step: function (g, t, k) { g.rotation.z = Math.sin(t * 1.0) * 0.13 + (k < 0 ? 0 : Math.sin(k * 12.566) * 0.42 * (1 - k)); } }] };
    }
  };

  /**
   * The realm's landmark at (x, z), turned by `yaw` to face its square. Registered like any building, so it folds up with
   * the town and fades when Bob walks behind; its doors open when he comes near, as the arena's did.
   */
  function landmark(world, id, x, z, yaw, defId, step) {
    var P = new Card(), S = STYLE[id], made = LANDMARKS[id](P, S), g = new THREE.Group(), parts = [], dr = made.door;
    g.position.set(x, 0, z); g.rotation.y = yaw || 0; if (yaw) g.scale.setScalar(0.92); world.scene.add(g); g.updateMatrixWorld(true);
    var body = P.mesh(g); body.name = 'landmark-' + id; parts.push(body);
    if (made.crest && made.crest[3] > 0.1 && root.CampaignEmblems) {
      var face = badge(world, id, made.crest[3]);
      face.position.set(made.crest[0], made.crest[1], made.crest[2] + 0.03); face.name = 'emblem-disc'; g.add(face); parts.push(face);
    }
    var hinges = [-1, 1].map(function (s) {
      var h = new THREE.Group(), Q = new Card(), w = dr[3] / 2, H = dr[4]; h.position.set(dr[0] + s * w, dr[1], dr[2] + 0.02); g.add(h);
      var pts = [[0, 0], [-s * w, 0], [-s * w, H]], k; for (k = 1; k <= 5; k++) { var a = k / 5 * 1.5708; pts.push([-s * w + s * w * Math.sin(a), H - w + w * Math.cos(a)]); }
      if (s > 0) pts.reverse();
      Q.poly(pts, 0.05, made.leaf, 0, 0, 0); Q.ball(0.05, -s * w * 0.75, H * 0.45, 0.07, '#ffd56a', null, { glow: 1.2 });
      var leaf = Q.mesh(h); leaf.castShadow = false; parts.push(leaf);
      return { g: h, sign: s };
    });
    var at = new THREE.Vector3(dr[0], 0, dr[2] + 0.6).applyMatrix4(g.matrixWorld);
    var leaves = { hinges: hinges, x: at.x, z: at.z, open: 0, reach: step && step.shut ? 0 : 3.6, swing: 2.5 };
    world.doors.push(leaves);
    (made.moves || []).forEach(function (mv) {
      var home = new THREE.Group(), Q = new Card(); home.position.set(mv.at[0], mv.at[1], mv.at[2]); g.add(home);
      mv.make(Q); var m = Q.mesh(home); m.name = 'landmark-move'; parts.push(m);
      if (mv.notice || mv.glow) home.visible = !!mv.shown;
      world.cityMoves.push({ g: home, home: home.position.clone(), step: mv.step, notice: mv.notice, glow: mv.glow, door: { x: at.x, z: at.z + 0.6 } });
    });
    world.circles.push({ x: x, z: z, r: 2.4 });
    var e = world._register({ id: defId }, parts, [x - 2.4, z - 2.3, x + 2.4, z + 2.3, 5.1], [x, z + 3.1]);
    e.landmark = id;
    if (step) {   // the temple's door, at the head of its steps, and the steps themselves (campaign-hd-map.js walks Bob up them)
      var sill = new THREE.Vector3(dr[0], 0, dr[2]).applyMatrix4(g.matrixWorld), F = made.walk || P.flight, sin = Math.sin(yaw || 0), cos = Math.cos(yaw || 0);
      var ramp = { host: e, x: x, z: z, sin: sin, cos: cos, k: g.scale.x, mid: dr[0], half: F.w / 2 - 0.14, top: dr[2], foot: F.steps[0][0], steps: F.steps.concat([[dr[2] + 0.2, dr[1]]]) };
      // The path at their foot runs on to ground he can already stand on: a town on the water has none right by the steps.
      for (ramp.end = ramp.foot + 0.45; ramp.end < ramp.foot + 2.4; ramp.end += 0.15) { var q = world.rampSpot(ramp, 0, ramp.end); if (!world.isBlocked(q[0], q[1])) break; }
      ramp.end += 0.3;
      world.ramps.push(ramp);
      var way = world._register(step, [], [sill.x - 0.6, sill.z - 0.2, sill.x + 0.6, sill.z + 0.4, 1.9], [sill.x + sin * 0.3, sill.z + cos * 0.3]);
      way.approachX = sill.x + sin * 0.3; way.approachZ = sill.z + cos * 0.3; way.ramp = ramp;   // at the head of the steps, inside the walls' own circle
      way.host = e; way.walkIn = true; way.disabled = !!step.shut; way.door = leaves; way.halfW = dr[3] / 2;
    }
    return e;
  }

  var NEAR = 3, REST = 8;   // tiles from a landmark's doorstep at which it notices Bob, and the seconds before it does so again
  /**
   * Small movements, one per landmark. Three also notice Bob (`notice`: how many seconds it lasts) when he steps up to the
   * door: step gets k, 0 to 1 through that moment, or -1. Under reduced motion only a `glow` piece may change, at once.
   */
  function step(world, now) {
    var t = now / 1000, still = world._still, bob = world.actors.player && world.actors.player.mesh.position;
    (world.cityMoves || []).forEach(function (m) {
      if (still && !m.glow) return;
      var k = -1, near = !!bob && !!m.door && Math.hypot(bob.x - m.door.x, bob.z - m.door.z) < NEAR;
      if (m.notice) {
        if (near && !m.near && (m.at == null || t - m.at > REST)) m.at = t;
        if (m.at != null && t - m.at < m.notice) k = (t - m.at) / m.notice;
      }
      m.near = near;
      var p = m.g.position; p.set(0, 0, 0); m.step(m.g, t, k, near, still); p.add(m.home);
    });
  }


  // ---- houses ------------------------------------------------------------------------------------------------------
  /** A pitched roof with its ridge running east-west, in overlapping rows of card on the side the camera sees. */
  function pitched(P, w, d, y, rise, tones, over) {
    var hw = w / 2 + over, hd = d / 2 + over, len = Math.hypot(hd, rise), a = Math.atan2(rise, hd), n = Math.max(3, Math.round(len / 0.42)), i;
    P.poly([[-hd, 0], [hd, 0], [0, rise]], hw * 2, tones[0], -hw, y, 0, [0, Math.PI / 2, 0]);
    for (i = 0; i < n; i++) { var t = (i + 0.5) / n; P.add(new THREE.BoxGeometry(hw * 2 + 0.06, 0.05, len / n * 1.12), i % 2 ? mix(tones[1], '#ffffff', 0.13) : tones[0], 0, y + rise * t + 0.06, hd * (1 - t) + 0.03, [a, 0, 0]); }
    P.box(hw * 2 + 0.1, 0.1, 0.16, 0, y + rise - 0.02, 0, CREAM);
    [-1, 1].forEach(function (s) { P.add(new THREE.BoxGeometry(0.07, 0.12, len + 0.06), CREAM, s * hw, y + rise / 2 + 0.05, hd / 2, [a, 0, 0], { ink: false }); });
  }
  var ROOF = {
    flat: function (P, S, w, d, y) {
      P.box(w + 0.3, 0.3, d + 0.3, 0, y, 0, S.roof[0]); P.box(w + 0.02, 0.06, d + 0.02, 0, y + 0.28, 0, '#c98a5e'); P.box(w + 0.36, 0.07, d + 0.36, 0, y - 0.03, 0, CREAM);
      if (w > 2) { P.box(w * 0.46, 0.75, d * 0.55, -w * 0.16, y + 0.3, -d * 0.12, S.wall); P.box(w * 0.46 + 0.24, 0.2, d * 0.55 + 0.24, -w * 0.16, y + 1.05, -d * 0.12, S.roof[1]); win(P, -w * 0.16, y + 0.45, -d * 0.12 + d * 0.275 + 0.02, 0.26, 0.4, S.glow); }
      P.can(0.24, 0.18, 0.9, w * 0.3, y + 0.3, -d * 0.15, '#8f4a38', 7); P.can(0.16, 0.12, 0.08, w * 0.3, y + 1.18, -d * 0.15, '#ff8a2e', 7, null, { glow: 1.0, ink: false });
    },
    round: function (P, S, w, d, y) {
      var r = d / 2 + 0.3; P.add(new THREE.CylinderGeometry(r, r, w + 0.5, 12, 1, false, 0, Math.PI), S.roof[0], 0, y - 0.04, 0, [0, 0, Math.PI / 2], { tones: [S.roof[0], S.roof[0], S.roof[1], S.roof[1]] });
      [[-0.3, 0.55], [0.12, 0.72], [0.34, 0.4]].forEach(function (m, i) { P.ball(0.36 - i * 0.05, w * m[0], y + r * m[1] + 0.06, r * Math.sqrt(1 - m[1] * m[1]) * 0.96, S.leaf[i % 2], [1.5, 0.5, 1]); });
      [-1, 1].forEach(function (s) { P.can(0.26, 0.1, 0.7, s * (w / 2 + 0.06), 0, d / 2, S.dado, 5, [0, 0, s * 0.35]); });
    },
    steep: function (P, S, w, d, y) {
      var rise = Math.min(1.9, d * 0.55); pitched(P, w, d, y, rise, S.roof, 0.28); pitched(P, w - 0.1, d * 0.42, y + rise * 0.56, rise * 0.5, ['#f8fcff', '#e6f1f9'], 0.18);
      for (var i = 0; i < Math.round(w * 2); i++) { var ic = 0.24 + (i % 3) * 0.08; P.can(0.005, 0.05, ic, -w / 2 + 0.25 + i * 0.5, y - 0.02 - ic, d / 2 + 0.26, '#d9f0fb', 4, null, { ink: false }); }
    },
    sail: function (P, S, w, d, y) {
      pitched(P, w, d, y, Math.min(1.1, d * 0.34), S.roof, 0.26); if (w < 2) return;
      P.can(0.05, 0.04, 1.9, w * 0.34, y + 0.4, 0.1, S.wood, 5); P.poly([[0, 0], [0, 1.3], [-1.15, 0.12]], 0.04, S.cloth, w * 0.34 - 0.05, y + 0.85, 0.1); P.poly([[0, 0.06], [0, 0.45], [-1.0, 0.15]], 0.05, CREAM, w * 0.34 - 0.05, y + 0.85, 0.12, null, { ink: false });
    },
    shell: function (P, S, w, d, y) {
      P.add(new THREE.CylinderGeometry(0.35, 0.7072, 1.15, 4, 1, false, Math.PI / 4), S.roof[0], 0, y + 0.57, 0, null, { scale: [w + 0.55, 1, d + 0.55] }); P.box(w + 0.56, 0.08, d + 0.56, 0, y - 0.04, 0, CREAM);
      [0.25, 0.5, 0.75].forEach(function (t, k) { var q = 1 - t * 0.505; P.box((w + 0.55) * q + 0.07, 0.07, (d + 0.55) * q + 0.07, 0, y + 1.15 * t - 0.05, 0, k % 2 ? S.roof[0] : S.roof[1]); });
      for (var i = 0; i < 5; i++) { var a = (i - 2) * 0.5; P.add(new THREE.BoxGeometry(0.24, 0.62, 0.06), i % 2 ? '#fde7d6' : S.cloth, Math.sin(a) * 0.36, y + 0.42 + Math.cos(a) * 0.36, d * 0.42 + 0.02, [-0.35, 0, -a], { ink: i % 2 === 0 }); }
    },
    saw: function (P, S, w, d, y) {
      var n = Math.max(2, Math.round(w / 1.15)), t = w / n, i; for (i = 0; i < n; i++) { P.poly([[-t / 2, 0], [t / 2, 0], [t / 2, 0.72]], d + 0.16, S.roof[i % 2], -w / 2 + t * (i + 0.5), y, -d / 2 - 0.08); P.box(0.07, 0.6, d * 0.8, -w / 2 + t * (i + 1), y + 0.04, 0, '#ffcf8a', null, { ink: false }); }
      P.box(w + 0.16, 0.1, d + 0.16, 0, y - 0.06, 0, CREAM); if (w > 2) { P.can(0.2, 0.17, 1.5, -w * 0.32, y, -d * 0.3, S.cloth, 8); P.can(0.25, 0.25, 0.12, -w * 0.32, y + 1.42, -d * 0.3, '#f0b47c', 8); }
    },
    hip: function (P, S, w, d, y) {
      P.add(new THREE.CylinderGeometry(0.16, 0.7072, 1.3, 4, 1, false, Math.PI / 4), S.roof[0], 0, y + 0.65, 0, null, { scale: [w + 0.5, 1, d + 0.5] }); P.box(w + 0.52, 0.09, d + 0.52, 0, y - 0.04, 0, CREAM); P.box(w * 0.3, 0.1, d * 0.3, 0, y + 1.28, 0, S.roof[1]);
      P.box(0.05, 0.75, 0.05, 0, y + 1.35, 0, '#d8b04a'); P.ball(0.15, 0, y + 2.18, 0, '#ffe04a', null, { glow: 0.9, fine: 1 }); if (w > 2) [-1, 1].forEach(function (s) { P.add(new THREE.TorusGeometry(0.16, 0.035, 4, 9), '#f0b83c', 0, y + 1.62 + s * 0.12, 0, [1.57, 0, 0], { ink: false }); });
    },
    cap: function (P, S, w, d, y) {
      P.add(new THREE.SphereGeometry(1, 10, 4, 0, 6.2832, 0, 1.5708), S.roof[0], 0, y - 0.06, 0, [0, 0.3, 0], { scale: [w * 0.66, 1.25, d * 0.72], tones: [S.roof[0], S.roof[0], S.roof[1], S.roof[1]] }); P.add(new THREE.CylinderGeometry(1, 0.86, 0.1, 10), '#ecd9bf', 0, y - 0.08, 0, [0, 0.3, 0], { scale: [w * 0.64, 1, d * 0.7] });
      [[-0.32, 0.55, 0.62], [0.12, 0.85, 0.42], [0.36, 0.5, 0.66], [-0.08, 0.45, 0.85]].forEach(function (q, i) { P.ball(0.2 + (i % 2) * 0.07, q[0] * w * 0.9, y + q[1] * 1.1, q[2] * d * 0.62, '#fff2dc', [1.1, 0.7, 0.9]); });
    },
    barrel: function (P, S, w, d, y) {   // half-round gables face the street, one or two to a house
      var n = w > 3.4 ? 2 : 1, t = w / n, i; for (i = 0; i < n; i++) { var x = -w / 2 + t * (i + 0.5), r = t / 2 + 0.12, s = new THREE.Shape(), k = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI, false); k.absarc(0, 0, r - 0.2, 0, Math.PI, false);
        P.slab(s, d + 0.3, S.roof[i % 2], x, y - 0.05, -d / 2 - 0.1, null, { scale: [1, 0.86, 1] }); P.slab(k, 0.06, S.wall, x, y - 0.03, d / 2 + 0.2, null, { scale: [1, 0.86, 1] });
        for (var j = 0; j < 5; j++) { var a = 0.45 + j * 0.56; P.add(new THREE.BoxGeometry(0.1, r * 0.36, 0.05), S.dado, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.43, d / 2 + 0.27, [0, 0, a - 1.5708], { ink: false }); } P.ball(r * 0.22, x, y + 0.02, d / 2 + 0.24, '#ffd84a', [1, 1, 0.4], { glow: 0.9, fine: 1 }); }
      P.box(w + 0.24, 0.1, d + 0.24, 0, y - 0.08, 0, CREAM);
    },
    hood: function (P, S, w, d, y) {
      var h = w * 0.36 + 0.7, hw = w / 2 + 0.34; P.poly([[-hw, -0.12], [hw, -0.12], [hw * 0.52, h * 0.5], [0, h], [-hw * 0.52, h * 0.5]], d + 0.5, S.roof[0], 0, y, -d / 2 - 0.15);
      P.poly([[-hw + 0.3, -0.04], [hw - 0.3, -0.04], [hw * 0.46, h * 0.42], [0, h * 0.84], [-hw * 0.46, h * 0.42]], 0.05, S.wall, 0, y, d / 2 + 0.36); P.slab(crescent(Math.min(0.3, w * 0.09)), 0.05, S.glow, 0, y + h * 0.4, d / 2 + 0.42, [0, 0, 0.3], { glow: 0.9, ink: false });
      P.ball(0.42, -hw * 0.62, y + h * 0.42, 0.2, S.leaf[0], [1.2, 0.6, 1.4]); P.ball(0.34, hw * 0.66, y + h * 0.36, -0.3, S.leaf[2], [1.2, 0.6, 1.4]);
    },
    fold: function (P, S, w, d, y) {
      var n = w > 2 ? 2 : 1, t = w / n, i; for (i = 0; i < n; i++) { var h = 1.5 - i * 0.35, x = -w / 2 + t * (i + 0.5), A = S.roof[i], B = mix(S.roof[i], '#ffffff', 0.4); P.add(new THREE.ConeGeometry(0.7072, h, 4, 1, false, Math.PI / 4), '#fff', x, y + h / 2, 0, null, { scale: [t + 0.36, 1, d + 0.46], tones: [A, B, B, A, A, B, B, A] }); P.ball(0.12, x, y + h + 0.08, 0, '#ffd36a', null, { glow: 0.9 }); }
      P.box(w + 0.4, 0.09, d + 0.46, 0, y - 0.05, 0, '#ffffff');
    },
    crooked: function (P, S, w, d, y) {
      pitched(P, w, d, y, Math.min(1.5, d * 0.45), S.roof, 0.3); P.box(0.55, 0.06, 0.5, -w * 0.22, y + 0.5, d * 0.32, '#b98d58', [0.55, 0.1, 0]); if (w > 2) P.box(0.45, 0.06, 0.42, w * 0.24, y + 0.78, d * 0.2, '#8c7f9c', [0.55, -0.12, 0]);
      P.box(0.34, 1.1, 0.34, w * 0.3, y + 0.35, -d * 0.12, '#a59cab', [0, 0, 0.09]); P.box(0.46, 0.08, 0.46, w * 0.3 - 0.1, y + 1.42, -d * 0.12, CREAM, [0, 0, 0.09]);
    }
  };
  function awning(P, S, w, x, y, z, cloth, dep) {
    var n = Math.max(5, Math.round(w / 0.28)), t = w / n;
    for (var i = 0; i < n; i++) { var c = i % 2 ? '#fff6e4' : cloth, ax = x - w / 2 + t * (i + 0.5); P.add(new THREE.BoxGeometry(t, 0.05, dep), c, ax, y, z + dep / 2, [0.42, 0, 0], { ink: false }); P.add(new THREE.CylinderGeometry(t * 0.5, t * 0.5, 0.05, 8), c, ax, y - dep * 0.21 - 0.08, z + dep * 0.96, [1.5708, 0, 0], { ink: false }); }
  }

  /** One house, same footprint and door as World3D._house, in the realm's own build. */
  function house(world, def) {
    var S = def.style || STYLE[world.L.cityId], P = new Card(), w = def.w, d = def.d, big = w > 2, H = big ? 1.75 : 1.05, cx = def.x + w / 2, cz = def.z + d / 2, f = d / 2, i;
    var doorX = big ? def.x + (def.door != null ? def.door : Math.floor(w / 2)) + 0.5 - cx : 0;
    P.box(w, H, d, 0, 0, 0, S.wall); P.box(w + 0.08, big ? 0.42 : 0.26, d + 0.08, 0, 0, 0, S.dado); P.box(w + 0.05, 0.08, d + 0.05, 0, H * 0.62, 0, mix(S.wall, S.dado, 0.35), null, { ink: false });
    [-1, 1].forEach(function (s) { P.box(0.14, H, 0.14, s * w / 2, 0, f, S.house === 'crooked' || S.house === 'round' ? S.wood : mix(S.dado, S.wall, 0.25)); });
    if (S.house === 'cap' && big) for (i = 0; i < 4; i++) P.box(0.14, 0.5, 0.12, -w / 2 + 0.2 + i * (w - 0.4) / 3, 0, f + 0.08, S.wood);
    doorway(P, doorX, 0, f, big ? 0.72 : 0.42, big ? 1.12 : 0.68, CREAM, def.service ? S.glow : S.cloth); if (!def.service) P.ball(0.05, doorX + (big ? 0.2 : 0.1), big ? 0.5 : 0.3, f + 0.2, '#ffd56a', null, { glow: 0.9 });
    var spots = big ? [-w / 2 + 0.62, w / 2 - 0.62] : []; if (w >= 4.6) spots.push(-w / 2 + 1.35);
    spots.forEach(function (x, k) { if (Math.abs(x - doorX) < 0.78) return; win(P, x, 0.68, f + 0.02, 0.44, 0.66, S.glow); P.box(0.62, 0.13, 0.2, x, 0.5, f + 0.13, S.wood); for (var j = 0; j < 4; j++) P.ball(0.085, x - 0.22 + j * 0.15, 0.68, f + 0.16, [S.leaf[0], S.cloth, S.leaf[2], S.goods[1]][(j + k) % 4]); });
    ROOF[S.house](P, S, w, d, H);
    if (def.awning) {   // the shop, broker and trader: a striped awning and a hanging sign
      var c = def.service === 'shop' ? S.cloth : def.service === 'broker' ? S.roof[1] : S.goods[0]; awning(P, S, 1.5, doorX, H * 0.86, f + 0.06, c, 0.62);
      var sx = doorX + (doorX > 0 ? -1.05 : 1.05); P.box(0.5, 0.05, 0.05, sx, H * 0.95, f + 0.25, S.wood); P.box(0.52, 0.4, 0.06, sx, H * 0.95 - 0.48, f + 0.32, CREAM); shopIcon(P, S, def.service, sx, H * 0.95 - 0.28, f + 0.39);
    }
    var g = P.mesh(world.scene); g.position.set(cx, 0, cz); g.name = 'city-house';
    world._solidRect(def.x, def.z, def.x + w, def.z + d);
    return world._register(def, [g], [def.x, def.z, def.x + w, def.z + d, H + 1.4], [def.x + (big ? Math.floor(w / 2) + 0.5 : w / 2), def.z + d + 0.45]);
  }
  function shopIcon(P, S, kind, x, y, z) {
    var o = { ink: false };
    if (kind === 'shop') { P.can(0.08, 0.13, 0.15, x, y - 0.11, z - 0.02, S.cloth, 6, null, o); P.add(new THREE.TorusGeometry(0.08, 0.018, 4, 8, 3.14), S.wood, x, y + 0.04, z, null, o); }
    else if (kind === 'broker') { P.add(new THREE.BoxGeometry(0.28, 0.18, 0.03), S.dado, x, y, z, [0, 0, 0.12], o); P.ball(0.045, x + 0.05, y, z + 0.03, S.cloth); }
    else { P.box(0.03, 0.24, 0.03, x, y - 0.12, z, S.dado, null, o); P.box(0.3, 0.03, 0.03, x, y + 0.09, z, S.dado, null, o); [-1, 1].forEach(function (s) { P.can(0.03, 0.075, 0.05, x + s * 0.13, y - 0.05, z, '#d8a03c', 6, null, o); }); }
  }

  // ---- the paved square --------------------------------------------------------------------------------------------
  /** Each square has its own outline and its own inlay, drawn in tiles from the seal's middle. */
  function plazaTex(id) {
    var N = 704, c = document.createElement('canvas'), g; c.width = c.height = N; g = c.getContext('2d');
    var u = N / (PLAZA_R * 2 + 0.1), S = STYLE[id].plaza, A = S[0], B = S[1], L = S[2], K = S[3], r = rng(id.length * 131 + id.charCodeAt(0)), i, j, a;
    g.translate(N / 2, N / 2); g.scale(u, u);
    function ring(rad, w, color) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.stroke(); }
    function outline(k) {
      var n = 96; g.beginPath();
      for (i = 0; i <= n; i++) {
        a = i / n * 6.28319; var R = PLAZA_R;
        if (id === 'fire') R *= Math.cos(0.3927) / Math.cos((a + 0.3927) % 0.7854 - 0.3927);
        else if (id === 'ice') R *= Math.cos(0.5236) / Math.cos((a + 0.5236) % 1.0472 - 0.5236) * 1.1;
        else if (id === 'metal') R -= Math.floor(i / 4) % 2 ? 0.26 : 0;
        else if (id === 'light') R -= Math.abs(Math.sin(a * 8)) * 0.24;
        else if (id === 'water') R -= (1 - Math.abs(Math.sin(a * 6))) * 0.26;
        else if (id === 'earth') R -= 0.1 + Math.sin(a * 5) * 0.09;
        else if (id === 'wind') R -= 0.12 + Math.sin(a * 3 + 0.6) * 0.12;
        else if (id === 'psychic') R *= Math.min(1, 0.84 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))));
        else if (id === 'poison') R -= Math.abs(Math.cos(a * 7)) * 0.13;
        else if (id === 'undead') R -= (i % 6 < 3 ? 0.12 : 0) + 0.04;
        else if (id === 'electric') R *= Math.cos(0.3927) / Math.cos(a % 0.7854 - 0.3927) * 1.02;
        R = Math.min(R, PLAZA_R + 0.04) * k; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R);
      }
      g.closePath();
    }
    outline(1); g.fillStyle = CREAM; g.fill(); outline(0.965); g.fillStyle = L; g.fill(); outline(0.925); g.fillStyle = K; g.fill(); outline(0.87); g.fillStyle = L; g.fill(); outline(0.85); g.fillStyle = A; g.fill();
    g.save(); outline(0.845); g.clip();
    function wedge(a0, a1, r0, r1, color) { g.fillStyle = color; g.beginPath(); g.arc(0, 0, r1, a0, a1); g.arc(0, 0, r0, a1, a0, true); g.closePath(); g.fill(); }
    if (id === 'fire') for (i = 0; i < 16; i++) { a = i / 16 * 6.28319; var fr = i % 2 ? 2.35 : 2.7; g.fillStyle = i % 2 ? B : '#e8a868'; g.beginPath(); g.moveTo(Math.cos(a - 0.17) * 1.5, Math.sin(a - 0.17) * 1.5); g.quadraticCurveTo(Math.cos(a - 0.3) * 2.2, Math.sin(a - 0.3) * 2.2, Math.cos(a + 0.05) * fr, Math.sin(a + 0.05) * fr); g.quadraticCurveTo(Math.cos(a + 0.02) * 2.0, Math.sin(a + 0.02) * 2.0, Math.cos(a + 0.17) * 1.5, Math.sin(a + 0.17) * 1.5); g.fill(); }
    else if (id === 'earth') { for (i = 0; i < 6; i++) ring(1.55 + i * 0.2, 0.1, i % 2 ? '#c39c62' : B); for (i = 0; i < 11; i++) { a = i / 11 * 6.28 + 0.2; g.strokeStyle = L; g.lineWidth = 0.035; g.beginPath(); g.moveTo(Math.cos(a) * 1.5, Math.sin(a) * 1.5); g.lineTo(Math.cos(a + 0.06) * 2.7, Math.sin(a + 0.06) * 2.7); g.stroke(); g.fillStyle = K; g.beginPath(); g.ellipse(Math.cos(a + 0.28) * 2.15, Math.sin(a + 0.28) * 2.15, 0.19, 0.09, a + 0.28, 0, 7); g.fill(); } }
    else if (id === 'ice') for (i = -7; i <= 7; i++) for (j = -7; j <= 7; j++) { var hx = (i + (Math.abs(j) % 2) * 0.5) * 0.62, hy = j * 0.54; g.fillStyle = [A, B, '#cfe1ef', '#f7fbfe'][Math.floor(r() * 4)]; g.beginPath(); for (var k = 0; k < 6; k++) g[k ? 'lineTo' : 'moveTo'](hx + Math.sin(k * 1.0472) * 0.35, hy + Math.cos(k * 1.0472) * 0.35); g.closePath(); g.fill(); g.strokeStyle = '#8fb2cf'; g.lineWidth = 0.02; g.stroke(); }
    else if (id === 'wind') for (i = 0; i < 9; i++) { a = i / 9 * 6.28319; g.strokeStyle = i % 3 ? B : '#8fc4b8'; g.lineWidth = i % 3 ? 0.3 : 0.2; g.lineCap = 'round'; g.beginPath(); for (j = 0; j <= 14; j++) { var q = j / 14, ra = 1.5 + q * 1.35, an = a + q * 1.5; g[j ? 'lineTo' : 'moveTo'](Math.cos(an) * ra, Math.sin(an) * ra); } g.stroke(); }
    else if (id === 'water') for (j = 6; j >= 0; j--) for (i = 0; i < 26; i++) { a = (i + (j % 2) * 0.5) / 26 * 6.28319; var w = 1.45 + j * 0.22; g.fillStyle = (i + j) % 3 ? (j % 2 ? '#d9f0ea' : A) : B; g.beginPath(); g.arc(Math.cos(a) * w, Math.sin(a) * w, 0.05 + w * 0.125, 0, 7); g.fill(); g.strokeStyle = '#7fbfc4'; g.lineWidth = 0.018; g.stroke(); }
    else if (id === 'metal') for (i = 0; i < 12; i++) { wedge(i / 12 * 6.28319 + 0.02, (i + 1) / 12 * 6.28319 - 0.02, 1.5, 2.08, i % 2 ? A : B); wedge(i / 12 * 6.28319 + 0.28, (i + 1) / 12 * 6.28319 + 0.24, 2.13, 2.8, i % 2 ? B : '#d2d7d5'); a = i / 12 * 6.28319 + 0.1; g.fillStyle = L; [1.62, 1.97, 2.24].forEach(function (rr) { g.beginPath(); g.arc(Math.cos(a) * rr, Math.sin(a) * rr, 0.035, 0, 7); g.fill(); }); }
    else if (id === 'electric') { ring(2.05, 1.0, B); for (i = 0; i < 8; i++) { a = i / 8 * 6.28319 + 0.3927; g.save(); g.rotate(a); g.strokeStyle = L; g.lineWidth = 0.05; g.beginPath(); g.moveTo(1.5, 0.14); g.lineTo(1.9, 0.14); g.lineTo(2.1, 0.36); g.lineTo(2.6, 0.36); g.stroke(); g.fillStyle = A; g.beginPath(); g.arc(1.9, -0.3, 0.1, 0, 7); g.fill(); g.stroke(); g.fillStyle = K; g.beginPath(); g.moveTo(1.6, -0.02); g.lineTo(2.1, 0.12); g.lineTo(2.05, 0); g.lineTo(2.6, 0.02); g.lineTo(2.12, -0.14); g.lineTo(2.18, -0.01); g.closePath(); g.fill(); g.restore(); } }
    else if (id === 'poison') { for (i = -11; i < 11; i++) { g.fillStyle = i % 2 ? A : mix(A, B, 0.55 + r() * 0.4); g.fillRect(-3.2, i * 0.29, 6.4, 0.27); g.fillStyle = L; g.fillRect(-3.2, i * 0.29 + 0.265, 6.4, 0.025); for (j = 0; j < 4; j++) g.fillRect(-2.8 + r() * 5.6, i * 0.29, 0.025, 0.27); } [[-2.2, 1.0], [2.1, -1.2], [1.6, 1.8], [-1.7, -1.7]].forEach(function (p) { g.fillStyle = '#8fbf5a'; g.beginPath(); g.ellipse(p[0], p[1], 0.3, 0.16, 0.4, 0, 7); g.fill(); }); }
    else if (id === 'light') for (i = 0; i < 32; i++) { a = i / 32 * 6.28319; var lr = i % 4 ? 2.45 : 2.75; g.fillStyle = i % 4 === 0 ? '#e8a23c' : i % 2 ? A : B; g.beginPath(); g.moveTo(Math.cos(a - 0.1) * 1.45, Math.sin(a - 0.1) * 1.45); g.lineTo(Math.cos(a) * lr, Math.sin(a) * lr); g.lineTo(Math.cos(a + 0.1) * 1.45, Math.sin(a + 0.1) * 1.45); g.fill(); }
    else if (id === 'shadow') for (j = 0; j < 3; j++) for (i = 0; i < 14; i++) { a = (i + j * 0.5) / 14 * 6.28319; g.save(); g.rotate(a); g.translate(1.62 + j * 0.42, 0); g.fillStyle = (i + j) % 3 ? B : '#c9bfe4'; g.beginPath(); g.moveTo(-0.2, 0); g.quadraticCurveTo(0.05, -0.3, 0.34, 0); g.quadraticCurveTo(0.05, 0.3, -0.2, 0); g.fill(); g.strokeStyle = '#7668a4'; g.lineWidth = 0.02; g.stroke(); g.restore(); }
    else if (id === 'psychic') { var T = ['#fdf2fa', '#e2c9ee', '#c9d2fa', '#fbd9ec', '#d6f2ec']; for (i = -8; i < 8; i++) for (j = -8; j < 8; j++) { var x = i * 0.62, y = j * 0.62, odd = Math.abs(i + j) % 2; g.fillStyle = T[Math.abs(i * 2 + j) % 5]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.62, y); g.lineTo(x + (odd ? 0 : 0.62), y + 0.62); g.fill(); g.fillStyle = T[(Math.abs(i + j * 3) + 3) % 5]; g.beginPath(); g.moveTo(x + (odd ? 0.62 : 0), y); g.lineTo(x + 0.62, y + 0.62); g.lineTo(x, y + 0.62); g.fill(); } }
    else for (j = 0; j < 4; j++) { var m = 9 + j * 4, off = r(); for (i = 0; i < m; i++) wedge((i + off) / m * 6.28319 + 0.025, (i + off + 1) / m * 6.28319 - 0.025, 1.45 + j * 0.34, 1.76 + j * 0.34, [A, B, '#c9c1c0', '#e8e2d6'][Math.floor(r() * 4)]); }
    g.restore();
    ring(1.52, 0.2, L); ring(1.52, 0.11, CREAM);
    for (i = 0; i < 900; i++) { a = r() * 6.28; var d = Math.sqrt(r()) * 2.7; g.fillStyle = r() < 0.5 ? 'rgba(70,50,50,.05)' : 'rgba(255,255,255,.12)'; g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 0.02 + r() * 0.07, 0.012); }
    var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }

  // ---- what stands round it ----------------------------------------------------------------------------------------
  // Each: [half the room it needs, build(P, S, x, z, realm, random)].
  function flowers(P, S, x, z, w, d, y, n, r) { for (var i = 0; i < n; i++) P.ball(0.1 + r() * 0.05, x + (r() - 0.5) * w, y + r() * 0.1, z + (r() - 0.5) * d, [S.leaf[0], S.cloth, S.leaf[1], S.goods[1], '#fff6e6', S.leaf[2]][i % 6]); }
  var THINGS = {
    stall: [0.85, function (P, S, x, z) {
      P.box(1.6, 0.62, 0.62, x, 0, z + 0.1, S.wood); P.box(1.72, 0.08, 0.76, x, 0.62, z + 0.1, CREAM); [-0.78, 0.78].forEach(function (o) { P.box(0.08, 1.75, 0.08, x + o, 0, z - 0.5, S.wood); P.box(0.08, 1.45, 0.08, x + o, 0, z + 0.36, S.wood); }); awning(P, S, 1.8, x, 1.68, z - 0.52, S.cloth, 1.12);
      for (var i = 0; i < 3; i++) { P.box(0.44, 0.12, 0.4, x - 0.52 + i * 0.52, 0.7, z + 0.14, mix(S.wood, '#ffffff', 0.3), [0.2, 0, 0]); for (var j = 0; j < 5; j++) P.ball(0.09, x - 0.66 + i * 0.52 + (j % 3) * 0.14, 0.88, z + 0.06 + Math.floor(j / 3) * 0.15, S.goods[i % 4]); }
    }],
    bench: [0.55, function (P, S, x, z) { P.box(1.15, 0.09, 0.38, x, 0.36, z, mix(S.wood, '#ffffff', 0.18)); P.box(1.15, 0.34, 0.07, x, 0.5, z - 0.2, S.wood, [-0.12, 0, 0]); [-0.45, 0.45].forEach(function (o) { P.box(0.1, 0.36, 0.34, x + o, 0, z, S.dado); }); P.box(0.26, 0.05, 0.2, x + 0.2, 0.45, z, S.cloth, [0, 0.3, 0]); }],
    bed: [0.75, function (P, S, x, z, id, r) { P.box(1.5, 0.26, 0.95, x, 0, z, CREAM); P.box(1.32, 0.06, 0.78, x, 0.24, z, '#7a5a42'); for (var i = 0; i < 5; i++) P.ball(0.2, x - 0.52 + i * 0.26, 0.38, z - 0.12 + (i % 2) * 0.2, S.leaf[i % 2]); flowers(P, S, x, z, 1.2, 0.66, 0.5, 13, r); }],
    tub: [0.45, function (P, S, x, z, id) { P.can(0.3, 0.42, 0.4, x, 0, z, '#c98a5a', 10); P.can(0.46, 0.46, 0.08, x, 0.38, z, CREAM, 10); if (id === 'ice' || id === 'metal') fir(P, x, z, 1.0, S.leaf[0], id === 'ice' ? '#f4faff' : null); else P.ball(0.42, x, 0.72, z, S.leaf[1], [1, 0.9, 1], { fine: 1 }); for (var i = 0; i < 7; i++) { var a = i * 0.9; P.ball(0.08, x + Math.sin(a) * 0.36, 0.52 + (i % 3) * 0.15, z + Math.cos(a) * 0.36, [S.cloth, '#fff6e6', S.goods[1]][i % 3]); } }],
    lamp: [0.2, function (P, S, x, z, id) { P.can(0.16, 0.12, 0.16, x, 0, z, S.dado, 6); P.box(0.08, 1.75, 0.08, x, 0.1, z, S.dado); if (id === 'light' || id === 'electric') P.ball(0.2, x, 2.0, z, S.glow, null, { glow: 1.0, fine: 1 }); else { P.box(0.27, 0.32, 0.27, x, 1.78, z, S.glow, null, { glow: 1.0 }); P.can(0.27, 0.03, 0.2, x, 2.1, z, id === 'ice' ? '#ffffff' : S.roof[0], 4, [0, 0.785, 0]); } P.poly([[0, 0], [0.4, 0], [0.4, -0.5], [0.2, -0.36], [0, -0.5]], 0.03, S.cloth, x + 0.06, 1.62, z); }],
    crates: [0.5, function (P, S, x, z) { P.box(0.55, 0.5, 0.5, x - 0.12, 0, z, mix(S.wood, '#ffffff', 0.25)); P.box(0.4, 0.42, 0.45, x + 0.34, 0, z + 0.08, mix(S.wood, S.cloth, 0.3), [0, 0.3, 0]); P.box(0.4, 0.36, 0.4, x, 0.5, z, S.goods[1], [0, -0.2, 0]); P.can(0.2, 0.2, 0.42, x - 0.1, 0, z + 0.42, S.dado, 8); }],
    cart: [0.8, function (P, S, x, z) { P.box(1.2, 0.1, 0.7, x - 0.2, 0.42, z, mix(S.wood, '#ffffff', 0.2)); [-1, 1].forEach(function (s) { P.box(1.2, 0.24, 0.05, x - 0.2, 0.5, z + s * 0.34, S.cloth); P.add(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), S.dado, x - 0.35, 0.3, z + s * 0.42, [1.5708, 0, 0]); P.box(0.6, 0.05, 0.05, x + 0.65, 0.42, z + s * 0.2, S.wood); }); for (var i = 0; i < 5; i++) P.ball(0.2, x - 0.6 + i * 0.2, 0.64, z + (i % 2 ? 0.12 : -0.12), S.goods[i % 4]); }],
    notice: [0.5, function (P, S, x, z) { [-0.42, 0.42].forEach(function (o) { P.box(0.08, 1.2, 0.08, x + o, 0, z, S.wood); }); P.box(1.0, 0.7, 0.07, x, 0.5, z, mix(S.wood, '#ffffff', 0.35)); P.poly([[-0.65, 0], [0.65, 0], [0, 0.3]], 0.26, S.roof[1], x, 1.2, z - 0.12); [[-0.25, 0.92, '#fff6e4', 0.1], [0.2, 0.86, CREAM, -0.08], [-0.05, 0.68, S.cloth, 0.05]].forEach(function (q) { P.add(new THREE.BoxGeometry(0.28, 0.24, 0.02), q[2], x + q[0], q[1], z + 0.05, [0, 0, q[3]]); }); }],
    standard: [0.25, function (P, S, x, z) { P.can(0.2, 0.14, 0.14, x, 0, z, CREAM, 8); P.box(0.07, 2.3, 0.07, x, 0.1, z, S.wood); P.box(0.62, 0.06, 0.06, x, 2.25, z + 0.04, '#d8b04a'); P.poly([[-0.27, 0], [0.27, 0], [0.27, -1.05], [0, -0.82], [-0.27, -1.05]], 0.03, S.cloth, x, 2.26, z + 0.08); P.poly([[0, 0.17], [0.13, 0], [0, -0.17], [-0.13, 0]], 0.02, CREAM, x, 1.86, z + 0.12, null, { ink: false }); P.ball(0.08, x, 2.46, z, '#ffd56a'); }],
    sig: [0.6, function (P, S, x, z, id, r) { SIGNS[id](P, S, x, z, r); }]
  };
  // One small thing per realm that belongs nowhere else.
  var SIGNS = {
    fire: function (P, S, x, z) { P.can(0.55, 0.5, 0.55, x, 0, z, '#a8593f', 8); P.can(0.56, 0.3, 0.45, x, 0.55, z, '#c27050', 8); P.can(0.16, 0.13, 0.5, x, 1.0, z, '#8f4a38', 7); P.slab(arch(0.44, 0.42), 0.06, '#4b3034', x, 0.12, z + 0.47); P.slab(arch(0.32, 0.32), 0.03, '#ff8a2e', x, 0.12, z + 0.53, null, { glow: 1.1, ink: false }); },
    earth: function (P, S, x, z) { mushroom(P, x - 0.15, z - 0.1, 0.5, 0.85, '#d8452f'); mushroom(P, x + 0.4, z + 0.2, 0.3, 0.5, '#e8a43a'); mushroom(P, x - 0.45, z + 0.4, 0.2, 0.32, '#d8452f'); P.can(0.24, 0.22, 0.28, x + 0.05, 0, z + 0.45, '#9a6d45', 8); P.can(0.19, 0.19, 0.02, x + 0.05, 0.28, z + 0.45, '#e6c690', 8); },
    ice: function (P, S, x, z) { P.ball(0.42, x, 0.36, z, '#ffffff', null, { fine: 1 }); P.ball(0.3, x, 0.92, z, '#fbfdff', null, { fine: 1 }); P.ball(0.21, x, 1.33, z, '#ffffff', null, { fine: 1 }); P.add(new THREE.ConeGeometry(0.04, 0.24, 5), '#e8883a', x, 1.32, z + 0.3, [1.5708, 0, 0], { ink: false }); P.can(0.27, 0.27, 0.12, x, 1.08, z, S.cloth, 10); P.can(0.2, 0.17, 0.26, x, 1.48, z, '#2f5f95', 8); P.can(0.3, 0.3, 0.04, x, 1.46, z, '#2f5f95', 8); [-0.08, 0.08].forEach(function (o) { P.ball(0.03, x + o, 1.38, z + 0.2, '#2b2233'); }); },
    wind: function (P, S, x, z) { P.can(0.5, 0.42, 0.14, x, 0, z, S.leaf[0], 8); [[-0.35, 1.5, S.cloth, 0.1], [0.12, 1.95, '#f0b84a', 0.5], [0.5, 1.2, S.roof[1], 0.9]].forEach(function (p) { P.box(0.05, p[1], 0.05, x + p[0], 0, z, S.wood); for (var i = 0; i < 4; i++) P.poly([[0, 0], [0.36, 0.06], [0.2, 0.26]], 0.03, i % 2 ? CREAM : p[2], x + p[0], p[1], z + 0.06, [0, 0, i * 1.5708 + p[3]]); P.ball(0.05, x + p[0], p[1], z + 0.12, '#ffd56a'); }); },
    water: function (P, S, x, z) { P.can(0.6, 0.6, 0.2, x, 0, z, '#fff0d8', 12); P.can(0.5, 0.5, 0.05, x, 0.18, z, '#4fb6c6', 12); for (var i = 0; i < 5; i++) { var a = (i - 2) * 0.45; P.add(new THREE.BoxGeometry(0.2, 0.62, 0.08), i % 2 ? '#fde7d6' : S.cloth, x + Math.sin(a) * 0.34, 0.5 + Math.cos(a) * 0.34, z - 0.28, [-0.15, 0, -a]); } P.ball(0.13, x, 0.36, z - 0.06, '#ffffff', null, { fine: 1, glow: 0.75 }); },
    metal: function (P, S, x, z) { P.box(0.95, 0.24, 0.7, x, 0, z, S.dado); for (var i = 0; i < 9; i++) { var a = i / 9 * 6.2832; P.add(new THREE.BoxGeometry(0.17, 0.2, 0.16), S.cloth, x + Math.cos(a) * 0.52, 0.84 + Math.sin(a) * 0.52, z, [0, 0, a]); } P.add(new THREE.CylinderGeometry(0.48, 0.48, 0.15, 14), '#e39a58', x, 0.84, z, [1.5708, 0, 0]); P.add(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 10), S.dado, x, 0.84, z, [1.5708, 0, 0]); },
    electric: function (P, S, x, z) { P.can(0.45, 0.4, 0.25, x, 0, z, S.dado, 8); P.can(0.12, 0.09, 1.3, x, 0.2, z, '#e6e3f2', 7); [0.5, 0.78, 1.04].forEach(function (y, i) { P.add(new THREE.TorusGeometry(0.32 - i * 0.05, 0.055, 5, 12), S.cloth, x, y, z, [1.5708, 0, 0], { ink: false }); }); P.ball(0.21, x, 1.6, z, '#ffe04a', null, { fine: 1, glow: 1.05 }); },
    poison: function (P, S, x, z) { P.box(1.15, 0.08, 0.4, x, 0.5, z - 0.1, S.wood); P.box(1.15, 0.08, 0.3, x, 1.05, z - 0.2, S.wood); [-0.52, 0.52].forEach(function (o) { P.box(0.08, 1.3, 0.1, x + o, 0, z - 0.22, S.wood); }); [[-0.35, 0.58, '#a9dda6'], [0, 0.58, '#c06ab4'], [0.34, 0.58, '#e8d05a'], [-0.2, 1.13, '#8cc63f'], [0.22, 1.13, '#f08ab8']].forEach(function (j) { P.can(0.11, 0.11, 0.22, x + j[0], j[1], z - 0.1, j[2], 8, null, { glow: 0.75 }); P.can(0.06, 0.06, 0.07, x + j[0], j[1] + 0.22, z - 0.1, CREAM, 6, null, { ink: false }); }); P.can(0.2, 0.26, 0.3, x + 0.1, 0, z + 0.34, '#4e4a35', 9); P.can(0.22, 0.22, 0.03, x + 0.1, 0.28, z + 0.34, '#a9e05a', 9, null, { glow: 0.85, ink: false }); },
    light: function (P, S, x, z) { P.can(0.5, 0.42, 0.45, x, 0, z, '#fff6dc', 10); P.can(0.52, 0.52, 0.07, x, 0.45, z, S.cloth, 14); P.can(0.42, 0.42, 0.04, x, 0.52, z, '#ffe894', 14, null, { glow: 0.8 }); P.poly([[-0.28, 0], [0.26, 0], [-0.28, 0.5]], 0.05, '#e08a2e', x, 0.56, z); for (var i = 0; i < 8; i++) { var a = i * 0.7854; P.box(0.05, 0.03, 0.14, x + Math.sin(a) * 0.33, 0.55, z + Math.cos(a) * 0.33, '#a8743a', [0, a, 0], { ink: false }); } },
    shadow: function (P, S, x, z) { P.can(0.14, 0.09, 1.5, x, 0, z, S.wood, 6); [[-0.5, 1.35, 0.7], [0.5, 1.5, -0.7], [0.05, 1.7, 0]].forEach(function (b, i) { P.can(0.05, 0.03, 0.6, x + b[0] * 0.5, 1.15, z, S.wood, 5, [0, 0, b[2]]); P.box(0.02, 0.2, 0.02, x + b[0], b[1] - 0.3, z + 0.1, S.cloth, null, { ink: false }); P.can(0.13, 0.13, 0.26, x + b[0], b[1] - 0.55, z + 0.1, i === 1 ? '#ff9a5a' : '#ffc05a', 6, null, { glow: 1.05 }); P.ball(0.42, x + b[0] * 0.8, b[1] + 0.15, z - 0.12, S.leaf[i], [1.3, 0.55, 1], { fine: 1 }); }); },
    psychic: function (P, S, x, z) { P.can(0.45, 0.38, 0.5, x, 0, z, '#ffffff', 8); P.can(0.5, 0.5, 0.07, x, 0.5, z, S.cloth, 8); P.add(new THREE.OctahedronGeometry(0.4), '#fff', x, 1.15, z, [0, 0.4, 0], { scale: [0.75, 1.25, 0.75], tones: ['#2faea4', '#8fe0d6', '#d6f6f0', '#59c4ba', '#f3a6d6', '#fbd3ec', '#e07ebc', '#c69af0'] }); P.add(new THREE.OctahedronGeometry(0.15), '#ffd36a', x + 0.5, 1.45, z, null, { glow: 0.85 }); P.add(new THREE.OctahedronGeometry(0.12), '#7f8ee6', x - 0.45, 0.95, z + 0.2); },
    undead: function (P, S, x, z) { P.can(0.58, 0.55, 0.07, x, 0, z + 0.1, '#8d8599', 9); [[-0.35, 0.42, 0.8, 0.12], [0.08, 0.5, 1.05, -0.05], [0.45, 0.32, 0.62, -0.16]].forEach(function (s, i) { P.slab(arch(s[1], s[2]), 0.18, i % 2 ? '#d6cdd8' : '#beb4c4', x + s[0], 0, z - 0.2, [0, s[3] * 2, s[3]]); }); [[-0.4, 0.3], [-0.12, 0.42], [0.2, 0.34], [0.44, 0.38]].forEach(function (c, i) { P.can(0.08, 0.08, 0.16 + (i % 2) * 0.12, x + c[0], 0.05, z + c[1], '#fff2da', 6); P.can(0.05, 0.005, 0.15, x + c[0], 0.22 + (i % 2) * 0.12, z + c[1], '#ffb85c', 4, null, { glow: 1.1, ink: false }); }); }
  };

  // Where things stand, in tiles from the seal; place() slides each to the nearest spot that is already solid ground.
  // No two towns share an arrangement: which corners are free differs with the street plan, and so does what fills them.
  var LAYOUT = {
    fire: [['sig', 3.2, 0.1], ['stall', 3.6, -1.6], ['bench', 3.3, 1.7], ['lamp', 2.8, 2.35], ['lamp', 2.8, -2.35], ['tub', -3.0, 3.0], ['standard', -2.8, 3.6], ['crates', 5.2, -0.9], ['cart', 5.4, 0.8], ['bed', 4.2, 3.0], ['tub', 6.6, -2.0], ['notice', -4.4, 3.1]],
    earth: [['sig', -3.3, 3.2], ['stall', 3.6, 3.6], ['bed', 3.5, -3.0], ['lamp', 2.8, 2.8], ['lamp', -2.8, 4.6], ['standard', 2.8, -2.8], ['bench', 3.4, 5.2], ['crates', 5.4, 3.4], ['sig', 5.6, 5.8], ['tub', -4.6, 3.1], ['cart', 6.0, 4.6], ['notice', -3.1, 7.4]],
    ice: [['sig', -3.2, 0.3], ['stall', -3.7, -1.5], ['bench', -3.3, 1.8], ['tub', -2.95, 2.7], ['lamp', -2.8, -2.4], ['lamp', -2.8, 3.5], ['standard', -4.8, 0.6], ['crates', -5.4, -1.2], ['bed', -5.6, 2.3], ['cart', -6.2, 0.7], ['tub', -4.6, 2.7]],
    wind: [['stall', -3.7, 3.5], ['sig', 3.2, 3.2], ['bed', -3.5, 5.0], ['lamp', -2.8, 2.8], ['lamp', 2.8, 4.6], ['standard', 2.8, 2.7], ['bench', 4.7, 3.4], ['sig', -5.6, 3.2], ['tub', 3.0, 5.4], ['crates', -5.4, 4.6], ['notice', 4.8, 4.8], ['cart', 6.3, 4.4]],
    water: [['sig', 3.3, 2.9], ['stall', -3.7, 3.4], ['lamp', 2.8, 4.0], ['lamp', -2.8, 2.7], ['tub', -3.0, 4.9], ['bench', -5.6, 3.0], ['crates', -5.3, 3.9], ['standard', -2.8, 6.8], ['cart', 3.5, 7.8], ['tub', 5.6, 2.9], ['bed', -4.0, 7.8], ['notice', -7.0, 3.0]],
    metal: [['sig', -3.3, 0.2], ['stall', -3.7, 2.0], ['crates', -3.2, -1.3], ['lamp', -2.8, -2.3], ['lamp', -2.8, 3.4], ['tub', 3.0, 3.0], ['bench', -3.4, 4.2], ['cart', -5.6, 0.0], ['sig', -5.7, 2.6], ['standard', 2.8, 4.3], ['notice', -5.4, 4.4], ['bed', 3.7, 7.0]],
    electric: [['stall', 3.6, 0.4], ['sig', 3.3, -1.5], ['lamp', 2.8, 2.0], ['lamp', 2.8, -2.4], ['bench', 3.4, 2.9], ['standard', 4.9, -0.8], ['notice', 5.3, 1.0], ['crates', 5.0, 2.1], ['bed', 5.9, -1.8], ['tub', 6.4, 2.6], ['cart', 6.4, 0.2]],
    poison: [['sig', 3.3, 3.0], ['stall', -3.7, 3.3], ['tub', 3.0, 7.6], ['lamp', 2.8, 2.7], ['lamp', -2.8, 4.4], ['bed', -4.0, 7.6], ['tub', -5.0, 2.9], ['crates', -5.6, 3.4], ['standard', -2.8, -2.9], ['bench', 4.8, 2.9], ['sig', 6.4, 7.6], ['notice', -2.95, 7.2]],
    light: [['stall', -3.6, 1.0], ['sig', -3.2, -0.9], ['tub', -3.0, 2.7], ['lamp', -2.8, -2.3], ['lamp', -2.8, 3.5], ['bed', -4.0, 2.9], ['standard', -4.7, -0.6], ['bench', -5.6, 0.6], ['tub', -4.6, -2.0], ['crates', -5.6, 1.9], ['cart', -6.2, -1.3]],
    shadow: [['sig', 3.2, 3.1], ['stall', -3.6, 3.6], ['lamp', -2.8, 2.7], ['lamp', 2.8, 4.4], ['bench', 4.9, 3.2], ['bed', 3.6, -2.95], ['standard', 2.8, -2.1], ['sig', -5.5, 3.3], ['tub', 3.0, 5.6], ['crates', -5.4, 4.6], ['notice', -3.2, 5.4], ['cart', 6.2, 4.6]],
    psychic: [['sig', 3.2, 2.95], ['stall', -3.7, 3.2], ['lamp', 2.8, 4.2], ['lamp', -2.8, 4.4], ['standard', -2.8, -2.95], ['tub', -5.0, 2.9], ['tub', 4.6, 2.9], ['bench', 5.8, 2.95], ['bed', -4.0, 7.6], ['sig', -6.6, 3.1], ['cart', 3.6, 7.6], ['notice', -2.95, 7.2]],
    undead: [['sig', -3.3, 3.1], ['stall', 3.6, 3.0], ['lamp', 2.8, 4.4], ['lamp', -2.8, 4.5], ['bench', -4.9, 3.1], ['standard', 2.8, 6.4], ['tub', 5.4, 2.9], ['crates', -6.2, 3.3], ['bed', 3.7, 7.8], ['cart', -4.0, 7.7], ['sig', 6.7, 7.8], ['notice', -2.95, 6.9]]
  };

  /** True when a square of side 2r at (x, z) is all ground the street plan already blocks, clear of every building. */
  function free(world, x, z, r, used) {
    for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++) { var tx = Math.floor(x + dx * r), tz = Math.floor(z + dz * r); if (tx < 1 || tz < 1 || tx >= world.mapW - 1 || !world.solid[tz * world.mapW + tx]) return false; }
    if (used.some(function (u) { return Math.abs(u[0] - x) < u[2] + r && Math.abs(u[1] - z) < u[2] + r; })) return false;
    return !world.buildings.concat(world._popOnly).some(function (b) { return b.parts.length && x + r > b.x0 - 0.1 && x - r < b.x1 + 0.1 && z + r > b.z0 - 0.1 && z - r < b.z1 + 0.25; });
  }
  function place(world, x, z, r, used) {
    for (var d = 0; d <= 2.2; d += 0.2) for (var i = 0; i < (d ? 12 : 1); i++) { var a = i / 12 * 6.2832, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (free(world, px, pz, r, used)) return [px, pz]; }
    return null;
  }

  /** The paved square and everything round it. Runs after the buildings, so it knows what ground is left. */
  function square(world, id, sx, sz, won) {
    var S = STYLE[id], P = new Card(), r = rng(id.charCodeAt(0) * 31 + id.length), used = (world._cityUsed = []);
    var disc = new THREE.Mesh(new THREE.PlaneGeometry(PLAZA_R * 2 + 0.1, PLAZA_R * 2 + 0.1), new THREE.MeshLambertMaterial({ map: plazaTex(id), alphaTest: 0.5 }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(sx, 0.02, sz); disc.receiveShadow = true; disc.name = 'city-square'; disc.userData.noInk = true; world.scene.add(disc);
    if (won) {   // one small sign once the realm's Knight is won over
      var w = place(world, won.x, won.z, 0.3, used);
      if (w) { used.push([w[0], w[1], 0.3]); wonSign(world, id, w[0], w[1]); }
    }
    LAYOUT[id].forEach(function (t) { var T = THINGS[t[0]], at = place(world, sx + t[1], sz + t[2], T[0], used); if (!at) return; used.push([at[0], at[1], T[0]]); T[1](P, S, at[0], at[1], id, r); });
    // flags over the way in, wherever both sides of the street are blocked ground
    for (var z = sz + 4.6; z < sz + 8; z += 0.5) if (free(world, sx - 2.75, z, 0.12, used) && free(world, sx + 2.75, z, 0.12, used)) {
      [-1, 1].forEach(function (s) { P.box(0.09, 2.9, 0.09, sx + s * 2.75, 0, z, S.wood); P.ball(0.1, sx + s * 2.75, 2.98, z, '#ffd56a'); });
      for (var i = 0; i < 14; i++) { var u = (i + 0.5) / 14, y = 2.78 - Math.sin(u * Math.PI) * 0.55; P.poly([[-0.13, 0], [0.13, 0], [0, -0.32]], 0.02, [S.cloth, CREAM, S.roof[1], S.goods[1]][i % 4], sx - 2.75 + u * 5.5, y, z, null, { ink: false, glow: 1.5 }); }   // flags hang in their own shade: lit like the rest they turn to mud
      break;
    }
    var m = P.mesh(world.scene); m.name = 'city-dressing';
    return m;
  }

  /** The realm's emblem as a round card with a cream rim. Part self-lit: every one of them faces away from the sun. */
  function badge(world, id, r) {
    var t = world._emblemTex(id), m = new THREE.Mesh(new THREE.CircleGeometry(r, 26), new THREE.MeshLambertMaterial({ map: t, emissive: col('#ffffff'), emissiveMap: t, emissiveIntensity: 0.55 }));
    var rim = new THREE.Mesh(new THREE.CircleGeometry(r * 1.16, 26), new THREE.MeshLambertMaterial({ color: col(CREAM), emissive: col(CREAM), emissiveIntensity: 0.35 }));
    rim.position.z = -0.012; m.add(rim); return m;
  }

  /** The sign a won realm puts up: its emblem on a board under a little roof, with a garland. */
  function wonSign(world, id, x, z) {
    var S = STYLE[id], P = new Card(), g = new THREE.Group(); g.position.set(x, 0, z); g.name = 'won-sign'; world.scene.add(g);
    [-0.3, 0.3].forEach(function (o) { P.box(0.07, 1.25, 0.07, o, 0, 0, S.wood); }); P.box(0.78, 0.72, 0.07, 0, 0.5, 0.02, CREAM); P.poly([[-0.52, 0], [0.52, 0], [0, 0.28]], 0.24, S.cloth, 0, 1.24, -0.1);
    for (var i = 0; i < 7; i++) { var u = i / 6; P.ball(0.075, -0.36 + u * 0.72, 0.62 - Math.sin(u * Math.PI) * 0.16, 0.12, [S.leaf[0], '#ffd56a', S.leaf[1], S.cloth][i % 4]); }
    P.mesh(g); var face = badge(world, id, 0.25); face.position.set(0, 0.9, 0.1); g.add(face);
  }

  /** A realm Knight with no walking sprite yet: a card Knight in the realm's cloak, with its emblem on the shield. */
  function knight(world, def, id) {
    var S = STYLE[id], P = new Card(), g = new THREE.Group(), x = def.x, z = def.z; g.position.set(x, 0, z); g.name = 'card-knight'; world.scene.add(g);
    P.can(0.42, 0.42, 0.06, 0, 0, 0, CREAM, 14); P.can(0.36, 0.16, 0.86, 0, 0.06, -0.03, S.cloth, 8); P.can(0.2, 0.24, 0.42, 0, 0.62, 0, '#c9ced6', 8); [-1, 1].forEach(function (s) { P.ball(0.13, s * 0.26, 0.98, 0, S.roof[0], null, { fine: 1 }); P.box(0.1, 0.34, 0.11, s * 0.29, 0.62, 0.05, '#aeb5c0'); });
    P.ball(0.23, 0, 1.24, 0, '#dfe3ea', [1, 1.05, 1], { fine: 1 }); P.box(0.3, 0.07, 0.05, 0, 1.2, 0.2, '#2b2233', null, { ink: false }); P.box(0.05, 0.24, 0.06, 0, 1.06, 0.21, '#aeb5c0', null, { ink: false }); [0, 1, 2].forEach(function (i) { P.ball(0.1, 0, 1.5 + (i === 1 ? 0.06 : 0), 0.1 - i * 0.14, S.leaf[1]); });
    P.box(0.05, 1.95, 0.05, 0.44, 0, 0.02, S.wood); P.poly([[0, 0], [0.5, -0.17], [0, -0.36]], 0.03, S.cloth, 0.46, 1.92, 0.02); P.can(0.07, 0.005, 0.2, 0.44, 1.95, 0.02, '#ffd56a', 5);
    P.poly([[-0.25, 0.26], [0.25, 0.26], [0.25, -0.06], [0, -0.34], [-0.25, -0.06]], 0.05, CREAM, -0.24, 0.68, 0.24);
    var m = P.mesh(g), face = badge(world, id, 0.2); face.position.set(-0.24, 0.7, 0.31); g.add(face);
    world.circles.push({ x: x, z: z, r: 0.55 });
    return world._register(def, [m, face], [x - 0.5, z - 0.5, x + 0.5, z + 0.5, 2.0], [x, z + 1.0]);
  }

  /** The Legendary temple: the same steps, door and footprint as before, in the realm's stone, under the realm's own roof. */
  /* One thing of the realm's own over each temple door, from the same family as its landmark. (P, S, y, z): the foot of the piece. */
  function fan(P, n, spread, fn) { for (var i = 0; i < n; i++) { var u = n > 1 ? i / (n - 1) - 0.5 : 0; fn(u * spread, i, u); } }
  var OVER_DOOR = {
    fire: function (P, S, y, z) { [[-0.55, 0.75, 0.16], [0.55, 0.75, -0.16], [0, 1.25, 0]].forEach(function (f, i) { P.poly([[-0.3, 0], [0.3, 0], [0.34, 0.35 * f[1]], [0.05, f[1]], [-0.3, 0.45 * f[1]]], 0.1, i < 2 ? '#ff7a26' : '#ffa53a', f[0], y, z, [0, 0, f[2]], { glow: 0.9 }); }); P.poly([[-0.16, 0], [0.16, 0], [0, 0.6]], 0.06, '#ffe08a', 0, y, z + 0.1, null, { glow: 1, ink: false }); },
    earth: function (P, S, y, z) { fan(P, 7, 2.5, function (a, i) { P.poly([[-0.05, 0], [0.05, 0], [0.2, 0.7], [0, 1.2], [-0.2, 0.7]], 0.05, i % 2 ? '#6fa044' : '#8fbf56', 0, y - 0.05, z + i * 0.012, [0, 0, -a]); }); P.ball(0.2, 0, y + 0.1, z + 0.12, '#d8452f', null, { fine: 1 }); },
    ice: function (P, S, y, z) { fan(P, 7, 2.1, function (x, i, u) { var h = 1.25 - Math.abs(u) * 1.5; P.can(0.17, 0.01, h, x, y - 0.02, z, i % 2 ? '#bfe4f8' : '#e9f7ff', 4, [0, 0.785, -x * 0.14]); }); fan(P, 9, 2.3, function (x, i) { P.can(0.005, 0.05, 0.22 + (i % 3) * 0.09, x, 1.92 - (i % 3) * 0.09, z + 0.42, '#d9f0fb', 4, null, { ink: false }); }); },
    wind: function (P, S, y, z) { P.box(0.08, 1.55, 0.08, 0.1, y - 0.1, z, S.wood); P.poly([[0, 0], [0, 1.35], [-1.15, 0.12]], 0.05, S.cloth, 0.05, y + 0.08, z); P.poly([[0, 0], [0.75, 0.1], [0, 1.05]], 0.05, CREAM, 0.18, y + 0.08, z); },
    water: function (P, S, y, z) { fan(P, 7, 2.3, function (a, i) { P.poly([[-0.07, 0], [0.07, 0], [0.24, 0.95], [0.12, 1.12], [-0.12, 1.12], [-0.24, 0.95]], 0.09, i % 2 ? '#fdeadb' : '#f28d72', 0, y - 0.05, z - Math.abs(a) * 0.05, [0, 0, -a]); }); P.ball(0.17, 0, y + 0.06, z + 0.16, '#ffffff', null, { fine: 1 }); },
    metal: function (P, S, y, z) { P.slab(arch(1.7, 0.95), 0.14, '#c4cccb', 0, y - 0.1, z); P.slab(arch(1.05, 0.62), 0.06, '#d8803c', 0, y - 0.1, z + 0.13); fan(P, 7, 2.9, function (a) { P.add(new THREE.BoxGeometry(0.24, 0.26, 0.14), '#aab4b4', Math.sin(a) * 0.98, y - 0.05 + Math.cos(a) * 0.98, z + 0.07, [0, 0, -a]); }); },
    electric: function (P, S, y, z) { P.can(0.12, 0.09, 1.15, 0, y - 0.05, z, '#e6e3f2', 6); [0.22, 0.52, 0.8].forEach(function (h, i) { P.add(new THREE.TorusGeometry(0.46 - i * 0.1, 0.07, 5, 12), '#f2c230', 0, y + h, z, [1.35, 0, 0], { ink: false, glow: 0.7 }); }); P.ball(0.17, 0, y + 1.22, z, '#fff08a', null, { fine: 1, glow: 1.2 }); },
    poison: function (P, S, y, z) { P.can(0.62, 0.62, 0.12, 0, y - 0.04, z, '#8a5a36', 10); P.add(lathe([[0.55, 0], [0.56, 0.4], [0.42, 0.8], [0.03, 1.02]], 10), '#c4ecb8', 0, y + 0.06, z, null, { tones: ['#bfeab4', '#bfeab4', '#dcf7d1', '#dcf7d1'] }); P.ball(0.11, 0, y + 1.12, z, '#c06ab4', null, { fine: 1 }); },
    light: function (P, S, y, z) { fan(P, 9, 2.9, function (a, i) { var L = i % 2 ? 0.95 : 1.25; P.poly([[-0.13, 0.5], [0.13, 0.5], [0, L]], 0.06, i % 2 ? '#fff0b8' : '#f6b83c', 0, y - 0.08, z, [0, 0, -a], { glow: 0.9 }); }); P.slab(arch(1.05, 0.55), 0.12, '#ffd84a', 0, y - 0.08, z, null, { glow: 0.95 }); },
    shadow: function (P, S, y, z) { P.slab(crescent(0.62), 0.12, '#ffd67a', 0, y + 0.62, z, [0, 0, 0.5], { glow: 1.5 }); [-1, 1].forEach(function (s) { P.box(0.03, 0.3, 0.03, s * 0.9, y - 0.2, z + 0.35, S.wood); P.box(0.22, 0.3, 0.2, s * 0.9, y - 0.48, z + 0.35, '#ffb23c', null, { glow: 1.1 }); }); },
    psychic: function (P, S, y, z) { P.add(new THREE.OctahedronGeometry(0.52), '#fff', 0, y + 0.72, z, [0, 0.4, 0], { scale: [0.8, 1.35, 0.6], tones: ['#2faea4', '#8fe0d6', '#d6f6f0', '#59c4ba'] }); [-1, 1].forEach(function (s) { P.add(new THREE.OctahedronGeometry(0.26), '#fff', s * 0.78, y + 0.36, z, [0, s, 0], { scale: [0.8, 1.3, 0.7], tones: ['#f3a6d6', '#c69af0', '#fbd3ec', '#a9a2f4'] }); }); },
    undead: function (P, S, y, z) { [-1, 1].forEach(function (s) { P.box(0.13, 1.1, 0.13, s * 0.55, y - 0.15, z, '#54465f'); }); P.poly([[-0.85, 0], [0.85, 0], [0, 0.4]], 0.3, S.roof[0], 0, y + 0.92, z - 0.15); P.add(lathe([[0.02, 0.62], [0.2, 0.58], [0.27, 0.34], [0.4, 0]], 9), '#f0c65c', 0, y + 0.2, z, null, { glow: 0.65 }); P.ball(0.08, 0, y + 0.16, z, '#54465f'); }
  };

  /** The small quest and training stops of a town: a roofed stand with a note on it, in the town's own card. */
  function waypoint(P, id, x, z) {
    var S = STYLE[id]; P.can(0.36, 0.3, 0.14, x, 0, z, S.stone, 8); P.box(0.1, 0.95, 0.1, x, 0.1, z - 0.05, S.wood); P.box(0.52, 0.42, 0.07, x, 0.62, z, CREAM); P.box(0.36, 0.05, 0.02, x, 0.88, z + 0.05, S.dado, null, { ink: false }); P.box(0.36, 0.05, 0.02, x, 0.78, z + 0.05, S.dado, null, { ink: false });
    P.poly([[-0.42, 0], [0.42, 0], [0, 0.3]], 0.34, S.roof[1], x, 1.06, z - 0.17); P.ball(0.07, x, 1.4, z, '#ffd56a', null, { glow: 0.8 }); P.poly([[0, 0], [0.34, -0.1], [0, -0.22]], 0.02, S.cloth, x + 0.27, 1.0, z + 0.04);
  }
  /** A small mine or cave mouth beside the trail: stones in the realm's own rock round a timbered way in. */
  function burrow(P, id, x, z) {
    var S = STYLE[id], a = S.stone, b = mix(S.stone, '#3a2f3a', 0.3);
    [[-0.62, 0.42, -0.1, 0.5], [0.62, 0.42, -0.1, 0.5], [0, 1.0, -0.2, 0.68], [-0.42, 0.95, -0.35, 0.46], [0.48, 0.92, -0.3, 0.46]].forEach(function (r, i) { P.add(new THREE.DodecahedronGeometry(r[3], 0), i % 2 ? a : b, x + r[0], r[1], z + r[2], [i, i * 0.7, 0], { scale: [1, 0.95, 0.85] }); });
    P.slab(arch(0.94, 1.16), 0.2, S.wood, x, 0, z + 0.36); P.slab(arch(0.72, 1.0), 0.03, '#2a1f30', x, 0, z + 0.56, null, { ink: false }); P.slab(arch(0.42, 0.5), 0.02, S.glow, x, 0, z + 0.585, null, { ink: false, glow: 0.55 });
    P.poly([[-0.62, 0], [0.62, 0], [0, 0.24]], 0.3, S.roof[0], x, 1.14, z + 0.34); P.box(0.14, 0.2, 0.14, x + 0.66, 0.62, z + 0.6, S.glow, null, { glow: 0.9 }); P.box(0.04, 0.62, 0.04, x + 0.66, 0, z + 0.6, S.wood);
  }

  /** The end of the street where a temple used to stand on its own: the realm's emblem piece in a ring of low beds. */
  function garden(world, id, x, z) {
    var S = STYLE[id], P = new Card(), g = new THREE.Group(), i;
    g.position.set(x, 0, z); world.scene.add(g); g.name = 'element-garden';
    P.can(1.5, 1.4, 0.16, 0, 0, 0, S.stone, 12); P.can(1.18, 1.18, 0.05, 0, 0.16, 0, S.cloth, 12, null, { ink: false });
    for (i = 0; i < 8; i++) { var a = i * Math.PI / 4 + 0.39; P.box(0.5, 0.24, 0.26, Math.sin(a) * 1.3, 0.12, Math.cos(a) * 1.3, i % 2 ? S.wall : CREAM, [0, a, 0]); P.ball(0.15, Math.sin(a) * 1.3, 0.42, Math.cos(a) * 1.3, i % 2 ? S.roof[0] : S.glow); }
    P.can(0.46, 0.34, 0.7, 0, 0.2, 0, S.stone, 8); P.can(0.5, 0.5, 0.1, 0, 0.86, 0, CREAM, 8);
    var m = P.mesh(g), face = badge(world, id, 0.62); face.position.set(0, 1.62, 0.06); g.add(face);
    var back = new Card(); back.add(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 16), S.wood, 0, 1.62, 0, [Math.PI / 2, 0, 0]); back.mesh(g);
    world.circles.push({ x: x, z: z, r: 1.35 });
    return m;
  }

  /**
   * The way out to the Wildlands: two posts under the realm's own roofs and a thin arch with its emblem. It stands between
   * Bob and the camera when he arrives, so it is kept as low and as shallow as a doorway can be. Same collision as before.
   */
  function gate(world, def, x, z, gh) {
    var id = world.L.cityId, S = STYLE[id], P = new Card(), g = new THREE.Group(), gw = Math.min(gh * 2, 3.2); g.position.set(x, 0, z); world.scene.add(g);
    [-1, 1].forEach(function (s) {
      P.box(0.62, 1.75, 0.5, s * (gw / 2 + 0.33), 0, 0, S.wall); P.box(0.7, 0.36, 0.58, s * (gw / 2 + 0.33), 0, 0, S.dado); P.box(0.76, 0.1, 0.64, s * (gw / 2 + 0.33), 1.72, 0, CREAM);
      P.can(0.52, 0.04, 0.62, s * (gw / 2 + 0.33), 1.8, 0, S.roof[0], 4, [0, 0.785, 0]); P.poly([[-0.19, 0], [0.19, 0], [0.19, -0.85], [0, -0.68], [-0.19, -0.85]], 0.04, S.cloth, s * (gw / 2 + 0.33), 1.5, 0.26);
      if (gh > gw / 2 + 0.68) P.box(gh - gw / 2 - 0.62, 1.3, 0.34, s * ((gh + gw / 2 + 0.62) / 2), 0, 0, S.stone);
    });
    P.poly([[-gw / 2 - 0.1, 1.66], [gw / 2 + 0.1, 1.66], [gw / 2 + 0.1, 1.9], [0, 2.3], [-gw / 2 - 0.1, 1.9]], 0.2, S.roof[1], 0, 0, -0.1);
    var m = P.mesh(g), face = badge(world, id, 0.3); face.position.set(0, 1.93, 0.13); g.add(face);
    [-1, 1].forEach(function (s) { world._solidRect(x + Math.min(s * gw / 2, s * gh), z - 0.25, x + Math.max(s * gw / 2, s * gh), z + 0.25); });
    world._solidRect(x - gw / 2, z + 0.1, x + gw / 2, z + 0.5);   // Bob reaches the doors, never round them
    var door = world._paperDoor(x, z, gw, 1.58, S.glow, { double: true, from: -1, color: S.dado, reach: 2.4 }), inZ = Math.floor(z) - 0.35;
    door.z = inZ;   // collision is whole tiles, so the trigger sits on the last free row inside
    var e = world._register(def, [m, face], [x - gh, z - 0.3, x + gh, z + 0.3, 2.3], [x, inZ]);
    e.walkIn = true; e.door = door;
    return e;
  }

  /** Whether a tree or lamp at (dx, dz) tiles from the seal would hide the seal, its people or the way to the landmark. */
  function coversSquare(dx, dz) { return Math.hypot(dx, dz) < 4.2 || (Math.abs(dx) < 5.6 && dz > 0 && dz < 9) || (Math.abs(dx) < 5 && dz < 0 && dz > -9); }

  root.CampaignCity = { STYLE: STYLE, Card: Card, Pen: Pen, prepare: prepare, put: put, finish: function (P) { if (P.todo) work(P, Infinity); return P; }, LANDMARKS: LANDMARKS, PLAZA_R: PLAZA_R, landmark: landmark, step: step, house: house, square: square, knight: knight, garden: garden, OVER_DOOR: OVER_DOOR, waypoint: waypoint, burrow: burrow, gate: gate, wonSign: wonSign, coversSquare: coversSquare, ROOF: ROOF, THINGS: THINGS, badge: badge,
    kit: { pitched: pitched, mix: mix, rng: rng, arch: arch, crescent: crescent, win: win, doorway: doorway, stairs: stairs, mushroom: mushroom, fir: fir, torch: torch, flag: flag, lathe: lathe, shapeOf: shapeOf, col: col } };
})(window);
