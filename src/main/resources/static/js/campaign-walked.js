/**
 * The ground Squire Bob has walked, for the paper maps: one bit a tile, one record a place, kept on this device under the
 * run's own token. Both views feed it (campaign-adventure-map.js step()), in the 3D view's tiles, outskirts included, so
 * turning the 3D view off or on never loses ink.
 *
 * It is a convenience and never a rule: full, blocked or damaged storage costs at most the ink. A damaged record is
 * dropped on its own and the others stay. Nothing is written more than once every WAIT ms, and the last steps are
 * written when Bob changes place or the page goes away.
 *
 * Godot: a PackedByteArray per place in the save file.
 */
(function (root) {
  'use strict';
  var TILE = 40, PREFIX = 'sieglingsCampaignWalked:', RUNS = 3, WAIT = 2000;
  var SEES = { wildlands: 7, cave: 4.6, town: 5 };   // how far Bob sees, in tiles: 7 is what the corner map has always used
  var book = null, dirty = false, timer = 0, was = '', stamp = 0;

  function encode(bits) { var s = ''; for (var i = 0; i < bits.length; i++) s += String.fromCharCode(bits[i]); return btoa(s); }
  function decode(text, bytes) {
    var s = atob(text), out = new Uint8Array(bytes);
    if (s.length !== bytes) throw new Error('size');
    for (var i = 0; i < bytes; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function open(token) {
    if (book && book.token === token) return book;
    flush();
    var saved = null, areas = {};
    try { saved = JSON.parse(localStorage.getItem(PREFIX + token) || 'null'); } catch (e) { /* blocked or damaged: start blank */ }
    book = { token: token, areas: areas };
    if (saved && saved.areas && typeof saved.areas === 'object') Object.keys(saved.areas).forEach(function (id) {
      var a = saved.areas[id];
      try { if (a.w > 0 && a.h > 0 && a.w * a.h < 40000) areas[id] = { w: a.w, h: a.h, bits: decode(a.b, Math.ceil(a.w * a.h / 8)) }; } catch (e) { /* this place only */ }
    });
    return book;
  }

  /** Write now. Older runs' records make way, so the store never grows past a few runs. */
  function flush() {
    clearTimeout(timer); timer = 0;
    if (!book || !dirty) return;
    dirty = false;
    var areas = {}, key = PREFIX + book.token;
    Object.keys(book.areas).forEach(function (id) { var a = book.areas[id]; areas[id] = { w: a.w, h: a.h, b: encode(a.bits) }; });
    var text = JSON.stringify({ v: 1, t: Date.now(), areas: areas });
    try { if (!localStorage.getItem(key)) prune(RUNS - 1); localStorage.setItem(key, text); }
    catch (e) { try { prune(0); localStorage.setItem(key, text); } catch (e2) { dirty = true; /* full or blocked: tried again with the next steps, and on leaving */ } }
  }
  function prune(keep) {
    var list = [], i, k, t;
    for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k && k.indexOf(PREFIX) === 0 && k !== PREFIX + book.token) { t = 0; try { t = JSON.parse(localStorage.getItem(k)).t || 0; } catch (e) { /* damaged: goes first */ } list.push([t, k]); } }
    list.sort(function (a, b) { return b[0] - a[0]; }).slice(keep).forEach(function (q) { localStorage.removeItem(q[1]); });
  }

  // ---- Places -------------------------------------------------------------------------------------------

  var pads = {};
  function pad(area) {
    if (area.cave || !root.CampaignWorld3D) return { l: 0, t: 0, r: 0, b: 0 };
    return pads[area.id] || (pads[area.id] = (root.CampaignWorld3D.exploreFor(area) || {}).pad || { l: 0, t: 0, r: 0, b: 0 });
  }
  /** Streets, the open road and caves have maps; a room or a hamlet is one screen and has none. */
  function mapped(area) { return !!(area && (area.cave || !area.indoor && !area.village)); }
  function record(token, area) {
    var p = pad(area), w = Math.ceil((area.width + p.l + p.r) / TILE), h = Math.ceil((area.height + p.t + p.b) / TILE), areas = open(token).areas, a = areas[area.id];
    if (!a || a.w !== w || a.h !== h) a = areas[area.id] = { w: w, h: h, bits: new Uint8Array(Math.ceil(w * h / 8)) };   // a place rebuilt at another size starts again
    return a;
  }
  function has(a, x, z) { if (x < 0 || z < 0 || x >= a.w || z >= a.h) return false; var i = z * a.w + x; return !!(a.bits[i >> 3] & 1 << (i & 7)); }

  /** Bob stands at x, y (map px). Everything he can see from there is his. */
  function step(token, area, x, y) {
    if (!token || !mapped(area)) return;
    var p = pad(area), px = (x + p.l) / TILE, pz = (y + p.t) / TILE, key = token + '|' + area.id + '|' + Math.floor(px) + ',' + Math.floor(pz);
    if (key === was) return;
    if (was && was.split('|')[1] !== area.id) flush();
    was = key;
    var a = record(token, area), r = SEES[area.cave ? 'cave' : area.id === 'wildlands' ? 'wildlands' : 'town'], tx, tz, i, fresh = false;
    for (tz = Math.floor(pz - r); tz <= pz + r; tz++) for (tx = Math.floor(px - r); tx <= px + r; tx++) {
      if (tx < 0 || tz < 0 || tx >= a.w || tz >= a.h || Math.hypot(tx + .5 - px, tz + .5 - pz) > r) continue;
      i = tz * a.w + tx;
      if (a.bits[i >> 3] & 1 << (i & 7) || area.cave && !inSight(area.cave, x, y, (tx + .5) * TILE, (tz + .5) * TILE)) continue;
      a.bits[i >> 3] |= 1 << (i & 7); fresh = true;
    }
    if (!fresh) return;
    stamp++;
    dirty = true;
    if (!timer) timer = setTimeout(flush, WAIT);
  }
  /** Rock hides what is behind it. The wall itself is seen, to about one tile deep. */
  function inSight(cave, x0, y0, x1, y1) {
    var n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 16), i;
    for (i = 1; i <= n; i++) if (root.CampaignCaves.field(cave, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) > 34) return false;
    return true;
  }

  root.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  root.CampaignWalked = {
    TILE: TILE, step: step, flush: flush, pad: pad, mapped: mapped, PREFIX: PREFIX,
    /** Goes up by one whenever new ground is inked: a drawing made at the same number is still true. */
    stamp: function () { return stamp; },
    /** What is known of one place: { w, h, has(tx, tz), any }. Tiles count from the outskirts' corner. */
    of: function (token, area) { var a = record(token, area); return { w: a.w, h: a.h, any: a.bits.some(function (b) { return b; }), has: function (x, z) { return has(a, x, z); } }; }
  };
})(window);
