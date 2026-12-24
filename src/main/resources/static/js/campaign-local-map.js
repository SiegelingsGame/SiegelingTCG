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
  var RANK = { landmark: 10, arena: 10, mouth: 10, signpost: 10, temple: 9, sanctuary: 9, realm: 9, gate: 8, caravan: 8, shop: 7, provisions: 7, person: 7, wild: 6, thing: 7, chest: 6, broker: 6, trader: 6, forge: 6, cave: 6, lodge: 5, home: 4, village: 4 };
  var REACH = 30;   // a finger this close to a drawing or its name means it
  var dom = null, page = null, jobs = [], frame = 0;
  /* While the camera moves between two local maps (the Wildlands' and a cave's) the one it leaves, or could turn back to. */
  var other = null, leaving = false;

  function mount(sheet) {
    if (dom && dom.sheet === sheet) return;
    if (dom) dom.root.remove();
    var root = document.createElement('div');
    root.className = 'clm'; root.hidden = true;
    root.innerHTML = '<div class="clm-scroll" tabindex="-1"><div class="clm-map"><canvas aria-hidden="true"></canvas><div class="clm-spots" role="group"></div></div></div>';
    sheet.insertBefore(root, sheet.querySelector('.cpm-doors'));
    dom = { sheet: sheet, root: root, scroll: root.firstChild, map: root.querySelector('.clm-map'), canvas: root.querySelector('canvas'), spots: root.querySelector('.clm-spots') };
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
  /** Turn back to the map the camera was leaving. */
  function swap() {
    if (!other) return;
    var was = other; stash();
    dom = was.dom; page = was.page; jobs = was.jobs; dom.root.inert = false; dom.root.classList.remove('is-leaving'); ask();
  }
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
    name(); buttons();
    jobs = Art.steps(dom.canvas.getContext('2d'), M, V);
    if (M.bob) page.bobH = Math.max(30, Math.min(46, 160 * s));
    if (M.goal) jobs.push(function () { Art.flag(dom.canvas.getContext('2d'), M, V); });
    if (M.bob) jobs.push(function () { Art.bob(dom.canvas.getContext('2d'), M, V, o.bob && o.bob(page.bobH), page.bobH); });
    jobs.push(function () { api.paints++; });
    return true;
  }

  // ---- Names: the important ones first, and a name with no room of its own stays off the paper ------------------------

  var pencil = null;
  function measure(text, px) { if (!pencil) pencil = Book.canvas(1, 1).getContext('2d'); pencil.font = '800 ' + px + 'px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif'; return pencil.measureText(text).width; }
  function hits(a, b, m) { return a.x < b.x + b.w + m && a.x + a.w > b.x - m && a.y < b.y + b.h + m && a.y + a.h > b.y - m; }
  function name() {
    var M = page.M, V = page.V, at = page.at = {}, tags = [], bob = null, tag = page.tag;
    M.spots.forEach(function (p) {
      var w = Math.max(16, Art.wide(p, V.s)), x = p.x * V.s + V.ox, y = p.y * V.s + V.oy, c = Art.piece(M, p), tall = !c ? 26 : c.landmark ? w * .92 : w * (c.box[3] - c.box[1] - 22) / c.units;
      if (!c) { w = 34; y += 13; }   // a meadow or a pond is its own drawing
      at[p.key] = { x: x, y: y, box: { x: x - w / 2, y: y - tall, w: w, h: tall + 4 } };
    });
    // What shows first should be readable first: there a name keeps inside the window its drawing is in.
    var open = aim(page.opts.at), shown = { x: open[0], y: open[1], w: page.view[0], h: page.view[1] };
    function inView(a) { return a.x > shown.x + 8 && a.x < shown.x + shown.w - 8 && a.y > shown.y + 8 && a.y < shown.y + shown.h - 8; }
    if (M.bob) { var bx = M.bob.x * V.s + V.ox, by = M.bob.y * V.s + V.oy; bob = { x: bx - 17, y: by - 40, w: 34, h: 54 }; }
    M.spots.slice().sort(function (a, b) { return (RANK[b.kind] || 3) - (RANK[a.kind] || 3); }).forEach(function (p) {
      var a = at[p.key], b = a.box, w = measure(p.name, tag) + tag * 1.1 + 4, h = Math.round(tag * 1.6 + 3), best = null, least = Infinity;
      [[a.x - w / 2, b.y + b.h + 1], [a.x - w / 2, b.y - h - 1], [b.x + b.w + 1, a.y - h], [b.x - w - 1, a.y - h], [a.x - 8, b.y + b.h + 1], [a.x - w + 8, b.y + b.h + 1], [a.x - 8, b.y - h - 1], [a.x - w + 8, b.y - h - 1]].forEach(function (q, n) {
        var f = inView(a) ? shown : { x: 0, y: 0, w: V.w, h: V.h }, t = { x: Math.max(f.x + 3, Math.min(f.x + f.w - w - 3, q[0])), y: Math.max(f.y + 3, Math.min(f.y + f.h - h - 3, q[1])), w: w, h: h }, cost = n * .6;
        if (tags.some(function (z) { return hits(t, z, 2); })) return;
        if (Math.abs(t.x - q[0]) > w * .45) cost += 8;
        M.spots.forEach(function (o) { if (hits(t, at[o.key].box, -3)) cost += o === p ? 3 : (RANK[o.kind] || 3) > 5 ? 9 : 5; });
        if (bob && hits(t, bob, 0)) cost += 14;
        if (cost < least) { least = cost; best = t; }
      });
      if (best && least < 26) { a.tag = best; tags.push(best); }
    });
  }

  function buttons() {
    var M = page.M, had = document.activeElement && document.activeElement.dataset && document.activeElement.classList.contains('clm-spot') ? document.activeElement.dataset.spot : null;
    dom.spots.setAttribute('aria-label', 'Local map of ' + page.name + '. ' + (M.owned ? 'Bob bought this map: all of it is printed' : M.blank ? 'Blank paper so far' : 'Drawn where Bob has walked') + (M.bob ? ', and Bob is here' : '') + '. Arrow keys move between ' + M.spots.length + (M.spots.length === 1 ? ' place.' : ' places.'));
    dom.spots.textContent = ''; dom.spots.style.setProperty('--cpm-tag', page.tag.toFixed(1) + 'px');
    M.spots.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (p) {
      var a = page.at[p.key], b = document.createElement('button'), z = a.box, w = Math.max(44, z.w), h = Math.max(44, z.h), l = z.x + z.w / 2 - w / 2, t = z.y + z.h - h;
      b.type = 'button'; b.className = 'clm-spot'; b.dataset.spot = p.key; b.dataset.kind = p.kind;
      b.setAttribute('aria-label', p.name + '. ' + p.what + '. ' + p.line); b.setAttribute('aria-pressed', String(page.chosen === p.key));
      b.style.cssText = 'left:' + l.toFixed(1) + 'px;top:' + t.toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) + 'px';
      if (a.tag) { var e = document.createElement('span'); e.className = 'cpm-tag clm-tag'; e.textContent = p.name; e.style.cssText = 'left:' + (a.tag.x - l).toFixed(1) + 'px;top:' + (a.tag.y - t).toFixed(1) + 'px;width:' + a.tag.w.toFixed(1) + 'px;height:' + a.tag.h + 'px'; b.appendChild(e); }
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
  function centre(key, smooth) { var q = aim(key, smooth); dom.scroll.scrollTo({ left: q[0], top: q[1], behavior: smooth ? 'smooth' : 'instant' }); }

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
    enter: enter, leave: leave, swap: swap, forget: forget, drop: drop, place: place,
    /** Is its ground printed, so that it can be shown? */
    ready: function () { return !page || !jobs.some(function (j) { return j.ground; }); },
    choose: choose, info: info, step: step, focus: focus, shot: shot,
    hurry: function () { if (page && jobs.length) finish(); },
    refit: function () { if (other) { forget(); } if (!page) return; if (page.view[0] === Math.floor(dom.scroll.clientWidth) && page.view[1] === Math.floor(dom.scroll.clientHeight)) return; if (!fit()) return; centre(page.chosen); choose(page.chosen); finish(); },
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
