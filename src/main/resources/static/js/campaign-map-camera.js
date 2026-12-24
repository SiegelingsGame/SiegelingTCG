/**
 * The atlas's camera between two leaves lying in one sheet: a regional page and the local map inside it, or the Wildlands'
 * map and a cave's. (The world map and a regional page share one drawn coast, so campaign-region-map.js moves those itself.)
 *
 * The whole picture is worked out from one number, `t`: 0 is the page outside, 1 the page inside. Going back is the same
 * number running down, so a move can be stopped, finished or turned round at any point without a jump. Only transforms and
 * opacity change: the two leaves are printed once and nothing is repainted on the way.
 *
 * Godot: a Camera2D over two CanvasLayers and a Tween that can be reversed.
 */
(function () {
  'use strict';
  var IN_MS = 440, OUT_MS = 380, move = null, frame = 0, last = 0;

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function glide(p) { return p * p * (3 - 2 * p); }
  function mid(a, b, e) { return a + (b - a) * e; }

  /**
   * @param o { sheet, t: where to start, to: 0 or 1, front, rear, k, carry, ready(to), done(to) }
   *   front, rear: { el, names, x, y }: a leaf, its names, and where the thing both share stands on it, in sheet px. rear may be null.
   *   k: how large the inner leaf is while it still lies in the outer one.
   *   carry: { art, dpr, w0, w1, fold, melt }: that thing's own cutout, its width on each leaf, fold when the inner leaf does not show it, melt when it is a piece of that leaf.
   *   ready(to): whether the leaf ahead is printed. Until it is, the camera holds back.
   */
  function start(o) {
    finish();
    move = o; last = 0;
    if (o.carry) { o.carry.el = cutout(o.carry); o.sheet.appendChild(o.carry.el); }
    if (o.t === o.to) { over(); return; }
    pose(); ask();
  }
  function cutout(c) {
    var d = c.dpr, pad = 14, el = document.createElement('canvas'), g = el.getContext('2d');
    el.className = 'cmc-carry'; el.setAttribute('aria-hidden', 'true');
    el.width = Math.ceil(c.art.w + pad * 2 * d); el.height = Math.ceil(c.art.h + pad * 2 * d);
    el.style.width = el.width / d + 'px'; el.style.height = el.height / d + 'px';
    g.shadowColor = 'rgba(30,16,44,.5)'; g.shadowBlur = 8 * d; g.shadowOffsetX = 4 * d; g.shadowOffsetY = 5 * d;
    g.drawImage(c.art.canvas, pad * d, pad * d, c.art.w, c.art.h);
    c.ax = c.art.ax / d + pad; c.ay = c.art.ay / d + pad;
    return el;
  }
  function pose() {
    var m = move, e = glide(m.t), f = m.front, r = m.rear || { x: m.from.x, y: m.from.y }, x = mid(r.x, f.x, e), y = mid(r.y, f.y, e), c = m.carry;
    lay(f, x, y, Math.pow(m.k, 1 - e), clamp01((e - .05) / .25), clamp01((e - .7) / .3));
    if (m.rear) lay(r, x, y, Math.min(7, Math.pow(1 / m.k, e)), 1 - clamp01((e - .86) / .14), clamp01(1 - e * 5));
    if (c) {
      var s = mid(c.w0, c.w1, e) / c.w0, flat = c.fold ? clamp01(1 - e * 2.4) : 1;
      if (c.fold) { x = r.x + (x - r.x) * .3; y = r.y + (y - r.y) * .3; }
      c.el.style.transform = 'translate(' + (x - c.ax * s).toFixed(2) + 'px,' + (y - c.ay * s * flat).toFixed(2) + 'px) scale(' + s.toFixed(4) + ',' + (s * flat).toFixed(4) + ')';
      c.el.style.opacity = c.fold ? (flat > .02 ? 1 : 0) : c.melt ? 1 - clamp01((e - .35) / .4) : 1 - clamp01((e - .9) / .1);
    }
  }
  function lay(q, x, y, s, seen, named) {
    var ox = q.el.offsetLeft, oy = q.el.offsetTop, st = q.el.style;
    st.transformOrigin = '0 0'; st.willChange = 'transform,opacity';
    st.transform = 'translate(' + (x - ox - (q.x - ox) * s).toFixed(2) + 'px,' + (y - oy - (q.y - oy) * s).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
    st.opacity = seen.toFixed(3);
    if (q.names) q.names.style.opacity = named.toFixed(3);
  }

  function ask() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0;
    if (!move) return;
    api.frames++;
    // Time moves on by what was shown: a slow frame must not swallow part of the move.
    var dt = last ? Math.min(34, now - last) : 0, m = move; last = now;
    m.t = clamp01(m.t + (m.to ? dt / IN_MS : -dt / OUT_MS));
    if (m.ready && !m.ready(m.to)) m.t = m.to ? Math.min(m.t, .13) : Math.max(m.t, .87);
    if (m.t === m.to) { over(); return; }
    pose(); ask();
  }
  function over() {
    var m = move; move = null;
    cancelAnimationFrame(frame); frame = 0;
    if (!m) return;
    [m.front, m.rear].forEach(function (q) { if (q) { q.el.style.transform = q.el.style.opacity = q.el.style.willChange = q.el.style.transformOrigin = ''; if (q.names) q.names.style.opacity = ''; } });
    if (m.carry) { m.carry.el.remove(); m.carry.el.width = 1; }
    m.done(m.to);
  }
  function finish() { if (move) { move.t = move.to; over(); } }

  var api = window.CampaignMapCamera = {
    start: start, finish: finish,
    /** Turn round where it is. */
    turn: function (to) { if (move && move.to !== to) { move.to = to; last = 0; ask(); } },
    /** The sheet changed size on the way: the same move between the new places. */
    aim: function (o) { if (!move) return; move.front.x = o.front.x; move.front.y = o.front.y; if (move.rear) { move.rear.x = o.rear.x; move.rear.y = o.rear.y; } move.k = o.k; if (move.carry && o.w) { move.carry.w1 = o.w[1] / o.w[0] * move.carry.w0; } pose(); },
    moving: function () { return !!move; }, at: function () { return move ? move.t : null; }, to: function () { return move ? move.to : null; },
    frames: 0
  };
})();
