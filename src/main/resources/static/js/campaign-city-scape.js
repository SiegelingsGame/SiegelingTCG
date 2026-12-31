/**
 * Cities at city scale (called from World3D.loadArea in campaign-world3d.js).
 *
 * exterior()  a realm city as the Wildlands road meets it: gatehouse, long curtain walls, terraces of roofs climbing to the
 *             landmark, and an avenue of banners leading up to the gate.
 * walls()     the same wall round the town once Bob is inside, so the gate he came through is the gate he sees.
 * block()     one block of homes on the ground between the streets.
 *
 * Every city is a handful of merged card meshes, and an exterior is only cut when Bob comes within sight of it, so none of
 * this costs a frame anywhere else. Footprints are plain data shared with the flat view: FACE here, `blocks` in atlasArea().
 */
(function (root) {
  'use strict';
  var THREE = root.THREE, City = root.CampaignCity;
  // Tiles. The gate stands at (0, 0) and the city runs `depth` tiles north of it, `half` tiles to each side.
  var FACE = { half: 9, depth: 7.5, gate: 1, gateH: 2.1, avenue: 8 }, SEE = 34, SOON = 52;   // tiles: a front stands from SEE on, and is cut bit by bit from SOON on
  if (!THREE || !City) { root.CampaignCityScape = { FACE: FACE }; return; }
  var Card = City.Card, K = City.kit, CREAM = '#f3e6c8', homes = {};

  function crenels(P, S, x, z, len, y, along) {   // teeth along a wall that runs east-west (along: north-south)
    for (var n = Math.max(1, Math.round(len / 0.8)), i = 0; i < n; i++) {
      var at = -len / 2 + (i + 0.5) * len / n;
      P.box(along ? 0.44 : 0.42, 0.26, along ? 0.42 : 0.44, x + (along ? 0 : at), y, z + (along ? at : 0), i % 2 ? S.stone : S.wall, null, { ink: false });
    }
  }
  function wall(P, S, x0, x1, z, h) {
    var w = x1 - x0, c = (x0 + x1) / 2;
    P.box(w, h, 0.4, c, 0, z, S.stone); P.box(w, 0.36, 0.5, c, 0, z, S.dado); P.box(w, 0.1, 0.5, c, h - 0.08, z, CREAM);
    crenels(P, S, c, z, w, h);
  }
  function side(P, S, x, z0, z1, h) {
    var d = z1 - z0, c = (z0 + z1) / 2;
    P.box(0.4, h, d, x, 0, c, S.stone); P.box(0.5, 0.1, d, x, h - 0.08, c, CREAM); crenels(P, S, x, c, d, h, true);
  }
  function tower(P, S, x, z, r, h, lit) {
    P.can(r * 1.12, r, h, x, 0, z, S.wall, 8); P.can(r * 1.2, r * 1.18, 0.4, x, 0, z, S.dado, 8); P.can(r * 1.16, r * 1.16, 0.16, x, h - 0.1, z, CREAM, 8);
    P.can(r * 1.32, 0.03, r * 1.75, x, h + 0.06, z, S.roof[0], 8, null, { tones: [S.roof[0], S.roof[0], S.roof[1], S.roof[1]] });
    if (lit) { K.win(P, x, h * 0.62, z + r * 0.98, r * 0.4, r * 0.7, S.glow); K.flag(P, x, h + r * 1.7, z, S.cloth, 0.6, x < 0 ? -1 : 1); }
  }
  /** A few homes per realm, cut once and copied from then on: the roofs are the costly part. Kept as arrays, not on the GPU. */
  /** A realm town's own style, or Sanctuary's and the hamlets'. */
  function styleOf(id) { return City.STYLE[id] || root.CampaignWayside.hamletStyle(id); }
  function home(id, n, onto) {
    var paper = !!onto.fresh, later = onto instanceof City.Pen, set = homes[id + paper] || (homes[id + paper] = []), k = n % 4;   // the flat view's drawing (Sketch) and the 3D card are kept apart
    if (set[k]) return later || paper ? set[k] : City.finish(set[k]);
    var S = styleOf(id), P = paper ? onto.fresh() : later ? new City.Pen() : new Card(), w = root.CampaignHomes.WIDTH[k], d = 1.5, H = [1.7, 1.25, 2.3, 1.5][k];
    P.box(w, H, d, 0, 0, 0, S.wall); P.box(w + 0.07, 0.28, d + 0.07, 0, 0, 0, S.dado);
    K.doorway(P, root.CampaignHomes.doorAt(k), 0, d / 2, 0.42, 0.7, CREAM, S.cloth);
    K.win(P, k % 2 ? -w * 0.22 : w * 0.24, 0.36, d / 2 + 0.02, 0.28, 0.4, S.glow);
    if (H > 1.6) { P.box(w + 0.05, 0.08, d + 0.05, 0, 0.98, 0, S.wood, null, { ink: false }); [-0.24, 0.24].forEach(function (u) { K.win(P, u * w, 1.12, d / 2 + 0.02, 0.26, 0.38, S.glow); }); }
    City.ROOF[S.house](P, S, w, d, H);
    if (later) { var C = new Card(); C.todo = P.list; P = C; }   // cut when the front that wanted it gets this far
    P.w = w; return (set[k] = P);
  }
  function terrace(P, id, x0, x1, z, y, seed) {   // homes shoulder to shoulder from x0 to x1
    root.CampaignHomes.terrace(x0, x1, seed).forEach(function (h) { P.join(home(id, h.k, P), h.x, y, z - h.back); });
  }

  /** Everything of the outside that never moves, about (0, 0, 0). */
  function face(P, id) {
    var S = styleOf(id), G = FACE.gate, GH = FACE.gateH, W = FACE.half, D = FACE.depth, i;
    var front = new THREE.Shape(); front.moveTo(-1.75, 0); front.lineTo(-G, 0); front.lineTo(-G, GH - G * 0.3); front.absarc(0, GH - G * 0.3, G, Math.PI, 0, true);
    front.lineTo(G, 0); front.lineTo(1.75, 0); front.lineTo(1.75, 3.7); front.lineTo(-1.75, 3.7); front.closePath();
    P.slab(front, 0.5, S.wall, 0, 0, -0.35); P.box(3.7, 0.14, 0.7, 0, 3.66, -0.1, CREAM); crenels(P, S, 0, -0.1, 3.5, 3.8);
    P.poly([[-1.6, 0], [1.6, 0], [0, 0.95]], 0.6, S.roof[0], 0, 3.9, -0.55); K.flag(P, 0, 4.8, -0.3, S.cloth, 0.9, 1);
    for (i = -2; i <= 2; i++) P.poly([[-0.05, 0], [0.05, 0], [0, -0.34]], 0.05, S.wood, i * 0.34, GH + 0.62 - Math.abs(i) * 0.14, -0.2, null, { ink: false });   // the raised portcullis
    [-1, 1].forEach(function (s) {
      tower(P, S, s * 2.55, -0.2, 0.92, 4.4, true);
      P.poly([[-0.3, 0], [0.3, 0], [0.3, -1.5], [0, -1.2], [-0.3, -1.5]], 0.04, S.cloth, s * 2.55, 3.5, 0.76);
      K.torch(P, s * 1.36, 0, 0.32, S.glow, 1.1);
      wall(P, S, s > 0 ? 3.3 : -W, s > 0 ? W : -3.3, -0.25, 2.2);
      tower(P, S, s * 6.1, -0.25, 0.6, 2.9); tower(P, S, s * W, -0.3, 0.8, 3.5, true); tower(P, S, s * W, -D, 0.8, 3.5);
      side(P, S, s * W, -D, -0.6, 2.2);
      [4.7, 7.5].forEach(function (x) { P.poly([[-0.24, 0], [0.24, 0], [0.24, -1.1], [0, -0.88], [-0.24, -1.1]], 0.04, S.cloth, s * x, 1.95, -0.02); });
      // Three terraces climb behind the wall, and leave the middle to the high street and the landmark.
      [[1.5, 8.3, -1.95, 0.35], [2.9, 8.3, -3.85, 1.1], [3.5, 8.3, -5.7, 1.85]].forEach(function (t, n) {
        P.box(t[1] - t[0] + 0.3, t[3], 1.95, s * (t[0] + t[1]) / 2, 0, t[2], n % 2 ? S.stone : S.dado);
        terrace(P, id, s > 0 ? t[0] : -t[1], s > 0 ? t[1] : -t[0], t[2], t[3], n * 5 + (s > 0 ? 1 : 3));
      });
    });
    wall(P, S, -W, W, -D, 2.2); K.stairs(P, 2.2, -0.9, -3.1, 1.5, 7, S.plaza[0], S.plaza[1]); P.box(6.2, 1.5, 4.2, 0, 0, -5.1, S.stone); P.box(6.4, 0.14, 4.3, 0, 1.46, -5.1, CREAM);
    // The avenue: a pair of banners every two tiles, on the verge, so the road itself stays clear.
    posts().forEach(function (q, n) {
      if (q[2]) { P.can(0.3, 0.26, 0.3, q[0], 0, q[1], S.stone, 8); P.box(0.1, 2.5, 0.1, q[0], 0, q[1], S.wood); P.ball(0.12, q[0], 2.6, q[1], '#ffd56a');
        var o = q[0] > 0 ? -1 : 1; P.box(0.7, 0.06, 0.06, q[0] + o * 0.32, 2.3, q[1], S.wood); P.poly([[-0.25, 0], [0.25, 0], [0.25, -1.15], [0, -0.92], [-0.25, -1.15]], 0.03, n % 4 < 2 ? S.cloth : S.roof[1], q[0] + o * 0.36, 2.28, q[1]); }
      else { P.can(0.26, 0.2, 0.36, q[0], 0, q[1], S.stone, 6); K.torch(P, q[0], 0.3, q[1], S.glow, 0.9); }
    });
  }
  /** Where the avenue's posts stand: [x, z, banner?]. Each blocks a small circle. */
  function posts() { var out = []; for (var z = 1.9, n = 0; z < FACE.avenue; z += 1.9, n++) out.push([-1.95, z, n % 2 === 0], [1.95, z, n % 2 === 0]); return out; }

  /** The city outside: its footprint is solid at once, its card is cut when Bob is near enough to see it. */
  function exterior(world, id, town, x, z) {
    posts().forEach(function (q) { world.circles.push({ x: x + q[0], z: z + q[1], r: 0.22 }); });
    var S = styleOf(id), made = null;
    function front(P) { face(P, id); }
    function mark(L) {
      var m = City.LANDMARKS[id](L, S);
      if (m.door) L.box(m.door[3], m.door[4] * 0.9, 0.05, m.door[0], m.door[1], m.door[2] + 0.02, m.leaf);
    }
    function build() {
      var g = new THREE.Group();
      made = City.LANDMARKS[id](new City.Pen(), S);   // only its list of moving parts
      City.put(town, 'face-' + id, front).name = 'city-face-' + id;
      var badge = City.badge(world, id, 0.52); badge.position.set(0, 3.2, 0.2); town.add(badge);
      g.position.set(0, 1.6, -5.0); g.scale.setScalar(1.3); town.add(g);
      City.put(g, 'mark-' + id, mark).name = 'gate-landmark-' + id;
      // The city burns its own element in every bowl, and its power runs down from the landmark to the emblem on the gate.
      if (root.CampaignWeather) root.CampaignWeather.gate(world, town, id, [[-1.36, 1.24, 0.32, 1.1], [1.36, 1.24, 0.32, 1.1]].concat(posts().filter(function (q) { return !q[2]; }).map(function (q) { return [q[0], 1.34, q[1], 1]; })), [0, 6.4, -4.6], [0, 3.2, 0.3]);
      (made.moves || []).forEach(function (mv) { var h = new THREE.Group(), Q = new Card(); h.position.set(mv.at[0], mv.at[1], mv.at[2]); g.add(h); mv.make(Q); Q.mesh(h); world.cityMoves.push({ g: h, home: h.position.clone(), step: mv.step }); });
    }
    return { prepare: function (until) { return City.prepare('face-' + id, front, until) && City.prepare('mark-' + id, mark, until); }, build: build };
  }

  /** A town's own wall, just inside the edge of its map. gx, gz, gh: the south gate and half its width. */
  function walls(world, id, gx, gz, gh) {
    var S = styleOf(id), W = world.mapW, x0 = 1.5, x1 = W - 1.5, z0 = 1.6, n = 0;
    function put(fn, b, top) {   // each stretch is its own mesh, so what is off screen is never drawn
      var P = new Card(); fn(P); var m = P.mesh(world.scene); m.name = 'town-wall';
      world._solidRect(b[0], b[1], b[2], b[3]); world._register({ id: 'town-wall-' + (n++) }, [m], [b[0], b[1], b[2], b[3], top], [(b[0] + b[2]) / 2, b[3] + 0.5]); world._popOnly.push(world.buildings.pop());
    }
    function run(a, b, z) { for (var k = Math.max(1, Math.round((b - a) / 9)), i = 0; i < k; i++) (function (p, q) { put(function (P) { wall(P, S, p, q, z, 1.9); }, [p, z - 0.25, q, z + 0.25], 2.2); })(a + (b - a) * i / k, a + (b - a) * (i + 1) / k); }
    run(x0, x1, z0); run(x0, gx - gh - 0.9, gz); run(gx + gh + 0.9, x1, gz);
    [x0, x1].forEach(function (x) { for (var i = 0; i < 6; i++) (function (p, q) { put(function (P) { side(P, S, x, p, q, 1.9); }, [x - 0.25, p, x + 0.25, q], 2.2); })(z0 + (gz - z0) * i / 6, z0 + (gz - z0) * (i + 1) / 6); });
    [[x0, z0], [x1, z0], [x0, gz], [x1, gz], [gx - gh - 1.3, gz], [gx + gh + 1.3, gz]].forEach(function (t, i) {
      var r = i > 3 ? 0.7 : 0.9; put(function (P) { tower(P, S, t[0], t[1], r, i > 3 ? 2.5 : 3.2, i < 2 || i > 3); }, [t[0] - r, t[1] - r, t[0] + r, t[1] + Math.min(r, 0.5)], 4.4);
    });
  }

  /** One block of homes. p.rect is its footprint (map px), already on whole tiles; p.seed picks the mix. */
  function block(world, p, S0, id) {
    var x0 = (p.x + p.rect[0]) / S0, z0 = (p.y + p.rect[1]) / S0, x1 = (p.x + p.rect[2]) / S0, z1 = (p.y + p.rect[3]) / S0, P = new Card(), S = styleOf(id), w = x1 - x0, i;
    P.box(w, 0.12, z1 - z0, 0, 0, 0, S.stone);
    terrace(P, id, -w / 2 + 0.1, w / 2 - 0.05, -0.1, 0.1, p.seed);
    var doors = root.CampaignHomes.terrace(-w / 2 + 0.1, w / 2 - 0.05, p.seed).map(function (h) { return h.door; });
    for (i = 0; i < 6; i++) { var bx = -w / 2 + 0.35 + i * (w - 0.7) / 5; if (!doors.some(function (d) { return Math.abs(d - bx) < 0.5; })) P.ball(0.17, bx, 0.22, (z1 - z0) / 2 - 0.12, S.leaf[i % S.leaf.length], [1.3, 0.9, 0.9]); }
    var open = world.homes || [], px = p.x + (p.rect[0] + p.rect[2]) / 2;
    doors.forEach(function (d) { if (open.some(function (h) { return h.y === p.y && Math.abs(h.x - px - d * 40) < 4; })) P.box(0.62, 0.05, 0.42, d, 0.1, (z1 - z0) / 2 - 0.2, S.cloth, null, { ink: false }); });   // a mat at each door that opens
    var m = P.mesh(world.scene); m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); m.name = 'city-block';
    world._solidRect(x0, z0, x1, z1);
    world._register({ id: 'block-' + p.x + '-' + p.y }, [m], [x0, z0, x1, z1, 3.2], [(x0 + x1) / 2, z1 + 0.5]); world._popOnly.push(world.buildings.pop());
  }

  /** A low garden wall wherever open ground meets ground that stays shut, so nothing invisible ever stops Bob. */
  function hedges(world, edges, S0, id) {
    if (!edges.length) return;
    var P = new Card(), S = styleOf(id);
    edges.forEach(function (e) {
      var x0 = e[0] / S0, z0 = e[1] / S0, x1 = e[2] / S0, z1 = e[3] / S0, flat = z0 === z1, len = flat ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2 + e[4] * 0.2, cz = (z0 + z1) / 2 + e[5] * 0.2;
      P.box(flat ? len : 0.34, 0.62, flat ? 0.34 : len, cx, 0, cz, S.stone); P.box(flat ? len : 0.44, 0.1, flat ? 0.44 : len, cx, 0.6, cz, CREAM);
    });
    P.mesh(world.scene).name = 'garden-walls';
  }

  /** Boardwalks under the blocks of a town on the water: plank by plank, almost level with the lane. */
  function decks(world, cells, S0) {
    if (!cells || !cells.length) return;
    var P = new Card(), side = 200 / S0, n = 10, d = side / n, wood = ['#d3ae78', '#c79f69', '#dcbb88'];
    cells.forEach(function (c, k) { for (var i = 0; i < n; i++) P.box(side, 0.024, d - 0.05, c[0] / S0 + side / 2, 0, c[1] / S0 + d * (i + 0.5), wood[(i * 2 + k) % 3], null, { ink: false }); });
    var m = P.mesh(world.scene); m.name = 'boardwalk'; m.castShadow = false;
  }

  /** Sanctuary's roofs, on the far side of its north wall, as the Wildlands road comes home. */
  function homeRoofs(world, S, x, z, half) {
    var W = root.CampaignWayside, P = new Card(), n = 0;
    [[2.6, 0.2], [4.6, 0.1]].forEach(function (row, k) {
      [-1, 1].forEach(function (s) {
        for (var u = 1.9 + k * 0.7; u < half - 1.2; u += 2.35, n++) {
          var Q = new Card(), w = [1.9, 1.6, 2.0][n % 3], H = [0.9, 1.15, 0.75][n % 3], T = Object.assign({}, S, { roof: [S.roof, ['#3f6fa8', '#5888c0'], ['#c98a3a', '#dda552']][n % 3] });
          Q.box(w, H, 1.3, 0, 0, 0, S.wall); Q.box(w + 0.06, 0.24, 1.36, 0, 0, 0, S.dado); W.roof(Q, T, w, 1.3, H); P.join(Q, s * u, row[1], row[0]);
        }
      });
    });
    var m = P.mesh(world.scene); m.position.set(x, 0, z); m.name = 'home-roofs';
  }

  root.CampaignCityScape = { FACE: FACE, SEE: SEE, SOON: SOON, face: face, posts: posts, exterior: exterior, walls: walls, block: block, hedges: hedges, decks: decks, homeRoofs: homeRoofs };
})(window);
