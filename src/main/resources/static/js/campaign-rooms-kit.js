/**
 * Paper rooms for the walkable world (World3D.loadInterior in campaign-world3d.js).
 *
 * A room is an opened gift box: a card floor and three walls standing in the realm's own yard, one shaped window, full
 * shelves and one warm pool of light at the counter. Four furniture plans (shop, trader, broker, home, plus Sanctuary's
 * own three) come from campaign-rooms.js, which also owns collision for both views; the thirteen kits below only
 * decide what a room is made of. Everything that stands still is one merged mesh and one line mesh.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;

  var S = 40, X0 = 2, X1 = 14, Z0 = 3, Z1 = 15, WALL = 2.8;   // map px per tile; the walls' inner faces, in tiles

  // floor: [pattern, base, dark, light]; wall: [pattern, base, dado]; wood/cut: furniture and its lighter top; win: window
  // shape and the view in it [sky, land]; yard, leaf: what stands outside; day: daylight colour; lamp: the counter's glow.
  var KITS = {
    // nobody's realm: rough boards, daub and whatever was left behind (the Wildlands' hovels)
    hovel: { floor: ['boards', '#7d5f42', '#523a28', '#93724f'], wall: ['panels', '#b59a74', '#6b4c34'], wood: '#5e4230', cut: '#a37c50', cloth: '#8a6a44', trim: '#c9a468',
      win: ['cross', '#9fc0c4', '#7f9a52'], yard: '#8f9a58', leaf: ['#7fa246', '#97b656', '#668a3a'], tree: 'round', day: '#f4dcb0', lamp: '#ffb866', goods: ['#8a4a3a', '#b98a3c', '#5f7a48', '#5a6a7c', '#7a5f78', '#d8c49a'] },
    sanctuary: { floor: ['boards', '#a8794f', '#7c5437', '#c39468'], wall: ['panels', '#e6d2a6', '#8a5f3e'], wood: '#7c5236', cut: '#c8995f', cloth: '#2f4f86', trim: '#e2bd62',
      win: ['cross', '#a9d3e2', '#8fb35c'], yard: '#a9b566', leaf: ['#7fa246', '#97b656', '#668a3a'], tree: 'round', day: '#fff0cf', lamp: '#ffcf86', goods: ['#b0483a', '#d9a441', '#5c8a4a', '#40658f', '#8a5f96', '#eadfbd'] },
    fire: { floor: ['brick', '#94634e', '#663c34', '#b98263'], wall: ['brick', '#d3a680', '#6f4438'], wood: '#5e3a30', cut: '#c07a4c', cloth: '#96402a', trim: '#f0b878',
      win: ['arch', '#f7b77a', '#b04a2c'], yard: '#c27a4c', leaf: ['#cf6a2c', '#e0913c', '#a8452a'], tree: 'round', day: '#ffd9a6', lamp: '#ff9f52', goods: ['#8f2f22', '#d9782f', '#f0b553', '#4b3632', '#c9beae', '#a85a3a'] },
    earth: { floor: ['rounds', '#8a6a45', '#5c4630', '#b9945f'], wall: ['bark', '#c4b184', '#5b6b39'], wood: '#654a30', cut: '#a98652', cloth: '#4c6a26', trim: '#d9c06a',
      win: ['round', '#cfe5b4', '#5f8b3f'], yard: '#6f9850', leaf: ['#4f8234', '#659a40', '#3f6d2e'], tree: 'round', day: '#f4f3c6', lamp: '#ffd98a', goods: ['#74934a', '#b5813f', '#e0c884', '#7d5a3c', '#a4522f', '#cdd8a0'] },
    ice: { floor: ['boards', '#a9bccb', '#7e96ad', '#cadae5'], wall: ['panels', '#dbe7ef', '#5d80a6'], wood: '#5c738e', cut: '#c3d5e2', cloth: '#2f639b', trim: '#d9f1ff',
      win: ['tall', '#bcdcf2', '#f4faff'], yard: '#d5e3ee', leaf: ['#e6f0f7', '#bfd4e4', '#9fbcd2'], tree: 'fir', day: '#e4f1ff', lamp: '#ffd59a', goods: ['#4b7fae', '#e9f3f8', '#94bfda', '#b7614f', '#d9c08a', '#6f87a8'] },
    wind: { floor: ['weave', '#c9b27d', '#a58a57', '#e2d1a2'], wall: ['panels', '#e5e6c8', '#6fa292'], wood: '#94794d', cut: '#dcc692', cloth: '#2b7565', trim: '#d9f5e6',
      win: ['shutters', '#c4e6e8', '#b4d08a'], yard: '#adc887', leaf: ['#a4c66e', '#c6da88', '#83b06a'], tree: 'round', day: '#fbfbe2', lamp: '#ffe3a0', goods: ['#5da08d', '#f0e8cc', '#e2b45c', '#c9654c', '#a9c98a', '#8f7a52'] },
    water: { floor: ['glass', '#8fb9b6', '#5f9099', '#c3dcd2'], wall: ['scales', '#eadcc4', '#4b8b9e'], wood: '#6f8c92', cut: '#efe0c2', cloth: '#22669f', trim: '#e8fbff',
      win: ['port', '#8fd0e0', '#3d8fb4'], yard: '#dfcd9e', leaf: ['#63a57a', '#83bd8a', '#4b8c6c'], tree: 'palm', day: '#ecfbf6', lamp: '#ffd9a0', goods: ['#e58a70', '#f6eddb', '#4e9db4', '#2f6b8e', '#e9c777', '#a7d6cc'] },
    metal: { floor: ['plates', '#858d89', '#5d6664', '#a5aca6'], wall: ['rivets', '#b3b9b0', '#4c5759'], wood: '#4f585b', cut: '#b98858', cloth: '#56607a', trim: '#e0b181',
      win: ['grid', '#d4dcd2', '#879684'], yard: '#8b9a8e', leaf: ['#6e8a74', '#86a088', '#587260'], tree: 'fir', day: '#eceee2', lamp: '#ffbf7a', goods: ['#c07f49', '#808b8c', '#dadccf', '#3f4a50', '#a8563c', '#9fb08f'] },
    electric: { floor: ['checker', '#7a80aa', '#5a6192', '#9aa0c6'], wall: ['panels', '#c0c3dc', '#3d4b84'], wood: '#424c7c', cut: '#a4a8cb', cloth: '#33478c', trim: '#ffd84e',
      win: ['slit', '#8f9ad8', '#4a5696'], yard: '#7a89c0', leaf: ['#5d7f97', '#7396a8', '#4a6a84'], tree: 'fir', day: '#dfe2ff', lamp: '#ffe07a', goods: ['#e6bf3c', '#3f569a', '#dfe2f0', '#8a6fb8', '#5f9fc4', '#3a3f5e'] },
    poison: { floor: ['boards', '#77704c', '#524e36', '#968e64'], wall: ['bark', '#cbc79c', '#5e4660'], wood: '#574a3a', cut: '#a59765', cloth: '#643f6c', trim: '#c3cf82',
      win: ['lancet', '#cfe2a4', '#7c8f45'], yard: '#8a9a4f', leaf: ['#728c3c', '#8ba34a', '#7b4c80'], tree: 'cap', day: '#eef6c4', lamp: '#d9ec86', goods: ['#7ab04a', '#7d4684', '#dcd3a4', '#a9c65a', '#4e4a35', '#b4708f'] },
    light: { floor: ['squares', '#dcbe84', '#c09a58', '#f2e0b4'], wall: ['panels', '#f3e7c6', '#cf9f48'], wood: '#a97838', cut: '#f3dda6', cloth: '#c98a24', trim: '#fff2c4',
      win: ['fan', '#fde3a6', '#f3c468'], yard: '#e4c677', leaf: ['#e0be58', '#eed27a', '#c5a045'], tree: 'round', day: '#fff0c0', lamp: '#ffd98a', goods: ['#e2a93c', '#fbf3da', '#9cc3da', '#d0744c', '#c8b27a', '#efd792'] },
    shadow: { floor: ['boards', '#6d5a80', '#4c3d62', '#87739b'], wall: ['panels', '#8e7cab', '#4a3868'], wood: '#4b3a5c', cut: '#9a7fa8', cloth: '#54367f', trim: '#f0b155',
      win: ['moon', '#4d4480', '#372c5c'], yard: '#66548a', leaf: ['#6a4e94', '#7f62ab', '#543c7a'], tree: 'round', day: '#d8cbf4', lamp: '#ffae4e', goods: ['#e0a045', '#4d3a78', '#b29ad0', '#7c4a8c', '#d8cfe4', '#38305a'] },
    psychic: { floor: ['fold', '#c6a2cc', '#a583b6', '#e2c6e0'], wall: ['folds', '#ecd3e6', '#a673b4'], wood: '#8b68a4', cut: '#e6c2dd', cloth: '#a246a6', trim: '#ffe0f6',
      win: ['diamond', '#cfd0f8', '#e7a9da'], yard: '#d3a1cb', leaf: ['#d58cc4', '#b894dc', '#e8aed2'], tree: 'round', day: '#fde6fa', lamp: '#ffc4dc', goods: ['#c77ac4', '#8fa2e4', '#f6e2ee', '#f0c46c', '#7d5fae', '#a9d6dc'] },
    undead: { floor: ['slate', '#827d8a', '#605b6a', '#9d98a2'], wall: ['panels', '#cbc4b2', '#5f6870'], wood: '#59525c', cut: '#a79f92', cloth: '#357a74', trim: '#d9c98c',
      win: ['pair', '#c9cddb', '#93a08f'], yard: '#9790a4', leaf: ['#8a9584', '#a0a896', '#737f72'], tree: 'bare', day: '#eceaf4', lamp: '#ffd58e', goods: ['#6f8a86', '#d9d2bd', '#8c7f9c', '#b98d58', '#4d5a62', '#b7b09f'] }
  };

  function col(c) { return new THREE.Color(c); }
  function mix(a, b, t) { return '#' + col(a).lerp(col(b), t).getHexString(); }
  function rng(seed) { var t = seed >>> 0; return function () { t = Math.imul(t, 1664525) + 1013904223 >>> 0; return t / 4294967296; }; }

  /** Collects still pieces into one vertex-coloured mesh, with their fold lines in another. */
  function Paper() { this.pos = []; this.nor = []; this.col = []; this.ink = []; this.lines = {}; }
  Paper.prototype.add = function (geo, color, x, y, z, rot, noInk) {
    var g = geo.index ? geo.toNonIndexed() : geo.clone(), m = new THREE.Matrix4(), c = col(color), i;
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rot || [])[0] || 0, (rot || [])[1] || 0, (rot || [])[2] || 0)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m); g.computeVertexNormals();
    var p = g.attributes.position, n = g.attributes.normal;
    for (i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.r, c.g, c.b); }
    if (!noInk) { var e = new THREE.EdgesGeometry(g, 30), a = e.attributes.position.array; for (i = 0; i < a.length; i++) this.ink.push(a[i]); e.dispose(); }
    g.dispose(); geo.dispose();
  };
  /** A card box between two floor corners, h tall, standing on y0. */
  Paper.prototype.box = function (x0, z0, x1, z1, h, color, y0, noInk) { this.add(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), color, (x0 + x1) / 2, (y0 || 0) + h / 2, (z0 + z1) / 2, null, noInk); };
  Paper.prototype.can = function (x, z, r0, r1, h, color, y0, sides, noInk) { this.add(new THREE.CylinderGeometry(r1, r0, h, sides || 8), color, x, (y0 || 0) + h / 2, z, null, noInk); };
  Paper.prototype.mesh = function (scene, basic) {
    if (!this.pos.length) return null;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    var m = new THREE.Mesh(g, basic ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.castShadow = m.receiveShadow = !basic; m.userData.noInk = true;
    if (this.ink.length) {
      var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(this.ink, 3));
      m.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: col('#2b2233'), transparent: true, opacity: 0.6 })));
    }
    scene.add(m); return m;
  };

  function canvas(w, h, paint) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function plane(scene, w, h, mat, x, y, z, flat) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    if (flat) m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z); m.receiveShadow = true; m.userData.noInk = true; scene.add(m); return m;
  }

  // ---- floors and walls, painted once ------------------------------------------------------------------------------

  /** Paper fibres and soft blotches, so no sheet is a flat fill. */
  function tooth(g, w, h, r, n) {
    for (var i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,40,30,.05)' : 'rgba(255,255,255,.08)'; g.fillRect(r() * w, r() * h, 2 + r() * 7, 1 + r()); }
  }
  function pattern(g, w, h, kind, base, dark, light, u, r) {   // u: one tile in canvas px
    var x, y, i, j, row = 0;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    function piece(px, py, pw, ph, t) { g.fillStyle = mix(base, t < 0.5 ? dark : light, Math.abs(t - 0.5) * 0.55); g.fillRect(px, py, pw, ph); }
    if (kind === 'boards') {
      for (y = 0; y < h; y += u * 0.5, row++) for (x = -((row * 1.7) % 3) * u; x < w; x += u * 3) { piece(x + 1, y + 1, u * 3 - 2, u * 0.5 - 2, r()); g.fillStyle = mix(base, light, 0.45); g.fillRect(x + 1, y + 1, u * 3 - 2, 1.5); g.fillStyle = mix(base, dark, 0.8); g.fillRect(x, y + u * 0.5 - 2, u * 3, 2); g.fillRect(x, y, 2, u * 0.5); }
    } else if (kind === 'brick') {
      g.fillStyle = mix(base, dark, 0.65); g.fillRect(0, 0, w, h);
      for (y = 0; y < h; y += u * 0.44, row++) for (x = -(row % 2) * u * 0.45; x < w; x += u * 0.9) { piece(x + 2, y + 2, u * 0.9 - 4, u * 0.44 - 4, r()); g.fillStyle = 'rgba(255,235,205,.22)'; g.fillRect(x + 2, y + 2, u * 0.9 - 4, 1.5); }
    } else if (kind === 'rounds') {
      g.fillStyle = mix(base, dark, 0.7); g.fillRect(0, 0, w, h);
      for (y = 0; y < h + u; y += u * 0.72, row++) for (x = (row % 2) * u * 0.42; x < w + u; x += u * 0.84) {
        var rr = u * (0.36 + r() * 0.07), cx = x + (r() - 0.5) * 5, cy = y + (r() - 0.5) * 5;
        for (i = 0; i < 4; i++) { g.beginPath(); g.arc(cx, cy, rr * (1 - i * 0.26), 0, 7); g.fillStyle = i % 2 ? mix(base, dark, 0.18) : mix(base, light, 0.35 + r() * 0.35); g.fill(); }
      }
    } else if (kind === 'weave') {
      for (y = 0; y < h; y += u * 0.5, row++) for (x = 0, i = 0; x < w; x += u * 0.5, i++) {
        var up = (row + i) % 2; piece(x + 1, y + 1, u * 0.5 - 2, u * 0.5 - 2, up ? 0.8 : 0.35);
        g.fillStyle = mix(base, dark, 0.4); for (j = 1; j < 4; j++) up ? g.fillRect(x + j * u * 0.125, y + 2, 1, u * 0.5 - 4) : g.fillRect(x + 2, y + j * u * 0.125, u * 0.5 - 4, 1);
      }
    } else if (kind === 'glass' || kind === 'squares' || kind === 'checker' || kind === 'plates') {
      var sz = kind === 'plates' ? u * 2 : kind === 'checker' ? u : u * 0.8;
      for (y = 0; y < h; y += sz, row++) for (x = 0, i = 0; x < w; x += sz, i++) {
        piece(x, y, sz, sz, kind === 'checker' ? ((row + i) % 2 ? 0.1 : 0.85) : 0.25 + r() * 0.6);
        g.strokeStyle = mix(base, dark, 0.75); g.lineWidth = 2.5; g.strokeRect(x + 1, y + 1, sz - 2, sz - 2);
        g.strokeStyle = mix(base, light, 0.8); g.lineWidth = 1.2; g.strokeRect(x + 3.5, y + 3.5, sz - 7, sz - 7);
        if (kind === 'glass') { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + sz * 0.22, y + sz * 0.62); g.quadraticCurveTo(x + sz * 0.45, y + sz * 0.4, x + sz * 0.72, y + sz * 0.56); g.stroke(); }
        if (kind === 'plates') [[8, 8], [sz - 8, 8], [8, sz - 8], [sz - 8, sz - 8]].forEach(function (p) { g.fillStyle = mix(base, dark, 0.8); g.beginPath(); g.arc(x + p[0], y + p[1], 3, 0, 7); g.fill(); });
      }
    } else if (kind === 'fold' || kind === 'folds') {
      var f = u;
      for (y = 0; y < h; y += f, row++) for (x = 0, i = 0; x < w; x += f, i++) [0, 1].forEach(function (t) {
        g.fillStyle = mix(base, t ? dark : light, 0.18 + r() * 0.42); g.beginPath();
        if ((row + i) % 2) { g.moveTo(x + (t ? f : 0), y + (t ? f : 0)); g.lineTo(x + f, y); g.lineTo(x, y + f); } else { g.moveTo(x + (t ? f : 0), y + (t ? 0 : f)); g.lineTo(x, y); g.lineTo(x + f, y + f); }
        g.fill();
      });
    } else if (kind === 'slate') {
      g.fillStyle = mix(base, dark, 0.7); g.fillRect(0, 0, w, h);
      for (y = 0; y < h; y += u * 0.8, row++) for (x = -(row % 2) * u * 0.5; x < w;) {
        var pw = u * (0.8 + r() * 0.8), k = 3; g.fillStyle = mix(base, r() < 0.5 ? dark : light, r() * 0.4); g.beginPath();
        g.moveTo(x + k + r() * 5, y + k); g.lineTo(x + pw - k, y + k + r() * 5); g.lineTo(x + pw - k - r() * 5, y + u * 0.8 - k); g.lineTo(x + k, y + u * 0.8 - k - r() * 5); g.fill(); x += pw;
      }
    } else if (kind === 'bark') {
      for (x = 0; x < w; x += u * 0.55) { piece(x, 0, u * 0.55, h, r()); g.fillStyle = mix(base, dark, 0.5); g.fillRect(x, 0, 2, h); }
    } else if (kind === 'scales') {
      for (y = -u * 0.3; y < h; y += u * 0.32, row++) for (x = -(row % 2) * u * 0.32; x < w; x += u * 0.64) { g.fillStyle = mix(base, r() < 0.5 ? '#ffffff' : light, r() * 0.35); g.strokeStyle = mix(base, dark, 0.3); g.lineWidth = 1.6; g.beginPath(); g.arc(x + u * 0.32, y, u * 0.32, 0, Math.PI); g.fill(); g.stroke(); }
    } else {   // panels, rivets
      for (x = 0; x < w; x += u * 1.5) {
        g.fillStyle = mix(base, dark, 0.16); g.fillRect(x, 0, 2, h);
        if (kind === 'rivets') { g.fillStyle = mix(base, dark, 0.55); for (y = 10; y < h; y += u * 0.42) { g.beginPath(); g.arc(x + 8, y, 2.4, 0, 7); g.fill(); } }
      }
    }
    tooth(g, w, h, r, w * h / 900);
  }

  /** Sanctuary's own sign, an eight-point compass star. Every other realm has its element's emblem. */
  function compass(g, x, y, r, light, dark) {
    [[r, dark], [r * 0.9, light], [r * 0.8, dark]].forEach(function (c) { g.fillStyle = c[1]; g.beginPath(); g.arc(x, y, c[0], 0, 7); g.fill(); });
    g.fillStyle = light; g.beginPath();
    for (var i = 0; i < 16; i++) { var a = i * Math.PI / 8, d = r * (i % 4 === 0 ? 0.72 : i % 2 === 0 ? 0.42 : 0.15); g[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * d, y - Math.cos(a) * d); }
    g.fill();
  }
  function floorTexture(kit, T, round) {
    var u = 64, n = 12 * u;
    return canvas(n, n, function (g) {
      pattern(g, n, n, kit.floor[0], kit.floor[1], kit.floor[2], kit.floor[3], u, rng(71));
      // corners a step darker, the counter's end warm: the light a real lamp would leave, without paying for one
      var v = g.createRadialGradient(n / 2, n * 0.42, n * 0.2, n / 2, n * 0.45, n * 0.75);
      v.addColorStop(0, 'rgba(255,236,190,.2)'); v.addColorStop(0.45, 'rgba(255,236,190,0)'); v.addColorStop(1, 'rgba(40,24,48,.42)');
      g.fillStyle = v; g.fillRect(0, 0, n, n);
      var s = g.createLinearGradient(0, 0, 0, u * 1.1); s.addColorStop(0, 'rgba(40,24,40,.4)'); s.addColorStop(1, 'rgba(40,24,40,0)'); g.fillStyle = s; g.fillRect(0, 0, n, u * 1.1);
      // the rug: a cut sheet with a stitched border and the realm's emblem
      var cx = n / 2, cz = (435 / S - Z0) * u, w = 5.7 * u, h = 3.4 * u, rug = T.rug || kit.cloth, trim = T.trim || kit.trim;
      function shape(grow) { g.beginPath(); if (round) g.ellipse(cx, cz, h * 0.62 + grow, h * 0.52 + grow, 0, 0, 7); else g.rect(cx - w / 2 - grow, cz - h / 2 - grow, w + grow * 2, h + grow * 2); }
      g.save(); g.translate(5, 7); shape(3); g.fillStyle = 'rgba(30,18,30,.35)'; g.fill(); g.restore();
      shape(3); g.fillStyle = '#f5e8cb'; g.fill(); shape(0); g.fillStyle = trim; g.fill(); shape(-9); g.fillStyle = rug; g.fill();
      shape(-17); g.setLineDash([9, 8]); g.lineWidth = 2.5; g.strokeStyle = trim; g.stroke(); g.setLineDash([]);
      if (!round) [-1, 1].forEach(function (d) { for (var i = 0; i < 26; i++) { g.fillStyle = trim; g.fillRect(cx + d * (w / 2 + 3) - (d < 0 ? 9 : 0), cz - h / 2 + 3 + i * (h - 6) / 26, 9, 4); } });
      if (T.crest) root.CampaignEmblems.paint(g, cx, cz, h * 0.33, T.crest);
      else compass(g, cx, cz, h * 0.33, trim, rug);
    });
  }
  function wallTexture(kit, sample, frieze) {
    var u = 64;
    return canvas(sample ? 256 : 768, Math.round(WALL * u), function (g, w, h) {
      pattern(g, w, h, kit.wall[0], kit.wall[1], mix(kit.wall[1], '#4a3240', 0.55), mix(kit.wall[1], '#fffaf0', 0.6), u, rng(13));
      var d = h * 0.74;
      if (frieze) { g.globalAlpha = 0.82; frieze(g, w, d, h * 0.3, mix(kit.wall[1], kit.wall[2], 0.6), mix(kit.wall[1], kit.trim, 0.7)); g.globalAlpha = 1; }
      g.fillStyle = 'rgba(40,24,40,.18)'; g.fillRect(0, d - 6, w, 6);
      g.fillStyle = kit.wall[2]; g.fillRect(0, d, w, h - d); g.fillStyle = mix(kit.wall[2], '#ffffff', 0.3); g.fillRect(0, d, w, 4);
      for (var x = 0; x < w; x += 48) { g.fillStyle = 'rgba(20,10,20,.2)'; g.fillRect(x, d + 6, 3, h); }
      if (!sample) {   // light falls off to the corners
        var v = g.createRadialGradient(w / 2, h * 0.4, 60, w / 2, h * 0.5, w * 0.56); v.addColorStop(0, 'rgba(255,240,205,.22)'); v.addColorStop(0.5, 'rgba(255,240,205,0)'); v.addColorStop(1, 'rgba(40,24,48,.34)');
        g.fillStyle = v; g.fillRect(0, 0, w, h);
      }
    });
  }

  // ---- windows ------------------------------------------------------------------------------------------------------

  /** Window openings in a 2.4 x 1.8 field (unit: 100 px a tile), as paths. Each realm has its own silhouette. */
  var OPEN = {
    cross: function (g) { g.rect(40, 24, 160, 132); },
    arch: function (g) { g.moveTo(44, 158); g.lineTo(44, 100); g.arc(120, 100, 76, Math.PI, 0); g.lineTo(196, 158); g.closePath(); },
    round: function (g) { g.arc(120, 90, 72, 0, 7); },
    tall: function (g) { g.rect(46, 14, 66, 146); g.rect(128, 14, 66, 146); },
    shutters: function (g) { g.rect(36, 40, 168, 104); },
    port: function (g) { g.arc(66, 92, 50, 0, 7); g.closePath(); g.moveTo(224, 92); g.arc(174, 92, 50, 0, 7); },
    grid: function (g) { g.rect(14, 30, 212, 118); },
    slit: function (g) { [44, 104, 164].forEach(function (x) { g.moveTo(x, 160); g.lineTo(x, 34); g.lineTo(x + 32, 12); g.lineTo(x + 32, 138); g.closePath(); }); },
    lancet: function (g) { g.moveTo(40, 160); g.lineTo(40, 84); g.quadraticCurveTo(62, 26, 120, 8); g.quadraticCurveTo(178, 26, 200, 84); g.lineTo(200, 160); g.closePath(); },
    fan: function (g) { g.arc(120, 146, 104, Math.PI, 0); g.closePath(); },
    moon: function (g) { g.arc(112, 90, 76, 0.75, Math.PI * 2 - 0.75); g.arc(146, 90, 57, Math.PI * 2 - 1.12, 1.12, true); g.closePath(); },
    diamond: function (g) { g.moveTo(120, 2); g.lineTo(214, 90); g.lineTo(120, 178); g.lineTo(26, 90); g.closePath(); },
    pair: function (g) { [36, 128].forEach(function (x) { g.moveTo(x, 162); g.lineTo(x, 74); g.quadraticCurveTo(x + 6, 34, x + 38, 14); g.quadraticCurveTo(x + 70, 34, x + 76, 74); g.lineTo(x + 76, 162); g.closePath(); }); }
  };
  function bars(g, kind) {
    g.beginPath();
    if (kind === 'cross' || kind === 'shutters') { g.moveTo(120, 10); g.lineTo(120, 170); g.moveTo(20, 90); g.lineTo(220, 90); }
    else if (kind === 'arch') { g.moveTo(120, 20); g.lineTo(120, 160); g.moveTo(44, 104); g.lineTo(196, 104); }
    else if (kind === 'round') { for (var i = 0; i < 3; i++) { var a = i * Math.PI / 3; g.moveTo(120 - Math.cos(a) * 76, 90 - Math.sin(a) * 76); g.lineTo(120 + Math.cos(a) * 76, 90 + Math.sin(a) * 76); } }
    else if (kind === 'tall') { [50, 86, 122].forEach(function (y) { g.moveTo(40, y); g.lineTo(200, y); }); }
    else if (kind === 'grid') { for (i = 1; i < 6; i++) { g.moveTo(14 + i * 35.3, 24); g.lineTo(14 + i * 35.3, 152); } g.moveTo(10, 88); g.lineTo(230, 88); }
    else if (kind === 'lancet') { g.moveTo(120, 8); g.lineTo(120, 162); g.moveTo(40, 88); g.lineTo(200, 88); g.moveTo(120, 88); g.lineTo(66, 40); g.moveTo(120, 88); g.lineTo(174, 40); }
    else if (kind === 'fan') { [0.25, 0.5, 0.75].forEach(function (f) { g.moveTo(120, 146); g.lineTo(120 - Math.cos(f * Math.PI) * 106, 146 - Math.sin(f * Math.PI) * 106); }); g.moveTo(164, 146); g.arc(120, 146, 44, 0, Math.PI, true); }
    else if (kind === 'diamond') { g.moveTo(120, 0); g.lineTo(120, 180); g.moveTo(26, 90); g.lineTo(214, 90); }
    g.stroke();
  }
  function windowTexture(kit) {
    var kind = kit.win[0], sky = kit.win[1], land = kit.win[2];
    return canvas(480, 360, function (g) {
      g.scale(2, 2); g.lineJoin = 'round';
      if (kind === 'shutters') [[4, 0], [204, 0]].forEach(function (p) { g.fillStyle = kit.wood; g.fillRect(p[0], 34, 32, 116); g.fillStyle = kit.cut; for (var y = 40; y < 144; y += 14) g.fillRect(p[0] + 4, y, 24, 8); });
      g.save(); g.translate(3, 5); g.beginPath(); OPEN[kind](g); g.lineWidth = 15; g.strokeStyle = 'rgba(30,18,30,.4)'; g.stroke(); g.restore();
      g.beginPath(); OPEN[kind](g); g.lineWidth = 17; g.strokeStyle = kit.wood; g.stroke(); g.lineWidth = 11; g.strokeStyle = kit.cut; g.stroke();
      g.save(); g.beginPath(); OPEN[kind](g); g.clip();
      var s = g.createLinearGradient(0, 10, 0, 160); s.addColorStop(0, sky); s.addColorStop(1, mix(sky, '#fffbe8', 0.6)); g.fillStyle = s; g.fillRect(0, 0, 240, 180);
      g.fillStyle = 'rgba(255,253,235,.85)'; g.beginPath(); g.arc(166, 56, 15, 0, 7); g.fill();
      [[0.35, 118, 0], [0, 138, 70]].forEach(function (l) { g.fillStyle = mix(land, sky, l[0]); g.beginPath(); g.moveTo(0, 180); g.lineTo(0, l[1]); g.quadraticCurveTo(50 + l[2], l[1] - 30, 110 + l[2] / 2, l[1] - 4); g.quadraticCurveTo(170 + l[2] / 3, l[1] + 14, 240, l[1] - 18); g.lineTo(240, 180); g.fill(); });
      g.lineWidth = 6; g.strokeStyle = kit.wood; bars(g, kind); g.lineWidth = 3; g.strokeStyle = kit.cut; bars(g, kind);
      g.restore();
      if (kind === 'tall') { g.fillStyle = '#ffffff'; g.fillRect(36, 158, 168, 10); }
    });
  }
  /** The same silhouette in light, laid on the floor: soft-edged, still, and beside the rug rather than over its emblem. */
  function daylight(scene, kit, x, z) {
    var t = canvas(240, 180, function (g) {
      g.filter = 'blur(3px)'; g.beginPath(); OPEN[kit.win[0]](g); g.fillStyle = '#fff'; g.fill(); g.filter = 'none';
      g.globalCompositeOperation = 'destination-out'; g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.8)'; bars(g, kit.win[0]);
    });
    var geo = new THREE.PlaneGeometry(2.3, 2.5), a = geo.attributes.position;
    geo.rotateX(-Math.PI / 2);
    for (var i = 0; i < 4; i++) a.setX(i, a.getX(i) + a.getZ(i) * 0.42);   // the sun stands to the left of the back wall
    var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, color: col(kit.day), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, 0.03, z); m.userData.noInk = true; scene.add(m);
  }

  // ---- furniture, from the footprints both views collide with --------------------------------------------------------

  function goodsRow(P, k, r, x0, x1, z, y, kind) {
    for (var x = x0; x < x1 - 0.16; ) {
      var w = 0.2 + r() * 0.12, h = 0.2 + r() * 0.2, c = k.goods[Math.floor(r() * k.goods.length)];
      if (x + w > x1) break;
      if (kind === 'scroll') { P.add(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 6), r() < 0.7 ? '#efe2bd' : c, x + w / 2, y + 0.08, z, [Math.PI / 2, 0, 0], true); }
      else if (r() < 0.4) { P.can(x + w / 2, z, w / 2, w / 2.4, h, c, y, 5, true); P.box(x + w * 0.3, z - w * 0.2, x + w * 0.7, z + w * 0.2, 0.05, k.cut, y + h, true); }
      else P.box(x, z - 0.12, x + w, z + 0.1, h, c, y, true);
      x += w + 0.04 + r() * 0.05;
    }
  }
  // Most hearths burn as hearths do. These realms' fires have their own colour.
  var HEARTH = { electric: ['#6f8cff', '#a9c4ff', '#fff7b0'], poison: ['#7fb832', '#b9e25a', '#f2ffb0'], shadow: ['#8a5fd0', '#c39bff', '#ffe0a0'], psychic: ['#e07ad0', '#f7b0ea', '#fff0fb'], undead: ['#3fb0a6', '#86e3d3', '#f0fffb'], ice: ['#5fa9dc', '#a6dbf7', '#ffffff'], light: ['#ffc23c', '#ffe07a', '#fffbe0'] };
  var MAKE = {
    /** An open case: back, sides and boards, with the goods standing on them where they can be seen. */
    shelf: function (P, k, x0, z0, x1, z1, r) {
      var back = mix(k.wood, '#1d1420', 0.25);
      P.box(x0, z0, x1, z0 + 0.12, 2.1, back); P.box(x0, z0, x0 + 0.1, z1, 2.15, k.wood); P.box(x1 - 0.1, z0, x1, z1, 2.15, k.wood); P.box(x0 - 0.06, z0, x1 + 0.06, z1 + 0.05, 0.09, k.cut, 2.15);
      P.box(x0, z0, x1, z1 + 0.02, 0.16, k.wood);
      [[0.16, 0.12], [0.78, 0], [1.38, 0]].forEach(function (s) { if (s[0] > 0.2) P.box(x0 + 0.1, z0 + 0.12, x1 - 0.1, z1, 0.07, k.cut, s[0]); goodsRow(P, k, r, x0 + 0.16, x1 - 0.14, z1 - 0.18 + s[1], s[0] + 0.07); });
      goodsRow(P, k, r, x0 + 0.3, x1 - 0.9, z0 + 0.4, 2.24);
    },
    pigeon: function (P, k, x0, z0, x1, z1, r) {
      P.box(x0, z0, x1, z0 + 0.2, 2.2, mix(k.wood, '#1d1420', 0.35)); P.box(x0 - 0.05, z0, x1 + 0.05, z1 + 0.04, 0.1, k.cut, 2.2);
      var n = 5, w = (x1 - x0) / n;
      for (var i = 0; i <= n; i++) P.box(x0 + i * w - 0.035, z0 + 0.2, x0 + i * w + 0.035, z1, 2.2, k.wood);
      for (var y = 0; y < 4; y++) { P.box(x0, z0 + 0.2, x1, z1, 0.06, k.cut, y * 0.54 + 0.1); for (i = 0; i < n; i++) if (r() < 0.85) for (var j = 0; j < 3; j++) P.add(new THREE.CylinderGeometry(0.075, 0.075, 0.4, 6), [k.goods[Math.floor(r() * 6)], '#efe2bd', '#e2d09d'][j], x0 + i * w + 0.14 + (j % 2) * 0.17 + (j === 2 ? 0.05 : 0), y * 0.54 + 0.25 + (j === 2 ? 0.14 : 0), z1 - 0.16, [Math.PI / 2, 0, 0], true); }
    },
    counter: function (P, k, x0, z0, x1, z1, r, ctx) {
      P.box(x0, z0, x1, z1, 0.88, k.wood); P.box(x0 - 0.08, z0 - 0.06, x1 + 0.08, z1 + 0.08, 0.1, k.cut, 0.88);
      for (var x = x0 + 0.22; x + 0.7 < x1; x += 0.92) P.box(x, z1, x + 0.7, z1 + 0.04, 0.56, mix(k.wood, k.cut, 0.35), 0.16);
      if (ctx.kind === 'trader') {   // a pair of scales
        var sx = x0 + 3.1, sz = (z0 + z1) / 2, m = '#caa14a';
        P.box(sx - 0.2, sz - 0.12, sx + 0.2, sz + 0.12, 0.08, m, 0.98); P.box(sx - 0.03, sz - 0.03, sx + 0.03, sz + 0.03, 0.8, m, 1.0); P.add(new THREE.BoxGeometry(1.0, 0.05, 0.05), m, sx, 1.76, sz, [0, 0, 0.1]);
        [-0.48, 0.48].forEach(function (d, i) { P.can(sx + d, sz, 0.1, 0.22, 0.08, m, i ? 1.44 : 1.3, 8); P.can(sx + d, sz, 0.012, 0.012, 0.36, m, i ? 1.48 : 1.34, 4, true); });
        goodsRow(P, k, r, x0 + 4.0, x1 - 0.6, sz, 0.98); goodsRow(P, k, r, x0 + 1.2, x0 + 2.4, sz, 0.98);
      } else goodsRow(P, k, r, x0 + 0.3, x0 + 1.7, (z0 + z1) / 2, 0.98), P.box(x1 - 1.5, z0 + 0.3, x1 - 0.7, z1 - 0.3, 0.05, '#f3e7c4', 0.98), P.can(x1 - 0.4, z0 + 0.45, 0.13, 0.1, 0.22, k.goods[1], 0.98, 8);
      if (ctx.kind === 'shop') {   // the striped awning says shop from across the room
        // it hangs behind the keeper, so the valance never covers a face
        var az = z0 - 1.45;
        [x0 + 0.05, x1 - 0.05].forEach(function (px) { P.box(px - 0.05, az - 0.05, px + 0.05, az + 0.05, 2.5, k.wood); });
        var n = 11, w = (x1 - x0 + 0.5) / n;
        for (var i = 0; i < n; i++) { var c = i % 2 ? '#f6ecd2' : k.cloth; P.add(new THREE.BoxGeometry(w, 0.05, 0.85), c, x0 - 0.25 + w * (i + 0.5), 2.56, az, [0.42, 0, 0], true); P.add(new THREE.CylinderGeometry(w / 2, w / 2, 0.05, 6, 1, false, 0, Math.PI), c, x0 - 0.25 + w * (i + 0.5), 2.39, az + 0.4, [Math.PI / 2, Math.PI / 2, 0], true); }
      }
    },
    bin: function (P, k, x0, z0, x1, z1, r) {
      P.box(x0, z0, x1, z1, 0.4, k.wood); P.add(new THREE.BoxGeometry(x1 - x0 + 0.06, 0.08, z1 - z0), k.cut, (x0 + x1) / 2, 0.58, (z0 + z1) / 2, [0.3, 0, 0]);
      var c = [k.goods[0], k.goods[2], k.goods[1]];
      for (var i = 0; i < 6; i++) for (var j = 0; j < 3; j++) P.add(new THREE.OctahedronGeometry(0.15), c[Math.floor(i / 2)], x0 + 0.2 + i * (x1 - x0 - 0.4) / 5, 0.84 - j * 0.11, z0 + 0.22 + j * 0.34, [r() * 3, r() * 3, 0], true);
      [1 / 3, 2 / 3].forEach(function (f) { var x = x0 + (x1 - x0) * f; P.add(new THREE.BoxGeometry(0.05, 0.3, z1 - z0), k.cut, x, 0.66, (z0 + z1) / 2, [0.3, 0, 0], true); });
    },
    crate: function (P, k, x0, z0, x1, z1) { crate(P, k, x0, z0, x1, z1, 0.85, 0); },
    stack: function (P, k, x0, z0, x1, z1, r) {   // a trader's wall of boxes: big below, small and tied on top
      var w = x1 - x0, z = z1 - 0.02, d = z1 - z0;
      crate(P, k, x0, z0, x0 + w * 0.52, z, 1.0, 0); crate(P, k, x0 + w * 0.56, z0 + 0.1, x1, z, 0.86, 0);
      crate(P, k, x0 + w * 0.12, z0 + 0.05, x0 + w * 0.62, z - 0.2, 0.8, 1.0, k.goods[1]); crate(P, k, x0 + w * 0.66, z0 + 0.1, x1 - 0.1, z - 0.3, 0.6, 0.86, k.goods[2]);
      if (d > 1) { P.box(x0 + w * 0.2, z0 + 0.15, x0 + w * 0.46, z - 0.5, 0.4, k.cloth, 1.8); P.box(x0 + w * 0.31, z0 + 0.14, x0 + w * 0.35, z - 0.49, 0.42, k.trim, 1.8, true); }
    },
    cart: function (P, k, x0, z0, x1, z1, r) {
      P.box(x0, z0, x1 - 0.5, z1, 0.14, k.cut, 0.5); [[z0, z0 + 0.08], [z1 - 0.08, z1]].forEach(function (z) { P.box(x0, z[0], x1 - 0.5, z[1], 0.3, k.wood, 0.62); }); P.box(x0, z0, x0 + 0.08, z1, 0.3, k.wood, 0.62);
      [z0 - 0.02, z1 + 0.02].forEach(function (z) { P.add(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 10), k.wood, x0 + 0.8, 0.42, z, [Math.PI / 2, 0, 0]); P.add(new THREE.CylinderGeometry(0.13, 0.13, 0.14, 8), k.trim, x0 + 0.8, 0.42, z, [Math.PI / 2, 0, 0], true); P.box(x1 - 0.6, z - 0.04, x1, z + 0.04, 0.08, k.cut, 0.58); });
      P.add(new THREE.DodecahedronGeometry(0.36, 0), k.goods[5], x0 + 0.5, 0.9, z0 + 0.45); P.box(x0 + 0.95, z0 + 0.3, x0 + 1.55, z1 - 0.3, 0.5, k.goods[0], 0.64); P.add(new THREE.DodecahedronGeometry(0.3, 0), k.goods[1], x0 + 0.5, 0.86, z1 - 0.42);
    },
    sack: function (P, k, x0, z0, x1, z1) { [[0.3, 0.55, 0.34], [0.72, 0.45, 0.3], [0.5, 0.8, 0.26]].forEach(function (s, i) { var x = x0 + (x1 - x0) * s[0], z = z0 + (z1 - z0) * s[1]; P.add(new THREE.DodecahedronGeometry(s[2], 0), i === 1 ? k.goods[5] : mix(k.cut, '#e8d9b0', 0.4), x, s[2] * 0.8, z, [0.3 * i, i, 0]); P.can(x, z, 0.1, 0.16, 0.14, k.trim, s[2] * 1.55, 6, true); }); },
    barrel: function (P, k, x0, z0, x1, z1) { var x = (x0 + x1) / 2, z = (z0 + z1) / 2, r = (x1 - x0) / 2; P.can(x, z, r * 0.82, r, 0.42, k.wood, 0, 10); P.can(x, z, r, r * 0.82, 0.42, k.wood, 0.42, 10); P.can(x, z, r * 1.04, r * 1.04, 0.07, k.trim, 0.39, 10, true); P.can(x, z, r * 0.7, r * 0.7, 0.03, k.cut, 0.84, 10, true); },
    plant: function (P, k, x0, z0, x1, z1) { var x = (x0 + x1) / 2, z = (z0 + z1) / 2; P.can(x, z, 0.2, 0.3, 0.42, k.cloth, 0, 7); foliage(P, k, x, z, 0.95, 0.42, 7); },
    teaTable: function (P, k, x0, z0, x1, z1) {
      var x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      var top = new THREE.CylinderGeometry((x1 - x0) / 2, (x1 - x0) / 2, 0.09, 14); top.scale(1, 1, (z1 - z0) / (x1 - x0) * 1.12);
      P.can(x, z, 0.4, 0.14, 0.66, k.wood, 0, 8); P.add(top, k.cut, x, 0.705, z); P.box(x - 0.3, z - 0.5, x + 0.3, z + 0.5, 0.02, k.cloth, 0.75, true);
      [[-0.7, 0.1], [0.7, -0.05]].forEach(function (d) { P.can(x + d[0], z + d[1], 0.2, 0.22, 0.03, '#f7ecd2', 0.75, 8, true); P.can(x + d[0], z + d[1], 0.09, 0.11, 0.16, k.goods[1], 0.78, 8, true); });
      P.can(x, z, 0.16, 0.12, 0.26, k.goods[0], 0.77, 8); P.can(x, z, 0.05, 0.05, 0.08, k.trim, 1.03, 6, true);
    },
    treasure: function () {},   // World3D builds it, as in a cave
    stool: function (P, k, x0, z0, x1, z1) { var x = (x0 + x1) / 2, z = (z0 + z1) / 2; P.can(x, z, 0.24, 0.2, 0.42, k.wood, 0, 7); P.can(x, z, 0.33, 0.33, 0.1, k.cloth, 0.42, 9); },
    bed: function (P, k, x0, z0, x1, z1) {
      P.box(x0, z0, x1, z1, 0.4, k.wood); P.box(x0 - 0.05, z0, x1 + 0.05, z0 + 0.14, 1.25, k.wood); P.box(x0 - 0.09, z0 - 0.03, x1 + 0.09, z0 + 0.17, 0.09, k.cut, 1.25); P.box(x0 - 0.04, z1 - 0.1, x1 + 0.04, z1 + 0.02, 0.62, k.wood);
      P.box(x0 + 0.07, z0 + 0.15, x1 - 0.07, z1 - 0.12, 0.2, '#f8ecd4', 0.4); P.box(x0 + 0.3, z0 + 0.28, x1 - 0.3, z0 + 0.85, 0.16, '#fffaf0', 0.6);
      var n = 4, m = 5, w = (x1 - x0 + 0.06) / n, d = (z1 - z0 - 1.25) / m;   // a patchwork quilt
      for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) P.box(x0 - 0.03 + i * w, z0 + 1.1 + j * d, x0 - 0.03 + (i + 1) * w, z0 + 1.1 + (j + 1) * d, 0.18, (i + j) % 3 === 0 ? k.cloth : (i + j) % 3 === 1 ? k.trim : k.goods[2], 0.5, true);
    },
    dresser: function (P, k, x0, z0, x1, z1, r) {
      P.box(x0, z0, x1, z1, 1.0, k.wood); P.box(x0 - 0.06, z0, x1 + 0.06, z1 + 0.06, 0.09, k.cut, 1.0);
      for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) { var x = x0 + 0.1 + i * (x1 - x0) / 2, w = (x1 - x0) / 2 - 0.2; P.box(x, z1, x + w, z1 + 0.04, 0.34, mix(k.wood, k.cut, 0.45), 0.14 + j * 0.44); P.box(x + w / 2 - 0.06, z1 + 0.04, x + w / 2 + 0.06, z1 + 0.09, 0.06, k.trim, 0.28 + j * 0.44, true); }
      P.box(x0 + 0.2, z0 + 0.1, x1 - 0.2, z0 + 0.18, 0.9, k.cut, 1.09); goodsRow(P, k, r, x0 + 0.2, x1 - 0.2, z1 - 0.3, 1.09);
    },
    chest: function (P, k, x0, z0, x1, z1) { P.box(x0, z0, x1, z1, 0.8, k.wood); P.box(x0 - 0.05, z0, x1 + 0.05, z1 + 0.05, 0.08, k.cut, 0.8); for (var j = 0; j < 4; j++) { P.box(x0 + 0.1, z1, x1 - 0.1, z1 + 0.04, 0.13, mix(k.wood, k.cut, 0.4), 0.08 + j * 0.18); } P.add(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6), '#efe2bd', x0 + 1.0, 0.96, (z0 + z1) / 2, [0, 0.15, Math.PI / 2], true); },
    desk: function (P, k, x0, z0, x1, z1, r, ctx) {
      P.box(x0, z0, x1, z1, 0.88, k.wood); P.box(x0 - 0.07, z0 - 0.06, x1 + 0.07, z1 + 0.07, 0.09, k.cut, 0.88);
      if (ctx.leg) return;
      P.box(x0 + 0.6, z0 + 0.16, x0 + 2.5, z1 - 0.12, 0.015, '#f1e2b6', 0.975, true); P.box(x0 + 1.0, z0 + 0.3, x0 + 1.6, z0 + 0.55, 0.012, k.yard, 0.99, true); P.box(x0 + 1.75, z0 + 0.45, x0 + 2.2, z0 + 0.85, 0.012, k.cloth, 0.99, true);
      P.can(x0 + 0.3, z0 + 0.35, 0.1, 0.1, 0.16, k.goods[5], 0.97, 8, true); P.add(new THREE.BoxGeometry(0.03, 0.42, 0.03), '#f7f2e4', x0 + 0.34, 1.26, z0 + 0.35, [0, 0, -0.35], true);
      P.box(x0 + 2.75, z0 + 0.25, x0 + 3.25, z0 + 0.85, 0.12, k.goods[0], 0.97); P.box(x0 + 2.8, z0 + 0.3, x0 + 3.2, z0 + 0.8, 0.12, k.goods[3], 1.09);
    },
    deskLeg: function (P, k, x0, z0, x1, z1, r) { MAKE.desk(P, k, x0, z0, x1, z1, r, { leg: true }); goodsRow(P, k, r, x0 + 0.15, x1 - 0.1, z0 + 0.5, 0.97); goodsRow(P, k, r, x0 + 0.15, x1 - 0.1, z0 + 1.0, 0.97, 'scroll'); },
    globe: function (P, k, x0, z0, x1, z1) { var x = (x0 + x1) / 2, z = (z0 + z1) / 2; P.can(x, z, 0.36, 0.1, 0.5, k.wood, 0, 8); P.add(new THREE.IcosahedronGeometry(0.46, 1), '#7fb0c4', x, 1.02, z, null, true); [[0.2, 0.25, 0.3], [-0.24, 0.05, 0.28], [0.05, -0.2, 0.34]].forEach(function (d) { P.add(new THREE.DodecahedronGeometry(0.17, 0), k.yard, x + d[0], 1.02 + d[1], z + d[2], null, true); }); P.add(new THREE.TorusGeometry(0.54, 0.035, 4, 14), k.trim, x, 1.02, z, [0, 0.5, 0.3], true); },
    chair: function (P, k, x0, z0, x1, z1) { P.box(x0, z0 + 0.1, x1, z1, 0.42, k.cloth); P.box(x0, z0, x1, z0 + 0.25, 1.1, k.cloth); [x0, x1 - 0.2].forEach(function (x) { P.box(x, z0 + 0.1, x + 0.2, z1, 0.68, mix(k.cloth, '#ffffff', 0.14)); }); },
    mapTable: function (P, k, x0, z0, x1, z1) {
      P.box(x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, 0.8, k.wood); P.box(x0, z0, x1, z1, 0.1, k.cut, 0.8); P.box(x0 + 0.3, z0 + 0.12, x1 - 0.3, z1 - 0.12, 0.015, '#f1e2b6', 0.9, true);
      [[0.6, 0.3, 1.2, '#8fae5a'], [2.1, 0.35, 0.9, '#d8a06a'], [3.4, 0.25, 1.1, '#b9d3e4']].forEach(function (c) { P.box(x0 + c[0], z0 + c[1], x0 + c[0] + c[2], z0 + c[1] + 0.55, 0.012, c[3], 0.916, true); P.can(x0 + c[0] + 0.5, z0 + 0.6, 0.05, 0.015, 0.36, k.goods[0], 0.92, 5); });
    },
    hearth: function (P, k, x0, z0, x1, z1, r, ctx) {
      var FIRE = HEARTH[ctx.realm] || ['#ff8a34', '#ffb545', '#ffe9a0']; ctx.fireLight = HEARTH[ctx.realm] ? FIRE[1] : '#ff8a3a';
      var x = (x0 + x1) / 2, st = mix(k.wall[2], '#8d837c', 0.45), w = x1 - x0;
      P.box(x0, z0, x0 + w * 0.24, z1, 1.4, st); P.box(x1 - w * 0.24, z0, x1, z1, 1.4, st); P.box(x0, z0, x1, z0 + 0.4, 1.4, '#2c1c20'); P.box(x0 - 0.1, z0, x1 + 0.1, z1 + 0.12, 0.18, k.cut, 1.4); P.box(x0 + w * 0.18, z0, x1 - w * 0.18, z1 - 0.35, 1.4, st, 1.58); P.box(x0 - 0.05, z0, x1 + 0.05, z1 + 0.25, 0.1, mix(st, '#ffffff', 0.25));
      [0.35, 0.8].forEach(function (y, i) { P.box(x0 - 0.01, z1 - 0.3, x0 + w * 0.24 + 0.01, z1 + 0.02, 0.04, mix(st, '#1d1420', 0.4), y, true); P.box(x1 - w * 0.24 - 0.01, z1 - 0.3, x1 + 0.01, z1 + 0.02, 0.04, mix(st, '#1d1420', 0.4), y + 0.1, true); });
      [-0.3, 0, 0.3].forEach(function (d, i) { P.add(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 6), '#5a3a2a', x + d * 0.4, 0.2 + (i === 1 ? 0.14 : 0), z1 - 0.4, [0, d, Math.PI / 2], true); });
      [[-0.24, 0.42, FIRE[0]], [0.22, 0.5, FIRE[0]], [0, 0.78, FIRE[1]], [0.02, 0.44, FIRE[2]]].forEach(function (f, i) { ctx.glow.add(new THREE.ConeGeometry(0.2 - i * 0.02, f[1], 5), f[2], x + f[0], 0.3 + f[1] / 2, z1 - 0.38 + i * 0.03, null, true); });
      goodsRow(P, k, r, x0 + 0.2, x1 - 0.2, z1 - 0.1, 1.58); ctx.fire = [x, z1 + 0.5];
    },
    anvil: function (P, k, x0, z0, x1, z1) { var x = (x0 + x1) / 2, z = (z0 + z1) / 2; P.can(x, z, 0.5, 0.44, 0.5, '#7a5638', 0, 9); P.box(x - 0.34, z - 0.2, x + 0.34, z + 0.2, 0.22, '#565a66', 0.5); P.box(x - 0.72, z - 0.26, x + 0.6, z + 0.26, 0.2, '#7f8794', 0.72); P.add(new THREE.ConeGeometry(0.2, 0.5, 4), '#7f8794', x + 0.82, 0.82, z, [0, 0, -Math.PI / 2]); P.add(new THREE.BoxGeometry(0.7, 0.07, 0.07), '#a87646', x - 0.05, 0.98, z + 0.05, [0, 0.5, 0]); P.box(x - 0.42, z + 0.1, x - 0.16, z + 0.36, 0.2, '#4a4e59', 0.93); },
    tools: function (P, k, x0, z0, x1, z1) {   // blades and hammers on a board: the forge's own shelf
      P.box(x0, z0, x1, z1 - 0.3, 2.0, k.wood); P.box(x0 - 0.05, z0, x1 + 0.05, z1, 0.5, mix(k.wood, k.cut, 0.3)); P.box(x0 - 0.05, z0, x1 + 0.05, z1 - 0.2, 0.09, k.cut, 2.0);
      for (var i = 0; i < 5; i++) { var x = x0 + 0.35 + i * (x1 - x0 - 0.7) / 4, z = z1 - 0.24; if (i % 2) { P.box(x - 0.04, z, x + 0.04, z + 0.05, 1.0, '#a87646', 0.75, true); P.box(x - 0.2, z - 0.04, x + 0.2, z + 0.12, 0.22, '#8d939d', 1.62); } else { P.box(x - 0.07, z, x + 0.07, z + 0.05, 0.9, '#c9d0d8', 0.95); P.box(x - 0.2, z, x + 0.2, z + 0.07, 0.08, k.trim, 0.9, true); P.box(x - 0.04, z, x + 0.04, z + 0.05, 0.26, '#6b4a30', 0.66, true); } }
    },
    pack: function (P, k, x0, z0, x1, z1) { P.box(x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, 0.9, '#8a6a42'); P.box(x0 + 0.05, z0 + 0.05, x1 - 0.05, z1 - 0.02, 0.22, '#a8824f', 0.75); P.add(new THREE.CylinderGeometry(0.2, 0.2, x1 - x0, 8), k.cloth, (x0 + x1) / 2, 1.14, (z0 + z1) / 2, [0, 0, Math.PI / 2]); P.box(x0 + 0.3, z1 - 0.1, x1 - 0.3, z1 + 0.04, 0.36, '#755634', 0.15); },
    // A room outside the twelve realms (the Sanctuary, a hamlet, a hovel) has no element pillar: it gets none, rather than an error that stops the room.
    post: function (P, k, x0, z0, x1, z1, r, ctx) { var pillar = root.CampaignElements.PILLAR[ctx.realm]; if (pillar) stamp(P, ctx.glow, 0.72, (x0 + x1) / 2, 0, (z0 + z1) / 2, function (A, B) { pillar(A, B, 0, 0, 1.9); }); },   // low, so it never hides the door
    pillar: function (P, k, x0, z0, x1, z1, r, ctx) { var pillar = root.CampaignElements.PILLAR[ctx.realm]; if (pillar) pillar(P, ctx.glow, (x0 + x1) / 2, (z0 + z1) / 2, 2.35); },
    signature: function (P, k, x0, z0, x1, z1, r, ctx) { SIGN[ctx.realm](P, k, (x0 + x1) / 2, (z0 + z1) / 2, ctx); }
  };
  function crate(P, k, x0, z0, x1, z1, h, y, c) {
    c = c || mix(k.cut, k.wood, 0.35); var e = mix(k.wood, '#1d1420', 0.1);
    P.box(x0, z0, x1, z1, h, c, y); P.box(x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.03, 0.09, k.cut, y + h - 0.09); P.box(x0 - 0.02, z1, x1 + 0.02, z1 + 0.03, 0.08, e, y, true);
    [x0, x1 - 0.1].forEach(function (x) { P.box(x, z1, x + 0.1, z1 + 0.03, h - 0.1, e, y, true); });
  }
  function foliage(P, k, x, z, y, s) {
    if (k.tree === 'fir') [0, 1, 2].forEach(function (i) { P.add(new THREE.ConeGeometry(s * (1.05 - i * 0.26), s * 1.2, 6), k.leaf[i % 3], x, y - s * 0.4 + i * s * 0.72, z); });
    else if (k.tree === 'palm') for (var i = 0; i < 6; i++) { var a = i * 1.05; P.add(new THREE.BoxGeometry(s * 1.7, 0.05, s * 0.4), k.leaf[i % 3], x + Math.cos(a) * s * 0.7, y + s * 0.2, z + Math.sin(a) * s * 0.7, [0, -a, -0.45]); }
    else if (k.tree === 'cap') { P.can(x, z, s * 0.26, s * 0.2, s * 0.9, '#e6dcc0', y - s * 0.9, 6); P.add(new THREE.ConeGeometry(s, s * 0.8, 9), k.leaf[2], x, y + s * 0.3, z); }
    else if (k.tree === 'bare') { [[0, 0], [0.5, 1], [-0.55, 2]].forEach(function (b) { P.add(new THREE.CylinderGeometry(0.02, 0.07, s * 1.9, 5), '#8d8590', x + b[0] * s * 0.5, y + s * 0.3, z, [0, 0, -b[0]]); }); P.add(new THREE.DodecahedronGeometry(s * 0.4, 0), k.leaf[1], x + s * 0.5, y + s, z); P.add(new THREE.DodecahedronGeometry(s * 0.34, 0), k.leaf[0], x - s * 0.6, y + s * 0.8, z); }
    else [[0, 0.12, 0, 1], [-0.62, -0.12, 0.2, 0.7], [0.6, -0.1, 0.12, 0.74]].forEach(function (b, i) { P.add(new THREE.DodecahedronGeometry(s * b[3], 0), k.leaf[i], x + b[0] * s, y + b[1] * s, z + b[2] * s, [i, i * 2, 0]); });
  }

  /** One thing you would only find in this realm. */
  var SIGN = {
    sanctuary: function (P, k, x, z) { P.can(x, z, 0.42, 0.34, 0.26, k.cut, 0, 8); P.can(x, z, 0.05, 0.05, 2.1, k.wood, 0.2, 6); P.box(x + 0.05, z - 0.02, x + 0.8, z + 0.02, 0.95, '#2f4f86', 1.25); P.box(x + 0.05, z - 0.03, x + 0.8, z + 0.03, 0.1, '#e2bd62', 1.2, true); P.add(new THREE.OctahedronGeometry(0.2), '#e2bd62', x + 0.42, 1.74, z + 0.02, null, true); P.add(new THREE.OctahedronGeometry(0.13), '#e2bd62', x, 2.4, z); },
    fire: function (P, k, x, z, c) { [0, 1, 2].forEach(function (i) { var a = i * 2.1; P.add(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 5), '#3b2a2a', x + Math.cos(a) * 0.28, 0.42, z + Math.sin(a) * 0.28, [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]); }); P.can(x, z, 0.3, 0.56, 0.34, '#4a3432', 0.7, 9); P.can(x, z, 0.58, 0.58, 0.07, '#c0703c', 1.0, 9); [[0, 0.8, 0.3, '#ff7a2c'], [-0.18, 0.55, 0.2, '#ff9a3a'], [0.17, 0.6, 0.2, '#ff9a3a'], [0, 0.46, 0.16, '#ffe08a']].forEach(function (f, i) { c.glow.add(new THREE.ConeGeometry(f[2], f[1], 5), f[3], x + f[0], 1.06 + f[1] / 2, z + i * 0.05, null, true); }); },
    earth: function (P, k, x, z) { P.can(x, z, 0.62, 0.48, 0.5, '#73532f', 0, 9); P.can(x, z, 0.42, 0.42, 0.03, '#c9a76a', 0.5, 9, true); [0, 1, 2, 3].forEach(function (i) { var a = i * 1.57 + 0.5; P.add(new THREE.ConeGeometry(0.16, 0.7, 5), '#73532f', x + Math.cos(a) * 0.62, 0.12, z + Math.sin(a) * 0.62, [Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4]); }); P.can(x, z, 0.09, 0.05, 0.8, '#8a6640', 0.5, 6); foliage(P, k, x, z, 1.5, 0.46); [[0.45, 0.35], [-0.5, 0.42]].forEach(function (m) { P.can(x + m[0], z + m[1], 0.06, 0.05, 0.2, '#f1e6c8', 0.05, 6, true); P.add(new THREE.ConeGeometry(0.16, 0.14, 7), '#b5522f', x + m[0], 0.3, z + m[1]); }); },
    ice: function (P, k, x, z, c) { P.can(x, z, 0.5, 0.4, 0.4, '#8fabc2', 0, 6); [[0, 0.72, 0.42, 1.9, '#d6ecf8'], [-0.36, 0.5, 0.24, 1.7, '#a9d2ea'], [0.36, 0.48, 0.22, 1.6, '#a9d2ea']].forEach(function (s) { var g = new THREE.OctahedronGeometry(s[2]); g.scale(1, s[3], 1); P.add(g, s[4], x + s[0], 0.35 + s[1], z + Math.abs(s[0]) * 0.4, [0, 0, -s[0] * 0.7]); }); c.glow.add(new THREE.OctahedronGeometry(0.14), '#ffd892', x + 0.02, 0.95, z + 0.4, null, true); },
    wind: function (P, k, x, z) { P.can(x, z, 0.4, 0.3, 0.2, k.wood, 0, 8); P.can(x, z, 0.05, 0.05, 1.5, k.wood, 0.15, 6); [0, 1, 2, 3, 4, 5].forEach(function (i) { var a = i * Math.PI / 3, s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.62, 0.02); s.lineTo(0.42, 0.34); s.closePath(); P.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), ['#4fa08c', '#f4efd6', '#e4b04f'][i % 3], x, 1.62, z + 0.08, [0, 0, a]); }); P.can(x, z + 0.1, 0.08, 0.08, 0.1, '#c9654c', 1.57, 8, true); },
    water: function (P, k, x, z) { P.can(x, z, 0.62, 0.5, 0.22, '#e6d3a4', 0, 10); [[0, 0.62, 0.52], [0.36, 0.86, 0.38], [0.58, 1.1, 0.26], [0.7, 1.3, 0.16]].forEach(function (s, i) { P.add(new THREE.SphereGeometry(s[2], 9, 6), i % 2 ? '#f5dfc6' : '#efa78e', x - 0.2 + s[0], s[1], z, [0, 0, -0.6], true); P.add(new THREE.TorusGeometry(s[2] * 0.98, 0.045, 4, 12), '#fff2dd', x - 0.2 + s[0], s[1], z, [0, 0.9, -0.6], true); }); P.add(new THREE.CylinderGeometry(0.3, 0.12, 0.3, 9), '#fbe3d2', x - 0.42, 0.62, z + 0.34, [1.2, 0, 0.5], true); },
    metal: function (P, k, x, z) { P.box(x - 0.5, z - 0.3, x + 0.5, z + 0.3, 0.22, '#4b5457'); P.box(x - 0.1, z - 0.1, x + 0.1, z + 0.02, 0.9, '#5d6769', 0.2); P.add(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 16), '#b87c4c', x, 1.24, z + 0.1, [Math.PI / 2, 0, 0]); for (var t = 0; t < 8; t++) { var a = t * Math.PI / 4; P.add(new THREE.BoxGeometry(0.2, 0.2, 0.16), '#b87c4c', x + Math.cos(a) * 0.64, 1.24 + Math.sin(a) * 0.64, z + 0.1, [0, 0, a]); } P.add(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 10), '#5d6769', x, 1.24, z + 0.12, [Math.PI / 2, 0, 0]); },
    electric: function (P, k, x, z, c) { P.can(x, z, 0.52, 0.44, 0.26, '#3c4677', 0, 8); P.can(x, z, 0.13, 0.1, 1.4, '#8b8fb2', 0.26, 8); [0.42, 0.34, 0.26].forEach(function (r, i) { P.add(new THREE.TorusGeometry(r, 0.06, 5, 14), '#d9ad45', x, 0.6 + i * 0.34, z, [Math.PI / 2, 0, 0], true); }); c.glow.add(new THREE.IcosahedronGeometry(0.24, 0), '#ffe680', x, 1.84, z); P.add(new THREE.OctahedronGeometry(0.12), '#d9ad45', x, 2.12, z); },
    poison: function (P, k, x, z) { [[0, 0, 0.95, 0.62], [-0.46, 0.24, 0.52, 0.34], [0.44, 0.3, 0.42, 0.28]].forEach(function (m) { P.can(x + m[0], z + m[1], m[3] * 0.32, m[3] * 0.24, m[2], '#e9dfc2', 0, 7); P.add(new THREE.ConeGeometry(m[3], m[3] * 0.85, 10), '#77427e', x + m[0], m[2] + m[3] * 0.34, z + m[1]); [[0.4, 0.4], [-0.3, 0.55], [0.05, 0.62]].forEach(function (d) { P.add(new THREE.DodecahedronGeometry(m[3] * 0.13, 0), '#c5e07a', x + m[0] + d[0] * m[3] * 0.8, m[2] + m[3] * 0.24, z + m[1] + d[1] * m[3] * 0.85, null, true); }); }); },
    light: function (P, k, x, z, c) { P.can(x, z, 0.46, 0.3, 0.34, '#f1e2b8', 0, 8); P.can(x, z, 0.06, 0.06, 0.7, '#c79a45', 0.3, 6); P.add(new THREE.CylinderGeometry(0.4, 0.4, 0.09, 18), '#f0bd4c', x, 1.4, z, [Math.PI / 2, 0, 0]); for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6; P.add(new THREE.ConeGeometry(0.09, i % 2 ? 0.26 : 0.4, 4), '#e5a63a', x + Math.cos(a) * 0.55, 1.4 + Math.sin(a) * 0.55, z, [0, 0, a - Math.PI / 2], true); } c.glow.add(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 16), '#fff0b4', x, 1.4, z + 0.03, [Math.PI / 2, 0, 0], true); },
    shadow: function (P, k, x, z, c) { P.can(x, z, 0.44, 0.3, 0.2, '#4a3a5c', 0, 7); P.can(x, z, 0.06, 0.06, 2.0, '#4a3a5c', 0.1, 6); P.box(x - 0.03, z - 0.04, x + 0.62, z + 0.04, 0.09, '#4a3a5c', 2.05); P.box(x + 0.48, z - 0.02, x + 0.52, z + 0.02, 0.28, '#d8a24a', 1.8, true); P.can(x + 0.5, z, 0.24, 0.17, 0.08, '#d8a24a', 1.74, 6); P.can(x + 0.5, z, 0.2, 0.24, 0.08, '#d8a24a', 1.24, 6); c.glow.can(x + 0.5, z, 0.2, 0.2, 0.44, '#ffba5a', 1.31, 6); },
    psychic: function (P, k, x, z) { P.can(x, z, 0.5, 0.36, 0.42, '#a98ac4', 0, 4); [[1.15, 0.44, '#e79ad4'], [1.86, 0.26, '#a9b0f0'], [2.34, 0.14, '#f3cf82']].forEach(function (d, i) { var g = new THREE.OctahedronGeometry(d[1]); g.scale(1, 1.35, 1); P.add(g, d[2], x + (i - 1) * 0.1, d[0], z, [0, i * 0.5, 0]); }); },
    undead: function (P, k, x, z, c) { [-0.5, 0.5].forEach(function (d) { P.box(x + d - 0.07, z - 0.08, x + d + 0.07, z + 0.08, 1.7, '#5c5460'); }); P.box(x - 0.68, z - 0.1, x + 0.68, z + 0.1, 0.14, '#7a7078', 1.7); P.add(new THREE.CylinderGeometry(0.16, 0.38, 0.62, 9), '#b39a55', x, 1.28, z); P.can(x, z, 0.42, 0.42, 0.08, '#c9b06a', 0.92, 9); P.can(x, z, 0.08, 0.08, 0.14, '#8b7842', 0.8, 6, true); [[-0.3, 0.34, 0.34], [0, 0.42, 0.24], [0.3, 0.34, 0.42]].forEach(function (q) { P.can(x + q[0], z + q[1], 0.08, 0.07, q[2], '#f1e8d2', 0, 7, true); c.glow.add(new THREE.ConeGeometry(0.05, 0.16, 5), '#ffd98c', x + q[0], q[2] + 0.1, z + q[1], null, true); }); }
  };

  /**
   * Build the room's box, furniture, yard and light. `area` comes from CampaignRooms.room; `realm` is its city.
   * Returns nothing: the caller adds the door, the keeper and anyone waiting inside.
   */
  function build(world, area, realm) {
    if (area.hall && root.CampaignTempleHall) return root.CampaignTempleHall.build(world, area, realm);
    var kit = KITS[realm] || KITS.sanctuary, T = area.theme || {}, scene = world.scene, P = new Paper(), glow = new Paper(), r = rng(area.id.length * 977 + area.id.charCodeAt(area.id.length - 1) * 31);
    // the Sanctuary's three houses have no kind of their own: provisions, forge, lodge
    var kind = T.kind || (area.id === 'provisions' ? 'shop' : area.id), ctx = { kind: kind, realm: KITS[realm] ? realm : 'sanctuary', glow: glow }, El = root.CampaignElements, own = !!(El && El.PILLAR[realm]);   // own: this realm has an element to show

    // the box: floor sheet, wall sheets, cream cut edges on every rim, all standing on one thick card
    plane(scene, 12, 12, new THREE.MeshLambertMaterial({ map: floorTexture(kit, T, kind === 'home') }), 8, 0.001, 9, true);
    var back = plane(scene, 12, WALL, new THREE.MeshLambertMaterial({ map: wallTexture(kit, false, own && El.FRIEZE[realm]) }), 8, WALL / 2, Z0 + 0.002);
    back.name = 'room-back-wall';
    var sideTex = wallTexture(kit, true, own && El.FRIEZE[realm]); sideTex.wrapS = THREE.RepeatWrapping; sideTex.repeat.set(3, 1);
    var sideMat = new THREE.MeshLambertMaterial({ map: sideTex, color: col('#d8cfd0') });
    [[X0 + 0.002, Math.PI / 2], [X1 - 0.002, -Math.PI / 2]].forEach(function (s) { plane(scene, 12, WALL, sideMat, s[0], WALL / 2, 9).rotation.y = s[1]; });
    var edge = '#f3e6c8', shell = mix(kit.wall[1], '#5a4650', 0.3), low = mix(kit.wall[2], '#ffffff', 0.08);
    P.box(X0 - 0.35, Z0 - 0.35, X1 + 0.35, Z0, WALL, shell); P.box(X0 - 0.35, Z0, X0, Z1, WALL, shell); P.box(X1, Z0, X1 + 0.35, Z1, WALL, shell);
    P.box(X0 - 0.4, Z0 - 0.4, X1 + 0.4, Z0 + 0.05, 0.09, edge, WALL); P.box(X0 - 0.4, Z0 + 0.05, X0 + 0.05, Z1 + 0.35, 0.09, edge, WALL); P.box(X1 - 0.05, Z0 + 0.05, X1 + 0.4, Z1 + 0.35, 0.09, edge, WALL);
    // the front wall is cut down to a sill, open where the door stands
    [[X0 - 0.35, 7.43], [8.57, X1 + 0.35]].forEach(function (s) { P.box(s[0], Z1, s[1], Z1 + 0.35, 0.5, low); P.box(s[0], Z1 - 0.03, s[1], Z1 + 0.38, 0.07, edge, 0.5); });
    P.box(X0 - 0.75, Z0 - 0.75, X1 + 0.75, Z1 + 0.75, 0.24, edge, -0.25);
    P.box(6.9, Z1 + 0.75, 9.1, Z1 + 1.35, 0.16, mix(edge, kit.floor[1], 0.25), -0.3);
    P.box(7.1, Z1 - 1.0, 8.9, Z1 - 0.12, 0.03, mix(kit.cloth, '#d9c49c', 0.35), 0, true);   // doormat

    (area.props || []).forEach(function (p) {
      var x0 = (p.x - p.w / 2) / S, x1 = (p.x + p.w / 2) / S, z1 = p.y / S, z0 = (p.y - p.d) / S;
      (MAKE[p.art] || MAKE.crate)(P, kit, x0, z0, x1, z1, r, ctx);
    });

    // the realm's element: it runs in the floor along both side walls, hangs from the wall tops and drifts in the air
    if (own) {
      // round the rug as well: that is the part of the room a phone always shows
      var rx = kind === 'home' ? 2.75 : 3.12, rz = 435 / S, a0 = 8 - rx, a1 = 8 + rx, b0 = rz - 1.88, b1 = rz + 1.88, cw = 0.42, rim = mix(kit.floor[2], kit.trim, 0.3);
      var steps = [El.flow(world, realm, { rng: rng, canvas: canvas }, [[X0, Z0, X0 + 0.62, Z1], [X1 - 0.62, Z0, X1, Z1], [a0 - cw, b0 - cw, a1 + cw, b0], [a0 - cw, b1, a1 + cw, b1 + cw], [a0 - cw, b0, a0, b1], [a1, b0, a1 + cw, b1]], 0.012)];
      [[0, 0.05], [cw, 0]].forEach(function (o) { var e = o[0], t = 0.05; P.box(a0 - e - t, b0 - e - t, a1 + e + t, b0 - e, 0.035, rim); P.box(a0 - e - t, b1 + e, a1 + e + t, b1 + e + t, 0.035, rim); P.box(a0 - e - t, b0 - e, a0 - e, b1 + e, 0.035, rim); P.box(a1 + e, b0 - e, a1 + e + t, b1 + e, 0.035, rim); });
      for (var c = 1; c < 6; c++) { var gx = a0 + c * (a1 - a0) / 6; [[b0 - cw, b0], [b1, b1 + cw]].forEach(function (q) { P.box(gx - 0.035, q[0], gx + 0.035, q[1], 0.035, rim, 0, true); }); }
      [-1, 0, 1].forEach(function (c) { [[a0 - cw, a0], [a1, a1 + cw]].forEach(function (q) { P.box(q[0], rz + c * 1.1 - 0.035, q[1], rz + c * 1.1 + 0.035, 0.035, rim, 0, true); }); });
      [X0 + 0.62, X1 - 0.62].forEach(function (x) { P.box(x - 0.05, Z0, x + 0.05, Z1, 0.035, rim); });
      for (var bar = Z0 + 1.6; bar < Z1 - 0.4; bar += 1.6) [X0, X1 - 0.62].forEach(function (x) { P.box(x, bar - 0.04, x + 0.62, bar + 0.04, 0.035, rim, 0, true); });   // a grille: Bob may step on it
      El.garland(P, glow, realm, Z0 + 1.1, Z1 - 0.5, WALL - 0.08, X0 + 0.14, 1); El.garland(P, glow, realm, Z0 + 1.1, Z1 - 0.5, WALL - 0.08, X1 - 0.14, -1);
      if (kind !== 'shop') El.garland(P, glow, realm, X0 + 0.9, kind === 'broker' ? 5.9 : 6.6, WALL - 0.08, Z0 + 0.18);
      if (kind === 'trader') El.garland(P, glow, realm, 9.4, X1 - 0.6, WALL - 0.08, Z0 + 0.18);
      steps.push(El.air(world, realm, [X0 + 0.2, Z0 + 0.6, X1 - 0.2, Z1 - 0.2], 46, 2.6)); El.run(world, steps);
    }

    // on the back wall: the window, and a broker's or scout's great map
    var wx = kind === 'broker' ? 7.3 : 8;
    plane(scene, 2.4, 1.8, new THREE.MeshBasicMaterial({ map: windowTexture(kit), alphaTest: 0.5 }), wx, 1.86, Z0 + 0.05).name = 'room-window';
    daylight(scene, kit, 12.0, kind === 'home' ? 12.3 : 9.6);
    if (kind === 'broker' || kind === 'lodge') plane(scene, 3.0, 1.5, new THREE.MeshLambertMaterial({ map: wallMap(kit) }), kind === 'broker' ? 11.1 : 4.8, 1.98, Z0 + 0.06).name = 'room-map';
    if (kind === 'home') { P.box(10.0, Z0, 12.2, Z0 + 0.1, 0.08, kit.wood, 2.55); [10.3, 10.9, 11.5].forEach(function (x, i) { P.can(x, Z0 + 0.14, 0.05, 0.13, 0.3, kit.leaf[i], 2.2, 6, true); P.box(x - 0.015, Z0 + 0.1, x + 0.015, Z0 + 0.14, 0.14, kit.cut, 2.45, true); }); }   // herbs drying over the dresser
    if (kind === 'lodge') [6.4, 6.62].forEach(function (x, i) { P.add(new THREE.BoxGeometry(0.12, 2.3, 0.05), i ? '#b9542f' : '#d9a441', x, 1.25, Z0 + 0.14, [0, 0, 0.06 - i * 0.12]); });   // a pair of skis

    // the counter's lamp: painted card, one real light. The hearth, where there is one, is the second.
    var lx = kind === 'trader' ? 5.9 : kind === 'home' ? 8 : 8, lz = 6.4;
    P.box(lx - 0.012, lz - 0.012, lx + 0.012, lz + 0.012, 0.5, kit.wood, 3.0, true); P.can(lx, lz, 0.42, 0.16, 0.26, kit.cloth, 2.78, 8); glow.add(new THREE.IcosahedronGeometry(0.15, 0), mix(kit.lamp, '#ffffff', 0.45), lx, 2.74, lz, null, true);
    function light(x, y, z, c, i, d) { var l = new THREE.PointLight(col(c), i, d, 1.5); l.position.set(x, y, z); scene.add(l); world.lampLights.push(l); }
    light(lx, 2.5, lz + 0.6, kit.lamp, 1.0, 8.5);
    if (ctx.fire) light(ctx.fire[0], 0.9, ctx.fire[1], ctx.fireLight, 1.3, 6.5); else light(kind === 'broker' ? 4.8 : 12, 1.9, 4.9, kit.lamp, 0.45, 6);

    yard(world, scene, P, kit);
    P.mesh(scene).name = 'room-furniture';
    var g = glow.mesh(scene, true); if (g) g.name = 'room-glow';
    scene.background = col(kit.yard); scene.fog.color = col(kit.yard);
    world.hemi.color = col(kit.day); world.hemi.groundColor = col(mix(kit.floor[1], '#5a4658', 0.35)); world.hemi.intensity = 0.62;
    world.sun.color = col(kit.day); world.sun.intensity = 0.42;
    world.post.uniforms.night.value = 0.12; world.post.uniforms.grade.value.set(1.0, 0.99, 0.97);
    world._room = { x0: X0, x1: X1, z0: Z0, z1: Z1 };
  }

  /** What the open side of the box looks out on: the realm's own ground, a path from the door and a hedge of its trees. */
  function yard(world, scene, P, kit, down) {   // down: how much further south this building's door is
    down = down || 0;
    var t = canvas(256, 256, function (g, w, h) { var r = rng(5); g.fillStyle = '#efefef'; g.fillRect(0, 0, w, h); for (var i = 0; i < 1500; i++) { g.fillStyle = r() < 0.5 ? '#d9d9d9' : '#ffffff'; g.globalAlpha = 0.5; g.fillRect(r() * w, r() * h, 2 + r() * 8, 1.5); } });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
    plane(scene, 54, 54, new THREE.MeshLambertMaterial({ map: t, color: col(mix(kit.yard, '#ffffff', 0.2)) }), 8, -0.4, 12 + down, true);
    for (var i = 0; i < 4; i++) P.can(8 + (i % 2 ? 0.22 : -0.2), 17.1 + down + i * 0.95, 0.62, 0.56, 0.1, mix('#efdfba', kit.floor[1], 0.18), -0.4, 7);
    [[4.6, 17.3, 0.6], [11.5, 17.2, 0.62], [2.9, 18.2, 0.85], [13.2, 18.3, 0.85], [5.6, 19.4, 0.5], [10.7, 19.6, 0.5], [0.7, 15.0, 0.8], [15.4, 14.6, 0.8]].forEach(function (b) { foliage(P, kit, b[0], b[1] + down, b[2] * 0.75 - 0.4, b[2]); });
    [[1.6, 1.0, 1.2], [4.3, 0.7, 1.05], [7.0, 1.1, 1.25], [9.8, 0.7, 1.05], [12.2, 1.1, 1.3], [14.8, 0.8, 1.1]].forEach(function (b) { P.can(b[0], b[1], 0.2, 0.15, 1.9, mix(kit.wood, '#7a5a3e', 0.5), -0.4, 6); foliage(P, kit, b[0], b[1], 2.5, b[2]); });   // behind the back wall
    [[3.6, 16.6], [12.6, 16.7], [6.4, 18.4], [9.9, 18.2]].forEach(function (f, i) { for (var j = 0; j < 3; j++) P.can(f[0] + j * 0.24, f[1] + down + (j % 2) * 0.2, 0.05, 0.09, 0.1, [kit.trim, kit.goods[1], '#fff6e2'][(i + j) % 3], -0.4, 5, true); });
  }

  /** A broker's wall map: the routes between the realms, in this room's own colours, with no names on it. */
  function wallMap(kit) {
    return canvas(384, 192, function (g, w, h) {
      var r = rng(29); g.fillStyle = kit.wood; g.fillRect(0, 0, w, h); g.fillStyle = '#efe0b6'; g.fillRect(8, 8, w - 16, h - 16);
      var pts = [[50, 132], [96, 60], [150, 118], [196, 48], [240, 106], [292, 58], [336, 120], [196, 150]];
      [['#d2703a', 96, 60], ['#b9d3e4', 196, 48], ['#74a055', 292, 58], ['#c9b06a', 150, 124], ['#8b74b8', 336, 120], ['#94a49a', 50, 132], ['#dda5d2', 240, 112]].forEach(function (b) { g.fillStyle = b[0]; g.beginPath(); for (var i = 0; i < 9; i++) { var a = i / 9 * 6.283, d = 24 + r() * 12; g[i ? 'lineTo' : 'moveTo'](b[1] + Math.cos(a) * d * 1.2, b[2] + Math.sin(a) * d * 0.9); } g.fill(); });
      g.strokeStyle = '#7a4a34'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.stroke(); g.setLineDash([]);
      pts.forEach(function (p, i) { g.fillStyle = i % 2 ? '#b5392c' : '#2f4f86'; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(p[0] - 2, p[1] - 2, 2, 0, 7); g.fill(); });
    });
  }

  /** Something drawn round (0, 0) by `make`, put down at (x, y, z) at another size. */
  function stamp(P, G, s, x, y, z, make) {
    var A = new Paper(), B = new Paper(); make(A, B);
    [[A, P], [B, G]].forEach(function (q) { ['pos', 'ink'].forEach(function (l) { q[0][l].forEach(function (v, i) { q[1][l].push(v * s + [x, y, z][i % 3]); }); }); ['nor', 'col'].forEach(function (l) { q[0][l].forEach(function (v) { q[1][l].push(v); }); }); });
  }

  root.CampaignRoomsKit = { KITS: KITS, build: build, Paper: Paper, SIGN: SIGN, stamp: stamp, yard: yard, windowTexture: windowTexture, pattern: pattern, canvas: canvas, plane: plane, mix: mix, col: col, rng: rng };
})(window);
