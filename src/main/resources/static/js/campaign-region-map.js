/**
 * The regional pages of the Adventure world map: tap a place in Bob's atlas and its own pop-up page opens.
 *
 * campaign-paper-map.js owns the book, the slip, the dock and every rule; this module is one leaf of it. It answers two
 * questions, what can Bob do here and where is it, from the same data the streets are built from
 * (CampaignAdventureMap.describeArea and doorPlan), so a page cannot drift from the walk. Nothing here travels.
 *
 * points(run, id)   a plain table of what is really there. Scenery that does nothing never gets a name.
 * arrange(...)      that table spread out until every name and target has room, compass order kept.
 * enter / seal      open a page. seal() is given an id and a name and never the run, so it has no secret to print.
 *
 * Godot: a Control page over the atlas with one baked TextureRect, hinged Sprite2Ds and a Button per spot.
 */
(function () {
  'use strict';
  var Book = window.CampaignPaperMapArt, Art = window.CampaignRegionMapArt;
  if (!Book || !Art) return;

  var SERVICE = { shop: 'Shop', broker: 'Siegeling Broker', trader: 'Roadside Trader', home: 'House' };
  var SHORT = { 'Siegeling Broker': 'Broker', 'Roadside Trader': 'Trader', 'Sunleaf Provisions': 'Provisions', 'Ember & Anvil': 'Forge', 'Scout Lodge': 'Lodge' };   // small phones: a whole short word, never a cut one
  /* Which names go first when a page has no room. The drawing, the target and the spoken name always stay. */
  var RANK = { blank: 1, temple: 9, knight: 9, landmark: 9, arena: 9, gate: 9, sign: 9, caravan: 8, shop: 7, provisions: 7, broker: 6, trader: 6, forge: 6, lodge: 5, cave: 5, rival: 4, home: 3, village: 1 };
  var OPEN_FIRST = 650, OPEN_AGAIN = 380, BACK_MS = 380, WOBBLE_MS = 420, STEP = 2 / 11;

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function spring(p) { p = clamp01(p); var c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
  function glide(p) { p = clamp01(p); return p * p * (3 - 2 * p); }

  // ---- What is there: the one source is the walk itself ----------------------------------------------

  function row(list, id) { return (list || []).filter(function (l) { return l.landId === id || l.id === id; })[0] || {}; }

  /** The area as the game builds it, for a Bob who need not be there. Only what that needs is handed on. */
  function area(run, id) {
    return window.CampaignAdventureMap.describeArea({ area: id, interior: null, rooms: run.rooms || [], challengers: [], placeQuests: [], wilds: {}, story: {}, cityKnights: [],
      currentLand: { name: row(run.lands, id).name }, ralliedLandIds: rallied(run, id) ? [id] : [], clearedRivalLandIds: run.clearedRivalLandIds || [] });
  }
  function rallied(run, id) { return !!row(run.lands, id).rallied; }

  /**
   * Everything Bob can use in one open place: { key, name, kind, what, line, x, y, state }, x and y as shares of the town.
   * `kind` picks the drawing. Pure: the run in, a table out.
   */
  function points(run, id) {
    var A = area(run, id), plan = window.CampaignAdventureMap.doorPlan, out = [], won = rallied(run, id);
    function add(key, kind, name, what, line, x, y, state) { out.push({ key: key, kind: kind, name: name, what: what, line: line, x: x / A.width, y: y / A.height, state: state || '' }); return out[out.length - 1]; }
    /** A road out: a direction sign. The place at the far end is named on it and drawn nowhere here. */
    function sign(key, to, line, x, y) { add(key, 'sign', 'Road to ' + to, 'Direction sign', line, x, y).tag = to; }
    function actor(act) { return A.actors.filter(function (a) { return a.act === act; })[0]; }
    /** A town's real shop name is only in the run while Bob is in that town. */
    function room(kind) { return (run.rooms || []).filter(function (r) { return r.area === id && r.kind === kind; })[0]; }
    function service(kind, x, y) {
      var r = room(kind), town = id !== 'sanctuary';
      add(kind, kind, (r && r.name) || SERVICE[kind], { shop: 'Shop', broker: 'Siegelings for hire', trader: 'Siegelings to trade for', home: 'A home' }[kind],
        { shop: 'Supplies for the road.', broker: town ? 'Siegelings of this realm join here for gold.' : 'Siegelings join here for gold.', trader: town ? 'Trades Siegelings of this realm for items.' : 'Trades Siegelings for items.', home: 'A neighbour’s home.' }[kind], x, y);
    }

    if (id === 'wildlands') {
      var rival = {};
      A.actors.forEach(function (a) { if (a.act === 'road-rival') rival[a.landId] = a.label; });
      A.actors.forEach(function (a) {
        if (a.act === 'travel') sign(a.landId, a.label, rival[a.landId] && !row(run.lands, a.landId).rivalCleared ? rival[a.landId] + ' waits on this road.' : 'Over the bridge to ' + a.label + '.', a.x, a.y);
        else if (a.act === 'exit') sign('sanctuary', a.label, 'Over the bridge to the city’s south gate.', a.x, a.y);
        else if (a.act === 'realms') add('caravan', 'caravan', a.label, 'Caravan', 'Roads to the far realms start here.', a.x, a.y);
        else if (a.act === 'enter-room') { if (window.CampaignRooms.doors[a.roomId].hovel) return;   // too small for this page; the local map has them
          var v = !!a.villageGate; add(a.roomId, v ? 'village' : 'cave', a.label, v ? 'Hamlet' : 'Cave', v ? 'A fire to rest by and a waystone to save at.' : 'Dark inside, with chests for the brave.', a.x, a.y); }
      });
      out.area = A; return out;
    }

    if (id === 'sanctuary') {
      var gate = actor('woods'), arena = actor('preset');
      add('arena', 'arena', 'The Arena', 'Heart of the city', 'Choose and arrange your ArenaTeam here.', arena.x, arena.y);
      A.actors.forEach(function (a) {
        var hut = { provisions: ['Shop', 'Food and supplies for the road.'], forge: ['Smithy', 'Charms and sturdy gear.'], lodge: ['Scouts', 'Scout Iona teaches new cards for gold.'] }[a.roomId];
        if (hut) add(a.roomId, a.roomId, a.label, hut[0], hut[1], a.x, a.y);
      });
      plan.services.forEach(function (kind, i) { var at = plan.sanctuary[i]; if (at) service(kind, at[0], at[1]); });
      add('gate', 'gate', 'The Wildlands', 'South gate', 'The road out to the Wildlands.', gate.x, gate.y);
      out.area = A; return out;
    }

    var exit = actor('woods'), knight = actor('knight') || actor('talk'), foe = actor('rival'), temple = A.props.filter(function (p) { return p.atlasTemple; })[0], sig = row(run.sigils, id), land = row(run.lands, id);
    var core = !A.outerCity, step = (sig.templeStep || 0) + 1, steps = sig.templeSteps || 4;
    var shut = !won, done = !!sig.earned || sig.templeNext === 'DONE', last = sig.templeNext === 'LEGENDARY';
    add('temple', 'temple', sig.templeName || A.atlas.names.D, 'Legendary Temple',
      shut ? 'The doors open once the realm is rallied.' : done ? 'The Sigil is yours.' : last ? ((sig.legendary && sig.legendary.name) || 'The Legendary') + ' waits inside.'
        : sig.templeNext ? 'Trial ' + Math.min(step, steps) + ' of ' + steps + ': ' + (sig.templeNext === 'SIEGE' ? 'Siege' : 'Arena') + '.' : 'Its doors are open to you.',
      temple.x, temple.y, shut ? 'shut' : done ? 'done' : 'open' + (last ? steps : step - 1));
    add('knight', 'knight', core ? knight.label : 'SiegeKnight', core ? 'SiegeKnight of ' + A.name : 'SiegeKnight of this realm', won ? 'Rallied to your banner.' : 'Rally this realm by winning a duel here.', A.atlas.pins.C[0], A.atlas.pins.C[1], won ? 'won' : '');
    if (foe && !land.rivalCleared) add('rival', 'rival', 'Realm rival', 'Rival', 'Waiting in town for a duel.', foe.x, foe.y);
    plan.services.forEach(function (kind, i) { var c = plan.atlasCenter.apply(null, plan.cityLots[id][i]); service(kind, c[0], c[1]); });
    add('gate', 'gate', 'The Wildlands', 'Town gate', 'The road back to the Wildlands.', exit.x, exit.y);
    out.area = A; return out;   // the art draws the streets from it
  }

  /**
   * A spot that is there but not printed yet: a bare press-out house in its place. Everything that could tell what it is
   * (key, kind, name, words, state) is replaced, not hidden, so nothing later can print or read it by mistake.
   */
  function unprinted(p, n, line) { return { key: 'blank' + n, kind: 'blank', name: 'Not printed yet', what: 'Blank paper', line: line || 'It fills in when Bob has been here.', x: p.x, y: p.y, state: 'unprinted' }; }

  /* The Outer and Elder pages fill in with the story. Everywhere else is drawn whole from the start. */
  var FILLS = { water: 1, electric: 1, metal: 1, poison: 1, light: 1, shadow: 1, psychic: 1, undead: 1 };
  /** Has Bob bought this place's own map? The server keeps the list; older runs come without one. */
  function mapBought(run, id) { return ((run && run.maps) || []).indexOf(id) >= 0; }
  /** How much of an open page is printed: 'open' (coast, landmark, gate), 'visited' (all, but not that the landmark is a temple) or 'full'. */
  function stage(run, id, visited) { return !FILLS[id] || rallied(run, id) || api.mapBought(run, id) ? 'full' : visited || run.area === id || row(run.lands, id).rivalCleared ? 'visited' : 'open'; }
  function hidden(p, step) { return step === 'open' && p.kind !== 'gate'; }
  /** The table as this step prints it. From the road only the landmark is known, and that it stands in this place. */
  function printed(real, step, name) {
    var list = real.map(function (p, n) {
      if (step !== 'full' && p.kind === 'temple') return { key: 'landmark', kind: 'landmark', name: name, what: step === 'open' ? 'Seen from the road' : 'The town’s landmark', line: step === 'open' ? 'The rest fills in when Bob has been here.' : 'Its doors are shut for now.', x: p.x, y: p.y, state: '' };
      return hidden(p, step) ? unprinted(p, n) : p;
    });
    list.area = real.area; return list;
  }
  /**
   * Lay out one step of a page. A hidden spot is cut down to the same blank slot as every other, and only the printed
   * list leaves this function.
   */
  function plan(id, real, list, w, h, next) {
    // Every step is laid out as if it were whole, by the length of each name and not the name, so nothing already printed
    // moves when the next part fills in and nothing hidden is ever measured. Then the names that are printed go on.
    var M, at = {}, same = !FILLS[id] ? real : real.map(function (p) { return { key: p.key, kind: p.kind, name: p.kind === 'knight' ? 'SiegeKnight' : p.name, mask: true, x: p.x, y: p.y, state: p.state }; });
    same.area = real.area; M = arrange(id, same, w, h, next);
    if (!M) return null;   // only while thinking ahead
    // Room for the Next flag under a name can cost a crowded page its other names. There the flag goes over its own drawing.
    if (next && (M.clash || M.U < .46)) { var plain = arrange(id, same, w, h, null); if (!plain) return null; if (!plain.clash && plain.U > M.U) { M = plain; M.flagUp = true; } }
    list.forEach(function (p, n) {
      var a = M.at[real[n].key], f = Art.footprint(id, 'blank');
      if (!a) return;   // only drawn, on a page too small to list it
      if (p.kind === 'blank') { var up = Math.min(a.up, Math.max(34, f[1] * M.U)), down = Math.max(0, Math.min(a.down, 44 - up)); up = Math.max(up, 44 - down); a = { x: a.x, y: a.y, kind: 'blank', state: 'unprinted', lines: [], bw: Math.min(a.bw, Math.max(44, f[0] * M.U)), up: up, down: down, lw: 0, lh: 0 }; }
      else if (FILLS[id]) {
        a.kind = p.kind; a.state = p.state;
        if (a.lines.length) { a.lines = wrap(said(p.name, M.small), M.tag, a.lines.length > 1 ? 1 : Infinity); a.lw = Math.max.apply(null, a.lines.map(function (s) { return measure(s, M.tag); })) + M.tag * 1.15 + 5; a.bw = Math.max(a.bw, a.lw); }
      }
      at[p.key] = a;
    });
    if (!M.hamlets) M.list = list;
    M.at = at; return M;
  }

  /** No room was kept for the flag, yet there may be some: under the name, beside the drawing, over it. Else on the drawing itself. From the spot's middle and top. */
  function flagRoom(M, key) {
    var q = M.at[key], f = Math.max(11, M.tag * .92), w = f * 3.4 + 4, h = f * 1.5 + 6, side = q.up * .5 + w / 2 + 3, mid = Math.max(4, q.up * .5 - h / 2), S = M.sheet;
    return [[0, q.up + q.lh + 1], [side, mid], [-side, mid], [0, -h - 1]].filter(function (o) {
      var l = q.x + o[0] - w / 2, t = q.y - q.up + o[1];
      return l > S.x + 3 && l + w < S.x + S.w - 3 && t > S.y + 5 && t + h < S.y + S.h - 3 && Object.keys(M.at).every(function (k) { var a = M.at[k]; return k === key || l > a.x + a.bw / 2 + 1 || l + w < a.x - a.bw / 2 - 1 || t - 4 > a.y + a.down || t + h < a.y - a.up; });
    })[0] || [0, 0];
  }

  // ---- Where it goes on the page -----------------------------------------------------------------------

  var pencil = null, widths = {};
  function measure(text, px) { var key = px + text; return widths[key] || (widths[key] = width(text, px)); }
  function width(text, px) { if (!pencil) pencil = Book.canvas(1, 1).getContext('2d'); pencil.font = '800 ' + px + 'px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif'; return pencil.measureText(text).width; }
  /** One line if it fits, else the most even split in two. */
  function wrap(text, px, max) {
    if (measure(text, px) <= max) return [text];
    var words = text.split(' '), best = [text], least = Infinity;
    for (var i = 1; i < words.length; i++) { var a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), w = Math.max(measure(a, px), measure(b, px)); if (w < least) { least = w; best = [a, b]; } }
    return best;
  }

  /**
   * Lay the table out on a w x h sheet. The page's own composition (Art.seeds) or the town grid is the start; spots are
   * then pushed apart until no drawing, name or 44px target touches another. Two or more squares north or west in the
   * town stays north or west on the page.
   */
  var tight = {}, fitting = {}, tries = Infinity;   // sizes known not to fit, the last that did, and how many new ones may be tried now
  function arrange(id, list, w, h, nextKey) {
    var L = Book.layout(w, h), F = Art.field(L, id), b = F.book, sheet = L.book, wide = F.wide, small = Math.min(w, h) < 340, M = null, squeeze, walls = null, feet = null;
    var tag = small ? 11 : Math.max(12, Math.min(17, 12 * Math.min(sheet.w / 364, sheet.h / 470))), maxLabel = id === 'wildlands' && sheet.h > sheet.w * .9 ? tag * 6 : small ? 124 : tag * 9.8, seeds = Art.seeds(id, wide ? 'wide' : 'tall');
    var full = list.some(isHamlet) && F.box.w * F.box.h / list.length < 4200;   // plainly too many targets for this coast: do not spend a frame finding out
    var sum = [id, w, h, nextKey].concat(list.map(function (p) { return p.key + p.name + p.state; })).join('|'), known = fitting[list.length];
    if (known && known.sum === sum) return copy(known.M);
    for (squeeze = 0; squeeze < 14 && !full; squeeze++) {
      if (tight[sum + squeeze] && (squeeze < 13 || list.some(isHamlet))) { M = { clash: 1 }; continue; }
      if (tries-- <= 0) return null;
      var U = (wide ? Math.min(b.w / 470, b.h / 270) : Math.min(b.w / 364, b.h / (id === 'wildlands' ? 280 : 420))) * (1 - squeeze * .05);
      M = attempt(U, squeeze > (small ? 5 : 9) ? 6 : squeeze > (small ? 4 : 8) ? 5 : squeeze > (small ? 2 : 4) ? 4 : 0);   // a small phone gives up a cave's name sooner than its landmarks' size
      if (!M.clash) break;
      tight[sum + squeeze] = 1;
    }
    if (full || M.clash && list.some(isHamlet)) {   // a dozen hamlets do not fit a phone as targets: there they are only drawn
      var few = list.filter(function (p) { return !isHamlet(p); });
      few.area = list.area; full = true; M = arrange(id, few, w, h, nextKey); if (!M) return null; M.hamlets = list.filter(isHamlet);
    }
    if (id === 'wildlands' && !full && !M.clash) fitting[list.length] = { sum: sum, M: copy(M) };
    return M;

    /** plan() writes on what it is given. */
    function copy(from) { var at = {}; Object.keys(from.at).forEach(function (k) { at[k] = Object.assign({}, from.at[k]); }); return Object.assign({}, from, { at: at, list: list }); }
    function attempt(U, drop) {
      var pad = Math.max(5, 9 * L.u), box = { l: sheet.x + pad, t: sheet.y + pad * .6, r: sheet.x + sheet.w - pad, b: sheet.y + sheet.h - pad * .7 }, at = {}, spots, i, n, k, clash, last = Infinity;
      spots = list.map(function (p) {
        var f = Art.footprint(id, p.kind), named = (RANK[p.kind] || 5) > drop && !(small && p.kind === 'village'), text = said(p.tag || p.name, small, p.mask), named = named && p.kind !== 'blank', lines = named ? wrap(text, tag, maxLabel) : [];
        var lw = named ? Math.max.apply(null, lines.map(function (s) { return measure(s, tag); })) + tag * 1.15 + 5 : 0, lh = named ? lines.length * tag * 1.08 + tag * .62 + 5 : 0, extra = p.key === nextKey ? tag * 1.3 + 5 : 0;
        var sw = f[0] * U, up = f[1] * U, bw = Math.max(44, sw, lw), down = lh + extra + (named ? 1 : 0), s = seeds[p.key];
        if (up + down < 44) up = 44 - down;
        if (p.kind === 'sign') s = beside(p.key, sw, up, down);
        return { p: p, x: b.x + b.w * (s ? s[0] : .1 + .8 * p.x), y: b.y + b.h * (s ? s[1] : .08 + .86 * p.y), bw: bw, up: up, down: down, lines: lines, lw: lw, lh: lh, foot: f[0] * U * .4, city: id === 'sanctuary' ? p.kind : '', wall: 19 * U, weight: p.kind === 'sign' ? 14 : f[0] > 80 ? 6 : 1 };
      });
      // A page may keep its middle for a drawing that is no landmark: the signpost at the Wildlands' crossroads.
      var mid = Art.mid(id), post = mid && { p: { x: .5, y: .5 }, x: b.x + b.w * .5, y: b.y + b.h * .52, bw: mid[0] * U, up: mid[1] * U * (small ? .8 : 1), down: 4 * U, foot: 0, weight: 6 };
      if (post) spots.push(post);
      // Nothing has ever fitted that would cover more than this share of its island: try the next size without shuffling.
      if (spots.reduce(function (s, q) { return s + q.bw * (q.up + q.down); }, 0) > .72 * F.box.w * F.box.h && squeeze < 13) return { clash: 1 };
      for (n = 0; n < 420; n++) {
        var moved = 0;
        for (i = 0; i < spots.length; i++) for (var j = i + 1; j < spots.length; j++) moved += part(spots[i], spots[j], U);
        for (i = 0; i < spots.length; i++) { var q = spots[i]; q.x = Math.max(box.l + q.bw / 2, Math.min(box.r - q.bw / 2, q.x)); q.y = Math.max(box.t + q.up, Math.min(box.b - q.down, q.y)); ashore(q, 1); }
        if (moved < .05) break;
        if (n % 60 === 59) { if (moved > last * .92) break; last = moved; }   // no longer getting anywhere: try the next size down
      }
      clash = 0;
      for (i = 0; i < spots.length; i++) { if (ashore(spots[i], 0) > 1) clash++; for (k = i + 1; k < spots.length; k++) if (touching(spots[i], spots[k], -.5) || lost(spots[i], spots[k])) clash++; }
      if (post) spots.pop();
      spots.forEach(function (s) {
        s.x = Math.round(s.x * 2) / 2; s.y = Math.round(s.y * 2) / 2;
        at[s.p.key] = { x: s.x, y: s.y, kind: s.p.kind, state: s.p.state, lines: s.lines, bw: s.bw, up: s.up, down: s.down, lw: s.lw, lh: s.lh };
      });
      return { id: id, L: L, field: F, land: F.land.pts, c: F.land.c, book: b, sheet: sheet, u: L.u, U: U, w: w, h: h, wide: wide, small: small, tag: tag, at: at, clash: clash, list: list, mid: post || null };
    }
    /** A direction sign stands on dry land at the edge of its road, where the bridge begins. */
    function beside(key, wide, up, down) {
      feet = feet || Art.ways({ L: L, id: id, field: F, land: F.land.pts });
      var q = feet.filter(function (e) { return e.from === key && !e.trail; })[0].shore, side = wide / 2 + 9 * L.u, on = { wind: [side, -down * .6], fire: [-side, -down * .6], ice: [-side, up], earth: [side, -down * .6], sanctuary: [-side, -down * .6] }[key];
      return [(q[0] + on[0] - b.x) / b.w, (q[1] + on[1] - b.y) / b.h];
    }
    /** Every drawing stands on the island: both its feet are pulled in from the sea. A name may hang over the water. */
    function ashore(q, move) {
      var land = q.city ? walls || (walls = Art.rampart(F, L.u)) : F.land, c = land.c, off = 0, low = 2, edge = 5 * L.u, south;
      if (q.city) {   // in the city that means inside its wall, name and all; the gate stands in the wall itself
        if (q.city === 'gate') { south = c.y + Art.reach(land, Math.PI / 2) + .37 * q.wall; off = Math.abs(q.y - south); if (move) { q.x = c.x; q.y = south; } return off; }
        low = q.lh * .7 + q.wall; edge = 0;
      }
      (q.city ? [[-1, low], [1, low], [-1, -q.wall * .7], [1, -q.wall * .7]] : [[-1, low], [1, low], [0, 0]]).forEach(function (e) {
        var x = q.x + e[0] * q.foot - c.x, y = q.y + e[1] - c.y, r = Math.hypot(x, y), over = r - (Art.reach(land, Math.atan2(y, x)) - edge);
        if (over <= 0) return;
        off = Math.max(off, over); if (move) { q.x -= x / r * over; q.y -= y / r * over; }
      });
      return off;
    }
  }
  /** A name as this page has room for it; masked, only how long it is. */
  function said(name, small, mask) { name = small && SHORT[name] || name; return mask ? name.replace(/\S/g, 'n') : name; }
  function isHamlet(p) { return p.kind === 'village'; }
  function touching(a, c, gap) { return Math.abs(a.x - c.x) < (a.bw + c.bw) / 2 + gap && a.y - a.up < c.y + c.down + gap && c.y - c.up < a.y + a.down + gap; }
  function part(a, c, U) {
    var gap = 3, total = a.weight + c.weight, wa = c.weight / total, wc = a.weight / total, moved = 0, d;
    if (touching(a, c, gap)) {
      var ox = (a.bw + c.bw) / 2 + gap - Math.abs(a.x - c.x), up = c.y + c.down + gap - (a.y - a.up), dn = a.y + a.down + gap - (c.y - c.up), oy = Math.min(up, dn);
      if (ox < oy) { d = a.x <= c.x ? -1 : 1; a.x += d * ox * wa * .6; c.x -= d * ox * wc * .6; moved += ox; }
      else { d = dn < up ? -1 : 1; a.y += d * oy * wa * .6; c.y -= d * oy * wc * .6; moved += oy; }
    }
    return road(a, c) ? moved : moved + bearing(a, c, 'x', a.p.x - c.p.x, wa, wc) + bearing(a, c, 'y', a.p.y - c.p.y, wa, wc);
  }
  /** Direction signs stand where the bridges are, whatever the walk's own distances: the compass rule is for places. */
  function road(a, c) { return a.p.kind === 'sign' || c.p.kind === 'sign'; }
  function lost(a, c) { return !road(a, c) && ['x', 'y'].some(function (k) { var apart = a.p[k] - c.p[k]; return Math.abs(apart) >= STEP - 1e-6 && (a[k] - c[k]) * (apart < 0 ? -1 : 1) < 2; }); }
  /** The compass holds. Written out plainly: it runs a million times for the Wildlands' two dozen spots. */
  function bearing(a, c, axis, apart, wa, wc) {
    if (apart < STEP - 1e-6 && apart > 1e-6 - STEP) return 0;
    var s = apart < 0 ? 1 : -1, short = 6 - (c[axis] - a[axis]) * s;
    if (short <= 0) return 0;
    a[axis] -= s * short * wa; c[axis] += s * short * wc; return short;
  }

  // ---- The page ---------------------------------------------------------------------------------------------

  var dom = null, page = null, clip = null, wob = null, frame = 0, jobs = [], bobAt = null;

  function mount(sheet) {
    if (dom && dom.sheet === sheet) return;
    var root = document.createElement('div');
    root.className = 'crm'; root.hidden = true;
    root.innerHTML = '<canvas class="crm-ground" aria-hidden="true"></canvas><canvas class="crm-stage" aria-hidden="true"></canvas><div class="crm-spots" role="group" tabindex="-1"></div>';
    sheet.insertBefore(root, sheet.querySelector('.cpm-doors'));
    dom = { sheet: sheet, root: root, ground: root.children[0], stage: root.children[1], spots: root.children[2], next: document.createElement('i') };
    dom.next.className = 'cpm-next crm-next'; dom.next.textContent = 'Next'; dom.next.setAttribute('aria-hidden', 'true');
    dom.spots.addEventListener('click', function (ev) {
      if (!page || page.leaving) return;
      var b = ev.target.closest('.crm-spot'), key = b ? b.dataset.spot : null;
      if (page.sealed) { wobble('seal'); return; }
      page.opts.onPick(key, ev.detail === 0, key !== null && key === page.chosen);
    });
  }

  /**
   * Open one place's page over the world map.
   * @param o { sheet, run, id, name, next, from: {x, y, w, art}, first, calm, bob(h), where(), onPick(key, byKeyboard, again), onMove() after each step of a move }
   *   from: where the tapped landmark stands on the world map, and its picture, so the page can grow out of it.
   */
  function enter(o) {
    var real = points(o.run, o.id), step = stage(o.run, o.id, o.visited), list = printed(real, step, o.name), next = list.some(function (p) { return p.key === o.next; }) ? o.next : null;
    begin({ id: o.id, name: o.name, sealed: false, opts: o, real: real, list: list, step: step, next: next, won: rallied(o.run, o.id), sigil: !!row(o.run.sigils, o.id).earned, here: o.run.area === o.id });
  }
  /**
   * Think ahead: the Wildlands' page has some twenty things to find room for, over a tenth of a second on a slow phone, and
   * a tap must not wait for it. One try a call, nothing drawn; false while there is more to do.
   */
  function ponder(o, w, h) {
    var key = [o.id, w, h, o.run.token].join('|'); if (thought.key !== key) thought = { key: key, real: points(o.run, o.id) };
    tries = 1;
    try { return !!plan(o.id, thought.real, printed(thought.real, stage(o.run, o.id, o.visited), o.name), w, h, null); } finally { tries = Infinity; }
  }
  var thought = {};
  /** A page nobody has printed yet. Takes { sheet, id, name, from, first, calm, onPick } and has no way to know more. */
  function seal(o) { begin({ id: o.id, name: o.name, sealed: true, opts: o, list: [], next: null }); }

  function begin(p) {
    drop();
    mount(p.opts.sheet);
    page = p; page.chosen = null;
    dom.root.hidden = false; dom.root.dataset.region = p.id; dom.root.classList.toggle('is-sealed', p.sealed);
    fit();
    dom.root.inert = !!p.opts.under;
    // Under a local map opened straight from the walk: printed quietly, a piece a frame, for when Back is pressed.
    if (p.opts.under) { ask(); return; }
    dom.root.classList.toggle('is-in', !!p.opts.calm);   // reduced motion: a short fade (css/campaign-local-map.css)
    if (p.opts.calm) { finishJobs(); settle(); return; }
    dom.ground.style.opacity = 0; dom.spots.style.opacity = 0;
    clip = { dir: 1, from: p.opts.from, ms: p.opts.first ? OPEN_FIRST : OPEN_AGAIN, p: 0 };
    paint(); ask();
  }

  /** Bob in a cave stands at its mouth on the page outside. */
  function doorstep(w, id, A) { var d = w && w.id !== id && window.CampaignRooms.doors[w.id]; return d && d.area === id ? { id: id, px: d.x, py: d.y, x: d.x / A.width, y: d.y / A.height, facing: 'up', near: [] } : w; }

  /** Sizes, targets and names now; pixels in small pieces (jobs), so no frame waits for the whole page. */
  function fit() {
    var w = Math.floor(dom.sheet.clientWidth), h = Math.floor(dom.sheet.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w < 40 || h < 40) return;
    dpr = Math.min(dpr, Math.max(1, Math.sqrt(4e6 / (w * h))));
    var M = page.M = page.sealed ? Art.blankPlan(w, h, page.id) : plan(page.id, page.real, page.list, w, h, page.next);
    page.dpr = dpr; page.sprites = {};
    [dom.ground, dom.stage].forEach(function (c) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; });
    bobAt = null;
    if (!page.sealed) {
      M.won = page.won; M.sigil = page.sigil; M.step = page.step; M.pale = page.opts.pale || null;
      if (page.here) bobAt = Art.standing(M, doorstep(page.opts.where && page.opts.where(), page.id, page.real.area));
      M.bob = bobAt;
    }
    buttons();
    var g = dom.ground.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    jobs = (page.sealed ? Art.blankGround(g, M, dpr, page.id) : Art.ground(g, M, dpr)).map(function (f) { return { f: f, ground: true }; });
    page.cast = page.sealed ? Art.blankCast(M, page.id) : Art.cast(M);
    page.cast.forEach(function (c) { jobs.push({ f: function () { var art = Art.sprite(M, c, dpr); if (art) page.sprites[c.key] = art; }, large: !!c.page }); });
    jobs.push({ f: function () { api.paints++; } });
  }
  function buttons() {
    var M = page.M, had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.spot : null;
    dom.spots.setAttribute('aria-label', page.sealed ? page.name + '. This page is sealed.' : 'Map of ' + page.name + '. ' + (page.step === 'open' ? 'Only what can be seen from the road is printed' : M.list.length + ' places') + (page.here ? ', and Bob is here' : '') + '. Arrow keys move between them.');
    dom.spots.textContent = '';
    dom.spots.style.setProperty('--cpm-tag', (M.tag || 11).toFixed(1) + 'px');
    M.list.slice().sort(function (a, b) { return M.at[a.key].y - M.at[b.key].y || M.at[a.key].x - M.at[b.key].x; }).forEach(function (p) {
      var q = M.at[p.key], b = document.createElement('button'), t = document.createElement('span');
      b.type = 'button'; b.className = 'crm-spot'; b.dataset.spot = p.key; b.dataset.kind = p.kind;
      b.setAttribute('aria-label', p.name + '. ' + p.what + '. ' + p.line + (p.key !== page.next ? '' : p.kind === 'sign' ? ' The way to your next goal.' : ' Your next goal.'));
      b.setAttribute('aria-pressed', String(page.chosen === p.key));
      b.style.cssText = 'left:' + (q.x - q.bw / 2).toFixed(1) + 'px;top:' + (q.y - q.up).toFixed(1) + 'px;width:' + q.bw.toFixed(1) + 'px;height:' + (q.up + q.down).toFixed(1) + 'px';
      if (q.lines.length) { t.className = 'cpm-tag crm-tag'; t.textContent = q.lines.join('\n'); t.style.top = (q.up + 1).toFixed(1) + 'px'; t.style.minWidth = Math.floor(q.lw) + 'px'; b.appendChild(t); }
      if (p.key === page.next) { var put = M.flagUp ? flagRoom(M, p.key) : [0, q.up + q.lh + 1]; dom.next.style.left = (q.bw / 2 + put[0]).toFixed(1) + 'px'; dom.next.style.top = put[1].toFixed(1) + 'px'; b.appendChild(dom.next); }
      dom.spots.appendChild(b);
    });
    if (had) { var again = dom.spots.querySelector('[data-spot="' + had + '"]'); if (again) again.focus({ preventScroll: true }); }
  }

  function finishJobs() { while (jobs.length) jobs.shift().f(); }
  /** The page lies open and still. */
  function settle() {
    finishJobs();
    clip = null; dom.root.classList.remove('is-moving');
    dom.ground.style.opacity = dom.spots.style.opacity = dom.ground.style.transform = dom.ground.style.clipPath = '';
    paint();
    if (page.opts.onSettled) page.opts.onSettled();
  }

  function ask() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0;
    if (!page) return;
    api.frames++;
    var until = performance.now() + 9;
    if (clip) dom.root.classList.add('is-moving');
    if (clip && clip.dir < 0) until = 0;   // on the way out nothing more is printed
    // A ground step is cheap to ask for and dear to rasterise, which this clock cannot see: one to a frame. The same for page-sized cutouts.
    while (jobs.length && performance.now() < until) { var job = jobs.shift(); job.f(); if (job.ground || job.large) break; }
    if (clip) {
      // Time moves on by what was shown: a frame spent printing must not swallow part of the unfolding.
      var dt = clip.last ? Math.min(34, now - clip.last) : 0; clip.last = now;
      if (clip.dir > 0) {
        // The sheet waits for its ground to be printed, and the landmarks for theirs. The tapped one is already on its way.
        var most = !jobs.length ? 1 : jobs.some(function (q) { return q.ground; }) ? .16 : .4;
        // Seen before, printing counts as part of its time: the unfolding makes up what the wait took, at no more than twice the pace.
        var left = Math.max(1, clip.ms - (clip.shown || 0)), rate = clip.ms === OPEN_AGAIN ? Math.min(1 / 190, Math.max(1 / clip.ms, (1 - clip.p) / left)) : 1 / clip.ms;
        clip.shown = (clip.shown || 0) + dt;
        clip.p = Math.max(clip.p, Math.min(most, clip.p + dt * rate));
        if (clip.p >= 1) { settle(); return ask2(); }
      } else { clip.p = clamp01(clip.p - dt / BACK_MS); if (clip.p <= 0) { gone(); return; } }
    }
    if (wob) { if (!wob.start) wob.start = now; wob.p = clamp01((now - wob.start) / WOBBLE_MS); if (wob.p >= 1) wob = null; }
    if (clip || wob || !jobs.length) paint();
    ask2();
  }
  function ask2() { if (page && (clip || wob || page.opts.under && jobs.length)) ask(); }

  function hurry() {
    if (!page) return;
    wob = null;
    if (!clip) return;
    cancelAnimationFrame(frame); frame = 0;
    if (clip.dir > 0) settle(); else gone();
  }

  /**
   * Fold the page back into its island: the opening, run down again from wherever it is. done() runs when the world map may
   * have the sheet to itself; it takes the taps and the keyboard at once.
   */
  function leave(o) {
    if (!page || page.leaving) return;
    page.leaving = o.done; wob = null;
    dom.root.inert = true; dom.root.classList.add('is-leaving');
    if (o.calm) { gone(); return; }
    page.opts.onMove = o.onMove;
    clip = { dir: -1, from: o.from, ms: clip ? clip.ms : OPEN_AGAIN, p: clip ? clip.p : 1 };
    ask();
  }
  /** Turned round on the way out: the same page comes up again from where it is. */
  function again() {
    if (!page || !page.leaving || !clip) return false;
    page.leaving = null; dom.root.inert = false; dom.root.classList.remove('is-leaving');
    clip.dir = 1; clip.last = 0; ask();
    return true;
  }
  function gone() { var done = page && page.leaving; hide(); if (done) done(); }
  function hide() {
    cancelAnimationFrame(frame); frame = 0; clip = wob = null; jobs = [];
    if (dom) { dom.root.hidden = true; dom.root.inert = false; dom.root.classList.remove('is-moving', 'is-leaving', 'is-in'); dom.ground.style.cssText = ''; dom.spots.style.opacity = ''; dom.spots.textContent = ''; }
    if (page) release(page);
    page = null;
  }
  /** Nothing of a shut page is kept: Safari holds canvas memory until the size goes to zero. */
  function release(p) {
    Object.keys(p.sprites || {}).forEach(function (k) { p.sprites[k].canvas.width = p.sprites[k].canvas.height = 1; });
    [dom.ground, dom.stage].forEach(function (c) { c.width = c.height = 1; });
  }
  function drop() { if (page) hide(); }

  function paint() {
    if (!page || !page.M) return;
    var g = dom.stage.getContext('2d'), M = page.M, d = page.dpr, open = clip ? clip.p : 1, from = clip && clip.from;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, M.w, M.h);
    if (clip) {   // one camera: the island itself comes up from its place on the world map, and the sea opens round it
      var t = glide((open - .16) / .44), F = M.field, W = F.world.c, P = F.land.c, s = Math.pow(1 / F.s, 1 - t), tx = W.x + (P.x - W.x) * t - P.x * s, ty = W.y + (P.y - W.y) * t - P.y * s, sea = Math.pow(clamp01((t - .74) / .26), 2) * 7;
      dom.ground.style.opacity = clamp01((open - .15) / .05) * (jobs.some(function (j) { return j.ground; }) ? 0 : 1);
      dom.ground.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
      dom.ground.style.clipPath = t > .985 ? '' : 'polygon(' + F.land.pts.map(function (p) { var x = p[0] - P.x, y = p[1] - P.y, k = 1 + sea + 12 * M.u / Math.hypot(x, y); return (P.x + x * k).toFixed(1) + 'px ' + (P.y + y * k + 5 * M.u).toFixed(1) + 'px'; }).join(',') + ')';
      dom.spots.style.opacity = clamp01((open - .74) / .2);
    }
    if (clip) { g.save(); g.translate(tx, ty); g.scale(s, s); }   // what stands on the island moves with it
    page.cast.forEach(function (c) {
      var art = page.sprites[c.key], up = 1;
      if (page.lifted && page.lifted === c.spot) return;   // the camera is carrying it
      if (!art || clip && from.art && c.hero && c.landmark && open < .62) return;   // still on its way: ferry() has it
      if (clip) up = c.hero ? (c.landmark ? 1 : spring((open - .6) / .24)) : spring((open - (c.edge ? .6 : .4) - (c.edge ? .1 : .3) * c.wait) / .28);   // what belongs to the page's edge waits until the page is there
      if (up <= .02) return;
      var held = page.chosen && page.chosen === c.spot, tilt = wob && (wob.key === c.spot || wob.key === c.key) ? Math.sin(wob.p * Math.PI * 3) * .07 * (1 - wob.p) : 0;
      // What slides, flies or belongs to the page's edge is seen through the page: never beyond it, moving or still.
      var framed = c.edge || c.slide || c.fly || c.fan || c.pull;
      if (framed) { g.save(); Book.kit.bookClip(g, M.L); g.clip(); }
      if (c.edge && (c.slide || c.fly)) up = Math.min(1, up);   // its outer end is cut at the page's edge: a bounce would show it
      Art.put(g, art, c, d, up, held ? 1.05 : 1, tilt);
      if (up > .8 && c.after) c.after(g, up);
      if (framed) g.restore();
    });
    if (clip) g.restore();
    if (bobAt && page.lifted !== 'bob' && open > .7) { var art = page.opts.bob && page.opts.bob(bobAt.h); if (art) Art.here(g, art, bobAt, d, spring((open - .7) / .25)); }
    if (clip && from.art && open < .62) ferry(g, M, from, t, d);
    if (clip && page.opts.onMove) page.opts.onMove();
  }
  /** The very cutout that was tapped, on its way from the world map to its place on this page, or home again. */
  function ferry(g, M, from, t, d) {
    var to = M.hero, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 14 * M.u, s = (from.w + (to.w - from.w) * t) / from.w, a = from.art;
    // Sanctuary's castle folds flat on arrival and the Arena stands up in its place; a realm's landmark simply stays.
    var fold = page.cast.some(function (c) { return c.hero && c.landmark; }) ? 1 : clamp01((1 - t) * 6);
    if (fold <= .02) return;
    g.save(); g.translate(x, y); g.scale(s, s * fold); g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 9 * d; g.shadowOffsetX = 5 * d; g.shadowOffsetY = 6 * d;
    g.drawImage(a.canvas, -a.ax / from.dpr, -a.ay / from.dpr, a.w / from.dpr, a.h / from.dpr); g.restore();
  }

  function wobble(key) { if (page && !page.opts.calm) { wob = { key: key, start: 0, p: 0 }; ask(); } else paint(); }
  /** Lift one spot, or none. */
  function choose(key, shake) {
    if (!page || page.sealed) return null;
    page.chosen = key || null;
    Array.prototype.forEach.call(dom.spots.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.spot === key)); });
    if (key && shake) wobble(key); else paint();
    return info(key);
  }
  function info(key) { return page ? page.list.filter(function (p) { return p.key === key; })[0] || null : null; }
  /** Arrow keys: the nearest spot that way. */
  function step(way) {
    var el = document.activeElement, from = el && el.dataset && el.dataset.spot, best = null, score = Infinity;
    if (!page || page.sealed || page.leaving) return;
    if (!from) { focus(true); return; }
    var a = page.M.at[from];
    page.M.list.forEach(function (p) {
      var b = page.M.at[p.key], dx = b.x - a.x, dy = b.y - a.y, along = dx * way[0] + dy * way[1], off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
      if (p.key === from || along < 6 || off > along * 2.6) return;
      if (along + off * 1.6 < score) { score = along + off * 1.6; best = p.key; }
    });
    if (best) dom.spots.querySelector('[data-spot="' + best + '"]').focus();
  }
  /** Where the keyboard lands: the first spot, or the page itself when it was opened by touch. */
  function focus(first) { var b = first && dom.spots.querySelector('.crm-spot'); (b || dom.spots).focus({ preventScroll: true }); }

  /** The chosen spot's picture for the slip. */
  function shot(key, w, h, dpr) {
    var c = page && page.cast.filter(function (q) { return q.spot === key; })[0];
    return c ? Art.sprite(Object.assign({}, page.M, { U: Math.min(h / c.size[1], w / c.size[0]) }), c, dpr, true) : null;
  }
  /** The knight the page draws arrives late, as every picture does. */
  Art.onImage = function (key) {
    if (!page || !page.M || page.sealed) return;
    page.cast.forEach(function (c) { if (c.image === key) page.sprites[c.key] = Art.sprite(page.M, c, page.dpr); });
    if (!clip) { paint(); if (page.opts.onArt) page.opts.onArt(); }
  };

  var api = window.CampaignRegionMap = {
    points: points, unprinted: unprinted, stage: stage, printed: printed, mapBought: mapBought, arrange: arrange, lay: plan,
    ponder: ponder, enter: enter, seal: seal, leave: leave, drop: drop, hurry: hurry,
    /** The sheet changed size: same page, same choice, printed again. */
    refit: function (from) { if (!page) return; if (clip && from) clip.from = from; var w = Math.floor(dom.sheet.clientWidth), h = Math.floor(dom.sheet.clientHeight); if (page.M && page.M.w === w && page.M.h === h) return; release(page); fit(); finishJobs(); paint(); },
    isOpen: function () { return !!page; }, moving: function () { return !!clip; }, at: function () { return clip ? clip.p : page && !page.leaving ? 1 : 0; }, leaving: function () { return !!(page && page.leaving); },
    id: function () { return page && page.id; }, chosen: function () { return page && page.chosen; }, again: again,
    /** Lift one thing, or Bob, off the page while the camera carries it; null puts it back. */
    lift: function (key) { if (page && page.M) { page.lifted = key || null; if (!clip) paint(); } },
    /** For the camera: this leaf, where a named thing or Bob stands on it in sheet px, and its cutout. See CampaignLocalMap.place. */
    place: function (key) {
      var M = page.M, c = page.cast.filter(function (q) { return q.spot === key && q.key !== 'knight'; })[0], out = { el: dom.root, names: dom.spots, x: M.c.x, y: M.c.y, w: 0, span: M.field.box.w }, art;
      if (key === 'bob' && bobAt) { art = page.opts.bob && page.opts.bob(bobAt.h); return Object.assign(out, { x: bobAt.x, y: bobAt.y, w: bobAt.h, art: art, dpr: page.dpr }); }
      if (!c || !M.at[key]) return out;
      return Object.assign(out, { x: c.x, y: c.y, w: (c.landmark ? c.px : c.size[0] - 18) * M.U, art: page.sprites[c.key], dpr: page.dpr });
    },
    reach: function (on) { if (dom) dom.root.inert = !on; }, ready: function () { return !page || !jobs.length; }, print: function () { if (page) { finishJobs(); paint(); } },
    sealed: function () { return !!(page && page.sealed); },
    choose: choose, info: info, step: step, focus: focus, shot: shot, doorstep: doorstep, wrap: wrap, plan: function () { return page && page.M; },
    paints: 0, frames: 0   // counted for the browser check: a page at rest draws nothing
  };
})();
