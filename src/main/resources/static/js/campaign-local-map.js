/**
 * The local map: the third leaf of Bob's atlas, after the world and the regional page. One town, the Wildlands or a cave.
 *
 * campaign-paper-map.js owns the book, the slip and the dock, as it does for the regional page. This file fits the paper
 * to the sheet, sets the names, and answers taps; campaign-local-map-art.js reads the place and draws it.
 *
 * A place too large to read in one piece lies in an ordinary scrolling box and opens centred on Bob, or on the landmark it
 * was opened from. Everything is drawn once; at rest nothing asks for a frame.
 *
 * Godot: a ScrollContainer with one baked TextureRect and a Button per spot.
 */
(function () {
  'use strict';
  var Art = window.CampaignLocalMapArt, Book = window.CampaignPaperMapArt, Region = window.CampaignRegionMap;
  if (!Art || !Book) return;

  /* The least CSS px per map px at which a place can still be read, and the most that is any use. */
  var READ = { town: [.18, .46], city: [.25, .52], wild: [.135, .26], cave: [.34, .9] };
  var RANK = { landmark: 10, arena: 10, mouth: 10, signpost: 10, temple: 9, sign: 9, gate: 8, caravan: 8, shop: 7, provisions: 7, person: 7, wild: 6, thing: 7, chest: 6, broker: 6, trader: 6, forge: 6, cave: 6, village: 5.5, lodge: 5, hovel: 4.5, meadow: 4, pond: 4, home: 3 };
  var REACH = 30;   // a finger this close to a drawing or its name means it
  var dom = null, page = null, jobs = [], frame = 0;
  /* While the camera moves between two local maps (the Wildlands' and a cave's) the one it leaves, or could turn back to. */
  var other = null, leaving = false;

  function mount(sheet) {
    if (dom && dom.sheet === sheet) return;
    if (dom) dom.root.remove();
    var root = document.createElement('div');
    root.className = 'clm'; root.hidden = true;
    root.innerHTML = '<div class="clm-scroll" tabindex="-1"><div class="clm-map"><canvas aria-hidden="true"></canvas><div class="clm-spots" role="group"></div></div></div><i class="clm-way" aria-hidden="true" hidden><svg viewBox="0 0 24 24" width="24" height="24"><path d="M8 19V5" stroke="#fffaf0" stroke-width="2.6" stroke-linecap="round"/><path d="M9 5l10 4-10 4z" fill="#ffcf3e"/></svg></i>';
    sheet.insertBefore(root, sheet.querySelector('.cpm-doors'));
    dom = { sheet: sheet, root: root, scroll: root.firstChild, map: root.querySelector('.clm-map'), canvas: root.querySelector('canvas'), spots: root.querySelector('.clm-spots'), way: root.querySelector('.clm-way') };
    dom.scroll.addEventListener('scroll', way, { passive: true });
    dom.map.addEventListener('click', function (ev) {
      if (!page) return;
      var b = ev.target.closest && ev.target.closest('.clm-spot'), key = b ? b.dataset.spot : nearest(ev);
      page.opts.onPick(key, ev.detail === 0, key !== null && key === page.chosen);
    });
  }
  /** The named thing nearest the finger. Targets stand close together here, so the closest wins, not the one on top. */
  function nearest(ev) {
    var r = dom.map.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, best = null, least = REACH;
    page.M.spots.forEach(function (p) {
      var a = page.at[p.key], d = a.tag && !gap(a.tag, x, y) ? -1 : gap(a.box, x, y), c = Math.hypot(x - a.x, y - (a.box.y + a.box.h / 2)) * .01;
      if (d + c < least) { least = d + c; best = p.key; }
    });
    return best;
  }
  function gap(b, x, y) { return Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)); }

  /**
   * Open one place.
   * @param o { sheet, run, id, name, at: a spot's key to open on, calm, flat, bob(h), where(), onPick(key, byKeyboard, again) }
   */
  function enter(o) {
    // Turned round before the page had folded away: it is still here, printed and chosen as it was.
    if (page && leaving && page.id === o.id && page.opts.at === o.at) { leaving = false; dom.root.inert = false; dom.root.classList.remove('is-leaving'); ask(); return true; }
    if (o.over && page) { stash(); dom = null; }
    else drop();
    mount(o.sheet);
    page = { id: o.id, name: o.name, opts: o, chosen: null };
    dom.root.hidden = false; dom.root.dataset.place = o.id;
    if (!fit()) { drop(); return false; }
    centre(o.at);
    dom.root.classList.toggle('is-in', !!o.calm);   // reduced motion: a short fade in place of the camera
    if (o.calm) finish(); else ask();
    return true;
  }

  // ---- Two at once ---------------------------------------------------------------------------------------------------------

  function stash() { cancelAnimationFrame(frame); frame = 0; dom.root.inert = true; dom.root.classList.add('is-leaving'); other = { dom: dom, page: page, jobs: jobs }; page = null; jobs = []; }
  /** The camera has arrived: only the map in front of the player is kept. */
  function forget() { if (other) { other.dom.canvas.width = other.dom.canvas.height = 1; other.dom.root.remove(); other = null; } }

  /**
   * Where a named thing, or Bob ('bob'), stands on the page as it shows now, for the camera: { x, y, w, named } in sheet px.
   * A thing this map does not show gives the middle of the page and no width: nothing is told by it.
   */
  function place(key) {
    var a = key === 'bob' ? page.M.bob && { x: page.M.bob.x * page.V.s + page.V.ox, y: page.M.bob.y * page.V.s + page.V.oy + page.bobH * .13 } : page.at[key], p = key !== 'bob' && info(key), ox = dom.root.offsetLeft, oy = dom.root.offsetTop;
    if (!a) return { el: dom.root, names: dom.spots, x: ox + page.view[0] / 2, y: oy + page.view[1] / 2, w: 0, span: page.M.crop.w * page.V.s };
    return { el: dom.root, names: dom.spots, x: ox + a.x - dom.scroll.scrollLeft, y: oy + a.y - dom.scroll.scrollTop, w: p ? Art.wide(p, page.V.s) : page.bobH, span: page.M.crop.w * page.V.s };
  }

  function fit() {
    var w = Math.floor(dom.scroll.clientWidth), h = Math.floor(dom.scroll.clientHeight), o = page.opts;
    if (w < 40 || h < 40) return false;
    var spot = Region.doorstep(o.where && o.where(), page.id, { width: 1, height: 1 }), here = spot && spot.id === page.id;
    var M = page.M = Art.model(o.run, page.id, { flat: o.flat, goal: o.goal, bob: here ? { x: spot.px, y: spot.py, facing: spot.facing } : null, near: here ? spot.near : null });
    if (!M) return false;
    var read = READ[M.kind], edge = Math.min(14, w * .03), s = Math.max(read[0], Math.min(read[1], (w - edge * 2) / M.crop.w, (h - edge * 2) / M.crop.h));
    var mw = Math.max(w, Math.round(M.crop.w * s + edge * 2)), mh = Math.max(h, Math.round(M.crop.h * s + edge * 2)), dpr = Math.min(window.devicePixelRatio || 1, 2);
    dpr = Math.min(dpr, Math.max(1, Math.sqrt(3.2e6 / (mw * mh))));
    var V = page.V = { w: mw, h: mh, s: s, ox: (mw - M.crop.w * s) / 2 - M.crop.x * s, oy: (mh - M.crop.h * s) / 2 - M.crop.y * s, dpr: dpr };
    page.view = [w, h];
    dom.canvas.width = Math.round(mw * dpr); dom.canvas.height = Math.round(mh * dpr);
    dom.map.style.width = dom.canvas.style.width = mw + 'px'; dom.map.style.height = dom.canvas.style.height = mh + 'px';
    page.tag = Math.min(w, h) < 340 ? 11 : Math.max(12, Math.min(16, 12 * Math.min(w / 380, h / 420)));
    page.bobH = Math.max(30, Math.min(46, 160 * s));
    name(); buttons();
    jobs = Art.steps(dom.canvas.getContext('2d'), M, V);
    if (M.goal) jobs.push(function () { Art.flag(dom.canvas.getContext('2d'), M, V); });
    if (M.bob) jobs.push(function () { Art.bob(dom.canvas.getContext('2d'), M, V, o.bob && o.bob(page.bobH), page.bobH); });
    jobs.push(function () { api.paints++; });
    return true;
  }

  // ---- Names: the important ones first, and a name with no room of its own stays off the paper ------------------------

  var pencil = null;
  function measure(text, px) { if (!pencil) pencil = Book.canvas(1, 1).getContext('2d'); pencil.font = '800 ' + px + 'px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif'; return pencil.measureText(text).width; }
  function hits(a, b, m) { return a.x < b.x + b.w + m && a.x + a.w > b.x - m && a.y < b.y + b.h + m && a.y + a.h > b.y - m; }
  /** The important ones first, each beside its own drawing. One with nowhere fair to stand is left off the paper; it is still spoken, and the slip says it. */
  function name() {
    var M = page.M, V = page.V, at = page.at = {}, tags = [], tag = page.tag;
    M.spots.forEach(function (p) {
      var w = Math.max(16, Art.wide(p, V.s)), x = p.x * V.s + V.ox, y = p.y * V.s + V.oy, c = Art.piece(M, p), tall = !c ? 26 : c.landmark ? w * .92 : w * (c.box[3] - c.box[1] - (c.units === 48 ? 22 : 28)) / c.units;   // the drawing itself, without the room its box leaves round it
      if (!c) { w = 34; y += 13; }   // a meadow or a pond is its own drawing
      at[p.key] = { x: x, y: y, box: { x: x - w / 2, y: y - tall, w: w, h: tall + 4 } };
    });
    // What shows first should be readable first: there a name keeps inside the window its drawing is in.
    var open = aim(page.opts.at), shown = { x: open[0], y: open[1], w: page.view[0], h: page.view[1] }, walls = Art.walls(M, V, page.bobH), full = V.w * V.h * .167, sum = 0;
    function inView(a) { return a.x > shown.x + 8 && a.x < shown.x + shown.w - 8 && a.y > shown.y + 8 && a.y < shown.y + shown.h - 8; }
    function first(p) { return M.goal && M.goal.key === p.key ? 30 : page.opts.at === p.key ? 20 : RANK[p.kind] || 3; }
    // Among equals, whoever has the closest neighbour goes first: it has the fewest places left to stand.
    M.spots.forEach(function (p) { at[p.key].room = M.spots.reduce(function (n, o) { return o === p ? n : Math.min(n, apart(at[p.key].box, at[o.key].box)); }, 1e9); });
    M.spots.slice().sort(function (a, b) { return first(b) - first(a) || at[a.key].room - at[b.key].room; }).forEach(function (p) {
      var a = at[p.key], b = a.box, words = p.tag || p.name, two = words.length > 14 && Region.wrap(words, tag, 0), f = inView(a) ? shown : { x: 0, y: 0, w: V.w, h: V.h };
      two = two && two.length > 1 && two;
      // First with clear air round it, then as close as it may be.
      if (!place([words], 8) && !(two && place(two, 8)) && !place([words], 0) && !(two && place(two, 0)) && p.kind !== 'hovel') { tag = Math.max(10, tag - 2); place([words], 0); a.small = tag; tag = page.tag; }   // the last resort is a smaller hand
      function place(lines, air) {
        var w = Math.max.apply(null, lines.map(function (s) { return measure(s, tag); })) + tag * 1.1 + 4, h = Math.round(tag * (lines.length > 1 ? 2.7 : 1.6) + 3), mid = a.x - w / 2, low = b.y + b.h + 1, top = b.y - h - 1, side = Math.max(b.y, b.y + b.h - h - 4);
        if (sum + w * h > full) return false;
        return [[mid, low], [a.x - 10, low], [a.x - w + 10, low], [mid, top], [a.x - 10, top], [a.x - w + 10, top], [b.x + b.w + 1, side], [b.x + b.w + 1, b.y], [b.x - w - 1, side], [b.x - w - 1, b.y]].some(function (q) {
          var t = { x: Math.max(f.x + 3, Math.min(f.x + f.w - w - 3, q[0])), y: Math.max(f.y + 3, Math.min(f.y + f.h - h - 3, q[1])), w: w, h: h }, own = apart(t, b);
          // Bob and the goal's flag are walls. And wherever the window has pushed it, a name must still read as its own drawing's: close to it, and closer than to any other.
          if (own > 10 || walls.some(function (z) { return hits(t, z, 4); }) || tags.some(function (z) { return hits(t, z, 2); }) || hits(t, b, -6)) return false;
          if (M.spots.some(function (o) { return o !== p && apart(t, at[o.key].box) <= own + air; })) return false;
          t.lines = lines; a.tag = t; tags.push(t); sum += w * h; return true;
        });
      }
    });
  }
  /** How far apart two boxes are; 0 when they touch. */
  function apart(a, b) { return Math.hypot(Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w), Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h)); }

  function buttons() {
    var M = page.M, had = document.activeElement && document.activeElement.dataset && document.activeElement.classList.contains('clm-spot') ? document.activeElement.dataset.spot : null;
    dom.spots.setAttribute('aria-label', 'Local map of ' + page.name + '. ' + (M.owned ? 'Bob bought this map: all of it is printed' : M.blank ? 'Blank paper so far' : 'Drawn where Bob has walked') + (M.bob ? ', and Bob is here' : '') + '. Arrow keys move between ' + M.spots.length + (M.spots.length === 1 ? ' place.' : ' places.'));
    dom.spots.textContent = ''; dom.spots.style.setProperty('--cpm-tag', page.tag.toFixed(1) + 'px');
    M.spots.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (p) {
      var a = page.at[p.key], b = document.createElement('button'), z = a.box, w = Math.max(44, z.w), h = Math.max(44, z.h), l = z.x + z.w / 2 - w / 2, t = z.y + z.h - h;
      b.type = 'button'; b.className = 'clm-spot'; b.dataset.spot = p.key; b.dataset.kind = p.kind;
      b.setAttribute('aria-label', p.name + '. ' + p.what + '. ' + p.line); b.setAttribute('aria-pressed', String(page.chosen === p.key));
      b.style.cssText = 'left:' + l.toFixed(1) + 'px;top:' + t.toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) + 'px';
      if (a.tag) { var e = document.createElement('span'); e.className = 'cpm-tag clm-tag'; e.textContent = a.tag.lines.join('\n'); e.style.cssText = 'left:' + (a.tag.x - l).toFixed(1) + 'px;top:' + (a.tag.y - t).toFixed(1) + 'px;width:' + a.tag.w.toFixed(1) + 'px;height:' + a.tag.h + 'px'; if (a.small) e.style.fontSize = a.small + 'px'; b.appendChild(e); }
      dom.spots.appendChild(b);
    });
    if (had) { var again = button(had); if (again) again.focus({ preventScroll: true }); }
  }
  function button(key) { return Array.prototype.filter.call(dom.spots.children, function (b) { return b.dataset.spot === key; })[0] || null; }

  /** Where to scroll so that a spot, or Bob, or the one landmark, lies in the middle: [left, top]. */
  function aim(key, smooth) {
    var M = page.M, V = page.V, a = key && page.at[key], main = M.spots.filter(function (p) { return p.main; })[0];
    if (!a && M.kind === 'city' && !smooth) { var W = M.area.walls; if ((W.x1 - W.x0) * V.s < page.view[0] + 40) a = { x: (W.x0 + W.x1) / 2 * V.s + V.ox, y: M.bob ? M.bob.y * V.s + V.oy : (W.y0 + W.y1) / 2 * V.s + V.oy }; }   // the whole city in view, rather than Bob dead centre and a street of it cut off
    if (!a) a = M.bob ? { x: M.bob.x * V.s + V.ox, y: M.bob.y * V.s + V.oy } : main ? page.at[main.key] : { x: V.w / 2, y: V.h / 2 };
    return [Math.max(0, Math.min(V.w - page.view[0], a.x - page.view[0] / 2)), Math.max(0, Math.min(V.h - page.view[1], a.y - page.view[1] * .54))];
  }
  function centre(key, smooth) { var q = aim(key, smooth); page.held = { key: key, x: q[0], y: q[1] }; dom.scroll.scrollTo({ left: q[0], top: q[1], behavior: smooth ? 'smooth' : 'instant' }); way(); }

  /** The goal's flag is on the paper, but maybe not in the window: then the same flag shows on a disc at the window's edge, on its side. */
  function way() {
    if (!page || !page.V || !page.view) return;
    var f = page.M.goal && Art.flagAt(page.M, page.V), w = page.view[0], h = page.view[1], x = f ? f.x - dom.scroll.scrollLeft : 0, y = f ? f.y - 10 - dom.scroll.scrollTop : 0, m = 21, cx = w / 2, cy = h / 2, k;
    dom.way.hidden = !f || x > 4 && x < w - 12 && y > 8 && y < h - 6;
    if (dom.way.hidden) return;
    k = Math.min(1, (cx - m) / (Math.abs(x - cx) || 1), (cy - m) / (Math.abs(y - cy) || 1));
    dom.way.style.transform = 'translate(' + (cx + (x - cx) * k).toFixed(1) + 'px,' + (cy + (y - cy) * k).toFixed(1) + 'px)';
  }
  /** The page has another size: what it was opened at stays in view, or, once it was scrolled, the middle of what was looked at. */
  function hold(was, x, y) {
    var h = page.held;
    if (page.chosen) centre(page.chosen);
    else if (h && Math.abs(h.x - x) < 3 && Math.abs(h.y - y) < 3) centre(h.key);
    else dom.scroll.scrollTo({ left: (x + was.view[0] / 2 - was.V.ox) / was.V.s * page.V.s + page.V.ox - page.view[0] / 2, top: (y + was.view[1] / 2 - was.V.oy) / was.V.s * page.V.s + page.V.oy - page.view[1] / 2, behavior: 'instant' });
    way();
  }

  // ---- Drawing: a few milliseconds a frame until it is done -----------------------------------------------------------------

  function ask() { if (!frame && jobs.length) frame = requestAnimationFrame(tick); }
  function tick() {
    frame = 0; if (!page) return;
    api.frames++;
    // A ground step is cheap to ask for and dear to rasterise, which this clock cannot see: one to a frame.
    var until = performance.now() + 9, job;
    do { job = jobs.shift(); job(); } while (jobs.length && !job.ground && !jobs[0].ground && performance.now() < until);
    if (!jobs.length && page.opts.onSettled) page.opts.onSettled();
    ask();
  }
  function finish() { cancelAnimationFrame(frame); frame = 0; while (jobs.length) jobs.shift()(); if (page.opts.onSettled) page.opts.onSettled(); }

  function drop() {
    cancelAnimationFrame(frame); frame = 0; jobs = []; leaving = false; forget();
    if (dom) { dom.root.hidden = true; dom.root.inert = false; dom.root.classList.remove('is-in', 'is-leaving'); dom.spots.textContent = ''; dom.spots.removeAttribute('aria-label'); dom.canvas.width = dom.canvas.height = 1; }
    page = null;
  }

  /** On the way out: the page outside has the keyboard and the taps from here on. The camera, or the caller, drops it. */
  function leave() { if (!page) return; leaving = true; dom.root.inert = true; dom.root.classList.add('is-leaving'); }

  function info(key) { return page ? page.M.spots.filter(function (p) { return p.key === key; })[0] || null : null; }
  function choose(key) {
    if (!page) return null;
    page.chosen = info(key) ? key : null;
    Array.prototype.forEach.call(dom.spots.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.spot === page.chosen)); });
    return info(key);
  }
  /** Arrow keys: the nearest spot that way. The box scrolls to it by itself, as focus does. */
  function step(way) {
    var el = document.activeElement, from = el && el.classList.contains('clm-spot') ? el.dataset.spot : null, best = null, score = Infinity;
    if (!page) return;
    if (!from) { focus(true); return; }
    var a = page.at[from];
    page.M.spots.forEach(function (p) {
      var b = page.at[p.key], dx = b.x - a.x, dy = b.y - a.y, along = dx * way[0] + dy * way[1], off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
      if (p.key === from || along < 4 || off > along * 2.6) return;
      if (along + off * 1.6 < score) { score = along + off * 1.6; best = p.key; }
    });
    if (best) button(best).focus();
  }
  /** Where the keyboard lands: the spot nearest the middle of what is showing, so nothing scrolls away. By touch, the page itself. */
  function focus(byKey) {
    var x = dom.scroll.scrollLeft + page.view[0] / 2, y = dom.scroll.scrollTop + page.view[1] / 2, best = null, least = Infinity;
    if (byKey) page.M.spots.forEach(function (p) { var a = page.at[p.key], d = p.key === page.opts.at ? -1 : Math.hypot(a.x - x, a.y - y); if (d < least) { least = d; best = p.key; } });
    (best ? button(best) : dom.scroll).focus({ preventScroll: true });
  }

  /** The chosen spot's own drawing, for the slip. */
  function shot(key, w, h, dpr) {
    var p = info(key), c = p && Art.piece(page.M, p); if (!c) return null;
    var bw = c.landmark ? c.units * 1.1 : c.box[2] - c.box[0], bh = c.landmark ? c.units * 1.12 : -c.box[1];
    return Art.sprite(c, Math.min(w / bw, h / bh), dpr, true);
  }

  var api = window.CampaignLocalMap = {
    enter: enter, leave: leave, forget: forget, drop: drop, place: place,
    /** Is its ground printed, so that it can be shown? */
    ready: function () { return !page || !jobs.some(function (j) { return j.ground; }); },
    choose: choose, info: info, step: step, focus: focus, shot: shot,
    hurry: function () { if (page && jobs.length) finish(); },
    refit: function () { if (other) { forget(); } if (!page) return; if (page.view[0] === Math.floor(dom.scroll.clientWidth) && page.view[1] === Math.floor(dom.scroll.clientHeight)) return; var was = { view: page.view, V: page.V }, x = dom.scroll.scrollLeft, y = dom.scroll.scrollTop; if (!fit()) return; hold(was, x, y); choose(page.chosen); finish(); },
    /** Bob's cutout has arrived after the page was drawn: stand him in his ring. */
    stand: function () { if (page && page.M.bob && !jobs.length) Art.bob(dom.canvas.getContext('2d'), page.M, page.V, page.opts.bob && page.opts.bob(page.bobH), page.bobH); },
    find: function () { if (page) centre(null, !page.opts.calm); },
    /** Has this place a local map to open? A sealed realm has none, and nothing here says so of one. */
    has: function (run, id) { if (Art.isCave(id) || id === 'sanctuary' || id === 'wildlands') return true; var l = ((run && run.lands) || []).filter(function (q) { return q.id === id; })[0]; return !!(l && (l.unlocked || l.rallied)); },
    isCave: Art.isCave,
    /** The other map of the two the camera is between, or null. It answers place() as this one does. */
    under: function () { return other && { id: other.page.id, place: function (key) { var was = [dom, page]; dom = other.dom; page = other.page; var q = place(key); dom = was[0]; page = was[1]; return q; } }; },
    at: function () { return page && page.opts.at; },
    isOpen: function () { return !!page && !leaving; }, there: function () { return !!page; }, id: function () { return page && page.id; }, chosen: function () { return page && page.chosen; }, model: function () { return page && page.M; }, view: function () { return page && page.V; },
    paints: 0, frames: 0   // counted for the browser check: a page at rest draws nothing
  };
})();
