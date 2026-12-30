/**
 * The local maps of Bob's atlas: every town, the Wildlands and its caves, seen from above on their own paper.
 *
 * model(run, id, o)   one place read from the walk itself (describeArea, CampaignWorld3D.planFor, CampaignCaves.field):
 *                     its streets, doors and chamber walls, and what Bob knows of them. What he does not know never
 *                     leaves this function, so nothing later can draw, name or speak it by mistake.
 * steps(g, M, ...)    the drawing in pieces, for whoever has a canvas: the page here, the corner map next.
 *
 * Knowledge is one question, known(tile): bought, or walked (campaign-walked.js). A place that is neither is blank paper
 * with its one main landmark. Coordinates are map px with the outskirts on; `s` is CSS px per map px.
 *
 * Godot: a baked TextureRect with a tile mask texture, and a Sprite2D per standing piece.
 */
(function () {
  'use strict';
  var Book = window.CampaignPaperMapArt, Art = window.CampaignRegionMapArt, Region = window.CampaignRegionMap, Walked = window.CampaignWalked;
  if (!Book || !Art || !Region || !Walked) return;
  var K = Book.kit, T = Art.tools, INK = Book.INK, CARD = Book.CARD, TILE = Walked.TILE, TAU = Math.PI * 2, mix = K.mix, alpha = K.alpha, hash = K.hash;
  var CORE = { fire: 1, ice: 1, wind: 1, earth: 1 };

  function isCave(id) { var d = window.CampaignRooms.doors[id]; return !!(d && d.cave); }
  function row(list, id) { return (list || []).filter(function (l) { return l.landId === id || l.id === id; })[0] || {}; }

  // ---- The place, read from the walk -------------------------------------------------------------------------------

  /**
   * The area as the walk builds it. Where Bob is, from his own run: the houses that fill Sanctuary's blocks make room
   * for whoever stands in the street. Elsewhere the server has not named the rooms, so plain ones stand in.
   */
  function describe(run, id) {
    var here = run.area === id, kinds = window.CampaignAdventureMap.doorPlan.services.filter(function (k) { return id !== 'sanctuary' || k !== 'shop'; });   // the city's shop is Provisions, a room of its own
    return window.CampaignAdventureMap.describeArea(Object.assign({}, run, { area: id, interior: null, currentLand: here && run.currentLand || { name: row(run.lands, id).name },
      ralliedLandIds: run.ralliedLandIds || [], clearedRivalLandIds: run.clearedRivalLandIds || [], cityKnights: run.cityKnights || [], story: run.story || {} },
      here ? {} : { challengers: [], wilds: {}, placeQuests: [], rooms: kinds.map(function (k) { return { id: k, area: id, kind: k, name: k }; }) }));
  }

  /**
   * A town without the streets behind its shut barriers. No road leads Bob there, so no map promises them: not the paving,
   * not the houses on it, not the room they would take on the paper.
   */
  function reachable(A) {
    var G = A.atlas.grid, open = {}, C = A.atlas.pins.G, list = [[Math.floor(C[1] / 200), Math.floor(C[0] / 200)]], i;
    function walk(r, c) { return G[r] && G[r][c] && !/[#KS]/.test(G[r][c]); }
    open[list[0]] = 1;
    for (i = 0; i < list.length; i++) [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d) { var q = [list[i][0] + d[0], list[i][1] + d[1]]; if (walk(q[0], q[1]) && !open[q]) { open[q] = 1; list.push(q); } });
    function on(x, y) { return !!open[Math.floor(y / 200) + ',' + Math.floor(x / 200)]; }
    return Object.assign({}, A, { roads: A.roads.filter(function (r) { return on(r[0][0], r[0][1]); }), props: A.props.filter(function (p) { return p.art !== 'atlas-setpiece' || on(p.x, p.y); }),
      atlas: Object.assign({}, A.atlas, { grid: G.map(function (row, r) { return row.split('').map(function (k, c) { return open[r + ',' + c] ? k : '#'; }).join(''); }), bridges: A.atlas.bridges.filter(function (b) { return open[b[0] + ',' + b[1]]; }) }) });
  }

  /**
   * @param o { flat: the flat view walks no filler houses or doorstep walks, bob: { x, y, facing } in map px without the
   *   outskirts when he is here, near: who stands about him, [{ name, kind, x, y }] }
   */
  function model(run, id, o) {
    o = o || {};
    var cave = isCave(id), owned = Region.mapBought(run, id), M, P, A, pad;
    if (cave) {
      var C = window.CampaignRooms.caveLayout(id), looted = run.lootedChests || [];
      C.chests.forEach(function (c) { c.opened = looted.indexOf(c.id) >= 0; });
      A = { id: id, cave: C, width: C.width, height: C.height }; pad = { l: 0, t: 0 }; P = null;
    } else { var walk = describe(run, id), made = window.CampaignWorld3D && window.CampaignWorld3D.planFor(walk); if (!made) return null; A = made.area; pad = made.pad; P = made.plan; if (A.atlas) A = reachable(A); }
    var ink = Walked.of(run.token, cave ? A : walk);   // the very area the walk hands to Walked.step, so both count tiles from the same corner
    M = { id: id, kind: cave ? 'cave' : id === 'wildlands' ? 'wild' : id === 'sanctuary' ? 'city' : 'town', area: A, plan: P, pad: pad, W: A.width, H: A.height, owned: owned, ink: ink, flat: !!o.flat, won: !!row(run.lands, id).rallied, name: cave ? window.CampaignRooms.doors[id].name : '' };
    M.walked = function (x, y) { return ink.has(Math.floor(x / TILE), Math.floor(y / TILE)); };
    M.known = function (x, y) { return owned || M.walked(x, y); };
    M.blank = !owned && !ink.any;
    var places = spots(run, M);
    /** The spots he knows by now. The corner map asks again as he walks; every: only their number and state may be used. */
    M.look = function (every) { return every ? places : places.filter(function (p) { return p.main || M.known(p.at ? p.at[0] : p.x, p.at ? p.at[1] : p.y); }); };
    M.spots = M.look();
    if (o.bob) {
      M.bob = { x: o.bob.x + pad.l, y: o.bob.y + pad.t, facing: o.bob.facing || 'down' };
      (o.near || []).forEach(function (n, i) {
        if (Math.hypot(n.x - o.bob.x, n.y - o.bob.y) > 7 * TILE) return;
        var wild = n.kind === 'wild', thing = n.kind === 'thing';
        M.spots.push({ key: 'near' + i, kind: n.kind, name: n.name === 'Realm SiegeKnight' ? 'SiegeKnight' : n.name, what: wild ? 'Wild Siegeling' : thing ? 'Quest' : 'Close by', line: wild ? 'Near Bob right now.' : thing ? 'What a neighbour asked for.' : 'Standing near Bob right now.', x: n.x + pad.l, y: n.y + pad.t });
      });
    }
    if (o.goal) M.goal = goal(run, M, o.goal);
    M.crop = extent(M);
    return M;
  }

  /** The doors, gates and landmarks of a place, in the regional page's own words. People are not places: they come with Bob. */
  function spots(run, M) {
    var id = M.id, A = M.area, pad = M.pad, out = [], w0 = A.width - pad.l - (pad.r || 0), h0 = A.height - pad.t - (pad.b || 0);
    if (M.kind === 'cave') {
      var C = A.cave;
      out.push({ key: 'mouth', kind: 'mouth', name: 'Cave mouth', what: 'The way in and out', line: 'Daylight, and the Wildlands beyond.', x: C.exit[0], y: C.exit[1] + 26, main: true });
      C.chests.forEach(function (c) { out.push({ key: c.id, kind: 'chest', name: c.opened ? 'Opened chest' : 'Treasure chest', what: 'Chest', line: c.opened ? 'Bob has emptied this one.' : 'Still shut.', x: c.x, y: c.y + 8, opened: c.opened }); });
      return out;
    }
    var bySign = M.kind === 'wild' && signs(A, pad);
    Region.points(run, id).forEach(function (p) {
      var x = p.x * w0 + pad.l, y = p.y * h0 + pad.t, q = { key: p.key, kind: p.kind, name: p.name, tag: p.tag, what: p.what, line: p.line, state: p.state, x: x, y: y };
      if (p.kind === 'rival' || p.kind === 'knight') return;
      if (M.kind === 'town') {
        if (/^(shop|broker|trader|home)$/.test(p.kind)) { q.y = y + 98; q.at = [x, y + 128]; }
        else if (p.kind === 'temple') { q.y = y + 52; q.at = [x, y + 70]; }   // the landmark's own door
      } else if (M.kind === 'city') {
        if (p.kind === 'arena') { q.main = true; q.y = 228 + pad.t; q.x = 720 + pad.l; }
        else if (p.kind === 'gate') q.y = A.walls.y1 + 14;
        else if (/^(broker|trader|home)$/.test(p.kind)) q.at = [x, y + 28];
        else { q.y = y - 27; q.at = [x, y]; }
      } else {
        if (p.kind === 'cave') { q.y = y - 46; q.at = [x, y]; } else if (p.kind === 'sign') bySign(q, x, y); else if (p.kind === 'village') q.at = [x, y];
      }
      out.push(q);
    });
    if (M.kind === 'town') {
      var L = A.props.filter(function (p) { return p.art === 'arena'; })[0];
      out.push({ key: 'landmark', kind: 'landmark', name: A.name, what: 'The town’s landmark', line: 'It can be seen from every street.', x: L.x, y: L.y - 12, main: true });
    }
    if (M.kind === 'wild') {
      out.push({ key: 'signpost', kind: 'signpost', name: 'Signpost', what: 'The crossroads', line: 'Where the four roads of the Wildlands meet.', x: 2598 + pad.l, y: 2012 + pad.t, main: true });
      Object.keys(window.CampaignRooms.doors).forEach(function (id) {
        var d = window.CampaignRooms.doors[id];
        if (d.hovel) out.push({ key: id, kind: 'hovel', name: d.name, tag: d.name.replace(/ Hovel$/, ''), what: 'Hovel', line: 'Nobody lives here now. Somebody may have moved in.', x: d.x + pad.l, y: d.y - 24 + pad.t, at: [d.x + pad.l, d.y + pad.t] });
      });
      var say = { meadow: ['Meadow', 'Wild Siegelings gather here.'], pond: ['Water', 'Deep, and quite still.'], ruin: ['Old stones', 'Somebody built this, long ago.'], stones: ['Old stones', 'Nobody remembers who stood them up.'], camp: ['Camp', 'Travellers stop here for a night.'] };
      A.ex.pois.forEach(function (p, i) { if (say[p.kind]) out.push({ key: 'place' + i, kind: p.kind, name: p.name, what: say[p.kind][0], line: say[p.kind][1], x: p.x, y: p.y }); });
    }
    return out;
  }

  /** A sign stands at the side of its road's last stretch, its arrow along it. A road that runs up to its gate has it by the gate, clear of the hamlets further back. */
  function signs(A, pad) {
    return function (q, x, y) {
      var r = A.roads.map(function (r) { return [r[0], r[r.length - 1]].map(function (e, n) { return { e: e, p: r[n ? r.length - 2 : 1] }; }); }).reduce(function (a, b) { return a.concat(b); }).sort(function (a, b) { return Math.hypot(a.e[0] - x, a.e[1] - y) - Math.hypot(b.e[0] - x, b.e[1] - y); })[0];
      q.turn = Math.atan2(r.e[1] - r.p[1], r.e[0] - r.p[0]);
      q.x = x - Math.cos(q.turn) * 60 - Math.abs(Math.sin(q.turn)) * 150; q.y = y + Math.sin(q.turn) * 40 - Math.abs(Math.cos(q.turn)) * 90;
    };
  }

  /** Where the story sends Bob next, by a spot's key: a flag with no name. Null when this place has no such spot. */
  function goal(run, M, key) {
    var A = M.area, pad = M.pad, p;
    if (M.kind === 'cave') return key === 'mouth' ? { key: key, x: A.cave.exit[0], y: A.cave.exit[1] + 26 } : null;
    if (key === 'fountain') { p = A.props.filter(function (q) { return q.art === 'fountain'; })[0]; return p ? { key: key, x: p.x, y: p.y } : null; }
    p = Region.points(run, M.id).filter(function (q) { return q.key === key; })[0];
    if (p && p.kind === 'sign') { p = spots(run, M).filter(function (q) { return q.key === key; })[0]; return { key: key, x: p.x + 130, y: p.y }; }   // planted beside its sign
    return p ? { key: key, x: p.x * (A.width - pad.l - (pad.r || 0)) + pad.l, y: p.y * (A.height - pad.t - (pad.b || 0)) + pad.t } : null;
  }

  /** The part of the paper worth showing: a town's solid outer squares are only margin. */
  function extent(M) {
    if (M.kind !== 'town') return M.kind === 'cave' ? { x: -40, y: 0, w: M.W + 80, h: M.H + 30 } : { x: 0, y: 0, w: M.W, h: M.H };
    var G = M.area.atlas.grid, a = 11, b = 11, c = 0, d = 0;
    G.forEach(function (r, y) { r.split('').forEach(function (k, x) { if (k === '#') return; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }); });
    return { x: a * 200 - 120, y: b * 200 - 170, w: (c - a + 1) * 200 + 240, h: (d - b + 1) * 200 + 260 };
  }

  // ---- The torn edge between ink and blank paper -------------------------------------------------------------------

  /** Every known tile as one shape: whole runs of tiles, and a rough disc wherever the edge is. */
  function torn(has, w, h, grow, b) {   // b: only these tiles, [x0, z0, x1, z1]
    var p = new Path2D(), x, z, from;
    if (b) w = Math.min(w, b[2]);
    for (z = b ? Math.max(0, b[1]) : 0; z < (b ? Math.min(h, b[3]) : h); z++) for (x = b ? Math.max(0, b[0]) : 0, from = -1; x <= w; x++) {
      var on = x < w && has(x, z);
      if (on && from < 0) from = x;
      if (!on && from >= 0) { p.rect(from * TILE - 1, z * TILE - 1, (x - from) * TILE + 2, TILE + 2); from = -1; }
      if (!on || has(x - 1, z) && has(x + 1, z) && has(x, z - 1) && has(x, z + 1)) continue;
      var cx = (x + .5) * TILE, cy = (z + .5) * TILE, r = TILE * (.78 + .34 * hash(x * 3.1 + z * 7.7)) + grow;
      p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, TAU);
    }
    return p;
  }

  // ---- Paper ------------------------------------------------------------------------------------------------------------

  function paper(g, M, w, h, dpr) {
    var dark = M.kind === 'cave', L = dark && window.CampaignCaves.LOOK[M.id], base = dark ? mix(L.sheets[3], L.sky, .35) : '#efe0ba', i, x, y;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    var lamp = g.createRadialGradient(w * .3, h * .2, 0, w * .45, h * .45, Math.max(w, h) * .8);
    lamp.addColorStop(0, dark ? alpha(L.sheets[2], .6) : 'rgba(255,250,228,.85)'); lamp.addColorStop(1, dark ? alpha(L.sky, .55) : 'rgba(196,160,104,.38)'); g.fillStyle = lamp; g.fillRect(0, 0, w, h);
    // fibres, the same on every visit
    g.lineWidth = .7; for (i = 0; i < 150; i++) { x = hash(i) * w; y = hash(i + 400) * h; g.strokeStyle = dark ? alpha(L.cut, .05 + .05 * hash(i + 9)) : i % 3 ? 'rgba(122,92,62,.13)' : 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i + 7) - .5) * 26, y + (hash(i + 8) - .5) * 14); g.stroke(); }
    if (!dark) for (y = 24; y < h; y += 44) for (x = 24; x < w; x += 44) { g.strokeStyle = 'rgba(122,92,62,.2)'; g.lineWidth = .9; g.beginPath(); g.moveTo(x - 2.5, y); g.lineTo(x + 2.5, y); g.moveTo(x, y - 2.5); g.lineTo(x, y + 2.5); g.stroke(); }
    else for (i = 0; i < 5; i++) {   // the plain top sheet, scratched with the strata a digger would expect
      g.strokeStyle = alpha(L.cut, .11); g.lineWidth = 1.2; g.setLineDash([7, 6]); g.beginPath();
      for (x = -10; x <= w + 10; x += 12) { y = h * (i + .5) / 5 + Math.sin(x * .013 + i * 1.9) * 16 + Math.sin(x * .04 + i) * 5; g[x < 0 ? 'moveTo' : 'lineTo'](x, y); } g.stroke(); g.setLineDash([]);
    }
    [1 / 3, 2 / 3].forEach(function (t) {   // folded in three each way, as a map that lives in a pocket is
      [[w * t, 0, 1, 0], [0, h * t, 0, 1]].forEach(function (q) {
        var f = q[2] ? g.createLinearGradient(q[0] - 16, 0, q[0] + 16, 0) : g.createLinearGradient(0, q[1] - 16, 0, q[1] + 16), ink = dark ? 'rgba(10,6,20,' : 'rgba(90,60,40,';
        f.addColorStop(0, ink + '0)'); f.addColorStop(.49, ink + '.16)'); f.addColorStop(.5, dark ? alpha(L.cut, .16) : 'rgba(255,253,240,.6)'); f.addColorStop(1, 'rgba(255,253,240,0)');
        g.fillStyle = f; if (q[2]) g.fillRect(q[0] - 16, 0, 32, h); else g.fillRect(0, q[1] - 16, w, 32);
      });
    });
  }

  // ---- Ground: map px, as if all of it were known. tear() decides what of it is laid on the paper --------------

  function path(g, pts) { g.beginPath(); pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); }
  function each(g, list, color, width, dash) { g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash || []); list.forEach(function (r) { path(g, r); g.stroke(); }); g.setLineDash([]); }
  function disc(g, x, y, r, c) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); }
  /** Streets cut from one sheet: its edge, the cream of the cut, the paving. `half` is the width the walk really has. */
  function streets(g, list, half, skin) {
    g.lineCap = g.lineJoin = 'round';
    g.save(); g.translate(0, 9); each(g, list, 'rgba(43,25,58,.3)', half * 2 + 14); g.restore();
    each(g, list, skin[0], half * 2 + 16); each(g, list, '#fff6de', half * 2 + 8); each(g, list, skin[1], half * 2 - 6);
  }
  function blobs(g, M, colors, n, size) { for (var i = 0; i < n; i++) { var x = hash(i * 3.3 + 1) * M.W, y = hash(i * 7.1 + 2) * M.H, r = size * (.5 + hash(i * 9)); g.fillStyle = colors[i % colors.length]; K.trace(g, T.blob(x, y, r, r * .62, i, 22)); g.fill(); } }
  function pond(g, x, y, r, seed) {
    var p = T.blob(x, y, r, r * .92, seed, 34), c = { x: x, y: y };
    K.trace(g, p, 0, -7); g.fillStyle = '#5b7a44'; g.fill(); K.trace(g, p); g.strokeStyle = '#fff6de'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#4db3c4'; g.fill(); K.trace(g, p, 0, 12, .8, c); g.fillStyle = '#86d3d8'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 5; g.lineCap = 'round'; [[-.3, -.1], [.2, .25], [.05, -.4]].forEach(function (q) { g.beginPath(); g.moveTo(x + q[0] * r - r * .16, y + q[1] * r); g.quadraticCurveTo(x + q[0] * r, y + q[1] * r - 12, x + q[0] * r + r * .16, y + q[1] * r); g.stroke(); });
  }
  /** Woods where nobody walks. They are scenery: the same trees each time, never on a street. */
  function woods(g, M, s, dpr, list, kinds) {
    var k = Math.max(.4, 1.5 * s), sprites = [];
    list.slice().sort(function (a, b) { return a[1] - b[1]; }).forEach(function (t, n) {
      var total = 0, pick, i = 0; kinds.forEach(function (q) { total += q[2]; }); pick = hash(n + 3.7) * total; while (pick > kinds[i][2] && i < kinds.length - 1) { pick -= kinds[i][2]; i++; }
      var q = kinds[i], v = n % 3, art = K.scenery(q[0], q[1], v, false, k * dpr), z = (t[2] || 1) * q[3] * (k / s);
      g.drawImage(art, t[0] - 24 * z, t[1] - 47 * z, 48 * z, 52 * z);
    });
  }

  function townGround(M, s, dpr) {
    var A = M.area, at = A.atlas, Map = window.CampaignAdventureMap, st = window.CampaignCity.STYLE[M.id].plaza, C = at.pins.C, half = 45;
    return [function (g) { g.fillStyle = Map.ATLAS_GROUND[M.id][0]; g.fillRect(-400, -400, 3000, 3000); Map.paintAtlasGround(g, at, M.id, 2200, true); },
      function (g) { Map.paintAtlasFloor(g, at, M.id, 2200); },
      function (g) {
        streets(g, A.roads, half, [st[2], st[1]]); each(g, A.roads, st[0], half * 1.05); g.lineCap = 'butt'; each(g, A.roads, alpha(st[2], .3), 7, [12, 26]);
        at.bridges.forEach(function (p) {   // planks, across the way the street runs
          var r = p[0], c = p[1], x = (c + .5) * 200, y = (r + .5) * 200, on = function (a) { return a && !/[#KS]/.test(a); }, cross = on(at.grid[r][c + 1]) && on(at.grid[r][c - 1]);
          for (var i = -4; i <= 4; i++) { g.fillStyle = i % 2 ? '#c99b61' : '#e2bd86'; if (cross) g.fillRect(x + i * 20 - 9, y - 50, 17, 100); else g.fillRect(x - 50, y + i * 20 - 9, 100, 17); }
          g.strokeStyle = '#7c5436'; g.lineWidth = 9; [-1, 1].forEach(function (d) { g.beginPath(); if (cross) { g.moveTo(x - 90, y + d * 53); g.lineTo(x + 90, y + d * 53); } else { g.moveTo(x + d * 53, y - 90); g.lineTo(x + d * 53, y + 90); } g.stroke(); });
        });
      },
      function (g) {   // the seal in the square, where the Knight is met
        g.save(); g.shadowColor = 'rgba(24,14,36,.4)'; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2 * dpr; disc(g, C[0], C[1], 104, st[2]); g.restore(); disc(g, C[0], C[1], 97, '#fff6de'); disc(g, C[0], C[1], 88, st[0]); window.CampaignEmblems.paint(g, C[0], C[1], 66, M.id);
      },
      function (g) { woods(g, M, s, dpr, A.trees, K.GROWS[M.id].slice(0, 2)); },
      function (g) { woods(g, M, s, dpr, scraps(M), K.GROWS[M.id].slice(0, 4).sort(function (a, b) { return a[2] - b[2]; }).map(function (q) { return [q[0], q[1], 1, q[3]]; })); }];
  }
  /** A dozen scraps of what grows in this realm, on the open ground between the blocks, so each town's paper is its own. Never on a street, a door or the seal. */
  function scraps(M) {
    var A = M.area, pins = A.atlas.pins, list = [], out = [], half = 45 + 62, n, x, y;
    M.look(true).forEach(function (p) { list.push([p.x, p.y - 40, 215]); }); A.props.forEach(function (p) { if (p.x) list.push([p.x, p.y, 150]); }); list.push([pins.C[0], pins.C[1], 260]);
    for (n = 0; n < 900 && out.length < 14; n++) {
      x = M.crop.x + 90 + hash(n * 2.31 + 5) * (M.crop.w - 180); y = M.crop.y + 110 + hash(n * 5.17 + 9) * (M.crop.h - 180);
      if (list.some(function (q) { return Math.hypot(q[0] - x, q[1] - y) < q[2]; }) || A.roads.some(function (r) { return r.some(function (c, i) { return i && off(r[i - 1], c) < half; }); })) continue;
      list.push([x, y, 230]); out.push([x, y, 1.25]);
    }
    return out;
    function off(a, c) { var dx = c[0] - a[0], dy = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); }
  }

  function cityGround(M, s, dpr) {
    var A = M.area, P = M.plan, W = A.walls, C = P.circus, skin = ['#a87a4c', '#ecd19c'];
    return [function (g) { g.fillStyle = '#a9c06a'; g.fillRect(-60, -60, M.W + 120, M.H + 120); blobs(g, M, ['rgba(206,222,140,.5)', 'rgba(126,160,78,.34)', 'rgba(240,220,150,.35)'], 34, 150);
        A.ex.farms.forEach(function (f) { g.fillStyle = '#c9a463'; g.fillRect(f[0], f[1], f[2], f[3]); g.strokeStyle = '#fff6de'; g.lineWidth = 7; g.strokeRect(f[0], f[1], f[2], f[3]); g.lineWidth = 9; for (var i = 1; i < 9; i++) { g.strokeStyle = i % 2 ? '#8fae4c' : '#a5803f'; g.beginPath(); g.moveTo(f[0] + 14, f[1] + f[3] * i / 9); g.lineTo(f[0] + f[2] - 14, f[1] + f[3] * i / 9); g.stroke(); } });
        A.ex.ponds.forEach(function (q, i) { pond(g, q[0], q[1], q[2], i + 3); });
      },
      function (g) {   // inside the wall the ground is swept
        g.fillStyle = 'rgba(43,25,58,.2)'; g.fillRect(W.x0, W.y0 + 12, W.x1 - W.x0, W.y1 - W.y0); g.fillStyle = '#d3cf8c'; g.fillRect(W.x0, W.y0, W.x1 - W.x0, W.y1 - W.y0);
        g.save(); g.beginPath(); g.rect(W.x0, W.y0, W.x1 - W.x0, W.y1 - W.y0); g.clip(); blobs(g, M, ['rgba(238,226,160,.6)', 'rgba(160,186,96,.4)'], 40, 110); g.restore();
      },
      function (g) {
        if (!M.flat) { g.lineCap = g.lineJoin = 'round'; each(g, P.paths, 'rgba(120,84,50,.4)', 46); each(g, P.paths, '#e6d3a0', 36); }
        else each(g, (A.lanes || []).map(function (r) { return r.map(function (p) { return [p[0] + M.pad.l, p[1] + M.pad.t]; }); }), '#e6d3a0', 40);
        streets(g, P.roads, 30, skin); g.lineCap = 'butt'; each(g, P.roads, 'rgba(140,96,54,.35)', 5, [10, 22]);
        if (C && !M.flat) { disc(g, C.x, C.y + 8, C.r + 6, 'rgba(43,25,58,.25)'); disc(g, C.x, C.y, C.r + 8, skin[0]); disc(g, C.x, C.y, C.r + 2, '#fff6de'); disc(g, C.x, C.y, C.r - 8, '#f1ddac'); g.strokeStyle = 'rgba(168,122,76,.5)'; g.lineWidth = 6; [.72, .46].forEach(function (q) { g.beginPath(); g.arc(C.x, C.y, C.r * q, 0, TAU); g.stroke(); }); }
      },
      function (g) {
        var far = M.area.trees.slice(), R = roadside(M, 60, 120); far = far.filter(function (t) { return P.roadD(t[0], t[1]) > 60 && !P.fillers.some(function (f) { return t[0] > f.rect[0] - 20 && t[0] < f.rect[2] + 20 && t[1] > f.rect[1] && t[1] < f.rect[3] + 40; }); });
        woods(g, M, s, dpr, far.concat(R), K.GROWS.sanctuary.slice(0, 2));
      }];
  }
  /** Trees for open country: clear of roads, water, meadows and everything that has a name. */
  function roadside(M, clear, tries) {
    var A = M.area, P = M.plan, out = [], ex = A.ex, W = A.walls;
    for (var i = 0; i < tries; i++) {
      var x = hash(i * 1.7 + 11) * M.W, y = hash(i * 2.9 + 23) * M.H;
      if (P.roadD(x, y) < clear || W && x > W.x0 - 50 && x < W.x1 + 50 && y > W.y0 - 30 && y < W.y1 + 90) continue;
      if (ex.ponds.concat(ex.meadows).some(function (q) { return Math.hypot(x - q[0], y - q[1]) < q[2] + 40; }) || ex.farms.some(function (f) { return x > f[0] - 30 && x < f[0] + f[2] + 30 && y > f[1] - 20 && y < f[1] + f[3] + 50; })) continue;
      if (A.actors.concat(ex.pois).some(function (q) { return Math.hypot(x - q.x, y - q.y) < 170; }) || out.some(function (q) { return Math.hypot(x - q[0], y - q[1]) < 88; })) continue;
      out.push([x, y, 1.1 + hash(i) * .5]);
    }
    return out;
  }

  /** Each road's country in its own colours: snow to the north, wind to the west, ash to the east. */
  function wildGround(M, s, dpr) {
    var A = M.area, P = M.plan, l = M.pad.l, t = M.pad.t;
    function wash(g, x, y, r, c) { var f = g.createRadialGradient(x, y, r * .2, x, y, r); f.addColorStop(0, c); f.addColorStop(1, alphaOff(c)); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); }
    function alphaOff(c) { return c.replace(/[\d.]+\)$/, '0)'); }
    return [function (g) {
        g.fillStyle = '#a9c266'; g.fillRect(-80, -80, M.W + 160, M.H + 160);
        wash(g, 2500 + l, 100 + t, 2000, 'rgba(226,240,246,.95)'); wash(g, 200 + l, 2100 + t, 1500, 'rgba(196,226,170,.95)'); wash(g, 5000 + l, 2000 + t, 1700, 'rgba(226,160,96,.9)'); wash(g, 4500 + l, 3900 + t, 1400, 'rgba(116,160,85,.9)');
        blobs(g, M, ['rgba(255,252,220,.2)', 'rgba(90,120,60,.14)', 'rgba(255,240,190,.2)'], 46, 330);
      },
      function (g) {
        A.ex.meadows.forEach(function (q, i) {
          K.trace(g, T.blob(q[0], q[1], q[2], q[2] * .9, i + 5, 30)); g.fillStyle = ['#d8dc7c', '#c3dc84', '#d3e6cc'][i % 3]; g.fill(); g.strokeStyle = 'rgba(255,250,226,.75)'; g.lineWidth = 12; g.stroke();
          for (var n = 0; n < 26; n++) { var a = hash(n + i * 40) * TAU, r = Math.sqrt(hash(n * 3 + i)) * q[2] * .82; disc(g, q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r * .88, 15, ['#f08a6a', '#fff8e6', '#ffd45e', '#c98ad0'][n % 4]); }
        });
        A.ex.ponds.forEach(function (q, i) { pond(g, q[0], q[1], q[2], i + 7); });
      },
      function (g) { g.lineCap = 'round'; if (!M.flat) { each(g, P.paths, 'rgba(120,84,50,.5)', 56); each(g, P.paths, '#e3c68c', 44); } streets(g, P.roads, 52, ['#8f6238', '#edcf97']); g.lineCap = 'butt'; each(g, P.roads, 'rgba(140,88,46,.5)', 9, [26, 34]); },
      function (g) {
        var trees = roadside(M, 130, 900), north = [], east = [], rest = [];
        trees.forEach(function (q) { (q[1] < 1400 + t ? north : q[0] > 3650 + l && q[1] < 3000 + t ? east : rest).push(q); });
        woods(g, M, s, dpr, north, K.GROWS.ice.slice(0, 1)); woods(g, M, s, dpr, east, K.GROWS.fire.slice(0, 2)); woods(g, M, s, dpr, rest, K.GROWS.wildlands.slice(0, 3));
      },
      function (g) {   // the small wonders beside the roads, from the flat view's own drawings
        A.props.filter(function (p) { return p.art === 'wayside' && p.kind !== 'signpost' && M.known(p.x, p.y); }).sort(function (a, b) { return a.y - b.y; }).forEach(function (p) { g.save(); g.translate(p.x, p.y); g.scale(1.45, 1.45); window.CampaignWayside.flat(g, p, 0, 0); g.restore(); });
      }];
  }

  // ---- Caves: dark card cut open, tier by tier, down to the floor ------------------------------------------------------

  /** The outline field(x, y) = T as closed loops. */
  function loops(C, T0) {
    var G = 16, x0 = -128, y0 = -96, nx = 72, ny = 76, f = C._field, i, j, next = {}, out = [];
    if (!f) { f = C._field = []; for (j = 0; j <= ny; j++) for (i = 0; i <= nx; i++) f.push(i === 0 || j === 0 || i === nx || j === ny ? 999 : window.CampaignCaves.field(C, x0 + i * G, y0 + j * G)); }
    function v(a, b) { return f[b * (nx + 1) + a]; }
    function cut(a, b, c, d) { var p = v(a, b), q = v(c, d), t = (T0 - p) / (q - p); return [x0 + (a + (c - a) * t) * G, y0 + (b + (d - b) * t) * G]; }
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], inn = c.map(function (q) { return v(q[0], q[1]) < T0; }), ends = [];
      for (var e = 0; e < 4; e++) { var a = c[e], b = c[(e + 1) % 4]; if (inn[e] !== inn[(e + 1) % 4]) ends.push({ in: inn[e], id: Math.min(a[0], b[0]) + ',' + Math.min(a[1], b[1]) + (a[1] === b[1] ? 'h' : 'v'), p: a[0] + a[1] < b[0] + b[1] ? cut(a[0], a[1], b[0], b[1]) : cut(b[0], b[1], a[0], a[1]) }); }
      for (e = 0; e < ends.length; e++) if (ends[e].in) { var to = ends[(e + ends.length - 1) % ends.length]; next[ends[e].id] = { p: ends[e].p, to: to.id }; }
    }
    Object.keys(next).forEach(function (k) { if (!next[k]) return; var pts = [], n = k; while (next[n]) { pts.push(next[n].p); var m = next[n].to; next[n] = null; n = m; } if (pts.length > 3) out.push(pts); });
    return out;
  }
  function caveGround(M) {
    var C = M.area.cave, Q = window.CampaignCaves, L = Q.LOOK[M.id], LAYERS = [0, 20, 42, 66];
    function trace(g, list) { g.beginPath(); list.forEach(function (p) { p.forEach(function (q, i) { g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.closePath(); }); }
    function tier(k) { return function (g) {
      var list = loops(C, LAYERS[k]);
      trace(g, list); g.fillStyle = k ? L.sheets[k - 1] : L.floor; g.fill('evenodd');
      g.save(); trace(g, list); g.clip('evenodd'); g.translate(3, 9); trace(g, list); g.strokeStyle = 'rgba(16,8,26,.42)'; g.lineWidth = 17; g.stroke(); g.restore();   // the sheet above throws its shadow in
      trace(g, list); g.lineJoin = 'round'; g.strokeStyle = k ? mix(L.cut, L.sheets[k], .25) : L.cut; g.lineWidth = k ? 4 : 6; g.stroke();
    }; }
    return [function (g) { g.fillStyle = L.sheets[3]; g.fillRect(-4000, -4000, 9000, 9000); }, tier(3), tier(2), tier(1), tier(0), function (g) {
      var things = Q.things(M.area), i;
      g.save(); trace(g, loops(C, -6)); g.clip('evenodd'); g.lineCap = g.lineJoin = 'round';
      each(g, [C.path.concat([]), [C.path[2], C.chambers[2]], [C.path[3], C.chambers[3]]], alpha(L.worn, .8), 74);
      things.forEach(function (o) { if (o.kind !== 'crystal') return; var f = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, 120), c = o.two ? L.glow2 : L.glow; f.addColorStop(0, alpha(c, .6)); f.addColorStop(1, alpha(c, 0)); g.fillStyle = f; g.fillRect(o.x - 120, o.y - 120, 240, 240); });
      var day = g.createRadialGradient(C.exit[0], C.exit[1] + 20, 0, C.exit[0], C.exit[1] + 20, 190); day.addColorStop(0, 'rgba(255,232,176,.95)'); day.addColorStop(1, 'rgba(255,226,168,0)'); g.fillStyle = day; g.fillRect(C.exit[0] - 190, C.exit[1] - 170, 380, 380);
      g.restore();
      // What only this cave has, on the ledge above the floor, where Bob sees it and cannot reach it.
      for (i = 0; i < 700 && (M.marks = M.marks || []).length < 12; i++) { var x = 50 + hash(i * 1.9 + M.id.length) * (M.W - 100), y = 40 + hash(i * 3.1 + 5) * (M.H - 190), d = Q.field(C, x, y); if (d > 23 && d < 38 && !M.marks.some(function (q) { return Math.hypot(q[0] - x, q[1] - y) < 105; })) M.marks.push([x, y, hash(i)]); }
      M.marks.forEach(function (q) { g.save(); g.translate(q[0], q[1]); MARK[L.mark](g, L, q[2]); g.restore(); });
      things.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { if (o.kind !== 'chest') Q.prop(g, { thing: o }, o.x, o.y + 8, M.area); });
    }];
  }
  function poly(g, c, pts, line) { path(g, pts); g.closePath(); g.fillStyle = c; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 2.4; g.lineJoin = 'round'; g.stroke(); } }
  /* Flat cousins of the caves' own marks (campaign-caves.js MARKS). */
  var MARK = {
    eyes: function (g, L, r) { var z = 1 + r * .4; [-15, 15].forEach(function (x) { g.save(); g.translate(x * z, 0); g.scale(z, z * .74); disc(g, 0, 0, 12, '#2b2233'); disc(g, 0, 0, 10, '#ffe9a0'); g.scale(.5, 1.2); disc(g, 0, 0, 7, '#2b2233'); g.restore(); }); },
    lava: function (g, L, r) { poly(g, L.sheets[1], [[-24, 16], [-11, -22 - r * 9], [11, -22 - r * 9], [24, 16]], '#2b2233'); poly(g, '#ff9a3c', [[-11, -22 - r * 9], [11, -22 - r * 9], [6, -8], [11, 15], [-3, 15], [-4, -6]]); poly(g, '#ffd35a', [[-5, -21 - r * 9], [5, -21 - r * 9], [2, -6]]); },
    ice: function (g, L, r) { [[-15, 26], [0, 42], [14, 22]].forEach(function (q, i) { poly(g, i % 2 ? '#f2fbff' : '#a9d8f2', [[q[0] - 9, 16], [q[0], 16 - q[1] - r * 10], [q[0] + 9, 16]], '#3f6690'); }); },
    roots: function (g, L, r) { g.fillStyle = '#f3e6c8'; g.fillRect(-6, -6, 12, 24); g.beginPath(); g.ellipse(0, -7, 24 + r * 5, 17, 0, Math.PI, TAU); g.closePath(); g.fillStyle = r > .5 ? '#d8452f' : '#e8a43a'; g.fill(); g.strokeStyle = '#2b2233'; g.lineWidth = 2.4; g.stroke(); disc(g, -9, -14, 3.6, '#fff8e6'); disc(g, 7, -17, 3, '#fff8e6'); },
    chimes: function (g, L, r) { g.fillStyle = '#e6d3f2'; g.fillRect(-26, -24, 52, 6); [24, 34, 20, 29].forEach(function (h, i) { g.fillStyle = i % 2 ? L.glow : L.glow2; g.fillRect(-21 + i * 12, -17, 6, h * (.9 + r * .3)); }); },
    shells: function (g, L, r) { poly(g, r > .5 ? '#ffb8a0' : '#ffe2c0', [[-10, 16], [10, 16], [23, -4], [14, -20], [0, -26], [-14, -20], [-23, -4]], '#2b2233'); g.strokeStyle = '#d0776a'; g.lineWidth = 2; [-12, 0, 12].forEach(function (x) { g.beginPath(); g.moveTo(x * .5, 14); g.lineTo(x, -17); g.stroke(); }); },
    cogs: function (g, L, r) { for (var i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * TAU); g.fillStyle = '#2b2233'; g.fillRect(-6, -26, 12, 12); g.fillStyle = '#c08a4a'; g.fillRect(-4, -24, 8, 10); g.restore(); } disc(g, 0, 0, 18, '#2b2233'); disc(g, 0, 0, 16, '#c08a4a'); disc(g, 0, 0, 7, '#ffcf70'); },
    bolts: function (g, L, r) { poly(g, '#ffe650', [[4, -30 - r * 8], [-15, 0], [-3, 0], [-9, 22], [15, -8], [3, -8], [14, -30 - r * 8]], '#2b2233'); },
    bubbles: function (g, L, r) { g.fillStyle = '#c6f55a'; g.strokeStyle = '#2b2233'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, 10, 23, 10, 0, 0, TAU); g.fill(); g.stroke(); [[-8, -4, 6], [7, -13, 8], [0, -28 - r * 6, 5]].forEach(function (q) { disc(g, q[0], q[1], q[2] + 1.6, '#2b2233'); disc(g, q[0], q[1], q[2], '#e2f79a'); }); },
    suns: function (g, L, r) { for (var i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * TAU); g.fillStyle = '#ffb84a'; g.fillRect(-2.6, -28 - (i % 2) * 5, 5.2, 12); g.restore(); } disc(g, 0, 0, 14, '#2b2233'); disc(g, 0, 0, 12, '#fff3b0'); }
  };

  // ---- What stands on the ground ---------------------------------------------------------------------------------------

  var CITY_STYLE = { wall: '#f7ecd2', roof: ['#b8462f', '#cf6142'] };
  /** Small towers and unnamed houses, as cutouts: [x, y, piece], from the same places the walk puts them. */
  function scenery(M, add) {
    var A = M.area;
    if (M.kind === 'town') {
      var st = window.CampaignCity.STYLE[M.id], grow = ['town', [st.roof[1], st.wall]];
      A.props.forEach(function (p, i) {
        if (p.art === 'fountain') add('fountain', p.x, p.y, 118, [-34, -44, 34, 12], T.CITY.fountain);
        else if (p.art === 'house' && !p.service) add('house' + i, p.x, p.y, 150, [-36, -58, 36, 14], function (q) { drawer(M.id, 'home').draw(q); });
        else if (p.art === 'atlas-setpiece' && /[TUMXB]/.test(p.token)) (/[TU]/.test(p.token) ? [-94, 65] : [-94]).forEach(function (dx, n) { add('set' + i + n, p.x + dx, p.y - 60, 70, [-15, -38, 15, 4], function (q) { K.SCENERY.town(q, grow[1], (i + n) % 3); }, true); });
      });
    } else if (M.kind === 'city') {
      var W = A.walls, C = M.plan.circus, F = A.props.filter(function (p) { return p.art === 'fountain'; })[0], n;
      if (!M.flat) M.plan.fillers.forEach(function (f, i) { add('fill' + i, f.x, f.y, f.w * TILE * .92, [-15, -38, 15, 4], function (q) { K.SCENERY.town(q, [['#c4452f', '#3f6fa8', '#d2693d'][i % 3], '#fbeed0'], i % 3); }, true); });
      add('fountain', M.flat ? F.x : C.x, (M.flat ? F.y : C.y) + 20, 150, [-34, -44, 34, 12], T.CITY.fountain);
      for (n = 0; n <= 4; n++) [W.y0, W.y1].forEach(function (y, r) { if (r && n === 2) return; tower(W.x0 + (W.x1 - W.x0) * n / 4, y + 8, n + r); });
      for (n = 1; n < 4; n++) [W.x0, W.x1].forEach(function (x, r) { tower(x, W.y0 + (W.y1 - W.y0) * n / 4 + 8, n + r + 1); });
    }
    function tower(x, y, n) { add('tower' + n + x + y, x, y, 62, [-17, -60, 17, 8], function (q) { q.rect(-8, -30, 16, 32, '#ecd29a').bricks(-8, 0, 16, 30).wall(-9.5, -27, 19, 5, '#f2deb2', 3).cone(0, -31, 21, 18, n % 2 ? '#c4452f' : '#3f6fa8').win(0, -13, 4.4, 8); }, true); }
  }
  function drawer(id, kind, key) { return Art.drawer(id, kind, key); }

  /** The city wall as four strips of standing card, with its gap at the south gate. */
  function wallStrips(g, M) {
    var W = M.area.walls, gx = M.area.walls.gate[0], h = 46, known = M.known;
    function strip(x0, x1, y) {
      for (var x = x0; x < x1 - 1; x += 40) { var w = Math.min(40, x1 - x); if (!known(x + w / 2, y)) continue; g.fillStyle = '#6b4a34'; g.fillRect(x, y - h - 3, w, h + 6); g.fillStyle = '#ecd29a'; g.fillRect(x, y - h, w, h); g.fillStyle = '#fff3d0'; g.fillRect(x, y - h, w, 9); g.fillRect(x + 3, y - h - 13, 17, 14); g.fillStyle = 'rgba(122,84,52,.35)'; g.fillRect(x + 6, y - h + 20, 14, 5); g.fillRect(x + 24, y - h + 32, 12, 5); }
    }
    strip(W.x0, W.x1, W.y0);
    [W.x0, W.x1].forEach(function (x) { for (var y = W.y0; y < W.y1; y += 40) if (known(x, y + 20)) { g.fillStyle = '#6b4a34'; g.fillRect(x - 13, y - 30, 26, 42); g.fillStyle = '#e0c288'; g.fillRect(x - 10, y - 30, 20, 40); g.fillStyle = '#fff3d0'; g.fillRect(x - 10, y - 30, 20, 16); } });
    return function () { strip(W.x0, gx - 70, W.y1); strip(gx + 70, W.x1, W.y1); };
  }

  /* How wide each named piece stands, in map px, and never smaller than so many CSS px. */
  var WIDE = { landmark: [330, 58], arena: [330, 62], temple: [215, 40], shop: [205, 32], broker: [205, 32], trader: [205, 32], home: [190, 28], provisions: [215, 32], forge: [215, 32], lodge: [215, 32], gate: [200, 36], sign: [170, 32], caravan: [330, 40], hovel: [230, 30], cave: [290, 34], village: [230, 28], signpost: [130, 30], chest: [62, 26], mouth: [140, 46], person: [80, 22], wild: [80, 22], thing: [80, 22], ruin: [150, 22], stones: [150, 22], camp: [150, 22], meadow: [0, 0], pond: [0, 0] };
  function wide(p, s, least) { var w = WIDE[p.kind] || [160, 28]; return Math.max(w[0] * s, w[1] * (least || 1)); }
  /** One named piece for Art.sprite: units in its own drawing, `k` CSS px to the unit. */
  function piece(M, p) {
    var id = M.id, f;
    if (p.kind === 'landmark') return { landmark: id, units: 120, lit: M.won };
    if (p.kind === 'sign') return { units: 40, box: [-29, -58, 29, 14], lit: false, draw: function (q) { Art.signpost(q, p.key, p.turn); } };
    if (p.kind === 'signpost') return { landmark: 'wildlands', units: 120 };
    if (p.kind === 'meadow' || p.kind === 'pond' || p.kind === 'temple') return null;   // a temple is the landmark, which is drawn already
    if (OWN[p.kind]) return { units: 48, box: [-28, -50, 28, 10], lit: true, draw: function (q) { OWN[p.kind](q, p, M); } };
    f = Art.footprint(id, p.kind); var d = drawer(id, p.kind, p.key);
    return { units: f[0], box: [-f[0] / 2 - 9, -f[1] - 14, f[0] / 2 + 9, 14], lit: M.won || M.kind !== 'town', draw: function (q) { d.draw(q, p.state); } };
  }
  var OWN = {
    chest: function (p, s) {
      p.rect(-20, -17, 40, 17, '#8a5a2b');
      if (s.opened) p.poly([-20, -17, 20, -17, 17, -23, -17, -23], '#3a2c1a').rect(-19, -38, 38, 15, '#a8713a'); else p.path(function (g) { g.moveTo(-22, -17); g.quadraticCurveTo(-22, -36, 0, -36); g.quadraticCurveTo(22, -36, 22, -17); g.closePath(); }, '#b97c40', [-22, -36, 22, -17]).rect(-4, -21, 8, 9, '#ffe08a', { edge: .6 });
      [-12, 12].forEach(function (x) { p.rect(x - 2, s.opened ? -16 : -30, 4, s.opened ? 15 : 29, '#d9b24a', { edge: .3 }); });
    },
    mouth: function (p, s, M) {
      var L = window.CampaignCaves.LOOK[M.id]; p.path(function (g) { g.moveTo(-27, 4); g.lineTo(-25, -26); g.quadraticCurveTo(-14, -46, 0, -45); g.quadraticCurveTo(16, -46, 25, -24); g.lineTo(27, 4); g.closePath(); }, L.sheets[1], [-27, -46, 27, 4], { edge: 1.3 });
      p.arch(0, 4, 34, 38, L.sheets[0]).arch(0, 4, 26, 32, '#ffe9b4').arch(0, 4, 17, 22, '#fffbe6', { edge: 0, flat: 1 }); [-21, 21].forEach(function (x) { p.rect(x - 1.5, -14, 3, 18, '#6b4a34', { edge: .4 }).circ(x, -18, 4, '#ffd45e', { edge: .6 }); });
    },
    person: function (p) { p.path(function (g) { g.moveTo(-10, 4); g.quadraticCurveTo(-11, -18, 0, -19); g.quadraticCurveTo(11, -18, 10, 4); g.closePath(); }, '#3f6fa8', [-11, -19, 11, 4], { edge: 1.4 }).circ(0, -26, 9, '#f2c89a', { edge: 1.4 }); },
    wild: function (p) { p.circ(0, -13, 15, '#fff8e6', { edge: 1.4 }); T.paw(p, 0, -13, 9.5, '#b0503a'); },
    thing: function (p) { p.rect(-13, -20, 26, 22, '#c98d52', { edge: 1.4 }).rect(-2.4, -20, 4.8, 22, '#cf3f38', { edge: 0, flat: 1 }); p.line([13, 0, 13, -42], '#6b4a34', 2).poly([13, -42, 27, -37, 13, -31], '#ffcc3c', { edge: 1 }); },
    hovel: function (p) { p.rect(-17, -19, 32, 22, '#cbb083', { edge: 1.3 }).poly([-23, -17, -15, -34, 15, -36, 21, -18], '#8a6a44', { edge: 1.3 }).poly([-4, -20, -1, -30, 7, -30, 8, -20], '#c9a468', { edge: .5 }).rect(-10, -13, 9, 16, '#4b3632', { edge: .8 }).rect(4, -12, 7, 7, '#ffd98a', { edge: .8 }); },
    ruin: function (p) { [-15, 15].forEach(function (x) { p.rect(x - 5, -30, 10, 32, '#cfc4a8').bricks(x - 5, 2, 10, 30); }); p.poly([-22, -37, 22, -31, 20, -25, -22, -29], '#e2d8bd').poly([4, 4, 20, 2, 16, 9, 6, 9], '#b5a88b'); },
    stones: function (p) { [[-17, 25, 9], [0, 34, 11], [17, 22, 9]].forEach(function (q) { p.poly([q[0] - q[2] / 2 - 2, 4, q[0] - q[2] / 2, -q[1], q[0] + q[2] / 2, -q[1] + 5, q[0] + q[2] / 2 + 2, 4], '#a79b84', { edge: 1.2 }); }); },
    camp: function (p) { p.poly([-23, 4, -6, -28, 12, 4], '#e0803a', { edge: 1.3 }).poly([-10, 4, -6, -18, -1, 4], '#5a3a26', { edge: 0, flat: 1 }); p.path(function (g) { g.moveTo(12, 4); g.quadraticCurveTo(10, -9, 18, -15); g.quadraticCurveTo(26, -6, 24, 4); g.closePath(); }, '#ff9a3c', [10, -15, 26, 4], { edge: 1 }); }
  };

  /** Everything that stands, back to front: { key, x, y, sprite spec }. Only what is known, and the one main landmark. */
  function standing(M, s, least) {
    var list = [];
    scenery(M, function (key, x, y, w, box, draw, small) { if (M.known(x, y)) list.push({ key: key, x: x, y: y, k: Math.max(w * s, (small ? 9 : 16) * (least || 1)) / (small ? 30 : 68), box: box, draw: draw, small: small }); });
    M.spots.forEach(function (p) { var c = piece(M, p); if (c) list.push(Object.assign(c, { key: p.key, spot: p, x: p.x, y: p.y, k: wide(p, s, least) / c.units })); });
    return list.sort(function (a, b) { return a.y - b.y; });
  }
  /** Printed at the size it is shown: the pen's outline never fattens. */
  function sprite(c, k, dpr, bare) {
    var d = Object.assign({}, c); if (c.landmark) d.px = c.units;
    return Art.sprite({ U: k, u: Math.max(.35, Math.min(1, k * .8)), wide: 0 }, d, dpr, bare);
  }

  // ---- Laying it on the paper -------------------------------------------------------------------------------------------

  /**
   * The drawing as a list of small jobs. V = { w, h, s, ox, oy, dpr }: the canvas in CSS px, the scale, and where map px
   * (0, 0) falls on it. The ground is printed on a sheet of its own first and torn to what Bob knows.
   */
  function steps(g, M, V) {
    var dpr = V.dpr, s = V.s, sheet = null, jobs = [], whole = M.owned, pale = M.kind === 'cave' ? window.CampaignCaves.LOOK[M.id].sheets[3] : '#f4e8c8';
    function page() { g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function ground(f) { f.ground = true; jobs.push(f); }
    /** Where the printer's sheet ends. Rock has no end: a cave's runs off the paper. */
    function border() { var p = new Path2D(); if (M.kind === 'cave') p.rect(-V.ox / s, -V.oy / s, V.w / s, V.h / s); else p.rect(M.crop.x, M.crop.y, M.crop.w, M.crop.h); return p; }
    function onMap(q) { q.setTransform(dpr * s, 0, 0, dpr * s, V.ox * dpr, V.oy * dpr); }
    ground(function () { page(); paper(g, M, V.w, V.h, dpr); });
    if (!M.blank) {
      jobs.push(function () { sheet = Book.canvas(V.w * dpr, V.h * dpr); onMap(sheet.getContext('2d')); });
      (M.kind === 'cave' ? caveGround(M) : M.kind === 'town' ? townGround(M, s, dpr) : M.kind === 'city' ? cityGround(M, s, dpr) : wildGround(M, s, dpr)).forEach(function (f) { ground(function () { var q = sheet.getContext('2d'); q.save(); onMap(q); f(q); q.restore(); }); });
      ground(function () {
        var grow = M.kind === 'cave' ? 30 : 0, inner = M.ink.any ? torn(M.ink.has, M.ink.w, M.ink.h, grow) : null, q;
        if (whole) {   // bought: all of it is printed; what Bob has not walked is still the printer's pale ink
          var edge = border();
          g.save(); page(); g.shadowColor = 'rgba(43,25,58,.4)'; g.shadowBlur = 6 * dpr; g.shadowOffsetY = 2 * dpr; onMap(g); g.fillStyle = CARD; g.fill(edge); g.restore();
          g.save(); onMap(g); g.clip(edge); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sheet, 0, 0); page(); g.globalAlpha = M.kind === 'cave' ? .3 : .46; g.fillStyle = pale; g.fillRect(0, 0, V.w, V.h); g.restore();
        }
        if (!inner) { sheet.width = sheet.height = 1; return; }
        q = sheet.getContext('2d'); q.save(); q.globalCompositeOperation = 'destination-in'; onMap(q); q.fillStyle = '#000'; q.fill(inner); q.restore();
        var rim = torn(M.ink.has, M.ink.w, M.ink.h, grow + (whole ? 1.4 : 2.6) / s);
        g.save(); page(); if (!whole) { g.shadowColor = 'rgba(43,25,58,.5)'; g.shadowBlur = 6 * dpr; g.shadowOffsetX = 1.5 * dpr; g.shadowOffsetY = 2.5 * dpr; }
        onMap(g); g.fillStyle = M.kind === 'cave' ? window.CampaignCaves.LOOK[M.id].cut : whole ? 'rgba(255,250,232,.85)' : CARD;
        // The rim is bounded by the map's own edge, so ground Bob has seen to the border does not run off its paper.
        if (whole) { g.clip(border()); }
        g.fill(rim); g.restore();
        g.save(); if (whole) { onMap(g); g.clip(border()); } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sheet, 0, 0); g.restore();
        sheet.width = sheet.height = 1;
      });
    }
    // A blank page still stands its landmark on a scrap of its own ground, with no street on it.
    M.spots.forEach(function (p) { if (!p.main || M.known(p.x, p.y)) return; jobs.push(function () {
      var x = p.x * s + V.ox, y = p.y * s + V.oy, w = wide(p, s), c = M.kind === 'cave' ? window.CampaignCaves.LOOK[M.id].sheets : Book.STOCK[M.id];
      page(); K.trace(g, T.blob(x, y - w * .06, w * .66, w * .3, 4, 30)); g.save(); g.shadowColor = 'rgba(43,25,58,.5)'; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2.5 * dpr; g.strokeStyle = CARD; g.lineWidth = 5; g.stroke(); g.restore(); g.fillStyle = M.kind === 'cave' ? c[1] : c[0]; g.fill();
    }); });
    var after = null;
    if (M.kind === 'city' && !M.blank) jobs.push(function () { g.save(); onMap(g); after = wallStrips(g, M); g.restore(); });
    standing(M, s).forEach(function (c) { jobs.push(function () {
      if (after && c.y > M.area.walls.y1 - 30) { g.save(); onMap(g); after(); g.restore(); after = null; }
      var art = sprite(c, c.k, dpr); page(); Art.put(g, art, { x: c.x * s + V.ox, y: c.y * s + V.oy }, dpr, 1, 1, 0); art.canvas.width = art.canvas.height = 1;
    }); });
    jobs.push(function () { if (after) { g.save(); onMap(g); after(); g.restore(); after = null; } });
    return jobs;
  }

  var TURN = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };
  /** Bob: his ring, a gold blade on the side he faces, and his cutout standing in it. h: how tall, in CSS px. */
  function bob(g, M, V, art, h, small) {
    var x = M.bob.x * V.s + V.ox, y = M.bob.y * V.s + V.oy, r = small || Math.max(12, h * .44), d = V.dpr, tip = small ? 8 : 13, half = small ? 6.5 : 9;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.save(); g.translate(x, y); g.rotate(TURN[M.bob.facing] || 0); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(r + tip, 0); g.lineTo(r - 1, -half); g.lineTo(r + 2.5, 0); g.lineTo(r - 1, half); g.closePath(); g.save(); g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 3 * d; g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.restore(); g.strokeStyle = CARD; g.lineWidth = 2.4; g.stroke(); g.fillStyle = '#ffcf3e'; g.fill(); g.restore();
    [[r + 1.6, INK], [r + .4, CARD], [r - 1.6, '#ffcf3e'], [r - 4, '#fff3c4']].forEach(function (q) { disc(g, x, y, q[0], q[1]); });
    if (art) Art.stand(g, art, x, y + r * .3, d, 1);
  }

  /** The next goal: a gold pennant on a pin. The same one points from the corner map's edge. */
  function flag(g, M, V) {
    var at = flagAt(M, V);
    g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); pennant(g, at.x, at.y, at.k, V.dpr);
  }
  function flagAt(M, V) {
    var by = M.bob && Math.hypot(M.bob.x - M.goal.x, M.bob.y - M.goal.y) * V.s < 26 ? 25 : 0;   // beside Bob when he stands on it, never behind him
    return { x: M.goal.x * V.s + V.ox + by, y: M.goal.y * V.s + V.oy, k: Math.max(1, Math.min(1.5, V.s * 6)) };
  }
  /** What of Bob and of the goal's flag no name may lie on, in CSS px: the ring, the blade on the side he faces, his cutout, the pennant. */
  function walls(M, V, h) {
    var out = [], x, y, r, t, f;
    if (M.bob) {
      x = M.bob.x * V.s + V.ox; y = M.bob.y * V.s + V.oy; r = Math.max(12, h * .44) + 3; t = TURN[M.bob.facing] || 0;
      out.push({ x: x - r, y: y - r, w: r * 2, h: r * 2 }, { x: x - h * .42, y: y + r * .3 - h - 2, w: h * .84, h: h }, { x: x + Math.cos(t) * (r + 6) - 10, y: y + Math.sin(t) * (r + 6) - 10, w: 20, h: 20 });
    }
    if (M.goal) { f = flagAt(M, V); out.push({ x: f.x - 4, y: f.y - 23 * f.k, w: 19 * f.k, h: 26 * f.k }); }
    return out;
  }
  function pennant(g, x, y, k, d) {
    g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = g.lineCap = 'round';
    function shape() { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -21); g.lineTo(14, -16.5); g.lineTo(0, -11); }
    g.save(); g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 3 * d; g.shadowOffsetY = 1.5 * d; shape(); g.strokeStyle = CARD; g.lineWidth = 6.4; g.stroke(); g.restore();
    shape(); g.strokeStyle = INK; g.lineWidth = 3.4; g.stroke(); g.beginPath(); g.moveTo(0, -21); g.lineTo(14, -16.5); g.lineTo(0, -11); g.closePath(); g.fillStyle = '#ffcf3e'; g.fill();
    disc(g, 0, 0, 2.6, INK); g.restore();
  }

  // ---- The corner map: the same drawing, pocket size --------------------------------------------------------------------

  /**
   * One place printed once for the corner map, then let out by ink a few tiles at a time as Bob walks. The ground sheet is
   * whole and never shown as it is: lay() puts on the page only what M.known answers for, the same question the local map asks.
   * { V, page: the canvas to copy from, jobs: small pieces of work, lay(x0, y0, x1, y1) in map px, stock: the blank paper, free() }
   */
  function pocket(M, s, dpr) {
    var C = M.crop, V = { w: Math.ceil(C.w * s), h: Math.ceil(C.h * s), s: s, ox: -C.x * s, oy: -C.y * s, dpr: dpr }, least = .62, arts = {}, cave = M.kind === 'cave', L = cave && window.CampaignCaves.LOOK[M.id];
    var ground = null, page = Book.canvas(V.w * dpr, V.h * dpr), g = page.getContext('2d'), all = Object.assign({}, M, { known: function () { return true; } }), jobs = [], stock = weave();
    function onMap(q) { q.setTransform(dpr * s, 0, 0, dpr * s, V.ox * dpr, V.oy * dpr); }
    function flat() { g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function weave() {
      var c = Book.canvas(44 * dpr, 44 * dpr), q = c.getContext('2d'), i; q.scale(dpr, dpr); q.fillStyle = cave ? mix(L.sheets[3], L.sky, .35) : '#efe0ba'; q.fillRect(0, 0, 44, 44);
      for (i = 0; i < 9; i++) { q.strokeStyle = cave ? alpha(L.cut, .08) : i % 3 ? 'rgba(122,92,62,.13)' : 'rgba(255,255,255,.45)'; q.lineWidth = .7; q.beginPath(); q.moveTo(6 + hash(i) * 26, 4 + hash(i + 30) * 36); q.lineTo(12 + hash(i) * 26, 4 + hash(i + 30) * 36 + hash(i + 5) * 5); q.stroke(); }
      q.strokeStyle = cave ? alpha(L.cut, .14) : 'rgba(122,92,62,.26)'; q.lineWidth = .9; q.beginPath(); q.moveTo(19.5, 22); q.lineTo(24.5, 22); q.moveTo(22, 19.5); q.lineTo(22, 24.5); q.stroke();
      return c;
    }
    function art(c) { return arts[c.key + (c.state || '')] || (arts[c.key + (c.state || '')] = sprite(c, c.k, dpr)); }
    function lay(x0, y0, x1, y1) {
      var tiles = [Math.floor(x0 / TILE) - 2, Math.floor(y0 / TILE) - 2, Math.ceil(x1 / TILE) + 2, Math.ceil(y1 / TILE) + 2], grow = cave ? 30 : 0, inner = torn(M.ink.has, M.ink.w, M.ink.h, grow, tiles), rim = torn(M.ink.has, M.ink.w, M.ink.h, grow + (M.owned ? 8 : 15), tiles), whole = M.owned;
      g.save(); onMap(g); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
      flat(); g.fillStyle = stock.pattern || (stock.pattern = g.createPattern(stock, 'repeat')); g.save(); g.scale(1 / dpr, 1 / dpr); g.fillRect(0, 0, page.width, page.height); g.restore();
      function print() { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ground, 0, 0); }
      if (whole) { print(); flat(); g.globalAlpha = cave ? .3 : .46; g.fillStyle = cave ? L.sheets[3] : '#f4e8c8'; g.fillRect(0, 0, V.w, V.h); g.globalAlpha = 1; }
      g.save(); onMap(g); g.fillStyle = cave ? L.cut : whole ? 'rgba(255,250,232,.85)' : CARD; if (!whole) { g.shadowColor = 'rgba(43,25,58,.5)'; g.shadowBlur = 3 * dpr; g.shadowOffsetY = 1.4 * dpr; } g.fill(rim); g.restore();
      g.save(); onMap(g); g.clip(inner); print(); g.restore();
      M.spots.forEach(function (p) { if (!p.main || M.known(p.x, p.y)) return; var w = wide(p, s, least), c = cave ? L.sheets : Book.STOCK[M.id]; flat(); K.trace(g, T.blob(p.x * s + V.ox, p.y * s + V.oy - w * .06, w * .62, w * .28, 4, 24)); g.strokeStyle = CARD; g.lineWidth = 3; g.stroke(); g.fillStyle = cave ? c[1] : c[0]; g.fill(); });
      var after = null; if (M.kind === 'city') { onMap(g); after = wallStrips(g, M); }
      standing(M, s, least).forEach(function (c) {
        if (after && c.y > M.area.walls.y1 - 30) { onMap(g); after(); after = null; }
        if (c.x < x0 - 400 || c.x > x1 + 400 || c.y < y0 - 60 || c.y > y1 + 560) return;
        flat(); Art.put(g, art(c), { x: c.x * s + V.ox, y: c.y * s + V.oy }, dpr, 1, 1, 0);
      });
      if (after) { onMap(g); after(); }
      g.restore();
    }
    jobs.push(function () { ground = Book.canvas(V.w * dpr, V.h * dpr); });
    (cave ? caveGround(all) : M.kind === 'town' ? townGround(all, s, dpr) : M.kind === 'city' ? cityGround(all, s, dpr) : wildGround(all, s, dpr)).forEach(function (f) { jobs.push(function () { var q = ground.getContext('2d'); q.save(); onMap(q); f(q); q.restore(); }); });
    var list = standing(M, s, least);
    for (var i = 0; i < list.length; i += 6) jobs.push(function (from) { list.slice(from, from + 6).forEach(art); }.bind(null, i));
    return { V: V, page: page, jobs: jobs, lay: lay, stock: stock,
      /** Someone standing about, for the caller to draw each time. */
      figure: function (kind) { return art({ key: '~' + kind, units: 48, box: [-28, -50, 28, 10], lit: true, k: .42, draw: function (q) { (OWN[kind] || OWN.person)(q, {}, M); } }); },
      free: function () { [ground, page, stock].forEach(function (c) { if (c) c.width = c.height = 1; }); Object.keys(arts).forEach(function (k) { arts[k].canvas.width = 1; }); arts = {}; } };
  }

  window.CampaignLocalMapArt = { model: model, steps: steps, bob: bob, walls: walls, flag: flag, flagAt: flagAt, pocket: pocket, pennant: pennant, put: Art.put, wide: wide, piece: piece, sprite: sprite, isCave: isCave };
})();
