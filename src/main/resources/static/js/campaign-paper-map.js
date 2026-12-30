/**
 * The Adventure world map: Squire Bob's pop-up atlas. All fourteen places on one page, wherever Bob is walking.
 *
 * It belongs to the shield FAB's dock like every SiegelinQ tray: the page sits above the dock, the left flank is Close or
 * Back, the right flank is what to do about the chosen place (flanks()), and the shield closes it. campaign.js paints them.
 *
 * It shows the run and asks to travel; it never decides anything. campaign.js hands it callbacks (init) and makes the
 * requests, so the server's own rules stay the only rules: a sealed realm offers no travel, and the server's sentence is
 * shown when it refuses. The art lives in campaign-paper-map-art.js.
 *
 * Tapping a place chooses it and opens its regional page (campaign-region-map.js), a second leaf in the same sheet. This file
 * still owns the slip, the dock and travel there; Back folds the page and returns here with the place still chosen.
 *
 * The regional page opens the third leaf, a town's, the Wildlands' or a cave's local map (campaign-local-map.js). Back goes up
 * one leaf at a time. The corner map opens straight on it (open(false, spot)).
 *
 * Going in and out is one camera (campaign-region-map.js for world and region, campaign-map-camera.js for region and local). The
 * slip, the dock and the keyboard belong to the page being gone to from the first frame, so Back in the middle of a move turns it
 * round, and going in again turns it back. A tap on the paper on the way in finishes the move.
 *
 * Two canvases (the still page, and the pop-ups that can move) under fourteen real buttons. Nothing is drawn while
 * nothing moves. Godot: a CanvasLayer with one baked TextureRect, fourteen hinged Sprite2Ds and a Button per place.
 */
(function () {
  'use strict';
  var Art = window.CampaignPaperMapArt;
  if (!Art) return;
  var Region = window.CampaignRegionMap || null, Local = window.CampaignLocalMap || null, Camera = window.CampaignMapCamera, skipping = false;

  var STORE_KEY = 'sieglingsPaperMap';
  var HUBS = { sanctuary: 'Sanctuary City', wildlands: 'The Wildlands' };
  var CORE = { fire: 1, ice: 1, wind: 1, earth: 1 };
  var MOVES = { WORLD: 1, LAND: 1, RALLY: 1, AKHAR_READY: 1 };   // CampaignService.enterLand's requirePhase
  /* The walk to each core realm, for one Bob has never taken. Matches the Wildlands' real roads. */
  var ROAD_WORDS = {
    ice: 'Frostveil lies north of the crossroads.', wind: 'Zephyr Reach lies west of the crossroads.',
    fire: 'Emberfall lies east of the crossroads.', earth: 'For Rootwild, take the south-east fork below the crossroads.'
  };
  var UNFOLD_MS = 850, CHANGE_MS = 620, TRAVEL_MS = 1100, SLOW_MS = 12000, SUNK_BY = .5;   // the world has lain down when a page has come this far

  var hooks = null, dom = null, view = null, memory = null, opened = false, opener = null, selected = null;
  var viaFan = false, failed = false, trip = null, frame = 0, clips = [], timers = [], bob = null, bobArt = null, watcher = null, pops = {}, popsKey = '', shotKey = '';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function spring(p) { p = clamp01(p); var c = 1.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
  function title(t) { t = String(t || '').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---- What this device remembers: realms walked to, and how the map last looked --------------

  function recall(token) {
    if (memory && memory.token === token) return memory;
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { /* private mode: this visit only */ }
    var fresh = !saved || saved.token !== token;
    memory = { token: token, visited: !fresh && Array.isArray(saved.visited) ? saved.visited : [],
      seen: !fresh && saved.seen && typeof saved.seen === 'object' ? saved.seen : null, unfolded: !!(saved && saved.unfolded),
      pages: !fresh && Array.isArray(saved.pages) ? saved.pages : [] };   // regional pages opened before: they open faster
    return memory;
  }
  function keep() { try { localStorage.setItem(STORE_KEY, JSON.stringify(memory)); } catch (e) { /* stays in memory */ } }

  /** Called with every run the server sends: where Bob is standing, and where the server knows he has been (so another phone's
   *  map is not blank). This device's own list only ever grows: it may remember places from before the server kept one. */
  /** Asked for with the run, not with the map: the corner map opens a page he should already be standing on. */
  function fetchBob() {
    if (bob) return;
    bob = new Image();
    bob.onload = function () { bobArt = null; if (opened && view) { if (Local && Local.there()) Local.stand(); paint(); } };
    bob.src = '/img/sprites/squire-bob/stage.webp';
  }
  function sync(run) {
    if (!run || !run.token || !run.area) return;
    fetchBob();
    var m = recall(run.token), had = m.visited.length;
    [run.area].concat(run.visitedAreas || []).forEach(function (id) { if (m.visited.indexOf(id) < 0) m.visited.push(id); });
    if (m.visited.length > had) keep();
  }

  // ---- The run, read as fourteen places --------------------------------------------------------

  function landOf(run, id) { return ((run && run.lands) || []).filter(function (l) { return l.id === id; })[0] || null; }
  function sigilOf(run, id) { return ((run && run.sigils) || []).filter(function (s) { return s.landId === id; })[0] || null; }

  /** Everything the page needs to know about one place. Pure: the run, this device's visited list and the objective. */
  function placeState(run, id, visited, next) {
    var hub = !!HUBS[id], land = hub ? null : landOf(run, id), sig = hub ? null : sigilOf(run, id);
    var here = !!run && run.area === id;
    var s = { id: id, hub: hub, name: hub ? HUBS[id] : (land && land.name) || title(id), element: hub ? '' : ((land && land.elements && land.elements[0]) || id).toLowerCase(),
      rallied: !!(land && land.rallied), rival: !!(land && land.rivalCleared), sigil: !!(sig && sig.earned), temple: sig, here: here, next: next === id };
    // Not in the run's list at all counts as sealed: the page never offers what the server did not.
    s.kind = hub ? 'open' : s.rallied ? 'rallied' : !(land && land.unlocked) ? 'sealed' : s.rival ? 'knight' : 'open';
    // A core realm is a walk the first time. A beaten rival proves nothing: the gate spar clears one from afar.
    s.known = hub || !CORE[id] || s.rallied || s.sigil || here || (visited || []).indexOf(id) >= 0;
    s.visited = here || s.rallied || s.sigil || s.rival || (visited || []).indexOf(id) >= 0;   // how much of its page is printed
    s.go = here ? 'stay' : s.kind === 'sealed' ? 'none' : s.known ? 'travel' : 'road';
    return s;
  }
  /** How many of the Wildlands' wonders Bob has come upon (the server keeps the list; older runs come without one). */
  function foundWords(run) {
    var all = run && run.sightsTotal, S = window.CampaignSpots;
    return all && S ? ' · found ' + Math.max(0, all - S.sights({ id: 'wildlands' }, run.sights).length) + ' of ' + all : '';
  }
  function look(s) { return s.kind + (s.sigil ? '+sigil' : ''); }

  function statusWords(s, run) {
    if (s.here) return run && run.interior ? 'You are inside, here.' : 'You are here.';
    if (s.kind === 'sealed') return 'Sealed. Beating an open realm’s rival can open the way to others.';
    if (s.id === 'sanctuary') return 'The Arena, the shops and the Sanctuary fountain.';
    if (s.id === 'wildlands') return 'Meadows, caves and the roads to the four core realms.';
    if (s.go === 'road') return 'You have not walked this road yet. The first trip is on foot.';
    if (s.sigil) return 'Rallied to your banner, and its Legendary Sigil is yours.';
    if (s.rallied) return 'Rallied. Its Legendary Temple is open to you.';
    if (s.kind === 'knight') return 'Its rival is beaten. The SiegeKnight awaits.';
    return CORE[s.id] ? 'Open. Its rival waits on the Wildlands road.' : 'Open. Its rival waits in town.';
  }
  function spoken(s) {
    var bits = [s.name];
    if (!s.hub) bits.push(s.element + ' realm');
    bits.push(s.hub ? 'open' : s.kind === 'knight' ? 'open, rival beaten' : s.kind);
    if (s.sigil) bits.push('Legendary Sigil earned');
    if (s.here) bits.push('you are here');
    if (s.next) bits.push('your next goal');
    return bits.join(', ');
  }

  // ---- The dialog ---------------------------------------------------------------------------------

  function build() {
    var root = document.createElement('div');
    root.className = 'cpm';
    root.id = 'cpmDialog';
    root.hidden = true;
    // No aria-modal: the dock it is driven from sits outside this element, and assistive tech would lose it. inert does the job.
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-labelledby', 'cpmTitle');
    root.innerHTML =
      '<header class="cpm-head"><h2 id="cpmTitle">World Map</h2>' +
        '<button type="button" class="cpm-quest"><b>Next</b><span></span></button></header>' +
      '<div class="cpm-sheet"><canvas class="cpm-ground" aria-hidden="true"></canvas><canvas class="cpm-stage" aria-hidden="true"></canvas>' +
        '<div class="cpm-places" role="group" aria-label="Places. Arrow keys move between them."></div>' +
        '<div class="cpm-doors" aria-hidden="true" hidden><i class="cpm-door is-left"></i><i class="cpm-door is-right"></i></div></div>' +
      '<section class="cpm-slip" aria-label="Chosen place"><canvas class="cpm-shot" aria-hidden="true"></canvas>' +
        '<div class="cpm-words" aria-live="polite"><h3></h3><p class="cpm-kind"></p><p class="cpm-status"></p></div>' +
        '<ol class="cpm-track" aria-label="Progress in this realm"></ol></section>';
    document.body.appendChild(root);
    dom = { root: root, q: function (s) { return root.querySelector(s); } };
    dom.sheet = dom.q('.cpm-sheet'); dom.ground = dom.q('.cpm-ground'); dom.stage = dom.q('.cpm-stage'); dom.places = dom.q('.cpm-places');
    dom.slip = dom.q('.cpm-slip'); dom.quest = dom.q('.cpm-quest'); dom.doors = dom.q('.cpm-doors');
    dom.buttons = {};
    Art.PLACES.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cpm-place';
      b.dataset.place = p.id;
      b.innerHTML = '<span class="cpm-tag"></span>';
      dom.places.appendChild(b);
      dom.buttons[p.id] = b;
    });
    dom.next = document.createElement('i');
    dom.next.className = 'cpm-next'; dom.next.textContent = 'Next'; dom.next.setAttribute('aria-hidden', 'true');
    dom.places.addEventListener('click', function (ev) {
      var b = ev.target.closest('.cpm-place');
      if (!b || trip) return;
      if (!leavingFor(b.dataset.place)) hurry();
      select(b.dataset.place, false);
      turnTo(b.dataset.place, ev.detail === 0);
    });
    dom.quest.addEventListener('click', function () {
      var id = view && view.goal && view.goal.id;
      if (!id || trip) return;
      if (inside() || near()) { if (inside() && !near() && Region.id() === id) { var next = view.nextSpot; if (next) spot(next, false, false); return; } shutPage(); }
      select(id, true); dom.buttons[id].focus();
    });
    // Any tap hurries whatever is moving.
    // The tap that skips the covers is only that: it must not also open whatever page lay under the finger.
    root.addEventListener('pointerdown', function () { skipping = !dom.doors.hidden; if (!goingOut()) hurry(); }, true);
    root.addEventListener('click', function (ev) { if (skipping && ev.detail) ev.stopPropagation(); skipping = false; }, true);
    document.addEventListener('keydown', function (ev) { if (opened && !shieldOpen()) keys(ev); });
    if (window.ResizeObserver) { watcher = new ResizeObserver(function () { if (opened) refit(); }); watcher.observe(dom.sheet); watcher.observe(dom.q('.cpm-shot')); }
    else window.addEventListener('resize', function () { if (opened) refit(); });
  }

  /** The dock this page is standing on: left flank, shield, right flank. */
  function dockParts() {
    var dock = Array.prototype.filter.call(document.querySelectorAll('.cm-walk-dock'), function (d) { return d.getClientRects().length; })[0];
    return dock ? [dock.querySelector('[data-dock-left]'), document.querySelector('.sn-fab'), dock.querySelector('[data-act-btn]')] : [];
  }
  /** Holding the shield still opens the site menu over the map; it then owns the keyboard. */
  function shieldOpen() { var r = document.querySelector('.sn-root'); return !!r && r.dataset.state !== 'closed'; }

  function keys(ev) {
    if (ev.key === 'Escape' && inside() && !trip) { ev.preventDefault(); ev.stopPropagation(); if (near()) nearBack(); else turnBack(); return; }
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (trip) hurry(); if (!trip || trip.slow) close(); return; }
    if (ev.key === 'Tab') {
      var stops = Array.prototype.slice.call(dom.root.querySelectorAll('button')).concat(dockParts()).filter(function (b) { return b && !b.disabled && !b.closest('[inert]') && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden'; });
      var i = stops.indexOf(document.activeElement);
      // On the page itself, not yet on a landmark: the first Tab goes to the first one.
      if (i < 0 && document.activeElement && /^(crm-spots|clm-scroll)$/.test(document.activeElement.className)) i = stops.findIndex(function (b) { return /^c[rl]m-spot$/.test(b.className) || b.matches('[data-dock-left]'); }) - (ev.shiftKey ? 0 : 1);
      // Set by hand: the shield comes after the page in the document, but between the flanks on screen.
      ev.preventDefault();
      stops[(i + (ev.shiftKey ? -1 : 1) + stops.length + (i < 0 && ev.shiftKey ? 1 : 0)) % stops.length].focus();
      return;
    }
    var way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key];
    if (way && inside() && !trip) { ev.preventDefault(); (near() ? Local : Region).step(way); return; }
    var from = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.place;
    if (!way || !from || !view || trip) return;
    ev.preventDefault();
    var a = view.L.at[from], best = null, score = Infinity;
    Art.PLACES.forEach(function (p) {
      var b = view.L.at[p.id], dx = b.x - a.x, dy = b.y - a.y, along = dx * way[0] + dy * way[1], off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
      if (p.id === from || along < 6 || off > along * 2.2) return;
      if (along + off * 1.6 < score) { score = along + off * 1.6; best = p.id; }
    });
    if (best) { dom.buttons[best].focus(); select(best, false); }
  }

  // ---- Open and close ---------------------------------------------------------------------------------

  /**
   * @param {boolean} [fromFan] opened from the SiegelinQ fan, so the left flank returns there.
   * @param {{x: number, y: number, s: number}} [corner] opened from the corner map: straight to the local map of where Bob stands.
   *   Bob's place on the corner map in client px, and its scale in CSS px per map px, for the page to grow from.
   */
  function open(fromFan, corner) {
    if (opened || !hooks) return false;
    var no = hooks.blocked();
    if (no) { if (no !== true && hooks.banner) hooks.banner(no); return false; }
    var run = hooks.getRun();
    if (!run) return false;
    if (!dom) build();
    fetchBob();
    sync(run);
    opened = true;
    viaFan = fromFan === true;
    opener = document.activeElement;
    selected = null;
    trip = null;
    dom.root.hidden = false;
    document.body.classList.add('cpm-open');
    shut(document.body, [dom.root, document.querySelector('.sn-root'), document.getElementById('cmToast'), (dockParts()[0] || {}).parentNode]);
    hooks.onOpen();
    var m = recall(run.token), before = m.seen, first = !m.unfolded;
    read(run);
    if (corner && Local && openNear(run, corner)) return true;
    refit();
    var changed = before ? Art.PLACES.map(function (p) { return p.id; }).filter(function (id) { return before[id] && before[id] !== look(view.places[id]); }) : [];
    select(view.places[run.area] ? run.area : 'wildlands', false);
    dom.buttons[selected].focus({ preventScroll: true });
    m.seen = {};
    Art.PLACES.forEach(function (p) { m.seen[p.id] = look(view.places[p.id]); });
    m.unfolded = true;
    keep();
    timers.push(setTimeout(ponder, 700));
    dom.root.classList.remove('is-in');
    if (calm()) { paint(); return true; }
    if (first) unfold();
    else {
      dom.root.classList.add('is-in');
      if (changed.length) play({ kind: 'change', ids: changed, before: before, ms: CHANGE_MS, wait: 180 });
      else paint();
    }
    return true;
  }

  /** While the world map lies still, the one page that takes long to lay out is worked out a little at a time. */
  function ponder() {
    if (!opened || !Region || !view.L) return;
    var busy = clips.length || inside() || goingOut() || near() || trip;
    if (!busy && Region.ponder({ run: view.run, id: 'wildlands', visited: view.places.wildlands.visited, name: view.places.wildlands.name }, Math.floor(dom.sheet.clientWidth), Math.floor(dom.sheet.clientHeight))) return;
    timers.push(setTimeout(ponder, busy ? 400 : 30));
  }

  /** From the corner map: the local map grows out of it. The pages above it are drawn when somebody goes up to them. */
  function openNear(run, corner) {
    var id = run.interior && Local.isCave(run.interior) ? run.interior : view.places[run.area] ? run.area : null;
    if (!id || !Local.has(run, id)) return false;
    view.L = Art.layout(Math.floor(dom.sheet.clientWidth), Math.floor(dom.sheet.clientHeight)); view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    dom.root.classList.remove('is-in');
    selected = run.area;
    view.home = null;
    if (!turnNear({ id: id }, !!corner.byKey, corner)) { dom.places.hidden = false; return false; }
    return true;
  }

  /** Nothing behind the page can be reached: everything goes inert except `spare` and what holds it. */
  function shut(el, spare) {
    Array.prototype.forEach.call(el.children, function (c) {
      if (spare.indexOf(c) >= 0 || c.inert || /^(SCRIPT|STYLE|LINK)$/.test(c.tagName)) return;
      if (spare.some(function (s) { return s && c.contains(s); })) shut(c, spare);
      else { c.inert = true; c.setAttribute('data-cpm-inert', ''); }
    });
  }

  /** @param {boolean} [quiet] the caller is about to load a new area, so the walk does not resume here. */
  function close(quiet) {
    if (!opened || (trip && !trip.over && !trip.slow)) return;
    opened = false;
    shutPage();
    cancelAnimationFrame(frame); frame = 0; clips = [];
    timers.forEach(clearTimeout); timers = [];
    dom.doors.hidden = true;
    dom.root.classList.remove('is-in', 'is-unfolding', 'is-travelling');
    dom.root.hidden = true;
    document.body.classList.remove('cpm-open');
    Array.prototype.forEach.call(document.querySelectorAll('[data-cpm-inert]'), function (el) { el.inert = false; el.removeAttribute('data-cpm-inert'); });
    // A desktop page is tens of megabytes of canvas beside a live 3D world: hand it back.
    if (view && view.L.w * view.L.h > 700000) drop();
    hooks.dock();
    if (!quiet) hooks.onClose();
    var back = opener && opener !== document.body && opener.getClientRects().length ? opener : document.querySelector('.sn-fab');
    opener = null;
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  function drop() {
    [dom.ground, dom.stage].forEach(function (c) { c.width = c.height = 1; });
    Object.keys(pops).forEach(function (k) { pops[k].canvas.width = pops[k].shade.width = 1; });
    pops = {}; popsKey = ''; if (view) view.painted = '';
    Art.release();
  }

  function read(run) {
    var goal = (hooks.objective && hooks.objective(run)) || null, m = recall(run.token), places = {};
    Art.PLACES.forEach(function (p) { places[p.id] = placeState(run, p.id, m.visited, goal && goal.id); });
    view = { run: run, goal: goal, places: places, L: view && view.L, painted: view && view.painted };
    var text = dom.quest.querySelector('span');
    text.textContent = goal ? goal.text : '';
    dom.quest.hidden = !goal;
    dom.quest.disabled = !(goal && goal.id);
    dom.quest.setAttribute('aria-label', goal ? 'Next: ' + goal.text + (goal.id ? ' Show ' + places[goal.id].name + ' on the map.' : '') : '');
    Art.PLACES.forEach(function (p) {
      var s = places[p.id], b = dom.buttons[p.id];
      b.querySelector('.cpm-tag').textContent = s.name;
      b.setAttribute('aria-label', spoken(s));
      b.dataset.kind = s.kind;
      b.classList.toggle('is-here', s.here);
      b.classList.toggle('is-next', s.next && !s.here);
      b.style.setProperty('--cpm-el', s.hub ? '#e6b84e' : 'var(--' + s.element + ')');
    });
  }

  // ---- Fitting and painting -----------------------------------------------------------------------------

  function refit() {
    if (!view) return;
    var there = Region && Region.isOpen(), low = Local && Local.there();
    if (low && Camera.moving() && view.dive.over) Camera.finish();   // between two local maps: straight to the one ahead
    if (low) Local.refit();
    if (there) {
      // Turned in the middle of a move: both its ends are laid out again and it goes on from where it was.
      if (Region.moving() && dom.sheet.clientWidth > 40) { fitWorld(); Region.refit(island(Region.id())); } else Region.refit();
    }
    if (low && Camera.moving()) Camera.aim(ends(view.dive));
    if (there || low) { if (selected && shotKey !== shotSize()) redrawShot(); return; }   // the world is fitted when it is next seen
    fitWorld();
  }
  function fitWorld() {
    var w = Math.floor(dom.sheet.clientWidth), h = Math.floor(dom.sheet.clientHeight);
    if (w < 40 || h < 40 || !view) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    dpr = Math.min(dpr, Math.max(1, Math.sqrt(5.5e6 / (w * h))));   // keep each canvas well inside iOS's limits
    var L = view.L = Art.layout(w, h), key = [w, h, dpr].join('x') + '|' + Art.PLACES.map(function (p) { return view.places[p.id].kind === 'sealed' ? 0 : 1; }).join('');
    var tag = Math.max(11, Math.min(17, L.size * (L.wide ? .105 : .135)));
    view.dpr = dpr;
    Art.PLACES.forEach(function (p) {
      var s = Art.sizeOf(p.id, L), a = L.at[p.id], b = dom.buttons[p.id], bw = Math.max(46, s * 1.04), up = s * .62, down = s * .17 + tag * 1.6 + 4;
      var foot = a.y - up + Math.max(46, up + down), top = a.y - up;
      // A roof may stand in front of the name above it, but a tap on that name still belongs to that place.
      Art.PLACES.forEach(function (q) {
        var c = L.at[q.id], qs = Art.sizeOf(q.id, L), name = c.y + qs * .17 + tag * 1.6 + 4;
        if (c.y < a.y && name > top && Math.abs(c.x - a.x) < (bw + Math.max(46, qs * 1.04)) / 2) top = Math.min(name, foot - 46);
      });
      b.style.left = (a.x - bw / 2).toFixed(1) + 'px'; b.style.top = top.toFixed(1) + 'px';
      b.style.width = bw.toFixed(1) + 'px'; b.style.height = (foot - top).toFixed(1) + 'px';
    });
    dom.places.style.setProperty('--cpm-tag', tag.toFixed(1) + 'px');
    dom.doors.style.cssText = 'left:' + L.book.x + 'px;top:' + (L.book.y - 3) + 'px;width:' + L.book.w + 'px;height:' + (L.book.h + 9) + 'px';
    if (view.painted !== key) {
      size(dom.ground, w, h, dpr); size(dom.stage, w, h, dpr);
      var g = dom.ground.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      Art.paintGround(g, L, dpr, function (id) { return view.places[id].kind === 'sealed'; }, function (id) {
        var s = Art.sizeOf(id, L), a = L.at[id]; return { x: a.x - s * .5, y: a.y - s * .66, w: s, h: s * .78 + 17 };
      });
      view.painted = key;
      api.paints++;
    }
    var pk = w + 'x' + h + 'x' + dpr;
    if (pk !== popsKey) { pops = {}; popsKey = pk; bobArt = null; }
    nextFlag();
    reroute();
    if (selected && shotKey !== shotSize()) redrawShot();
    paint();
  }
  /** Hangs the goal's flag under its name, or failing that beside it or in its doorway: the first spot that hides no name and no mark. */
  function nextFlag() {
    var id = view.goal && view.goal.id, b = dom.buttons[id], L = view.L;
    dom.next.hidden = !b || view.places[id].here;
    if (dom.next.hidden) return;
    b.appendChild(dom.next);
    var w = dom.next.offsetWidth, h = dom.next.offsetHeight, bw = b.offsetWidth, tag = b.querySelector('.cpm-tag'), name = b.offsetHeight - tag.offsetHeight, taken = [], names = [];
    Art.PLACES.forEach(function (p) {
      var s = view.places[p.id], o = dom.buttons[p.id], t = o.querySelector('.cpm-tag'), z = Art.sizeOf(p.id, L), x = L.at[p.id].x, y = L.at[p.id].y + z * .12;
      if (p.id !== id) names.push([o.offsetLeft + (o.offsetWidth - t.offsetWidth) / 2, o.offsetTop + o.offsetHeight - t.offsetHeight, t.offsetWidth, t.offsetHeight]);
      if (s.kind === 'sealed') taken.push([x - z * .14, y - z * .34, z * .28, z * .28]);
      if (s.rallied) taken.push([x - z * .6, y - z * .54, z * .37, z * .46]); else if (s.kind === 'knight') taken.push([x - z * .5, y - z * .47, z * .3, z * .42]);
      if (s.sigil) taken.push([x + z * .25, y - z * .31, z * .3, z * .3]);
    });
    taken = taken.concat(names);
    function hidden(at) {
      var l = b.offsetLeft + at[0], t = b.offsetTop + at[1], area = l < 2 || l + w > L.w - 2 || t + h > L.h ? 1e4 : 0;
      taken.forEach(function (q) { area += Math.max(0, Math.min(l + w, q[0] + q[2]) - Math.max(l, q[0])) * Math.max(0, Math.min(t + h, q[1] + q[3]) - Math.max(t, q[1])); });
      // Hanging closer to a neighbour's name than to its own, the flag would seem to be the neighbour's.
      var own = Math.max(0, name + 1 - at[1] - h, at[1] - b.offsetHeight) + Math.max(0, (bw - tag.offsetWidth) / 2 - at[0] - w, at[0] - (bw + tag.offsetWidth) / 2);
      names.forEach(function (q) {
        var far = Math.max(0, q[0] - l - w, l - q[0] - q[2]) + Math.max(0, q[1] - t - h, t - q[1] - q[3]);
        if (far < own + 6) area += (own + 6 - far) * 12;
      });
      return area;
    }
    var mid = (bw - w) / 2, side = Math.max(0, (tag.offsetWidth - w) / 2), foot = b.offsetHeight - 1, best = null, least = Infinity;
    [[mid, foot], [mid - side, foot], [mid + side, foot], [(bw + tag.offsetWidth) / 2 + 1, name], [(bw - tag.offsetWidth) / 2 - w - 1, name], [mid, name - h + 1], [mid + side, name - h + 1], [mid - side, name - h + 1]].forEach(function (at) { var a = hidden(at); if (a < least - .5) { least = a; best = at; } });
    dom.next.style.setProperty('--nx', best[0].toFixed(1) + 'px'); dom.next.style.setProperty('--ny', best[1].toFixed(1) + 'px');
  }
  /** Turning the phone moves every place, so a journey under way keeps its progress and gets a new line to follow. */
  function reroute() {
    if (!trip || !trip.route) return;
    trip.route = Art.route(view.L, view.run.area, trip.id);
    var go = clip('travel');
    if (go) go.route = trip.route;
  }
  function size(c, w, h, dpr) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }

  function pop(id, mode) {
    var key = id + '-' + mode;
    return pops[key] || (pops[key] = Art.landmark(id, Art.sizeOf(id, view.L) * view.dpr, mode));
  }
  function put(g, art, x, y, sx, sy, lean, lift) {   // draw a pop-up standing (or half folded) on its hinge, with its cast shadow
    var d = view.dpr, far = lift ? 2.6 : 1;
    g.save(); g.translate(x, y); g.transform(sx, 0, 0, sy, 0, 0);
    g.save(); g.transform(1, 0, -.3, .7, 0, 0); g.globalAlpha *= .3; g.drawImage(art.shade, -(art.ax - art.pad) / d, -(art.ay - art.pad) / d, art.shade.width / d, art.shade.height / d); g.restore();
    g.transform(1, 0, -(lean || 0), 1, 0, 0);
    g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = (lift ? 9 : 5) * d * view.L.u; g.shadowOffsetX = 2.4 * far * d * view.L.u; g.shadowOffsetY = 2 * far * d * view.L.u;
    g.drawImage(art.canvas, -art.ax / d, -art.ay / d, art.w / d, art.h / d);
    g.restore();
  }

  /** One frame of the stage. With no clip running this is the final pose, and nothing asks for another. */
  function paint(now) {
    if (!view || !view.L || !opened || covered()) return;
    var g = dom.stage.getContext('2d'), L = view.L, d = view.dpr, u = L.u, change = clip('change'), rise = clip('unfold'), wob = clip('wobble'), sink = view.sunk, seen = 1 - lying(), go = clip('travel') || (trip && trip.route && { p: 1, route: trip.route });   // landed, waiting for the server
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, L.w, L.h);
    var goal = view.goal && view.places[view.goal.id];
    // Not while the covers are shut: the light would leak out beside them.
    if (goal && seen > .02 && (!rise || rise.p > .8)) { g.save(); g.globalAlpha = rise ? (rise.p - .8) * 5 : seen; lamp(g, L, goal.id); g.restore(); }
    if (selected && !go && !sink) wayTo(g, L);
    if (seen <= .02) return;
    var marks = [];
    Art.PLACES.map(function (p) { return p.id; }).sort(function (a, b) { return L.at[a].y - L.at[b].y; }).forEach(function (id, n) {
      var s = view.places[id], a = L.at[id], w = Art.sizeOf(id, L), x = a.x, y = a.y + w * .12, up = 1, fresh = change && change.ids.indexOf(id) >= 0 ? change.p : 1;
      if (rise) up = spring((rise.p * 1.5 - n * .045 - .2) / .55);
      // A regional page is opening or shutting: its own landmark is over there, the rest lie down or get up.
      if (sink && sink.id === id) { marks.push(function () { faded(s.kind === 'sealed' ? function () { Art.pieces.seal(g, x, y - w * .2, w * .13, id); } : function () { marksOf(g, s, x, y, w, 1, '', 1); }); }); return; }
      if (sink) up = seen;
      if (up <= .02) return;
      var was = fresh < 1 ? String(change.before[id]) : '', opening = was.indexOf('sealed') === 0;
      if (s.kind === 'sealed') {
        put(g, pop(id, 'blank'), x, y - w * .02, .94, .6 * up, -.1);
        if (sink || up > .7) faded(function () { Art.pieces.seal(g, x, y - w * .2, w * .13, id); });
        return;
      }
      if (s.rallied) halo(g, x, y - w * .3, w * .72, .5 * clamp01(up) * (was && was.indexOf('rallied') < 0 ? fresh : 1), pageBox(L));
      if (opening) up = .6 + .4 * spring(fresh);
      var tilt = wob && wob.id === id ? Math.sin(wob.p * Math.PI * 3) * .07 * (1 - wob.p) : 0, held = selected === id && !rise, big = held ? 1.06 : 1;
      put(g, pop(id, s.rallied && !(was && fresh < .35) ? 'lit' : 'open'), x, y, big, big * up, tilt + (opening ? (1 - fresh) * -.1 : 0), held);
      marks.push(function () { faded(function () { marksOf(g, s, x, y, w, sink ? 1 : up, was, fresh); }); });
    });
    // After every landmark, so no neighbour's roof can hide what the player has won.
    marks.forEach(function (draw) { draw(); });
    if (go) journey(g, L, go);
    else if (sink) faded(function () { standing(g, L, 1); });
    else standing(g, L, rise ? clamp01(rise.p * 3 - 2) : 1);
    /** What the page prints on top of the world goes with the names, by one number. */
    function faded(draw) { g.save(); g.globalAlpha = seen; draw(); g.restore(); }
  }
  /** What a realm has given up, in two fixed places: rival's pennant or realm's banner on the left, Sigil on the right. */
  function marksOf(g, s, x, y, w, up, was, fresh) {
    function since(word) { return was && was.indexOf(word) < 0 ? fresh : 1; }
    if (up < .8) return;
    if (s.rallied) Art.pieces.banner(g, x - w * .42, y - w * .5, w * .26, color(s.element), 1 - Math.pow(1 - clamp01(since('rallied') * 1.5), 3));
    else if (s.kind === 'knight') Art.pieces.pennant(g, x - w * .48, y - w * .08, w / 66 * Math.max(.05, spring(since('knight'))), color(s.element));
    var press = s.sigil ? since('sigil') : 0;
    if (press > .25) { g.save(); g.globalAlpha = clamp01((press - .25) * 4); Art.pieces.foil(g, x + w * .4, y - w * .16, w * .165 * (1 + (1 - clamp01((press - .25) / .45)) * 1.6), s.id); g.restore(); }
  }
  /** The sheet a light may fall on. It stops at the page, where the canvas would otherwise cut it. */
  function pageBox(L) { var b = L.book, m = 6 * L.u; return { l: b.x + m, t: b.y + m, r: b.x + b.w - m, b: b.y + b.h - m }; }
  var COLORS = { fire: '#ff501e', earth: '#b48c50', wind: '#96ffb4', water: '#3296ff', ice: '#76e6ff', shadow: '#7832b4', electric: '#ffe63c', metal: '#a0aab4', undead: '#8c78a0', psychic: '#c896ff', poison: '#7ecb4d', light: '#ffe59a' };   // style.css :root, for canvas
  function color(el) { return COLORS[el] || '#e6b84e'; }
  function halo(g, x, y, r, a, page) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,214,110,' + a + ')'); gr.addColorStop(1, 'rgba(255,190,80,0)'); g.fillStyle = gr;
    if (page) { var l = Math.max(page.l, x - r), t = Math.max(page.t, y - r); g.fillRect(l, t, Math.min(page.r, x + r) - l, Math.min(page.b, y + r) - t); } else g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** The light that says where to go next: cut-paper rays behind one place. */
  function lamp(g, L, id) {
    var a = L.at[id], w = Art.sizeOf(id, L), x = a.x, y = a.y - w * .26, page = pageBox(L), i;
    function reach(t) { var c = Math.cos(t), n = Math.sin(t); return Math.min((c > 0 ? page.r - x : x - page.l) / Math.max(.001, Math.abs(c)), (n > 0 ? page.b - y : y - page.t) / Math.max(.001, Math.abs(n))); }
    g.save(); g.translate(x, y);
    for (i = 0; i < 16; i++) {
      // A ray near the edge is a shorter whole ray, not a long one cut off.
      var t = i / 16 * Math.PI * 2, r = Math.min(w * (i % 2 ? .74 : .92), reach(t - .075), reach(t + .075));
      if (r < w * .4) continue;
      g.beginPath(); g.moveTo(Math.cos(t - .09) * w * .3, Math.sin(t - .09) * w * .3); g.lineTo(Math.cos(t - .075) * r, Math.sin(t - .075) * r); g.lineTo(Math.cos(t + .075) * r, Math.sin(t + .075) * r); g.lineTo(Math.cos(t + .09) * w * .3, Math.sin(t + .09) * w * .3); g.closePath(); g.fillStyle = i % 2 ? 'rgba(255,236,170,.75)' : 'rgba(255,205,92,.8)'; g.fill();
    }
    g.restore();
    halo(g, x, y, w * 1.02, .85, page);
  }

  function herePoint(L, id) { var a = L.at[id], w = Art.sizeOf(id, L);
    // In a realm Bob stands at the door, between the banner and the stamp.
    return { x: a.x + w * (id === 'wildlands' ? .5 : id === 'sanctuary' ? .43 : 0), y: a.y + w * .2, h: Math.max(27 * L.u, w * .46) }; }
  function bobSprite(h) { if (!bobArt && bob && bob.complete && bob.naturalWidth) bobArt = Art.sticker(bob, h * view.dpr); return bobArt; }
  function standing(g, L, up) {
    var id = view.run.area;
    if (!L.at[id] || up <= .02) return;
    var p = herePoint(L, id), art = bobSprite(p.h);
    if (art) put(g, art, p.x, p.y, 1, spring(up), 0);
  }
  /** A red-pencil line from Bob to the chosen place. */
  function wayTo(g, L) {
    var s = view.places[selected], r = !s.here && s.kind !== 'sealed' && Art.route(L, view.run.area, selected);
    if (!r) return;
    g.save(); g.lineCap = g.lineJoin = 'round';
    [['#fff8e6', 5.4], ['#d0342c', 2.7]].forEach(function (q) { g.beginPath(); r.pts.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.setLineDash([7 * L.u, 7 * L.u]); g.strokeStyle = q[0]; g.lineWidth = q[1] * L.u; g.stroke(); });
    g.restore();
  }
  function journey(g, L, go) {
    var pts = go.route.pts, len = pts.length - 1, e = go.p < .5 ? 2 * go.p * go.p : 1 - Math.pow(-2 * go.p + 2, 2) / 2, f = e * len, i = Math.min(len - 1, Math.floor(f)), t = f - i;
    var x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, h = herePoint(L, 'fire').h, art = bobSprite(h);
    g.save(); g.lineCap = 'round'; g.beginPath(); for (var k = 0; k <= i; k++) g[k ? 'lineTo' : 'moveTo'](pts[k][0], pts[k][1]); g.lineTo(x, y); g.setLineDash([2, 7 * L.u]); g.strokeStyle = '#fff8e6'; g.lineWidth = 4 * L.u; g.stroke(); g.restore();
    if (!go.route.walk) Art.pieces.glider(g, x, y, L.u * 1.35, Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]));
    if (art) put(g, art, x, go.route.walk ? y - Math.abs(Math.sin(go.p * Math.PI * 7)) * 11 * L.u : y - 3 * L.u, go.route.walk ? 1 : .8, go.route.walk ? 1 : .8, Math.sin(go.p * Math.PI * 14) * .1);
  }

  // ---- Clips: the only thing that asks for frames ----------------------------------------------------------

  /** How far the other landmarks have lain down, 0 to 1: a regional page is opening over them. */
  function lying() { return view && view.sunk ? clamp01(Region.at() / SUNK_BY) : 0; }
  /**
   * Called with every step the opening page takes, either way. The names, the Next flag, the banners, Bob and the landmarks
   * round it are all worked out from how far that page is, so they come and go with it and can be turned round with it.
   */
  function moved() {
    if (!view || !view.sunk) return;
    var k = lying();
    dom.places.style.opacity = (1 - k).toFixed(3);
    if (k !== view.sunk.k) { view.sunk.k = k; paint(); }
  }
  function clip(kind) { return clips.filter(function (c) { return c.kind === kind; })[0] || null; }
  function play(c) {
    c.start = 0; c.p = 0; clips = clips.filter(function (o) { return o.kind !== c.kind; }).concat(c);
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    api.frames++;
    var over = [];
    clips.forEach(function (c) { if (!c.start) c.start = now + (c.wait || 0); c.p = clamp01((now - c.start) / c.ms); if (c.p >= 1) over.push(c); });
    clips = clips.filter(function (c) { return over.indexOf(c) < 0; });
    paint(now);
    over.forEach(function (c) { if (c.done) c.done(); });
    if (clips.length && !frame && opened) frame = requestAnimationFrame(tick);
  }
  /** Finish every running clip now. */
  function hurry() {
    if (Camera) Camera.finish();
    if (Local && Local.there()) Local.hurry();
    if (Region && Region.isOpen()) Region.hurry();
    if (!clips.length) return;
    var over = clips; clips = []; cancelAnimationFrame(frame); frame = 0;
    dom.doors.hidden = true; dom.root.classList.remove('is-unfolding');
    paint();
    over.forEach(function (c) { if (c.done) c.done(); });
  }

  /** The very first time: the covers swing open and the page stands up, back to front. */
  function unfold() {
    dom.doors.hidden = false;
    dom.root.classList.add('is-unfolding');
    play({ kind: 'unfold', ms: UNFOLD_MS, done: function () { dom.doors.hidden = true; dom.root.classList.remove('is-unfolding'); } });
  }

  // ---- Regional pages ---------------------------------------------------------------------------------------------

  function inside() { return !!(Region && Region.isOpen() && !Region.leaving()); }
  /** A page is folding away: whatever is under it has the taps already. */
  function goingOut() { return !!(Region && Region.leaving() || Local && Local.there() && !Local.isOpen()); }
  function leavingFor(id) { return !!(Region && Region.leaving() && Region.id() === id); }
  /** A page lies flat over the world map and nothing of the world shows, so nothing of it is drawn. */
  function covered() { return dom.root.classList.contains('is-covered'); }
  function cover() { view.sunk = null; dom.places.hidden = true; dom.places.style.opacity = ''; dom.root.classList.add('is-covered'); }
  /** Where the tapped landmark stands, and its cutout: the page grows out of it, and shrinks home to it. */
  function island(id) {
    var s = view.places[id], a = view.L.at[id], w = Art.sizeOf(id, view.L), sealed = s.kind === 'sealed', art = pop(id, sealed ? 'blank' : s.rallied ? 'lit' : 'open');
    return { x: a.x, y: a.y + w * .12, w: w, art: art, dpr: view.dpr };
  }
  /** The one landmark the story points at inside this place, when the run says so plainly. */
  function nextSpot(s, run) {
    if (!s.next || s.hub) return null;
    return s.rallied ? (s.temple && s.temple.templeName && !s.sigil ? 'temple' : 'knight') : s.rival && (run.rosterCards || []).length ? 'knight' : null;
  }
  /** The next goal inside one map, as the key of a spot on it, or null. From anywhere else it is the way out towards the goal. */
  function goalIn(run, id) {
    var goal = run && hooks.objective && hooks.objective(run);
    if (!goal || !goal.id) return null;
    if (goal.id === id) return goal.spot || nextSpot(placeState(run, id, [], id), run);
    if (id === 'wildlands') return goal.id;
    // A town's gate or a cave's mouth is only the way there for someone who is inside.
    if (id !== (run.interior || run.area)) return null;
    return !(Local && Local.isCave(id)) ? 'gate' : goal.id === 'wildlands' ? null : 'mouth';
  }
  /** What the flag marks: the goal itself, or the door on the way to it. */
  function wayWords(M) { return view.goal && view.goal.id === M.id ? 'your next goal' : 'the way to your next goal'; }
  /** Open the page behind a place. The slip and the dock are already about it, so Travel works from the first frame. */
  function turnTo(id, byKey) {
    if (!Region || !view || !view.L || inside()) return;
    if (leavingFor(id) && Region.again()) {   // changed his mind on the way out
      pageHead(id); Region.focus(byKey); hooks.dock();
      return;
    }
    hurry();
    pageHead(id);
    if (!calm()) view.sunk = { id: id };
    pageOf(id, { from: island(id), calm: calm(), onSettled: cover, onMove: moved });   // until then the bare islands lie under the unfolding sheet
    paint();   // now, not next frame: the tapped landmark must never be seen twice
    Region.focus(byKey);
    hooks.dock();
  }
  /** The names underneath can still be seen going, but not touched or read out. */
  function pageHead(id) { dom.places.inert = true; dom.root.classList.add('is-region'); dom.q('#cpmTitle').textContent = view.places[id].name; }
  /** The regional page itself. */
  function pageOf(id, o) {
    var s = view.places[id], m = recall(view.run.token), known = m.pages.indexOf(id) >= 0;
    o.sheet = dom.sheet; o.id = id; o.name = s.name; o.first = !known;
    view.nextSpot = null;
    o.onPick = function (key, byKey, again) { spot(key, byKey, again); };
    if (!known) { m.pages.push(id); keep(); }
    // Sealed: the page is told its name and nothing else, so nothing of the run can end up on it.
    if (s.kind === 'sealed') Region.seal(o);
    else {
      o.run = view.run; o.visited = s.visited; o.next = view.nextSpot = id === 'wildlands' && view.goal && view.goal.id !== id ? view.goal.id : nextSpot(s, view.run); o.bob = bobSprite; o.where = hooks.where;
      o.pale = function (n) { return view.places[n].kind === 'sealed'; };   // which neighbours are still bare card: the world map shows as much
      o.onArt = function () { if (Region.chosen()) redrawShot(); };
      Region.enter(o);
    }
  }
  /** Back: the page folds into its island, and the world map stands up round it with the same place chosen. */
  function turnBack() {
    if (!inside()) return;
    if (Local && Local.there()) { Camera.finish(); }
    var id = Region.id(), still = calm();
    // The world map may be drawn for another size of page (the phone was turned) or not at all (opened from the corner map).
    if (!Region.moving()) fitWorld();
    dom.root.classList.remove('is-covered', 'is-region');
    dom.places.hidden = dom.places.inert = false;
    dom.q('#cpmTitle').textContent = 'World Map';
    view.nextSpot = null;
    if (!still) view.sunk = { id: id };
    Region.leave({ from: island(id), calm: still, done: uncover, onMove: moved });
    if (!still) moved();
    select(id, false);
    dom.buttons[id].focus({ preventScroll: true });
  }
  function uncover() {
    dom.places.hidden = dom.places.inert = false; dom.places.style.opacity = '';
    dom.root.classList.remove('is-region', 'is-covered');
    dom.q('#cpmTitle').textContent = 'World Map';
    view.nextSpot = view.sunk = null;
    if (opened) { refit(); hooks.dock(); }
  }
  /** Straight back to the world, with no folding: something else is about to happen. */
  function shutPage() { if (Camera) Camera.finish(); if (Local && Local.there()) { Local.drop(); dom.root.classList.remove('is-local'); } if (!Region || !Region.isOpen()) { if (dom.places.hidden) uncover(); return; } Region.drop(); uncover(); }

  // ---- Local maps ------------------------------------------------------------------------------------------------------------

  function near() { return !!(Local && Local.isOpen()); }
  function within() { return (view.run && view.run.interior) || null; }   // the cave Bob is in: the map opens in no other room
  /**
   * The local map this regional page can open now, as { id, at, label }, or null. A chosen cave opens its own; any other
   * chosen landmark opens this place's map there; with nothing chosen, the page of the place Bob is in opens where he stands.
   */
  function nearFrom() {
    if (!Local || !inside() || near()) return null;
    var id = Region.id(), p = Region.chosen() && Region.info(Region.chosen()), cave = within();
    if (Region.sealed() || !Local.has(view.run, id) || p && p.kind === 'blank') return null;
    if (p) return p.kind === 'cave' ? { id: p.key, label: 'Cave map' } : { id: id, at: p.key, label: 'Local map' };
    if (id !== view.run.area) return null;
    return cave && Local.isCave(cave) ? { id: cave, label: 'Cave map' } : { id: id, label: 'Local map' };
  }
  function nearName(id) { return Local.isCave(id) ? window.CampaignRooms.doors[id].name : view.places[id].name; }
  /**
   * Both ends of the move between two leaves: where the thing they share stands on each, and how large the inner leaf is
   * while it still lies in the outer one. d: { key: on the outer leaf, at: on the inner, over: the outer leaf is a local map too, corner }
   */
  function ends(d) {
    var front = Local.place(d.at), rear, box, o;
    if (d.corner) { box = dom.sheet.getBoundingClientRect(); return { front: front, from: { x: d.corner.x - box.left, y: d.corner.y - box.top }, k: Math.max(.05, d.corner.s / Local.view().s) }; }
    rear = d.over ? Local.under().place(d.key) : Region.place(d.key);
    // A cave starts as small as its mouth; a town's streets start as large as its island.
    o = { front: front, rear: rear, k: Math.max(.1, Math.min(.85, (d.cave ? rear.w * 1.3 : rear.span) / front.span)), w: [rear.w, front.w] };
    return o;
  }
  /** Run the camera from t to `to`. */
  function dive(d, t, to) {
    view.dive = d;
    var e = ends(d), art = e.rear && e.rear.art;
    if (!d.over && !d.corner && art) Region.lift(d.key);
    dom.root.classList.toggle('is-from-corner', !!d.corner);
    Camera.start({ sheet: dom.sheet, t: t, to: to, front: e.front, rear: e.rear, from: e.from, k: e.k, done: landed,
      ready: function (way) { return way || view.dive.over ? Local.ready() : Region.ready(); },
      // The corner map is a piece of the page to the inch, so that very piece grows into its place on it.
      carry: d.corner ? { art: d.corner.art, dpr: d.corner.dpr, w0: d.corner.s, w1: Local.view().s, melt: true } : art ? { art: art, dpr: e.rear.dpr, w0: e.rear.w, w1: e.front.w || e.rear.w, fold: !e.front.w } : null });
  }
  /** The camera has come to rest on a local map (1) or on the regional page (0). */
  function landed(to) {
    dom.root.classList.remove('is-from-corner');
    if (to) {
      dom.root.classList.add('is-local', 'is-covered');
      Local.forget();
      if (Region.isOpen()) Region.lift(null); else below();
    } else if (view.dive && view.dive.over) Local.forget();
    else { Local.drop(); if (Region.isOpen()) { Region.lift(null); cover(); } }
  }
  /** Opened from the corner map: the regional page it belongs to is printed quietly underneath, for Back. */
  function below() { if (opened && !Region.isOpen()) { pageOf(selected, { under: true }); dom.places.hidden = true; dom.root.classList.add('is-region'); } }

  function turnNear(to, byKey, corner) {
    var out = goingOut(), at = to.at === 'knight' || to.at === 'rival' ? 'landmark' : to.at, over = near(), still = calm();
    if (!out || Region.leaving()) hurry();
    var o = { sheet: dom.sheet, run: view.run, id: to.id, name: nearName(to.id), at: at, calm: still, over: over, flat: hooks.flat && hooks.flat(), bob: bobSmall, where: hooks.where, onPick: nearSpot, goal: goalIn(view.run, to.id) };
    var again = out && Camera.moving() && Local.id() === to.id && Local.at() === at;
    if (out && !again) { Camera.finish(); }
    if (!Local.enter(o)) return false;
    if (Region.isOpen()) Region.reach(false);
    if (again) Camera.turn(1);
    else if (still) landed(1);
    else {
      var key = over ? to.id : Region.isOpen() && Region.chosen() || 'bob';   // what was tapped, or Bob where he stands
      dive({ key: key, at: key === 'bob' ? 'bob' : Local.isCave(to.id) ? 'mouth' : at, cave: Local.isCave(to.id), over: over, corner: corner }, 0, 1);
    }
    dom.q('#cpmTitle').textContent = nearName(to.id);
    if (corner) dom.places.hidden = true;
    nearSlip();
    Local.focus(byKey);
    hooks.dock();
    return true;
  }
  /** Up to the regional page, as it was left. */
  function nearBack() {
    var id = Local.id(), byKey = document.activeElement && document.activeElement.classList.contains('clm-spot'), still = calm(), moving = Camera.moving(), d = view.dive;
    // Reached from the Wildlands' own map, a cave still goes up a whole size, to the page it is on, with the cave chosen there.
    var up = view.nearFrom && Local.isCave(id);
    if (up && moving) { Camera.finish(); moving = false; }
    view.nearFrom = false;
    if (!Region.isOpen()) below();
    dom.root.classList.remove('is-local');
    Region.reach(true);
    var held = up ? id : Region.chosen();
    if (still) { Local.drop(); Region.print(); cover(); }
    else {
      Local.leave();
      if (moving && !(d && d.corner)) Camera.turn(0);
      else {
        Camera.finish();
        var cave = Local.isCave(id);
        dive({ key: held || (cave && within() !== id ? id : 'bob'), at: held ? (cave ? 'mouth' : /^(knight|rival)$/.test(held) ? 'landmark' : held) : 'bob', cave: cave }, 1, 0);
      }
    }
    dom.q('#cpmTitle').textContent = view.places[Region.id()].name;
    if (held) spot(held, false); else select(Region.id(), false);
    var b = held && dom.sheet.querySelector('.crm-spot[data-spot="' + held + '"]');
    if (b) b.focus({ preventScroll: true }); else Region.focus(false);
  }
  /** What the slip says of the whole map: how it came to be drawn. */
  function nearSlip() {
    var M = Local.model(), id = Local.id(), cave = Local.isCave(id);
    dom.slip.classList.add('is-plain'); dom.slip.classList.remove('is-error');
    dom.slip.style.setProperty('--cpm-el', cave ? '#8f86a0' : view.places[id].hub ? '#e6b84e' : 'var(--' + view.places[id].element + ')');
    dom.q('.cpm-words h3').textContent = nearName(id);
    dom.q('.cpm-kind').textContent = M.owned ? 'Bought map' : cave ? 'Cave map' : 'Bob’s own map';
    if (id === 'wildlands') dom.q('.cpm-kind').textContent += foundWords(view.run);
    dom.q('.cpm-status').textContent = M.owned ? (M.ink.any ? 'All of it is printed. Brighter ground is where Bob has walked.' : 'All of it is printed. Bob has not walked here yet.')
      : M.blank ? 'Blank paper. It fills in where Bob walks.' : 'Drawn where Bob has walked. The rest is still blank.';
    if (M.goal) dom.q('.cpm-status').textContent += ' The gold flag is ' + wayWords(M) + '.';
    dom.q('.cpm-track').hidden = true;
    failed = false;
    redrawShot();
  }
  function nearSpot(key, byKey, again) {
    if (!near() || trip) return;
    if (again && byKey) { var act = dockParts()[2]; if (act) { act.focus(); return; } }
    var p = Local.choose(key);
    if (!p) { nearSlip(); hooks.dock(); return; }
    dom.slip.classList.remove('is-error');
    dom.q('.cpm-words h3').textContent = p.name; dom.q('.cpm-kind').textContent = p.what + (Local.model().goal && Local.model().goal.key === key ? ' · ' + wayWords(Local.model()) : ''); dom.q('.cpm-status').textContent = p.line;
    failed = false;
    hooks.dock();
    redrawShot();
  }
  /** Bob's cutout at the local map's size; the larger pages keep theirs. */
  function bobSmall(h) { return bob && bob.complete && bob.naturalWidth ? Art.sticker(bob, h * (Local.view() || view).dpr) : null; }

  /** A landmark was tapped, or the open ground between them (null). */
  function spot(key, byKey, again) {
    if (!inside() || trip) return;
    if (again && byKey) { var act = dockParts()[2]; if (act) { act.focus(); return; } }
    var p = Region.choose(key, !calm());
    if (!p) { select(selected, false); return; }
    dom.slip.classList.add('is-plain'); dom.slip.classList.remove('is-error');
    dom.q('.cpm-words h3').textContent = p.name;
    dom.q('.cpm-kind').textContent = p.what + (key === view.nextSpot ? ' · your next goal' : '');
    dom.q('.cpm-status').textContent = p.line;
    dom.q('.cpm-track').hidden = true;
    failed = false;
    hooks.dock();
    redrawShot();
  }
  function redrawShot() {
    if (near()) spotShot(Local.chosen() || Local.model().spots.filter(function (p) { return p.main; })[0].key);
    else if (inside() && Region.chosen()) spotShot(Region.chosen()); else shot(view.places[selected]);
  }
  function spotShot(key) {
    shotKey = shotSize();
    var c = dom.q('.cpm-shot'), w = c.clientWidth || 84, h = c.clientHeight || 84, d = Math.min(2, window.devicePixelRatio || 1), g = c.getContext('2d'), art;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    art = (near() ? Local : Region).shot(key, w * .84, h * .8, d);
    if (!art) return;
    g.shadowColor = 'rgba(43,25,58,.4)'; g.shadowBlur = 5 * d; g.shadowOffsetX = 2 * d; g.shadowOffsetY = 3 * d;
    g.drawImage(art.canvas, w * d / 2 - art.ax, h * .9 * d - art.ay);
  }

  // ---- The slip ------------------------------------------------------------------------------------------------

  function select(id, wobble) {
    if (!view || !view.places[id]) return;
    selected = id;
    Object.keys(dom.buttons).forEach(function (k) { dom.buttons[k].setAttribute('aria-pressed', String(k === id)); });
    var s = view.places[id];
    if (inside() && Region.chosen()) Region.choose(null);
    dom.slip.style.setProperty('--cpm-el', s.hub ? '#e6b84e' : 'var(--' + s.element + ')');
    dom.slip.dataset.kind = s.kind;
    dom.slip.classList.toggle('is-plain', s.hub);
    dom.slip.classList.remove('is-error');
    dom.q('.cpm-words h3').textContent = s.name;
    dom.q('.cpm-kind').innerHTML = s.hub ? (id === 'sanctuary' ? 'The heart of the realms' : 'The land between' + foundWords(view.run)) :
      '<img src="/img/notches/notch-' + esc(s.element) + '.webp" alt="" width="18" height="18">' + esc(title(s.element)) + ' realm' + (s.next ? ' · your next goal' : '');
    dom.q('.cpm-status').textContent = statusWords(s, view.run);
    var steps = s.hub ? [] : [['Rival', s.rival || s.rallied, 'M4 21V3l14 5.5L4 14'], ['Knight', s.rallied, 'M3 3h18M5 3v18l7-5 7 5V3'],
      ['Sigil', s.sigil, 'M12 2l2.6 3 3.9-.6.6 3.9 3 2.7-2 3.4 1 3.8-3.8 1L15 22.4 12 20l-3 2.4-2.3-3.2-3.8-1 1-3.8-2-3.4 3-2.7.6-3.9 3.9.6z']];
    dom.q('.cpm-track').hidden = s.hub;
    dom.q('.cpm-track').innerHTML = steps.map(function (t) { return '<li class="' + (t[1] ? 'is-done' : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + t[2] + '"/></svg>' + t[0] + '<span class="cpm-sr">' + (t[1] ? ': done' : ': not yet') + '</span></li>'; }).join('');
    failed = false;
    hooks.dock();
    shot(s);
    if (wobble && s.kind !== 'sealed' && !calm()) play({ kind: 'wobble', id: id, ms: 420 });
    else paint();
  }
  function shotSize() { var c = dom.q('.cpm-shot'); return [c.clientWidth, c.clientHeight, window.devicePixelRatio].join('x'); }
  /** The chosen place again, larger, on its own scrap of paper. */
  function shot(s) {
    shotKey = shotSize();
    var c = dom.q('.cpm-shot'), w = c.clientWidth || 84, h = c.clientHeight || 84, d = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    var fit = Math.min(w * .86, h * .84), art = Art.landmark(s.id, fit * d, s.kind === 'sealed' ? 'blank' : s.rallied ? 'lit' : 'open'), g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    if (s.rallied) halo(g, w / 2, h * .55, w * .6, .7);
    g.shadowColor = 'rgba(43,25,58,.4)'; g.shadowBlur = 5 * d; g.shadowOffsetX = 2 * d; g.shadowOffsetY = 3 * d;
    g.drawImage(art.canvas, w / 2 - art.ax / d, h * .9 - art.ay / d, art.w / d, art.h / d);
    g.shadowColor = 'transparent';
    if (s.kind === 'sealed') Art.pieces.seal(g, w * .5, h * .6, fit * .17, s.id);
    if (s.rallied) Art.pieces.banner(g, w / 2 - fit * .42, h * .9 - fit * .52, fit * .24, color(s.element), 1);
    else if (s.kind === 'knight') Art.pieces.pennant(g, w / 2 - fit * .48, h * .9 - fit * .06, fit / 66, color(s.element));
    if (s.sigil) Art.pieces.foil(g, w / 2 + fit * .4, h * .9 - fit * .16, fit * .17, s.id);
  }
  function say(text, bad) { dom.q('.cpm-status').textContent = text; dom.slip.classList.toggle('is-error', !!bad); }

  // ---- Travel ----------------------------------------------------------------------------------------------------

  /** The place Bob is standing in: chosen when the page opens, and what Back returns to. */
  function home() { return view.places[view.run.area] ? view.run.area : 'wildlands'; }

  /** A cave chosen on the Wildlands' own local map. */
  function nearCave() { var p = Local.chosen() && Local.info(Local.chosen()); return p && p.kind === 'cave' ? p.key : null; }

  /**
   * On the map of a cave Bob is not in, where he is instead; else ''. The place chosen underneath is the Wildlands, where he
   * may well be, so without this the dock would answer for the Wildlands. From another realm it offers the journey, as elsewhere.
   */
  function awayFrom() {
    var id = near() && Local.id(), door = Local && Local.isCave(id) && window.CampaignRooms.doors[id], room = within(), run = view.run;
    if (!door || Local.model().bob || run.area !== door.area) return '';
    var in_ = room && (window.CampaignRooms.doors[room] || (run.rooms || []).filter(function (r) { return r.id === room; })[0]);
    return 'Bob is not in ' + door.name + '. He is ' + (room ? 'in ' + (in_ && in_.name || 'another room') : 'outside, in ' + view.places[door.area].name.replace(/^The /, 'the ')) + '.';
  }

  /** What the dock's flanks say and do right now. `off`: nothing to do, but pressing it still explains. */
  function flanks() {
    var s = view.places[selected], to = nearFrom();
    var left = trip ? { icon: '\u2715', label: 'Close', off: !trip.slow, aria: trip.slow ? 'Close the map. Bob will still arrive.' : 'Close. Not until Bob arrives.' }
      : near() ? { icon: '\u25C7', label: 'Region map', aria: 'Region map: ' + view.places[Region.isOpen() ? Region.id() : selected].name }
      : inside() ? { icon: '\u2295', label: 'World map', aria: 'World map' }
      : viaFan ? { icon: '\u2756', label: 'Menu', aria: 'Back to the SiegelinQ menu' } : { icon: '\u2039', label: 'Adventure', aria: 'Back to the adventure' };
    var right = trip ? (clip('travel') ? { icon: '\u00BB', label: 'Skip', aria: 'Skip the journey' } : { icon: '\u2026', label: 'Travelling', idle: true, off: true, aria: 'Travelling to ' + view.places[trip.id].name })
      : failed ? { icon: '\u21BB', label: 'Try again', gold: true, aria: 'Try again: travel to ' + s.name }
      : near() && nearCave() ? { icon: '\u25C8', label: 'Cave map', gold: true, aria: 'Open the map of ' + nearName(nearCave()) }
      : near() && Local.model().bob ? { icon: '\u25C9', label: 'Find Bob', aria: 'Show where Bob is' }
      : awayFrom() ? { icon: '\u25C9', label: 'Not here', idle: true, off: true, aria: awayFrom() }
      : to ? { icon: '\u25C8', label: to.label, gold: true, aria: 'Open the ' + (to.label === 'Cave map' ? 'map' : 'local map') + ' of ' + nearName(to.id) }
      : within() && s.go !== 'none' ? { icon: '\u25C9', label: 'Inside', idle: true, off: true, aria: 'Step outside before you travel' }
      : s.go === 'travel' ? { icon: '\u21E2', label: 'Travel', gold: true, aria: 'Travel to ' + s.name }
      : s.go === 'road' ? { icon: '\u21E2', label: 'Show road', gold: true, aria: 'Show the road to ' + s.name }
      : s.go === 'none' ? { icon: '\u25C6', label: 'Sealed', idle: true, off: true, aria: s.name + ' is sealed' }
      : inside() ? { icon: '\u25C9', label: 'You’re here', idle: true, off: true, aria: 'You are in ' + s.name + ' already' }
      : { icon: '\u2026', label: 'Pick a place', idle: true, off: true, aria: 'Pick a place on the map' };
    return { left: left, right: right };
  }

  /** Left flank. One size up, as its words say; from the world map, to the menu it was opened from or the adventure. The shield closes from any size. */
  function back() {
    if (trip) { hurry(); if (trip && trip.slow) close(); return; }
    if (near()) { nearBack(); return; }
    if (inside()) { turnBack(); return; }
    var fan = viaFan;
    close();
    if (fan && hooks.openFan) hooks.openFan();
  }

  /** Right flank. */
  function act() {
    if (trip) { hurry(); return; }
    if (!view || !selected) return;
    var s = view.places[selected], run = view.run, to = !failed && nearFrom(), held = dom.sheet.contains(document.activeElement), byKey = held && /^c[rl]m-spot$/.test(document.activeElement.className);
    if (near() && nearCave()) { var cave = nearCave(); turnNear({ id: cave }, byKey); view.nearFrom = true; hooks.dock(); return; }
    if (near() && Local.model().bob) { Local.find(); return; }
    if (awayFrom()) { say(awayFrom()); return; }
    if (to) { view.nearFrom = false; turnNear(to, byKey); return; }
    if (within() && s.go !== 'none') { say('Bob is inside. Step outside before you travel.'); return; }
    if (s.go === 'stay' && inside()) { say('You are here. Go back to the world map to pick another place.'); return; }
    if (s.go === 'stay') { say('Tap a place on the map to see the way there.'); return; }
    if (s.go === 'none') { say(statusWords(s, run)); return; }
    if (s.go === 'road') {
      var words = (run.area === 'wildlands' ? '' : run.area === 'sanctuary' ? 'Take the south gate to the Wildlands. ' : 'Head back to the Wildlands. ') + ROAD_WORDS[s.id];
      close();
      if (hooks.banner) hooks.banner(words);
      return;
    }
    if (inside() || goingOut()) { shutPage(); select(s.id, false); if (held) dom.buttons[s.id].focus({ preventScroll: true }); }   // the hop is drawn on the world map
    var mine = trip = { id: s.id, run: null, moved: false, over: false, slow: false };
    failed = false;
    dom.root.classList.add('is-travelling');
    say('On the way to ' + s.name + '.');
    timers.push(setTimeout(function () { if (trip === mine) { mine.slow = true; hooks.dock(); say('The road is slow today. You can close the map; Bob will still arrive.'); } }, SLOW_MS));
    // The request leaves first: the hop only fills time the server was going to take anyway.
    hooks.travel(s.id).then(function (next) { mine.run = next; arrive(mine); }, function (e) { fail(mine, e); });
    var r = !calm() && Art.route(view.L, run.area, s.id);
    mine.route = r || null;
    if (r) play({ kind: 'travel', route: r, ms: TRAVEL_MS, done: function () { mine.moved = true; arrive(mine); if (trip === mine) hooks.dock(); } });
    else mine.moved = true;
    hooks.dock();
  }
  function arrive(t) {
    if (trip !== t || !t.run || (!t.moved && opened)) return;
    t.over = true;
    if (opened) close(true);
    trip = null;
    hooks.arrive(t.id, t.run);
  }
  function fail(t, e) {
    if (trip !== t) return;
    trip = null;
    clips = clips.filter(function (c) { return c.kind !== 'travel'; });
    // The server's own sentence when it has one; a dropped connection has only the browser's.
    var text = e && e.message && !/^(TypeError|SyntaxError)$/.test(e.name) ? e.message : 'The road is blocked for the moment. Check your connection and try again.';
    if (!opened) { if (hooks.banner) hooks.banner(text); return; }
    dom.root.classList.remove('is-travelling');
    timers.forEach(clearTimeout); timers = [];
    failed = true;
    say(text, true);
    hooks.dock();
    paint();
  }

  var api = window.CampaignPaperMap = {
    goalIn: goalIn,
    /**
     * @param {{getRun: function, blocked: function, objective: function, travel: function, arrive: function,
     *   dock: function, where: function, flat: function, openFan: function, onOpen: function, onClose: function, banner: function}} opts
     *   blocked(): '' when the map may open, true when it may not, or a sentence for Bob to say.
     *   where(id): Bob's spot as { id, x, y } on map id, in map px for a local map (with facing and who is near him), or as shares
     *     of the area for a regional page. flat(): the 3D view is off.
     *   dock(): repaint the flanks from flanks(). openFan(): show the SiegelinQ fan.
     *   travel(id): a promise of the run after moving. arrive(id, run): put Bob there.
     */
    init: function (opts) { hooks = Object.assign(hooks || {}, opts); },
    open: open, close: function () { close(); }, sync: sync,
    isOpen: function () { return opened; },
    flanks: flanks, back: back, act: act, travelling: function () { return !!trip; },
    phaseAllows: function (run) { return !!(run && MOVES[run.phase]); },
    placeState: placeState, redraw: function () { paint(); },
    paints: 0, frames: 0   // counted for the browser check: a page at rest draws nothing
  };
})();
