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
  var SHORT = { 'Siegeling Broker': 'Broker', 'Roadside Trader': 'Trader' };   // small phones: a whole short word, never a cut one
  /* Which names go first when a page has no room. The drawing, the target and the spoken name always stay. */
  var RANK = { temple: 9, knight: 9, arena: 9, gate: 9, realm: 9, sanctuary: 9, caravan: 8, shop: 7, provisions: 7, broker: 6, trader: 6, forge: 6, lodge: 5, cave: 5, rival: 4, home: 3, village: 1 };
  var OPEN_FIRST = 650, OPEN_AGAIN = 320, BACK_MS = 240, WOBBLE_MS = 420, STEP = 2 / 11;

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function spring(p) { p = clamp01(p); var c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
  function ease(p) { return 1 - Math.pow(1 - clamp01(p), 3); }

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
    function add(key, kind, name, what, line, x, y, state) { out.push({ key: key, kind: kind, name: name, what: what, line: line, x: x / A.width, y: y / A.height, state: state || '' }); }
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
        if (a.act === 'travel') add(a.landId, 'realm', a.label, 'City gate', rival[a.landId] && !row(run.lands, a.landId).rivalCleared ? rival[a.landId] + ' waits on this road.' : 'The road to ' + a.label + ' ends here.', a.x, a.y);
        else if (a.act === 'exit') add('sanctuary', 'sanctuary', a.label, 'City gate', 'The south gate of Sanctuary City.', a.x, a.y);
        else if (a.act === 'realms') add('caravan', 'caravan', a.label, 'Caravan', 'Roads to the far realms start here.', a.x, a.y);
        else if (a.act === 'enter-room') { var v = !!a.villageGate; add(a.roomId, v ? 'village' : 'cave', a.label, v ? 'Hamlet' : 'Cave', v ? 'A fire to rest by and a waystone to save at.' : 'Dark inside, with chests for the brave.', a.x, a.y); }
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

  // ---- Where it goes on the page -----------------------------------------------------------------------

  var pencil = null;
  function measure(text, px) { if (!pencil) pencil = Book.canvas(1, 1).getContext('2d'); pencil.font = '800 ' + px + 'px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif'; return pencil.measureText(text).width; }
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
  function arrange(id, list, w, h, nextKey) {
    var L = Book.layout(w, h), b = L.book, wide = b.w / b.h > 1.16, small = Math.min(w, h) < 340, M = null, squeeze;
    var tag = small ? 11 : Math.max(12, Math.min(17, 12 * Math.min(b.w / 364, b.h / 470))), maxLabel = small ? 124 : tag * 9.8, seeds = Art.seeds(id, wide ? 'wide' : 'tall');
    for (squeeze = 0; squeeze < 12; squeeze++) {
      var U = (wide ? Math.min(b.w / 640, b.h / 330) : Math.min(b.w / 364, b.h / 486)) * (1 - squeeze * .055);
      M = attempt(U, squeeze > 5 ? 6 : squeeze > 3 ? 4 : 0);
      if (!M.clash) break;
    }
    if (M.clash && list.some(isHamlet)) {   // a dozen hamlets do not fit the smallest phones as targets: there they are only drawn
      var few = list.filter(function (p) { return !isHamlet(p); });
      few.area = list.area; M = arrange(id, few, w, h, nextKey); M.hamlets = list.filter(isHamlet);
    }
    return M;

    function attempt(U, drop) {
      var pad = Math.max(5, 9 * L.u), box = { l: b.x + pad, t: b.y + pad * .6, r: b.x + b.w - pad, b: b.y + b.h - pad * .7 }, at = {}, spots, i, n, clash;
      spots = list.map(function (p) {
        var f = Art.footprint(id, p.kind), named = (RANK[p.kind] || 5) > drop && !(small && p.kind === 'village'), text = small && SHORT[p.name] ? SHORT[p.name] : p.name, lines = named ? wrap(text, tag, maxLabel) : [];
        var lw = named ? Math.max.apply(null, lines.map(function (s) { return measure(s, tag); })) + tag * 1.15 + 5 : 0, lh = named ? lines.length * tag * 1.08 + tag * .62 + 5 : 0, extra = p.key === nextKey ? tag * 1.3 + 5 : 0;
        var sw = f[0] * U, up = f[1] * U, bw = Math.max(44, sw, lw), down = lh + extra + (named ? 1 : 0), s = seeds[p.key];
        if (up + down < 44) up = 44 - down;
        return { p: p, x: b.x + b.w * (s ? s[0] : .1 + .8 * p.x), y: b.y + b.h * (s ? s[1] : .08 + .86 * p.y), bw: bw, up: up, down: down, lines: lines, lw: lw, lh: lh, weight: f[0] > 80 ? 6 : 1 };
      });
      for (n = 0; n < 420; n++) {
        var moved = 0;
        for (i = 0; i < spots.length; i++) for (var j = i + 1; j < spots.length; j++) moved += part(spots[i], spots[j], U);
        spots.forEach(function (s) { var x = Math.max(box.l + s.bw / 2, Math.min(box.r - s.bw / 2, s.x)), y = Math.max(box.t + s.up, Math.min(box.b - s.down, s.y)); s.x = x; s.y = y; });
        if (moved < .05) break;
      }
      clash = 0;
      for (i = 0; i < spots.length; i++) for (var k = i + 1; k < spots.length; k++) if (touching(spots[i], spots[k], -.5)) clash++;
      spots.forEach(function (s) {
        s.x = Math.round(s.x * 2) / 2; s.y = Math.round(s.y * 2) / 2;
        at[s.p.key] = { x: s.x, y: s.y, kind: s.p.kind, state: s.p.state, lines: s.lines, bw: s.bw, up: s.up, down: s.down, lw: s.lw, lh: s.lh };
      });
      return { id: id, L: L, book: b, u: L.u, U: U, w: w, h: h, wide: wide, tag: tag, at: at, clash: clash, list: list };
    }
  }
  function isHamlet(p) { return p.kind === 'village'; }
  function touching(a, c, gap) { return Math.abs(a.x - c.x) < (a.bw + c.bw) / 2 + gap && a.y - a.up < c.y + c.down + gap && c.y - c.up < a.y + a.down + gap; }
  function part(a, c, U) {
    var gap = 3, total = a.weight + c.weight, wa = c.weight / total, wc = a.weight / total, moved = 0, d;
    if (touching(a, c, gap)) {
      var ox = (a.bw + c.bw) / 2 + gap - Math.abs(a.x - c.x), up = c.y + c.down + gap - (a.y - a.up), dn = a.y + a.down + gap - (c.y - c.up), oy = Math.min(up, dn);
      if (ox < oy) { d = a.x <= c.x ? -1 : 1; a.x += d * ox * wa * .6; c.x -= d * ox * wc * .6; moved += ox; }
      else { d = dn < up ? -1 : 1; a.y += d * oy * wa * .6; c.y -= d * oy * wc * .6; moved += oy; }
    }
    [['x', a.p.x - c.p.x], ['y', a.p.y - c.p.y]].forEach(function (q) {   // the compass holds
      if (Math.abs(q[1]) < STEP - 1e-6) return;
      var s = q[1] < 0 ? 1 : -1, short = 6 - (c[q[0]] - a[q[0]]) * s;
      if (short > 0) { a[q[0]] -= s * short * wa; c[q[0]] += s * short * wc; moved += short; }
    });
    return moved;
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
   * @param o { sheet, run, id, name, next, from: {x, y, w, art}, first, calm, bob(h), where(), onPick(key, byKeyboard, again) }
   *   from: where the tapped landmark stands on the world map, and its picture, so the page can grow out of it.
   */
  function enter(o) {
    var list = points(o.run, o.id);
    begin({ id: o.id, name: o.name, sealed: false, opts: o, list: list, next: o.next || null, won: rallied(o.run, o.id), sigil: !!row(o.run.sigils, o.id).earned, here: o.run.area === o.id });
  }
  /** A page nobody has printed yet. Takes { sheet, id, name, from, first, calm, onPick } and has no way to know more. */
  function seal(o) { begin({ id: o.id, name: o.name, sealed: true, opts: o, list: [], next: null }); }

  function begin(p) {
    drop();
    mount(p.opts.sheet);
    page = p; page.chosen = null;
    dom.root.hidden = false; dom.root.dataset.region = p.id; dom.root.classList.toggle('is-sealed', p.sealed);
    fit();
    if (p.opts.calm) { finishJobs(); settle(); return; }
    dom.ground.style.opacity = 0; dom.spots.style.opacity = 0;
    clip = { kind: 'open', from: p.opts.from, ms: p.opts.first ? OPEN_FIRST : OPEN_AGAIN, p: 0 };
    paint(); ask();
  }

  /** Sizes, targets and names now; pixels in small pieces (jobs), so no frame waits for the whole page. */
  function fit() {
    var w = Math.floor(dom.sheet.clientWidth), h = Math.floor(dom.sheet.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w < 40 || h < 40) return;
    dpr = Math.min(dpr, Math.max(1, Math.sqrt(4e6 / (w * h))));
    var M = page.M = page.sealed ? Art.blankPlan(w, h) : arrange(page.id, page.list, w, h, page.next);
    page.dpr = dpr; page.sprites = {};
    [dom.ground, dom.stage].forEach(function (c) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; });
    bobAt = null;
    if (!page.sealed) {
      M.won = page.won; M.sigil = page.sigil;
      if (page.here) bobAt = Art.standing(M, page.opts.where && page.opts.where());
      M.bob = bobAt;
    }
    buttons();
    var g = dom.ground.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    jobs = (page.sealed ? Art.blankGround(g, M, dpr, page.id) : Art.ground(g, M, dpr)).map(function (f) { return { f: f, ground: true }; });
    page.cast = page.sealed ? Art.blankCast(M, page.id) : Art.cast(M);
    page.cast.forEach(function (c) { jobs.push({ f: function () { var art = Art.sprite(M, c, dpr); if (art) page.sprites[c.key] = art; } }); });
    jobs.push({ f: function () { api.paints++; } });
  }
  function buttons() {
    var M = page.M, had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.spot : null;
    dom.spots.setAttribute('aria-label', page.sealed ? page.name + '. This page is sealed.' : 'Map of ' + page.name + '. ' + M.list.length + ' places' + (page.here ? ', and Bob is here' : '') + '. Arrow keys move between them.');
    dom.spots.textContent = '';
    dom.spots.style.setProperty('--cpm-tag', (M.tag || 11).toFixed(1) + 'px');
    M.list.slice().sort(function (a, b) { return M.at[a.key].y - M.at[b.key].y || M.at[a.key].x - M.at[b.key].x; }).forEach(function (p) {
      var q = M.at[p.key], b = document.createElement('button'), t = document.createElement('span');
      b.type = 'button'; b.className = 'crm-spot'; b.dataset.spot = p.key; b.dataset.kind = p.kind;
      b.setAttribute('aria-label', p.name + '. ' + p.what + '. ' + p.line + (p.key === page.next ? ' Your next goal.' : ''));
      b.setAttribute('aria-pressed', String(page.chosen === p.key));
      b.style.cssText = 'left:' + (q.x - q.bw / 2).toFixed(1) + 'px;top:' + (q.y - q.up).toFixed(1) + 'px;width:' + q.bw.toFixed(1) + 'px;height:' + (q.up + q.down).toFixed(1) + 'px';
      if (q.lines.length) { t.className = 'cpm-tag crm-tag'; t.textContent = q.lines.join('\n'); t.style.top = (q.up + 1).toFixed(1) + 'px'; t.style.minWidth = Math.floor(q.lw) + 'px'; b.appendChild(t); }
      if (p.key === page.next) { dom.next.style.top = (q.up + q.lh + 1).toFixed(1) + 'px'; b.appendChild(dom.next); }
      dom.spots.appendChild(b);
    });
    if (had) { var again = dom.spots.querySelector('[data-spot="' + had + '"]'); if (again) again.focus({ preventScroll: true }); }
  }

  function finishJobs() { while (jobs.length) jobs.shift().f(); }
  /** The page lies open and still. */
  function settle() {
    finishJobs();
    clip = null; dom.root.classList.remove('is-moving');
    dom.ground.style.opacity = dom.spots.style.opacity = dom.ground.style.transform = '';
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
    while (jobs.length && performance.now() < until) jobs.shift().f();
    if (clip) {
      // Time moves on by what was shown: a frame spent printing must not swallow part of the unfolding.
      clip.t = (clip.t || 0) + (clip.last ? Math.min(34, now - clip.last) : 0); clip.last = now;
      // The sheet waits for its ground to be printed, and the landmarks for theirs. The tapped one is already on its way.
      var most = clip.kind !== 'open' || !jobs.length ? 1 : jobs.some(function (q) { return q.ground; }) ? .16 : .4;
      clip.t = Math.min(clip.t, most * clip.ms);
      var p = clamp01(clip.t / clip.ms);
      clip.p = p;
      if (p >= 1) { if (clip.kind === 'open') settle(); else gone(); return ask2(); }
    }
    if (wob) { if (!wob.start) wob.start = now; wob.p = clamp01((now - wob.start) / WOBBLE_MS); if (wob.p >= 1) wob = null; }
    paint();
    ask2();
  }
  function ask2() { if (page && (clip || wob)) ask(); }

  function hurry() {
    if (!page) return;
    wob = null;
    if (!clip) return;
    cancelAnimationFrame(frame); frame = 0;
    if (clip.kind === 'open') settle(); else gone();
  }

  /** Fold the page back into its island. done() runs when the world map may have the sheet again. */
  function leave(o) {
    if (!page || page.leaving) return;
    if (clip) { cancelAnimationFrame(frame); frame = 0; settle(); }
    page.leaving = o.done; wob = null;
    if (o.calm) { gone(); return; }
    clip = { kind: 'back', from: o.from, ms: BACK_MS, p: 0 };
    ask();
  }
  function gone() { var done = page && page.leaving; hide(); if (done) done(); }
  function hide() {
    cancelAnimationFrame(frame); frame = 0; clip = wob = null; jobs = [];
    if (dom) { dom.root.hidden = true; dom.root.classList.remove('is-moving'); dom.ground.style.cssText = ''; dom.spots.style.opacity = ''; dom.spots.textContent = ''; }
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
    var g = dom.stage.getContext('2d'), M = page.M, d = page.dpr, open = clip && clip.kind === 'open' ? clip.p : 1, back = clip && clip.kind === 'back' ? clip.p : 0, from = clip && clip.from;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, M.w, M.h);
    if (clip) {   // the sheet grows out of the tapped island, or shrinks home to it
      var t = back ? 1 - ease(back) : ease((open - .1) / .4), s = .2 + .8 * t;
      dom.ground.style.opacity = back ? clamp01((1 - back) * 2.4) : clamp01((open - .16) / .14) * (jobs.some(function (j) { return j.ground; }) ? 0 : 1);
      dom.ground.style.transform = 'translate(' + ((from.x - M.w / 2) * (1 - t)).toFixed(1) + 'px,' + ((from.y - M.h / 2) * (1 - t)).toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
      dom.spots.style.opacity = back ? 0 : clamp01((open - .74) / .2);
    }
    if (clip) { g.save(); g.translate(M.w / 2 + (from.x - M.w / 2) * (1 - t), M.h / 2 + (from.y - M.h / 2) * (1 - t)); g.scale(s, s); g.translate(-M.w / 2, -M.h / 2); }   // what stands on the sheet moves with it
    page.cast.forEach(function (c) {
      var art = page.sprites[c.key], up = 1;
      if (!art || clip && from.art && c.hero && c.landmark && (open < .62 || back)) return;   // still on its way: ferry() has it
      if (clip) up = back ? clamp01(1 - back * 1.8) : c.hero ? (c.landmark ? 1 : spring((open - .6) / .24)) : spring((open - .4 - c.wait * .3) / .28);
      if (up <= .02) return;
      var held = page.chosen && page.chosen === c.spot, tilt = wob && (wob.key === c.spot || wob.key === c.key) ? Math.sin(wob.p * Math.PI * 3) * .07 * (1 - wob.p) : 0;
      Art.put(g, art, c, d, up, held ? 1.05 : 1, tilt);
      if (up > .8 && c.after) c.after(g, up);
    });
    if (clip) g.restore();
    if (bobAt && !back && open > .7) { var art = page.opts.bob && page.opts.bob(bobAt.h); if (art) Art.stand(g, art, bobAt.x, bobAt.y, d, spring((open - .7) / .25)); }
    if (clip && from.art && (open < .62 || back)) ferry(g, M, from, back ? 1 - ease(back) : ease((open - .02) / .54), d);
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
    points: points, arrange: arrange,
    enter: enter, seal: seal, leave: leave, drop: drop, hurry: hurry,
    /** The sheet changed size: same page, same choice, printed again. */
    refit: function () { if (!page) return; if (clip) hurry(); if (!page) return; var w = Math.floor(dom.sheet.clientWidth), h = Math.floor(dom.sheet.clientHeight); if (page.M && page.M.w === w && page.M.h === h) return; release(page); fit(); finishJobs(); paint(); },
    isOpen: function () { return !!page; }, moving: function () { return !!clip; }, leaving: function () { return !!(page && page.leaving); },
    id: function () { return page && page.id; }, chosen: function () { return page && page.chosen; }, sealed: function () { return !!(page && page.sealed); },
    choose: choose, info: info, step: step, focus: focus, shot: shot, plan: function () { return page && page.M; },
    paints: 0, frames: 0   // counted for the browser check: a page at rest draws nothing
  };
})();
