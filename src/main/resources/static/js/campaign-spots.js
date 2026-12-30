/**
 * Things to do off the roads: raider camps that spring an ambush every time Bob reaches them, elemental wells to wake,
 * and the sights that pay once. Positions are plain map px read by both views; the server holds the same ids and pays
 * for them (CampaignPlaces, kept equal by CampaignSpotsTest). Loaded after campaign-wayside.js, whose card pieces draw
 * the camps and wells in both views.
 */
(function (root) {
  'use strict';
  var S0 = 40, CREAM = '#f3e6c8';
  // A camp's circle ends well short of any road, lane or door, so nobody is caught walking past one.
  var CAMPS = [
    ['camp-stones', 1880, 500, 'ice'], ['camp-gullet', 3280, 560, 'ice'], ['camp-arch', 1140, 680, 'wind'], ['camp-pool', 880, 2640, 'wind'],
    ['camp-maw', 4300, 1120, 'fire'], ['camp-lake', 3960, 1240, 'fire'], ['camp-drifters', 4300, 4120, 'earth'], ['camp-mossroot', 4520, 3100, 'earth']
  ];
  var CAMP_R = 80;
  var WELLS = [
    ['well-ice-1', 2040, 320, 'ice'], ['well-ice-2', 3520, 540, 'ice'], ['well-wind-1', 460, 2700, 'wind'], ['well-wind-2', 360, 1340, 'wind'],
    ['well-fire-1', 4020, 2420, 'fire'], ['well-fire-2', 4120, 1560, 'fire'], ['well-earth-1', 3440, 3680, 'earth'], ['well-earth-2', 4000, 3120, 'earth'],
    ['well-open-1', 1040, 3740, 'water'], ['well-open-2', 1800, 2640, 'light'], ['well-open-3', 2100, 1340, 'poison'], ['well-open-4', 3600, 2900, 'electric']
  ];
  // Named country worth the walk (the 3D view's pois say the same name); every wonder beside the roads counts too.
  var SIGHTS = [
    ['fallen-arch', 1150, 450, 'Fallen Arch'], ['drifters-camp', 4430, 3960, 'Drifters’ Camp'], ['standing-stones', 1650, 250, 'Standing Stones'],
    ['mirror-lake', 3950, 900, 'Mirror Lake', 330], ['hidden-pool', 700, 2800, 'Hidden Pool', 300], ['sunpetal-meadow', 1500, 3320, 'Sunpetal Meadow'],
    ['breezeway-meadow', 3300, 2560, 'Breezeway Meadow'], ['frostmoss-meadow', 1400, 1010, 'Frostmoss Meadow']
  ];
  var NAMED_R = 170, WONDER_R = 105;
  // (X stands in the pocket behind the plan's two shut gates, so it is not one.)
  // The corners of a realm city's street plan Bob can look over, and what he sees there, by the kind of corner.
  var CITY = { T: 'yard', U: 'yard', Q: 'stone', R: 'stone', B: 'stone' };

  /** An element's own colours: the glow every channel, vein and mote of it shares (campaign-elements.js). */
  function glow(el) { var f = root.CampaignElements && root.CampaignElements.FLOW[el]; return f ? f.c : ['#ffd56a', '#fff2c0', '#b8862e']; }
  function has(list, id) { return (list || []).indexOf(id) >= 0; }
  function title(el) { return el.charAt(0).toUpperCase() + el.slice(1); }

  function ambushes(run) {
    return CAMPS.map(function (c) { return { id: c[0], x: c[1], y: c[2], r: CAMP_R, land: c[3], beaten: has(run.ambushPointsBeaten, c[0]), camp: true }; });
  }
  /** The hovels' outsides, from the doors table: the door ring stands just in front of each. */
  function hovels() {
    var doors = root.CampaignRooms.doors;
    return Object.keys(doors).filter(function (id) { return doors[id].hovel; }).map(function (id) {
      var d = doors[id]; return { x: d.x, y: d.y - 24, rect: [-62, -84, 110, 0], art: 'wayside', kind: 'hovel', to: d.element + '-' + d.den, roomId: id, w: 130, h: 130 };
    });
  }
  function props(run) {
    return hovels().concat(CAMPS.map(function (c) {
      return { x: c[1], y: c[2] - 44, r: 26, art: 'wayside', kind: 'camp', to: c[3] + (has(run.ambushPointsBeaten, c[0]) ? '-beaten' : ''), w: 90, h: 130 };
    })).concat(WELLS.map(function (w) {
      return { x: w[1], y: w[2], r: 30, art: 'wayside', kind: 'spring', to: w[3] + (has(run.wells, w[0]) ? '-awake' : ''), wellId: w[0], w: 100, h: 130 };
    }));
  }
  function wellActors(run) {
    return WELLS.map(function (w) {
      var awake = has(run.wells, w[0]);
      return { x: w[1], y: w[2] + 46, act: 'well', wellId: w[0], landId: w[3], awake: awake, portal: true, entrance: true,
        label: title(w[3]) + ' well', sub: awake ? 'Awake · its guardians will spar' : 'Asleep · wild guardians' };
    });
  }
  /** What can still be found in an area: [{ id, x, y, r, name }]. */
  function sights(area, found) {
    if (area.id !== 'wildlands') return [];
    return SIGHTS.map(function (s) { return { id: s[0], x: s[1], y: s[2], r: s[4] || NAMED_R, name: s[3] }; })
      .concat(root.CampaignWayside.WONDERS.map(function (w) { return { id: w[0] + '-' + w[1], x: w[1], y: w[2], r: WONDER_R }; }))
      .filter(function (s) { return !has(found, s.id); });
  }
  /** The corners of a realm city to look over; `lot` are its plan's pins and names. */
  function corners(run, id, pins, names) {
    return Object.keys(CITY).filter(function (k) { return pins[k] && names[k]; }).map(function (k) {
      var seen = has(run.sights, id + '-' + k.toLowerCase());
      return { x: pins[k][0], y: pins[k][1] + 6, act: 'look', sightId: id + '-' + k.toLowerCase(), look: CITY[k], landId: id, portal: true, entrance: true,
        label: names[k], sub: seen ? 'Look again' : 'Look around', seen: seen };
    });
  }

  /**
   * A realm city's own wild Siegelings, passers-by and practice ring: the wilds go wherever the town is emptiest, so no
   * square is a long walk from anything to do. `cells` are the open squares' centres; `free` says whether one may be stood on.
   */
  function townLife(run, id, pins, avenue, actors, cells, free) {
    var out = [], ring = run.ring;
    if (ring && pins.M) ring.members.forEach(function (m) {
      out.push({ x: pins.M[0] + 34, y: pins.M[1] + 26, label: ring.name, act: 'challenger', person: m.sprite, challenger: ring, sub: ring.cleared ? 'Practice ring · Rematch' : 'Practice ring', portal: false });
    });
    [[0.3, 0.4, 0.2, 0.5], [0.72, 0.8, 0.62, 0.55]].forEach(function (us, i) {   // on the high street, a little to one side, clear of everyone else
      var spots = us.map(function (u) { return along(u, i); });
      var at = spots.filter(function (s) { return near(s, actors.concat(out)) > 95; })[0] || spots[0];
      out.push({ x: at[0], y: at[1], label: 'Passer-by', act: 'villager',
        person: 'folk-' + id + '-' + i, sprite: ['orchard-keeper', 'road-courier', 'retired-ferryman', 'hill-shepherd', 'lantern-squire', 'ferry-captain'][(id.length + id.charCodeAt(0) + i * 3) % 6], folk: id });
    });
    function along(u, i) {
      var n = u * (avenue.length - 1), k = Math.min(avenue.length - 2, Math.floor(n)), a = avenue[k], b = avenue[k + 1], t = n - k, flat = a[1] === b[1];
      return [a[0] + (b[0] - a[0]) * t + (flat ? 0 : i ? -52 : 52), a[1] + (b[1] - a[1]) * t + (flat ? (i ? 48 : -44) : 0)];
    }
    function near(p, list) { return list.reduce(function (d, a) { return Math.min(d, Math.hypot(a.x - p[0], a.y - p[1])); }, 1e9); }
    // Homes stand in the middle of most squares, so the lanes where squares meet count as places too.
    var places = cells.concat(cells.map(function (c) { return [c[0] - 100, c[1] - 100]; }), cells.map(function (c) { return [c[0], c[1] - 100]; }));
    ((run.wilds || {})[id] || []).slice(0, 3).forEach(function (card, i) {
      var all = actors.concat(out), best = null, score = -1;
      places.forEach(function (c) {
        // not along the town's rim, where the wall or the treetops would hide them
        if (!free(c[0], c[1]) || Math.min(c[0], c[1]) < 250 || Math.max(c[0], c[1]) > 1950 || Math.hypot(c[0] - pins.C[0], c[1] - pins.C[1]) < 330 || near(c, all) < 170) return;
        var s = cells.reduce(function (n, q) { var d = near(q, all), e = Math.hypot(q[0] - c[0], q[1] - c[1]); return n + (e < d ? Math.min(d, 700) - e + (d > 400 && e <= 400 ? 300 : 0) : 0); }, 0);
        if (s > score) { score = s; best = c; }
      });
      if (best) out.push({ x: best[0], y: best[1], label: card.name, act: 'wild-foe', card: card, cardId: card.id, roam: i + 1, portal: false });
    });
    return out;
  }

  /**
   * Which circle Bob has just walked into. Every arrival fires, with no roll of the dice, and then that circle sleeps until he has gone a
   * step and a half past its edge; one he starts inside (back from the fight, a reload) sleeps too, so he can always leave.
   * `armed` is the caller's own { id: bool }, kept until the area changes.
   */
  function sprung(armed, list, x, y) {
    var hit = null;
    (list || []).forEach(function (z) {
      var d = Math.hypot(x - z.x, y - z.y);
      if (d > z.r + 60) armed[z.id] = true;
      else if (armed[z.id] === undefined) armed[z.id] = false;
      else if (d < z.r && armed[z.id] && !hit) { armed[z.id] = false; hit = z; }
    });
    return hit;
  }

  // ---- how they look ---------------------------------------------------------------------------------------------------
  function camp(P, o) {
    var bits = String(o.to || 'fire').split('-'), c = glow(bits[0]), beaten = bits[1] === 'beaten', i;
    // the element they are tapping, scorched into the ground round their fire
    P.can(1.95, 1.95, 0.02, 0, 0, 1.1, c[2] || c[0], 18, null, { ink: false }); P.can(1.72, 1.72, 0.03, 0, 0, 1.1, '#4a3a3a', 18, null, { ink: false }); P.can(1.2, 1.2, 0.04, 0, 0, 1.1, c[0], 16, null, { ink: false, glow: 0.8 }); P.can(1.02, 1.02, 0.05, 0, 0, 1.1, '#3a2c33', 16, null, { ink: false });
    for (i = 0; i < 6; i++) { var a = i / 6 * 6.2832 + 0.4; P.can(0.1, 0.02, 0.42, Math.cos(a) * 1.82, 0, 1.1 + Math.sin(a) * 1.82, c[i % 2], 4, [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3], { glow: 0.95 }); }
    // the torn banner: half down once they have been beaten
    var top = beaten ? 1.35 : 2.45;
    P.box(0.12, 2.6, 0.12, 0, 0, -0.1, '#5a3a2a', [0, 0, 0.05]); P.box(1.3, 0.09, 0.09, 0, top, -0.02, '#5a3a2a');
    P.poly([[-0.58, 0], [0.58, 0], [0.58, -0.86], [0.36, -0.66], [0.2, -1.12], [-0.02, -0.74], [-0.24, -1.2], [-0.4, -0.8], [-0.58, -1.0]], 0.04, '#7a1f2c', 0, top, 0.03);
    P.poly([[0, 0.24], [0.2, 0], [0, -0.24], [-0.2, 0]], 0.03, c[0], 0, top - 0.4, 0.09, null, { ink: false, glow: 1.1 });
    [[-0.86, 0.1, 0.52, '#a8703e'], [0.8, 0, 0.44, '#8f5c34'], [0.72, 0.06, 0.3, '#b9814a', 0.44]].forEach(function (b) { P.box(b[2], b[2], b[2], b[0], b[4] || 0, b[1], b[3], [0, b[0] * 0.5, 0]); P.box(b[2] * 1.05, 0.06, b[2] * 1.05, b[0], (b[4] || 0) + b[2] * 0.45, b[1], '#5a3a2a', [0, b[0] * 0.5, 0], { ink: false }); });
  }
  function spring(P, o) {
    var bits = String(o.to || 'water').split('-'), el = bits[0], c = glow(el), awake = bits[1] === 'awake', i;
    P.can(1.12, 1.05, 0.14, 0, 0, 0, '#b8ab98', 12); P.can(0.86, 0.8, 0.42, 0, 0.12, 0, '#d8ccb4', 10); P.can(0.9, 0.9, 0.08, 0, 0.52, 0, CREAM, 10);
    P.can(0.66, 0.66, 0.02, 0, 0.6, 0, awake ? c[0] : '#5d5a6b', 12, null, { ink: false, glow: awake ? 1.2 : 0 });
    if (awake) P.can(0.4, 0.4, 0.03, 0, 0.61, 0, c[1] || c[0], 10, null, { ink: false, glow: 1.3 });
    for (i = 0; i < 4; i++) { var a = i / 4 * 6.2832 + 0.785, x = Math.cos(a) * 0.98, z = Math.sin(a) * 0.98; P.box(0.2, awake ? 1.1 : 0.7, 0.2, x, 0, z, '#a89a88'); P.can(0.13, 0.01, 0.34, x, awake ? 1.1 : 0.7, z, awake ? c[0] : '#7d7686', 4, null, { glow: awake ? 1.1 : 0 }); }
    // the element's crystal: standing over an awake well, sunk and grey in a sleeping one
    if (awake) { P.can(0.05, 0.3, 0.42, 0, 1.15, 0, c[0], 5, null, { glow: 1.2 }); P.can(0.3, 0.02, 0.7, 0, 1.57, 0, c[1] || c[0], 5, null, { glow: 1.25 }); }
    else { P.can(0.24, 0.02, 0.5, 0, 0.56, 0, '#8d8798', 5, [0, 0, 0.35]); P.ball(0.07, 0.24, 0.66, 0.2, c[0], null, { glow: 1.1 }); }
  }
  /** A hovel: one crooked room under a patched roof. Raiders hang out a torn flag and bar the window; a nest spills straw. */
  function hovel(P, o) {
    var bits = String(o.to || 'earth').split('-'), c = glow(bits[0]), raiders = bits[1] === 'raiders', W = root.CampaignWayside, S = W.hamletStyle('none'), i;
    S.house = 'plain'; S.wall = '#b99c74'; S.dado = '#6b4c34'; S.roof = ['#8a6a44', '#a5824f']; S.cloth = raiders ? '#7a1f2c' : c[0];
    P.can(2.3, 2.3, 0.02, 0.1, 0, -0.6, '#a98d60', 11, null, { ink: false, scale: [1, 1, 0.8] });
    P.join(W.cottage(S, 2.7, 1.9, 1.2, 0, P.fresh ? P.fresh() : new P.constructor()), 0.54, 0, -1.05, 0.05);
    // patches on the roof, a propped chimney pot, logs along one side and a barrel by the door
    P.box(0.6, 0.05, 0.5, 1.15, 1.72, -0.5, '#c9a468', [0.55, 0, 0.12]); P.box(0.5, 0.05, 0.42, 0.0, 1.62, -0.42, '#7a5a3a', [0.55, 0, -0.1]);
    for (i = 0; i < 6; i++) P.can(0.14, 0.14, 0.62, 2.12 + (i % 3) * 0.27 - (i > 2 ? -0.13 : 0), i > 2 ? 0.36 : 0.14, -0.7, i % 2 ? '#9a6e44' : '#b58657', 7, [1.57, 0, 0]);
    P.can(0.25, 0.22, 0.5, -1.05, 0, 0.12, '#7c5236', 9); P.can(0.27, 0.27, 0.05, -1.05, 0.4, 0.12, '#c9b48a', 9);
    P.box(0.07, 0.9, 0.07, -0.62, 0.9, 0.02, '#5a3a2a', [0, 0, -0.5]); P.ball(0.13, -0.42, 0.98, 0.12, c[1] || c[0], null, { glow: 1.2 });
    if (raiders) {
      P.box(0.1, 2.7, 0.1, -1.3, 0, -0.35, '#5a3a2a', [0, 0, 0.06]); P.poly([[0, 0], [1.0, -0.12], [0.72, -0.36], [1.02, -0.6], [0, -0.74]], 0.04, '#7a1f2c', -1.38, 2.62, -0.3); P.poly([[0, 0.16], [0.14, 0], [0, -0.16], [-0.14, 0]], 0.03, c[0], -1.0, 2.27, -0.25, null, { ink: false, glow: 1.1 });
      [0.14, -0.14].forEach(function (t) { P.box(0.62, 0.09, 0.05, 1.2, 0.56, 0.0, '#6b4a34', [0, 0, t * 3]); });
    } else {
      P.can(0.5, 0.36, 0.16, 1.5, 0, 0.42, '#d9b45e', 9); P.can(0.36, 0.3, 0.05, 1.5, 0.12, 0.42, '#b88f42', 9, null, { ink: false });
      [[-0.12, 0], [0.13, 0.06], [0.0, -0.13]].forEach(function (q, k) { P.ball(0.12, 1.5 + q[0], 0.23, 0.42 + q[1], k ? '#fff6e0' : c[0], [0.85, 1.15, 0.85], { fine: 1 }); });
      [[-0.35, 0.5], [-0.15, 0.68], [0.1, 0.54]].forEach(function (q) { P.can(0.07, 0.07, 0.015, q[0], 0.02, q[1], '#7a5f3c', 6, null, { ink: false }); });
    }
  }
  if (root.CampaignWayside && root.CampaignWayside.DRAW) { root.CampaignWayside.DRAW.hovel = hovel; root.CampaignWayside.DRAW.camp = camp; root.CampaignWayside.DRAW.spring = spring; }

  /** What a camp or well adds in 3D besides its card: light, and for a well the element rising out of it. x, z are tiles. */
  function dress(world, p, x, z) {
    var bits = String(p.to || '').split('-'), c = glow(bits[0]), awake = bits[1] === 'awake';
    if (p.kind === 'hovel') { world.lampSpots.push({ x: x - 0.4, y: 1.1, z: z + 0.7, color: c[1] || c[0], i: 0.8, d: 5 }); return; }
    if (p.kind === 'camp') { world.lampSpots.push({ x: x, y: 1.1, z: z + 1.1, color: c[0], i: 0.9, d: 6 }); return; }
    if (p.kind !== 'spring') return;
    world.lampSpots.push({ x: x, y: 1.6, z: z + 0.5, color: c[0], i: awake ? 1.5 : 0.45, d: awake ? 8 : 4 });
    if (root.CampaignWeather) root.CampaignWeather.fountain(world, x, 0.62, z, bits[0], awake);
  }

  root.CampaignSpots = { CAMPS: CAMPS, WELLS: WELLS, SIGHTS: SIGHTS, CITY: CITY, CAMP_R: CAMP_R, ambushes: ambushes, props: props, wellActors: wellActors, sights: sights, corners: corners, townLife: townLife, sprung: sprung, dress: dress, glow: glow, S0: S0 };
})(window);
