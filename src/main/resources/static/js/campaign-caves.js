/**
 * The ten Wildlands caves, for both views. A cave is one smooth outline (a winding passage, five chambers and the way
 * out) measured by field(): how far a point lies inside the rock, in map px. The flat view and the 3D one draw their rock
 * from that measure and ask blocked() the same question of it, so neither can let Bob stand where the other would not.
 * The rock is stacked sheets of cut card, each set back from the one below.
 */
(function (root) {
  'use strict';
  var S = 40;   // map px per tile (AREA_PX in campaign-world3d.js)
  var BOB = 10.4;   // his collision radius in map px, 0.26 of a tile as everywhere else
  var LAYERS = [0, 20, 42, 66];   // where each sheet of rock begins, in px behind the passage wall
  var CREAM = '#f3e6c8';
  var M = 100;   // the drawing runs this far past the map, so every sheet of rock closes

  // sheets: the rock from the floor up; floor and its worn middle; glow, glow2: the crystals; cut: the paper's edge
  var LOOK = {
    'hollow-gaze': { sheets: ['#8790ae', '#6a7396', '#505a7e', '#3c4566'], floor: '#8f90a6', worn: '#adabb8', glow: '#7ad0ff', glow2: '#ffd27a', cut: '#d9def0', sky: '#2b3350', mark: 'eyes' },
    'cinder-maw': { sheets: ['#b0705a', '#8f5247', '#703d3a', '#532e30'], floor: '#a8826c', worn: '#c8a283', glow: '#ffa04a', glow2: '#5fc8b8', cut: '#f2cfae', sky: '#3c2226', mark: 'lava' },
    'frozen-gullet': { sheets: ['#c3dcee', '#97bbd8', '#6e97bd', '#4d7299'], floor: '#b4c9da', worn: '#d8e6ef', glow: '#a8ecff', glow2: '#ffc470', cut: '#ffffff', sky: '#33506e', mark: 'ice' },
    mossroot: { sheets: ['#93a862', '#728a4c', '#577040', '#405735'], floor: '#a3946c', worn: '#c2b186', glow: '#a4ff9a', glow2: '#ffb8d0', cut: '#e6ecc0', sky: '#2c3d28', mark: 'roots' },
    'whisper-hollow': { sheets: ['#a68cc6', '#8569aa', '#684f8c', '#4d3a6e'], floor: '#a190b4', worn: '#c4b4d0', glow: '#e0a0ff', glow2: '#8fe0c8', cut: '#eadcf4', sky: '#382a52', mark: 'chimes' },
    tidewell: { sheets: ['#7fb8c4', '#5a96a8', '#41758c', '#2f556e'], floor: '#8fb0b0', worn: '#c4cfb8', glow: '#7aecff', glow2: '#ffc79a', cut: '#d8f2f0', sky: '#1f3f54', mark: 'shells' },
    ironvein: { sheets: ['#a5a29c', '#827f7e', '#625f64', '#46444c'], floor: '#97908a', worn: '#b9ab98', glow: '#ffb050', glow2: '#a8d4f0', cut: '#e6e2d8', sky: '#2c2b33', mark: 'cogs' },
    thunderburrow: { sheets: ['#8d92bc', '#6c70a2', '#525587', '#3b3d68'], floor: '#9292ae', worn: '#b9b5c2', glow: '#ffe650', glow2: '#8fc4ff', cut: '#dfe2f8', sky: '#282a50', mark: 'bolts' },
    mirefall: { sheets: ['#a3a65e', '#7f8447', '#616838', '#484f2e'], floor: '#8f8a5e', worn: '#b3a877', glow: '#c6f55a', glow2: '#dc98f0', cut: '#e8e6ba', sky: '#2f3420', mark: 'bubbles' },
    dawnlit: { sheets: ['#f0d898', '#d8b86c', '#b9934e', '#8f6c3c'], floor: '#d6bd88', worn: '#eedbae', glow: '#fff0a0', glow2: '#ffc06a', cut: '#fffae0', sky: '#6a4e2c', mark: 'suns' }
  };

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }
  function rng(seed) { var t = seed >>> 0; return function () { t = Math.imul(t, 1664525) + 1013904223 >>> 0; return t / 4294967296; }; }
  function seg(px, py, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); }

  /** Px into the rock: below zero is open floor. */
  function field(C, x, y) {
    var d = 1e9, i;
    for (i = 1; i < C.path.length; i++) d = Math.min(d, seg(x, y, C.path[i - 1], C.path[i]) - C.radius);
    for (i = 0; i < C.chambers.length; i++) d = Math.min(d, Math.hypot(x - C.chambers[i][0], y - C.chambers[i][1]) - C.chambers[i][2]);
    // Each side chamber has its own passage. Where the two circles used to be left to meet by chance, a chest in Hollow
    // Gaze and one in Frozen Gullet stood in rooms nobody could walk into.
    d = Math.min(d, seg(x, y, C.path[2], C.chambers[2]) - 56, seg(x, y, C.path[3], C.chambers[3]) - 56);
    d += Math.sin(x * 0.043 + C.exit[1]) * 5 + Math.sin(y * 0.051 + x * 0.021) * 6;   // no wall is a drawn circle
    // the mouth: a short straight neck down to the door ring
    return Math.min(d, Math.max(Math.abs(x - C.exit[0]) - 62, C.path[0][1] - 40 - y, y - C.exit[1] - 34));
  }

  /** What stands on the floor: { kind, x, y, r } in map px, the same for both views. */
  function things(area) {
    var C = area.cave;
    if (C.things) return C.things;
    var r = rng(hash(area.id) + 9), list = [], i;
    C.chests.forEach(function (c) { list.push({ kind: 'chest', x: c.x, y: c.y, r: 22, opened: !!c.opened }); });
    // Clear ways first: the passage itself, the door, each chest's front and the places wild Siegelings stand.
    function clear(x, y, pad) {
      if (field(C, x, y) > -20) return false;
      for (var k = 1; k < C.path.length; k++) if (seg(x, y, C.path[k - 1], C.path[k]) < 44) return false;
      if (seg(x, y, C.path[2], C.chambers[2]) < 40 || seg(x, y, C.path[3], C.chambers[3]) < 40) return false;
      if (Math.abs(x - C.exit[0]) < 60 && y > C.exit[1] - 130) return false;   // he arrives 70 px in
      if ([1, 3, 4].some(function (n) { return Math.hypot(x - C.chambers[n][0], y - C.chambers[n][1] - 45) < 48; })) return false;
      return !list.some(function (o) { return Math.hypot(o.x - x, o.y - y) < o.r + pad + 26; });
    }
    C.chambers.forEach(function (ch, n) {
      for (var t = 0; t < 30; t++) { var a = r() * 6.28, d = ch[2] * (0.55 + r() * 0.4), x = ch[0] + Math.cos(a) * d, y = ch[1] + Math.sin(a) * d; if (clear(x, y, 14)) { list.push({ kind: 'crystal', x: x, y: y, r: 14, two: n % 2 === 1, turn: r() }); break; } }
    });
    for (i = 0; i < 260 && list.length < 26; i++) { var px = 40 + r() * (area.width - 80), py = 60 + r() * (area.height - 160); if (clear(px, py, 11)) list.push({ kind: r() < 0.62 ? 'stone' : 'small', x: px, y: py, r: 11, turn: r(), size: 0.7 + r() * 0.6 }); }
    return (C.things = list);
  }

  function blocked(area, x, y, r) {
    r = r == null ? BOB : r;
    if (field(area.cave, x, y) > -r) return true;
    return things(area).some(function (o) { return Math.hypot(o.x - x, o.y - y) < o.r + r; });
  }

  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  var sheets = {};
  /** The cave from above on one sheet: floor, worn track, light pools and the card layers with their cut edges. */
  function paint(area) {
    if (sheets[area.id]) return sheets[area.id];
    var C = area.cave, L = LOOK[area.id], K = 0.75, w = Math.round((area.width + 2 * M) * K), h = Math.round((area.height + 2 * M) * K), c = document.createElement('canvas'), g, x, y, k, i;
    c.width = w; c.height = h; g = c.getContext('2d');
    var img = g.createImageData(w, h), D = img.data, floor = rgb(L.floor), worn = rgb(L.worn), cut = rgb(L.cut), sh = L.sheets.map(rgb), glow = [rgb(L.glow), rgb(L.glow2)], day = [255, 226, 168];
    var lights = things(area).filter(function (o) { return o.kind === 'crystal'; });
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var mx = x / K - M, my = y / K - M, d = field(C, mx, my), p, m = 1, q, grit = ((x * 73856093 ^ y * 19349663) >>> 0) % 17 / 17 - 0.5;
      if (d < 0) {
        q = 1e9; for (i = 1; i < C.path.length; i++) q = Math.min(q, seg(mx, my, C.path[i - 1], C.path[i]));
        q = Math.max(0, Math.min(1, (58 + Math.sin(mx * 0.06) * 6 - q) / 14)) * 0.62; p = [0, 1, 2].map(function (n) { return floor[n] + (worn[n] - floor[n]) * q; });
        m = 1 - 0.34 * Math.max(0, 1 + d / 16);   // the lowest sheet's shadow on the floor
        lights.forEach(function (o) { var e = 1 - Math.hypot(o.x - mx, o.y - my) / 105; if (e > 0) { e = e * e * 0.55; for (var n = 0; n < 3; n++) p[n] += (glow[o.two ? 1 : 0][n] - p[n]) * e; } });
        q = 1 - Math.hypot(C.exit[0] - mx, (C.exit[1] + 10 - my) * 0.7) / 120; if (q > 0) for (i = 0; i < 3; i++) p[i] += (day[i] - p[i]) * q * 0.75;
      } else {
        k = 3; while (LAYERS[k] > d) k--;
        p = sh[k]; if (d - LAYERS[k] < 2.6) p = cut; else if (k < 3) m = 1 - 0.3 * Math.max(0, 1 - (LAYERS[k + 1] - d) / 9);
      }
      i = (y * w + x) * 4; m += grit * 0.045; D[i] = p[0] * m; D[i + 1] = p[1] * m; D[i + 2] = p[2] * m; D[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return (sheets[area.id] = c);
  }

  // ---- flat view ---------------------------------------------------------------------------------------------------
  function ground(ctx, area) { ctx.drawImage(paint(area), -M, -M, area.width + 2 * M, area.height + 2 * M); }
  function props(area) { return things(area).map(function (o) { return { x: o.x, y: o.y + 8, w: o.r * 2.4, h: 50, art: 'cave-' + o.kind, thing: o }; }); }
  function prop(ctx, p, x, y, area) {
    var o = p.thing, L = LOOK[area.id], s = o.size || 1;
    function poly(color, pts) { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(function (q, i) { ctx[i ? 'lineTo' : 'moveTo'](x + q[0], y + q[1]); }); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 1.5; ctx.strokeStyle = '#2b2233';
    if (o.kind === 'chest') {
      poly('#8a5a2b', [[-23, 0], [23, 0], [23, -19], [-23, -19]]);
      if (o.opened) { poly('#3a2c1a', [[-23, -19], [23, -19], [19, -25], [-19, -25]]); poly('#a8713a', [[-21, -25], [21, -25], [21, -40], [-21, -40]]); }
      else { poly('#a8713a', [[-25, -19], [25, -19], [21, -33], [-21, -33]]); poly('#ffe08a', [[-4, -24], [4, -24], [4, -14], [-4, -14]]); }
      [-13, 13].forEach(function (q) { ctx.fillStyle = '#d9b24a'; ctx.fillRect(x + q - 2, y - (o.opened ? 19 : 32), 4, o.opened ? 19 : 32); });
    } else if (o.kind === 'crystal') {
      var c = o.two ? L.glow2 : L.glow; poly(c, [[-14, 0], [-17, -17], [-9, -27], [-3, 0]]); poly('#ffffff', [[-6, 0], [-9, -30], [1, -46], [9, -28], [7, 0]]); poly(c, [[1, 0], [1, -46], [9, -28], [7, 0]]); poly(c, [[5, 0], [11, -20], [17, -13], [14, 0]]);
    } else if (o.kind === 'stone') { poly(L.sheets[1], [[-12 * s, 0], [-3 * s, -38 * s], [12 * s, 0]]); poly(L.sheets[0], [[-12 * s, 0], [-3 * s, -38 * s], [1 * s, 0]]); }
    else { poly(L.sheets[2], [[-13 * s, 0], [-10 * s, -11 * s], [2 * s, -16 * s], [13 * s, -8 * s], [14 * s, 0]]); poly(L.sheets[0], [[-10 * s, -11 * s], [2 * s, -16 * s], [13 * s, -8 * s], [1 * s, -6 * s]]); }
    ctx.restore();
  }

  // ---- 3D ----------------------------------------------------------------------------------------------------------
  /** The rock as four stacked sheets: every grid cell cut along the outline, with the cut face dropped to the sheet below. */
  function rock(world, area) {
    var THREE = root.THREE, C = area.cave, L = LOOK[area.id], G = 20, HI = [0.42, 0.98, 1.5, 1.95], pos = [], nor = [], colr = [], edge = [];
    var nx = Math.ceil(area.width / G) + 8, ny = Math.ceil(area.height / G) + 12, f = [], i, j, k;
    for (j = 0; j <= ny; j++) for (i = 0; i <= nx; i++) f.push(field(C, (i - 4) * G, (j - 4) * G));
    function tri(a, b, c, n, q) { [a, b, c].forEach(function (p) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); colr.push(q.r, q.g, q.b); }); }
    for (k = 0; k < 4; k++) {
      var top = new THREE.Color(L.sheets[k]).multiplyScalar(1.12), side = new THREE.Color(L.cut).lerp(top, 0.42), y = HI[k], under = k ? HI[k - 1] : 0, T = LAYERS[k], next = LAYERS[k + 1];
      for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
        var w = nx + 1, q = [[i, j, f[j * w + i]], [i + 1, j, f[j * w + i + 1]], [i + 1, j + 1, f[(j + 1) * w + i + 1]], [i, j + 1, f[(j + 1) * w + i]]];
        if (!q.some(function (p) { return p[2] > T; }) || (next && q.every(function (p) { return p[2] > next; }))) continue;
        var out = [], cuts = [];
        q.forEach(function (a, n) { var b = q[(n + 1) % 4]; if (a[2] > T) out.push([a[0], a[1]]); if ((a[2] > T) !== (b[2] > T)) { var t = (T - a[2]) / (b[2] - a[2]), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; out.push(c); cuts.push([c, a[2] > T]); } });
        var P = out.map(function (p) { return [(p[0] - 4) * G / S, y, (p[1] - 4) * G / S]; });
        for (var n = 1; n < P.length - 1; n++) tri(P[0], P[n + 1], P[n], [0, 1, 0], top);
        for (n = 0; n + 1 < cuts.length; n += 2) {
          var a = cuts[n][1] ? cuts[n][0] : cuts[n + 1][0], b = cuts[n][1] ? cuts[n + 1][0] : cuts[n][0], ax = (a[0] - 4) * G / S, az = (a[1] - 4) * G / S, bx = (b[0] - 4) * G / S, bz = (b[1] - 4) * G / S, len = Math.hypot(bx - ax, bz - az) || 1, N = [-(bz - az) / len, 0, (bx - ax) / len];
          tri([ax, under, az], [bx, under, bz], [bx, y, bz], N, side); tri([ax, under, az], [bx, y, bz], [ax, y, az], N, side); edge.push(ax, y, az, bx, y, bz);
        }
      }
    }
    // the top sheet runs on out of sight
    var x0 = -4 * G / S, z0 = x0, x1 = (nx - 4) * G / S, z1 = (ny - 4) * G / S, far = 26, last = new THREE.Color(L.sheets[3]).multiplyScalar(1.12);
    [[x0 - far, z0 - far, x1 + far, z0], [x0 - far, z1, x1 + far, z1 + far], [x0 - far, z0, x0, z1], [x1, z0, x1 + far, z1]].forEach(function (q) {
      tri([q[0], HI[3], q[1]], [q[0], HI[3], q[3]], [q[2], HI[3], q[3]], [0, 1, 0], last); tri([q[0], HI[3], q[1]], [q[2], HI[3], q[3]], [q[2], HI[3], q[1]], [0, 1, 0], last);
    });
    var g = new THREE.BufferGeometry(); [['position', pos], ['normal', nor], ['color', colr]].forEach(function (a) { g.setAttribute(a[0], new THREE.Float32BufferAttribute(a[1], 3)); });
    var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'cave-rock';
    var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3)); m.userData.noInk = true;
    m.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color('#2b2233'), transparent: true, opacity: 0.55 }))); world.scene.add(m);
  }

  // What sets each cave apart, on the second sheet of rock where it is seen but never walked into.
  var MARKS = {
    eyes: function (P, L, x, z, r) { [-0.24, 0.24].forEach(function (o) { P.ball(0.17, x + o, 1.16, z, '#ffe9a0', [1.25, 0.8, 0.5], { glow: 0.95, fine: 1 }); P.ball(0.07, x + o, 1.18, z + 0.09, '#2b2233', [0.7, 1.5, 0.6]); }); },
    lava: function (P, L, x, z, r) { P.can(0.34, 0.1, 0.85 + r * 0.5, x, 0.9, z, L.sheets[1], 6); P.can(0.13, 0.13, 0.08, x, 1.7 + r * 0.5, z, '#ff9a3c', 6, null, { glow: 1.1, ink: false }); P.box(0.13, 0.7, 0.06, x, 0.95, z + 0.27, '#ff8a2e', [-0.24, 0, 0], { glow: 1.05, ink: false }); },
    ice: function (P, L, x, z, r) { [[-0.26, 0.8], [0.05, 1.35], [0.32, 0.65]].forEach(function (s, i) { P.can(0.17, 0.02, s[1] + r * 0.3, x + s[0], 0.92, z + (i % 2) * 0.1, i % 2 ? '#e8f8ff' : '#a9d8f2', 5); }); },
    roots: function (P, L, x, z, r) { root.CampaignCity.kit.mushroom(P, x, z, 0.3 + r * 0.16, 1.45 + r * 0.3, r > 0.5 ? '#d8452f' : '#e8a43a'); P.can(0.09, 0.05, 1.7, x + 0.5, 0.5, z + 0.1, '#7a5a3a', 5, [0.5, 0, 0.35]); },
    chimes: function (P, L, x, z, r) { P.box(1.0, 0.07, 0.07, x, 2.05, z, '#5a4478'); [-0.46, 0.46].forEach(function (o) { P.box(0.07, 1.2, 0.07, x + o, 0.9, z, '#5a4478'); }); [0.62, 0.8, 0.5, 0.7].forEach(function (h, i) { P.can(0.055, 0.055, h, x - 0.3 + i * 0.2, 2.03 - h, z + 0.02, i % 2 ? L.glow2 : '#f0e2ff', 6, null, { glow: 0.85, ink: false }); }); }
  };

  Object.assign(MARKS, {
    shells: function (P, L, x, z, r) { P.poly([[-0.42, 0], [0.42, 0], [0.62, 0.44], [0.34, 0.8], [0, 0.92], [-0.34, 0.8], [-0.62, 0.44]], 0.16, r > 0.5 ? '#ffb8a0' : '#ffe2c0', x, 0.92, z); [-0.36, 0, 0.36].forEach(function (o) { P.box(0.05, 0.66, 0.04, x + o * 0.7, 0.98, z + 0.1, '#d0776a', [0, 0, -o * 0.8], { ink: false }); }); P.ball(0.12, x + 0.5, 1.0, z + 0.2, '#ffffff', null, { glow: 0.9 }); },
    cogs: function (P, L, x, z, r) { P.can(0.46, 0.46, 0.13, x, 1.4, z, '#c08a4a', 12, [1.57, 0, 0]); for (var i = 0; i < 8; i++) { var a = i / 8 * 6.283; P.box(0.16, 0.16, 0.12, x + Math.cos(a) * 0.5, 1.34 + Math.sin(a) * 0.5, z + 0.06, '#c08a4a', [0, 0, a]); } P.can(0.17, 0.17, 0.05, x, 1.4, z + 0.13, '#ffcf70', 8, [1.57, 0, 0], { glow: 1.1, ink: false }); },
    bolts: function (P, L, x, z, r) { P.poly([[0.1, 1.15 + r * 0.25], [-0.34, 0.5], [-0.06, 0.5], [-0.2, 0], [0.34, 0.66], [0.06, 0.66], [0.32, 1.15 + r * 0.25]], 0.1, '#ffe650', x, 0.9, z, null, { glow: 1.1 }); },
    bubbles: function (P, L, x, z, r) { P.can(0.5, 0.36, 0.34, x, 0.92, z, '#5d6236', 9); P.can(0.38, 0.38, 0.03, x, 1.25, z, '#c6f55a', 9, null, { glow: 1.05, ink: false }); [[-0.16, 0.16, 0.13], [0.14, 0.34, 0.17], [0, 0.66 + r * 0.2, 0.1]].forEach(function (q) { P.ball(q[2], x + q[0], 1.26 + q[1], z, '#dff79a', null, { glow: 1.05, fine: 1 }); }); },
    suns: function (P, L, x, z, r) { P.ball(0.3, x, 1.5, z, '#fff3b0', [1, 1, 0.4], { glow: 1.2, fine: 1 }); for (var i = 0; i < 8; i++) { var a = i / 8 * 6.283; P.box(0.08, 0.26 + (i % 2) * 0.12, 0.05, x + Math.cos(a) * 0.5, 1.4 + Math.sin(a) * 0.5, z, '#ffc85a', [0, 0, a - 1.57], { glow: 1.05 }); } P.box(0.1, 0.5, 0.1, x, 0.9, z, '#b9934e'); }
  });

  /** The whole cave for World3D.loadCave, on the scene it has just made. */
  function build(world, area) {
    var THREE = root.THREE, City = root.CampaignCity, C = area.cave, L = LOOK[area.id], P = new City.Card(), r = rng(hash(area.id) + 77), n = 0, i;
    var t = new THREE.CanvasTexture(paint(area)); t.anisotropy = 4;
    var floor = new THREE.Mesh(new THREE.PlaneGeometry((area.width + 2 * M) / S, (area.height + 2 * M) / S), new THREE.MeshLambertMaterial({ map: t }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(area.width / S / 2, 0, area.height / S / 2); floor.receiveShadow = true; floor.name = 'cave-floor'; floor.userData.noInk = true; world.scene.add(floor);
    rock(world, area);
    things(area).forEach(function (o) {
      var x = o.x / S, z = o.y / S, c = o.two ? L.glow2 : L.glow, s = o.size || 1;
      if (o.kind === 'crystal') {
        [[0, 0, 0.22, 1.15, 0], [-0.27, 0.08, 0.15, 0.7, 0.3], [0.26, 0.1, 0.14, 0.58, -0.35], [0.05, -0.2, 0.13, 0.8, -0.1]].forEach(function (q, k) { P.add(new THREE.OctahedronGeometry(q[2]), k ? c : '#ffffff', x + q[0], q[3] * 0.42, z + q[1], [0, o.turn * 6 + k, q[4]], { scale: [1, q[3] / q[2] / 1.9, 1], tones: [c, City.kit.mix(c, '#ffffff', 0.55), City.kit.mix(c, '#ffffff', 0.25)], glow: 0.92 }); });
        world.lampSpots.push({ x: x, y: 1.0, z: z, color: c, i: 1.0, d: 6 });
      } else if (o.kind === 'stone') P.can(0.28 * s, 0.03, 1.15 * s, x, 0, z, L.sheets[0], 6, [0, o.turn * 6, 0], { tones: [L.sheets[0], L.sheets[0], L.sheets[1], L.sheets[1]] });
      else if (o.kind === 'small') { P.ball(0.28 * s, x, 0.16 * s, z, L.sheets[1], [1, 0.8, 1], { ink: true, turn: o.turn * 6 }); P.ball(0.17 * s, x + 0.24 * s, 0.1 * s, z + 0.14, L.sheets[0], [1, 0.8, 1], { ink: true }); }
    });
    for (i = 0; i < 900 && n < 13; i++) { var mx = r() * area.width, my = 50 + r() * (area.height - 190), d = field(C, mx, my), sy = field(C, mx, my + 24) < d - 14; if (d > 26 && d < 38 && sy) { MARKS[L.mark](P, L, mx / S, my / S, r()); n++; i += 25; } }   // only on walls that face the camera
    // the way out: a card arch with daylight on the floor under it
    var ex = C.exit[0] / S, ez = C.exit[1] / S + 0.55;
    [-1, 1].forEach(function (s) { P.box(0.42, 1.5, 0.42, ex + s * 1.42, 0, ez, L.sheets[1]); P.box(0.54, 0.12, 0.54, ex + s * 1.42, 1.5, ez, CREAM); P.can(0.13, 0.13, 0.26, ex + s * 1.42, 1.62, ez, '#ffd98a', 6, null, { glow: 1 }); P.can(0.2, 0.03, 0.14, ex + s * 1.42, 1.88, ez, L.sheets[3], 6); });
    world.lampSpots.push({ x: ex, y: 1, z: ez - 0.4, color: '#ffe2a8', i: 1.2, d: 7 });
    var m = P.mesh(world.scene); m.name = 'cave-dressing';
    C.chests.forEach(function (c) { chest(world, c); });
  }

  function chest(world, c) {
    var City = root.CampaignCity, P = new City.Card(), x = c.x / S, z = c.y / S, THREE = root.THREE;
    P.box(1.0, 0.48, 0.62, x, 0, z, '#8a5a2b');
    if (c.opened) { P.box(0.84, 0.03, 0.46, x, 0.47, z, '#2e2114', null, { ink: false }); P.box(1.04, 0.6, 0.12, x, 0.46, z - 0.36, '#a8713a', [-0.3, 0, 0]); }
    else { P.add(new THREE.CylinderGeometry(0.33, 0.33, 1.04, 10, 1, false, 0, Math.PI), '#a8713a', x, 0.48, z, [0, 0, Math.PI / 2]); P.box(0.18, 0.22, 0.08, x, 0.36, z + 0.33, '#ffe08a', null, { glow: 0.95 }); world.lampSpots.push({ x: x, y: 0.9, z: z + 0.4, color: '#ffd56a', i: 0.9, d: 5 }); }
    [-0.33, 0.33].forEach(function (o) { P.box(0.12, 0.5, 0.66, x + o, 0, z, '#d9b24a'); if (!c.opened) P.add(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 10, 1, false, 0, Math.PI), '#d9b24a', x + o, 0.48, z, [0, 0, Math.PI / 2]); });
    P.mesh(world.scene).name = 'cave-chest';
    if (!c.opened) {
      var glint = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2b0') })); glint.position.set(x, 1.15, z); world.scene.add(glint);
      world.crystals.push({ mesh: glint, y: 1.15, rune: { material: { opacity: 1 } }, phase: c.x % 6 });
    }
  }

  root.CampaignCaves = { LOOK: LOOK, field: field, things: things, blocked: blocked, ground: ground, props: props, prop: prop, build: build, chest: chest, MARKS: MARKS };
})(window);
