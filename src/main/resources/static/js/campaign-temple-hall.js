/**
 * The inside of a realm's Legendary Temple, which is its city landmark (World3D.loadInterior, for a room of kind 'temple').
 *
 * One long hall in thirteen steps from door to altar: a runner with a seal for each trial, which lights when it is won; the
 * realm's element running in a channel down either side between its pillars; and on the dais the altar, under the piece only
 * this realm has. Footprints and collision come from campaign-rooms.js, looks from campaign-rooms-kit.js and
 * campaign-elements.js. Everything still is one merged mesh, so a hall draws in about as many calls as a shop.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE, Kit = root.CampaignRoomsKit, El = root.CampaignElements;
  if (!THREE || !Kit || !El) return;
  var S = 40, WALL = 3.7, U = 64;

  function floor(kit, realm, H, T) {
    var w = (H.x1 - H.x0) * U, h = (H.z1 - H.z0) * U, mix = Kit.mix, r = Kit.rng(71);
    function px(x) { return (x - H.x0) * U; } function pz(z) { return (z - H.z0) * U; }
    return Kit.canvas(w, h, function (g) {
      Kit.pattern(g, w, h, kit.floor[0], mix(kit.floor[1], '#2b2038', 0.16), kit.floor[2], kit.floor[3], U, r);
      var a = px(6.35), b = px(9.65), top = pz(7.2);
      g.fillStyle = 'rgba(30,18,30,.35)'; g.fillRect(a - 8, top, b - a + 24, h); g.fillStyle = '#f5e8cb'; g.fillRect(a - 12, top, b - a + 24, h); g.fillStyle = kit.trim; g.fillRect(a - 8, top, b - a + 16, h); g.fillStyle = kit.cloth; g.fillRect(a, top, b - a, h);
      g.strokeStyle = kit.trim; g.lineWidth = 3; g.setLineDash([11, 9]); [a + 9, b - 9].forEach(function (x) { g.beginPath(); g.moveTo(x, top); g.lineTo(x, h); g.stroke(); }); g.setLineDash([]);
      T.seals.forEach(function (q, i) {   // one seal a trial, nearest the door first
        var x = px(8), y = pz(q), won = i < T.step, now = i === T.step && !T.done, R = U * 0.92;
        if (won || now) { var l = g.createRadialGradient(x, y, R * 0.6, x, y, R * 1.75); l.addColorStop(0, won ? 'rgba(255,240,180,.75)' : 'rgba(255,255,255,.34)'); l.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = l; g.fillRect(x - R * 2, y - R * 2, R * 4, R * 4); }
        [[1.12, won ? '#ffe9a8' : kit.trim], [1.02, mix(kit.cloth, '#1d1420', 0.45)]].forEach(function (c) { g.fillStyle = c[1]; g.beginPath(); g.arc(x, y, R * c[0], 0, 7); g.fill(); });
        g.save(); if (!won) { g.globalAlpha = now ? 0.75 : 0.34; if (!now) g.filter = 'grayscale(1)'; } root.CampaignEmblems.paint(g, x, y, R * 0.86, realm); g.restore();
      });
      var v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(255,240,200,.16)'); v.addColorStop(0.35, 'rgba(30,18,44,0)'); v.addColorStop(1, 'rgba(30,18,44,.42)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    });
  }
  function wall(kit, realm, len) {
    var mix = Kit.mix;
    return Kit.canvas(len * U, Math.round(WALL * U), function (g, w, h) {
      Kit.pattern(g, w, h, kit.wall[0], mix(kit.wall[1], '#4a3658', 0.14), mix(kit.wall[1], '#4a3240', 0.6), mix(kit.wall[1], '#fffaf0', 0.55), U, Kit.rng(13));
      var d = h * 0.8; El.FRIEZE[realm](g, w, d, h * 0.36, mix(kit.wall[2], kit.cloth, 0.55), mix(kit.trim, kit.cloth, 0.12));
      g.fillStyle = 'rgba(40,24,40,.2)'; g.fillRect(0, d - 5, w, 5); g.fillStyle = kit.wall[2]; g.fillRect(0, d, w, h); g.fillStyle = kit.trim; g.fillRect(0, d, w, 5);
      for (var x = 0; x < w; x += 64) { g.fillStyle = 'rgba(20,10,20,.24)'; g.fillRect(x, d + 8, 3, h); }
      var v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(36,20,48,.4)'); v.addColorStop(0.6, 'rgba(36,20,48,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    });
  }

  function build(world, area, realm) {
    var kit = Kit.KITS[realm], H = area.hall, T = area.theme, scene = world.scene, P = new Kit.Paper(), G = new Kit.Paper(), mix = Kit.mix, col = Kit.col, steps = [], hot = El.FLOW[realm].c, cx = 8;
    var W = H.x1 - H.x0, D = H.z1 - H.z0, mid = (H.z0 + H.z1) / 2;
    Kit.plane(scene, W, D, new THREE.MeshLambertMaterial({ map: floor(kit, realm, H, T) }), cx, 0.001, mid, true).name = 'hall-floor';
    Kit.plane(scene, W, WALL, new THREE.MeshLambertMaterial({ map: wall(kit, realm, W) }), cx, WALL / 2, H.z0 + 0.002).name = 'room-back-wall';
    var sm = new THREE.MeshLambertMaterial({ map: wall(kit, realm, D), color: col('#d6ccd6') });
    [[H.x0 + 0.002, 1], [H.x1 - 0.002, -1]].forEach(function (s) { Kit.plane(scene, D, WALL, sm, s[0], WALL / 2, mid).rotation.y = s[1] * Math.PI / 2; });
    var edge = '#f3e6c8', shell = mix(kit.wall[1], '#5a4650', 0.35), low = mix(kit.wall[2], '#ffffff', 0.08), stone = mix(kit.wall[2], '#fff6e4', 0.3), rim = mix(kit.floor[2], kit.trim, 0.35);
    P.box(H.x0 - 0.35, H.z0 - 0.35, H.x1 + 0.35, H.z0, WALL, shell); P.box(H.x0 - 0.35, H.z0, H.x0, H.z1, WALL, shell); P.box(H.x1, H.z0, H.x1 + 0.35, H.z1, WALL, shell);
    P.box(H.x0 - 0.4, H.z0 - 0.4, H.x1 + 0.4, H.z0 + 0.05, 0.1, edge, WALL); [[H.x0 - 0.4, H.x0 + 0.05], [H.x1 - 0.05, H.x1 + 0.4]].forEach(function (x) { P.box(x[0], H.z0 + 0.05, x[1], H.z1 + 0.35, 0.1, edge, WALL); });
    [[H.x0 - 0.35, 7.43], [8.57, H.x1 + 0.35]].forEach(function (s) { P.box(s[0], H.z1, s[1], H.z1 + 0.35, 0.5, low); P.box(s[0], H.z1 - 0.03, s[1], H.z1 + 0.38, 0.07, edge, 0.5); });
    P.box(H.x0 - 0.75, H.z0 - 0.75, H.x1 + 0.75, H.z1 + 0.75, 0.24, edge, -0.25);

    // the dais: two flat sheets, so Bob needs no stairs
    P.box(4.6, H.z0, 11.4, 7.2, 0.03, stone, 0.004); P.box(5.3, H.z0, 10.7, 6.85, 0.03, kit.cloth, 0.034, true); P.box(5.42, H.z0, 10.58, 6.73, 0.03, mix(stone, '#ffffff', 0.25), 0.04, true);

    var beds = [];
    (area.props || []).forEach(function (p) {
      var x0 = (p.x - p.w / 2) / S, x1 = (p.x + p.w / 2) / S, z1 = p.y / S, z0 = (p.y - p.d) / S, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      if (p.art === 'channel') {
        beds.push([x0, z0, x1, z1]); var inner = x < cx ? x1 : x0;
        P.box(x0, z0 - 0.12, x1, z0 + 0.1, 0.24, rim); P.box(x0, z1 - 0.1, x1, z1 + 0.12, 0.24, rim); P.box(inner - 0.11, z0 - 0.12, inner + 0.11, z1 + 0.12, 0.24, rim); P.box(inner - 0.13, z0 - 0.14, inner + 0.13, z1 + 0.14, 0.05, kit.trim, 0.24, true);
        [z0 + 0.42, z1 - 0.42].forEach(function (pz) { El.PILLAR[realm](P, G, x < cx ? x1 - 0.5 : x0 + 0.5, pz, 2.7); });
        var wx = x < cx ? x0 + 0.5 : x1 - 0.5; [0.34, 0.66].forEach(function (f, i) { Kit.stamp(P, G, 0.72 + i * 0.12, wx + (x < cx ? 0.3 : -0.3), 0.05, z0 + (z1 - z0) * f, function (A, B) { El.PILLAR[realm](A, B, 0, 0, 1.5); }); });
      } else if (p.art === 'brazier') {
        P.can(x, z, 0.32, 0.2, 0.14, stone, 0, 8); P.can(x, z, 0.09, 0.08, 0.7, kit.wood, 0.12, 6); P.can(x, z, 0.18, 0.4, 0.26, kit.trim, 0.8, 8); El.flame(G, x, 0.98, z, 1.15, hot[0], hot[2], hot[3]);
      } else if (p.art === 'altar') {
        P.box(x0, z0, x1, z1, 0.72, stone); P.box(x0 - 0.1, z0 - 0.08, x1 + 0.1, z1 + 0.1, 0.12, mix(stone, '#ffffff', 0.4), 0.72); P.box(x - 0.62, z0 - 0.09, x + 0.62, z1 + 0.115, 0.02, kit.cloth, 0.84, true); P.box(x - 0.62, z1 + 0.1, x + 0.62, z1 + 0.13, 0.6, kit.cloth, 0.25, true); P.box(x - 0.62, z1 + 0.1, x + 0.62, z1 + 0.14, 0.07, kit.trim, 0.22, true);
        for (var i = 0; i < T.steps; i++) { var bx = x + (i - (T.steps - 1) / 2) * 0.62, on = i < T.step; P.can(bx, z, 0.12, 0.1, 0.14, kit.trim, 0.86, 7); (on ? G : P).add(new THREE.OctahedronGeometry(0.13), on ? hot[3] : mix(kit.wood, '#2a2033', 0.4), bx, 1.13, z, null, true); }   // one stone a trial
      } else if (p.art === 'idol') {
        P.box(x0, z0, x1, z1, 0.44, mix(stone, kit.cloth, 0.3)); P.box(x0 - 0.1, z0, x1 + 0.1, z1 + 0.1, 0.1, kit.trim, 0.44);
        Kit.stamp(P, G, 1.75, x, 0.54, z, function (A, B) { Kit.SIGN[realm](A, kit, 0, 0, { glow: B, realm: realm, kind: 'temple' }); });
      }
    });
    steps.push(El.flow(world, realm, Kit, beds, 0.05));
    [[H.x0 + 0.16, 1], [H.x1 - 0.16, -1]].forEach(function (s) { El.garland(P, G, realm, H.z0 + 0.6, H.z1 - 0.8, WALL - 0.12, s[0], s[1]); });
    [[H.x0 + 0.5, 5.6], [10.4, H.x1 - 0.5]].forEach(function (s) { El.garland(P, G, realm, s[0], s[1], WALL - 0.12, H.z0 + 0.2); });
    Kit.plane(scene, 3.9, 2.92, new THREE.MeshBasicMaterial({ map: Kit.windowTexture(kit), alphaTest: 0.5 }), cx, 2.06, H.z0 + 0.05).name = 'room-window';
    [5.2, 10.8].forEach(function (x) { P.box(x - 0.36, H.z0 + 0.02, x + 0.36, H.z0 + 0.08, 2.3, kit.cloth, 1.1); P.box(x - 0.36, H.z0 + 0.07, x + 0.36, H.z0 + 0.1, 0.09, kit.trim, 1.2, true); P.add(new THREE.OctahedronGeometry(0.17), kit.trim, x, 2.5, H.z0 + 0.1, null, true); });   // banners either side of the window

    function light(x, y, z, c, i, d) { var l = new THREE.PointLight(col(c), i, d, 1.5); l.position.set(x, y, z); scene.add(l); world.lampLights.push(l); return l; }
    var over = light(cx, 2.6, 5.4, mix(hot[2], '#fff2d6', 0.4), T.done ? 1.7 : 1.25, 9); light(4.4, 1.0, 13.2, hot[2], 0.8, 8); light(11.6, 1.0, 13.2, hot[2], 0.8, 8);
    // The altar answers when Bob comes within three tiles: its light swells and the element rises off it.
    var W0 = root.CampaignWeather, rise = W0 && !world._still && W0.fountain(world, cx, 0.95, 6.35, realm, true), calm = over.intensity;
    if (rise) steps.push(function () {
      var bob = world.actors.player && world.actors.player.mesh.position, d = bob ? Math.hypot(bob.x - cx, bob.z - 6.5) : 9, near = Math.max(0, Math.min(1, (3.4 - d) / 1.6));
      over.userData.base = calm * (1 + 1.1 * near); rise.visible = near > 0.02; rise.scale.set(1.4, Math.max(0.05, near) * 0.8, 1);
    });
    Kit.yard(world, scene, P, kit, H.z1 - 15);
    P.mesh(scene).name = 'room-furniture'; var g = G.mesh(scene, true); if (g) g.name = 'room-glow';
    steps.push(El.air(world, realm, [H.x0 + 0.3, H.z0 + 0.4, H.x1 - 0.3, H.z1 - 0.4], 90, 3.2)); El.run(world, steps);
    var dusk = mix(kit.yard, '#2c2140', 0.35); scene.background = col(dusk); scene.fog.color = col(dusk);
    world.hemi.color = col(mix(kit.day, hot[2], 0.18)); world.hemi.groundColor = col(mix(kit.floor[1], '#4a3658', 0.45)); world.hemi.intensity = 0.56; world.sun.color = col(kit.day); world.sun.intensity = 0.36;
    world.post.uniforms.night.value = 0.2; world.post.uniforms.grade.value.set(1.0, 0.99, 0.98);
    world._room = H;
  }

  root.CampaignTempleHall = { build: build };
})(window);
