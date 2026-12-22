/**
 * The Siege map as a lit table: the Land painted on a mat, every stop a card on
 * it, the party's piece walking between them, and the Land's boss across the
 * table watching.
 *
 * This file only draws and animates. What a face-down card is, what a light
 * costs and which stop gets sealed are the server's (SiegeWatch, SiegeService);
 * a hidden stop arrives here as its card back and nothing else. Controls (the
 * lantern, Travel, the warnings) live in the FAB dock, in adventure.js.
 */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var CARD_W = 50, CARD_H = 62;
  // How long each beat holds. Every one can be skipped with a tap.
  var WALK_MS = 460, FLIP_MS = 300, BEAT_MS = 420, DIVE_MS = 300;

  var SIGNS = {
    BLADES: { name: 'Blades', odds: 'Battle or Elite', path: 'M5 3l12 13M19 3L7 16M14.5 18.5l5-5M9.5 18.5l-5-5M17 16l3.5 4M7 16l-3.500 4' },
    HEARTH: { name: 'Hearth', odds: 'Camp, broker, smith or caravan', path: 'M12 2.500c.8 4.200 6 6.300 6 12a6 6 0 0 1-12 0c0-3.200 2-4.300 2.600-7 1.500 1 2.200 2.300 2.200 3.900 1.500-2.300 1.900-5.300 1.200-8.900zM12 20.500c-1.700 0-2.600-1.300-2.600-2.700 0-1.600 1.600-2 2.600-4 1 2 2.600 2.400 2.600 4 0 1.400-.9 2.700-2.600 2.700z' },
    STRANGE: { name: 'Strange', odds: 'Event, cache or rift', path: 'M12 12.500c1-1.700 3.700-.5 3.300 1.700-.5 2.800-4 3.800-6.100 2.100-2.900-2.300-2.300-6.800.8-8.600 4-2.300 8.800.2 9.700 4.600M4.500 5.500l1 1M12 2.500v1.400M4 19.500l1.300-1' },
    UNKNOWN: { name: 'Unknown', odds: 'Past what anyone has mapped', path: 'M9 9a3 3 0 1 1 4.200 2.800c-.9.500-1.200 1-1.200 2.200M12 17.500v.5' }
  };
  var SHORT = { BATTLE: 'Battle', ELITE: 'Elite', REST: 'Rest', TREASURE: 'Cache', BROKER: 'Broker', SMITH: 'Smith', CARAVAN: 'Caravan', EVENT: 'Event', RIFT: 'Rift', TABLE: 'Table', BOSS: 'Boss' };
  var TINT = { BATTLE: '#4d6a94', ELITE: '#c0392f', REST: '#2f8f4e', TREASURE: '#b9831b', BROKER: '#7d4fc4', SMITH: '#a5602a', CARAVAN: '#b8652b', EVENT: '#a8791c', RIFT: '#1c8f80', TABLE: '#8a2f4a', BOSS: '#c25a12' };

  var B = null;          // the board on screen
  var skipBeat = null;   // resolves the beat in progress early

  function reduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function make(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function at(x, y) { return 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')'; }
  function sound(name) { if (B && B.opts.sound) B.opts.sound(name); }

  function wait(ms) {
    if (reduced()) ms = Math.min(ms, 60);
    return new Promise(function (done) {
      var t = setTimeout(finish, ms);
      function finish() { clearTimeout(t); if (skipBeat === finish) skipBeat = null; done(); }
      skipBeat = finish;
    });
  }

  // ---- layout --------------------------------------------------------------

  /**
   * Where everything sits. The table is seen from the party's side, so it
   * narrows and shrinks a little toward the boss's edge (the top) whichever way
   * the road runs: up it on a phone held upright, across it everywhere else.
   */
  function layout(nodes, box, wide) {
    var rows = 1 + Math.max.apply(null, nodes.map(function (n) { return n.row; }));
    var count = {};
    nodes.forEach(function (n) { count[n.row] = (count[n.row] || 0) + 1; });
    var lanes = Math.max.apply(null, Object.keys(count).map(function (k) { return count[k]; }));
    var steps = Math.max(1, rows - 1), across = Math.max(1, lanes - 1);
    var depth, lane, size, W, H, lean, pad;
    if (wide) {
      // As big as the table allows without one card covering the next either way.
      size = Math.max(0.8, Math.min(1.9, box.h / 330, box.h / (84 + 68 * across), box.w / (80 + 76 * (steps + 0.7))));
      pad = { x: 40 * size, y: 42 * size };
      // One extra step at the near end is the ground the party sets out from.
      depth = Math.max(76 * size, Math.min(215, (box.w - pad.x * 2) / (steps + 0.7)));
      lane = Math.max(58, Math.min(125 * size, (box.h - pad.y * 2) / across));
      W = pad.x * 2 + (steps + 0.7) * depth;
      H = pad.y * 2 + across * lane;
      lean = 0.09;
    } else {
      size = Math.max(0.78, Math.min(1.7, box.h / (124 + 74 * steps), box.w / 330));
      pad = { x: 40, top: 40 * size, bottom: 84 * size };
      depth = Math.max(60, Math.min(150, (box.h - pad.top - pad.bottom) / steps));
      lane = Math.min(170, (box.w - pad.x * 2 * Math.max(1, size * 0.9)) / across);
      W = box.w;
      H = pad.top + pad.bottom + steps * depth;
      lean = 0.15;
    }
    function lay(x, y) {
      var k = 1 - lean * (1 - y / H);
      return { x: W / 2 + (x - W / 2) * k, y: y, s: size * k };
    }
    return {
      W: W, H: H, lean: lean, size: size, step: depth, wide: wide, lay: lay,
      start: wide ? lay(pad.x * 0.9, H / 2) : lay(W / 2, H - 25 * size),
      pos: function (n) {
        var l = (lanes - count[n.row]) / 2 + n.col;
        return wide
          ? lay(pad.x + (n.row + 0.7) * depth, H / 2 + (l - (lanes - 1) / 2) * lane)
          : lay(W / 2 + (l - (lanes - 1) / 2) * lane, H - pad.bottom - n.row * depth);
      }
    };
  }

  /** Every stop still ahead of the party by some route. */
  function stillAhead(nodes, byId) {
    var seen = {}, queue = nodes.filter(function (n) { return n.reachable; });
    while (queue.length) {
      var n = queue.pop();
      if (seen[n.id]) continue;
      seen[n.id] = true;
      (n.next || []).forEach(function (id) { if (byId[id]) queue.push(byId[id]); });
    }
    return seen;
  }

  // ---- cards ---------------------------------------------------------------

  function signOf(n) { return SIGNS[n.sign] || SIGNS.UNKNOWN; }

  /** What a screen reader hears for a stop; a face-down card says its sign and price. */
  function describe(n, run) {
    var what;
    if (n.type === 'HIDDEN') {
      var gold = run.lantern && run.lantern.darkGold;
      what = signOf(n).name + ' card, face-down. ' + signOf(n).odds + '.';
      if (n.reachable) what += ' Stepping in unlit pays ' + (gold || 0) + ' gold' + (B.here && roadKind(B.here, n) === 'side' ? '. The boss cannot see side roads.' : ' and gives the boss a seal.');
    } else {
      what = n.sealed ? 'Sealed battle, was ' + (n.sealedOver || 'a stop') : n.label;
    }
    if (n.lit && run.lantern) what += ', lit: you start with ' + run.lantern.fightShield + ' shield.';
    var kind = n.reachable && B.here ? roadKind(B.here, n) : '';
    if (kind) what += kind === 'pass' ? ' Shortcut: skips a stop.' : ' Side road: one stop more.';
    if (n.current) return 'You are here: ' + what;
    if (n.cleared) return 'Cleared: ' + what;
    return (n.reachable ? 'Open path: ' : '') + what;
  }

  function drawSign(parent, sign, color, scale, y) {
    var g = make('g', { transform: 'translate(0,' + y + ') scale(' + scale + ') translate(-12,-12)', 'class': 'bc-sign' }, parent);
    make('path', { d: sign.path, fill: 'none', stroke: '#0a0c22', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.75 }, g);
    make('path', { d: sign.path, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  }

  /** Paints one side of a card into its flip group. */
  function paintCard(host, n) {
    while (host.firstChild) host.removeChild(host.firstChild);
    var x = -CARD_W / 2, y = -CARD_H / 2, boss = n.type === 'BOSS';
    if (n.type === 'HIDDEN') {
      make('rect', { x: x, y: y, width: CARD_W, height: CARD_H, rx: 6, 'class': 'bc-back' }, host);
      make('image', { href: '/img/lands/map-card-back.webp?v=1', x: x + 1.5, y: y + 1.5, width: CARD_W - 3, height: CARD_H - 3,
        preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#bcClip)', opacity: 0.55 }, host);
      make('circle', { cy: -5, r: 17, 'class': 'bc-roundel' }, host);
      drawSign(host, signOf(n), '#ffd98a', 1.02, -5);
      make('rect', { x: x + 3, y: y + CARD_H - 16.5, width: CARD_W - 6, height: 13, rx: 3, 'class': 'bc-backplate' }, host);
      word(host, signOf(n).name, y + CARD_H - 7, 'bc-word is-back');
      return;
    }
    make('rect', { x: x, y: y, width: CARD_W, height: CARD_H, rx: 6, 'class': 'bc-face' }, host);
    make('rect', { x: x + 2.5, y: y + 2.5, width: CARD_W - 5, height: CARD_H - 5, rx: 4, 'class': 'bc-inner', style: '--tint:' + (TINT[n.type] || '#4d6a94') }, host);
    var src = window.SgPixelIcons && window.SgPixelIcons.src('node:' + n.type);
    if (src) make('image', { href: src, x: -16, y: boss ? -23 : -22, width: 32, height: 32, 'class': 'bc-icon' }, host);
    else { var t = make('text', { 'text-anchor': 'middle', y: 2, 'font-size': 22 }, host); t.textContent = '•'; }
    word(host, n.sealed ? 'Sealed' : (SHORT[n.type] || n.label), y + CARD_H - 7, 'bc-word');
    if (n.sealed && !n.cleared) drawWax(host, 13, -20, 0.62);
    // A fight the lantern showed starts with the warband shielded.
    if (n.lit) make('path', { d: 'M0-8l7 2.500v5C7 4 4 7 0 9-4 7-7 4-7-.5v-5z', transform: at(n.sealed ? -14 : 14, -21), 'class': 'bc-lit' }, host);
    if (n.cleared) {
      make('rect', { x: x, y: y, width: CARD_W, height: CARD_H, rx: 6, 'class': 'bc-spent' }, host);
      make('path', { d: 'M-8 -6l6 6 11-13', 'class': 'bc-tick' }, host);
    }
  }

  function word(host, text, y, cls) {
    var t = make('text', { 'text-anchor': 'middle', y: y, 'class': cls }, host);
    t.textContent = text;
    return t;
  }

  /** The boss's wax: an eye pressed into it, red in every Land. */
  function drawWax(parent, x, y, s) {
    var g = make('g', { transform: at(x, y) + ' scale(' + s + ')', 'class': 'bc-wax' }, parent);
    make('path', { d: 'M0-17c5-1 8 2 12 4s4 8 5 12-3 8-6 12-9 4-13 5-9-3-12-6-3-9-3-13 3-8 6-11 7-2 11-3z', 'class': 'bc-wax-blob' }, g);
    make('circle', { r: 10.5, 'class': 'bc-wax-ring' }, g);
    make('path', { d: 'M-7.500 0Q0-6.500 7.500 0 0 6.500-7.500 0z', 'class': 'bc-wax-eye' }, g);
    make('circle', { r: 2.3, 'class': 'bc-wax-pupil' }, g);
    return g;
  }

  // ---- drawing -------------------------------------------------------------

  /**
   * Draws the current Land. opts: svg, box {w,h}, wide, onPick(node), sound(name),
   * landArt (a checked /img/ path or ''), watcherHost.
   */
  function render(run, nodes, opts) {
    var svg = opts.svg, byId = {};
    nodes.forEach(function (n) { byId[n.id] = n; });
    var lay = layout(nodes, opts.box, opts.wide);
    var here = nodes.filter(function (n) { return n.current; })[0];
    var ahead = stillAhead(nodes, byId);
    // Same Land, already drawn: the piece and the light carry on from where they are.
    B = { run: run, nodes: nodes, byId: byId, lay: lay, opts: opts, svg: svg, cards: {}, edges: {}, here: here };

    svg.setAttribute('viewBox', '0 0 ' + lay.W + ' ' + lay.H);
    svg.setAttribute('width', lay.W);
    svg.setAttribute('height', lay.H);
    svg.innerHTML = '';
    svg.style.transform = '';
    svg.setAttribute('class', 'siege-board' + (opts.wide ? ' is-wide' : ''));

    drawDefs(svg, lay, opts);
    drawMat(svg, lay, opts);
    // Both halves of the light stop at the mat's edge; past it the room is already dark.
    B.glow = make('g', {}, make('g', { 'class': 'board-glow', 'clip-path': 'url(#bcMat)' }, svg));
    make('circle', { r: lay.step * 2.5, fill: 'url(#bcGlow)', 'class': 'board-flame' }, B.glow);

    var edgeLayer = make('g', { 'class': 'board-edges' }, svg);
    nodes.forEach(function (n) {
      (n.next || []).forEach(function (toId) {
        var to = byId[toId];
        if (!to) return;
        var walked = n.cleared && (to.current || to.cleared);
        var open = (n.current && to.reachable);
        var kind = roadKind(n, to);
        // A dark casing under the two odd roads keeps them clear of the Land's art.
        if (kind) make('path', { d: road(lay.pos(n), lay.pos(to), lay.wide), 'class': 'map-casing' }, edgeLayer);
        B.edges[n.id + '>' + toId] = make('path', {
          d: road(lay.pos(n), lay.pos(to), lay.wide),
          'class': 'map-edge' + (walked ? ' walked' : '') + (open ? ' open' : '') + (!walked && !open && !(ahead[n.id] && ahead[toId]) ? ' off' : '') + (kind ? ' is-' + kind : '')
        }, edgeLayer);
        if (kind) arrows(edgeLayer, lay.pos(n), lay.pos(to), kind, lay.size, walked ? ' walked' : open ? ' open' : !(ahead[n.id] && ahead[toId]) ? ' off' : '');
      });
    });
    // Before the first step, thread the start to each opening stop.
    if (!here) nodes.forEach(function (n) {
      if (n.reachable) B.edges['start>' + n.id] = make('path', { d: road(lay.start, lay.pos(n), lay.wide), 'class': 'map-edge open' }, edgeLayer);
    });

    nodes.slice().sort(function (a, b) { return lay.pos(a).y - lay.pos(b).y; }).forEach(function (n) { drawCard(svg, n, ahead, opts); });

    var p = here ? perch(here) : lay.start;
    B.shade = make('g', {}, make('g', { 'class': 'board-shade', 'clip-path': 'url(#bcMat)' }, svg));
    make('rect', { x: -3000, y: -3000, width: 6000, height: 6000, fill: 'url(#bcDark)' }, B.shade);
    drawPiece(svg, run, lay.size);
    setLight(run, false);
    movePiece(p.x, p.y);
    drawWatcher(run, opts.watcherHost);
    // A property, not addEventListener: the board is redrawn often and wants one listener.
    svg.parentNode.onscroll = function () { if (!B.slid || !B.slid.y) sinkTop(); };
    sinkTop();
    lookAt(p.x, p.y);
    return { width: lay.W, height: lay.H, focus: p };
  }

  /** Where the piece stands: at the card's near edge, the side the party came from, so the card stays readable. */
  function perch(n) {
    var p = B.lay.pos(n), k = B.lay.size;
    return B.lay.wide ? { x: p.x - CARD_W / 2 * p.s - 14 * k, y: p.y + 8 * k, s: p.s }
      : { x: p.x, y: p.y + CARD_H / 2 * p.s + 27 * k, s: p.s };
  }

  function road(a, b, wide) {
    if (wide) { var mx = (a.x + b.x) / 2; return 'M' + a.x + ' ' + a.y + ' C ' + mx + ' ' + a.y + ', ' + mx + ' ' + b.y + ', ' + b.x + ' ' + b.y; }
    var my = (a.y + b.y) / 2;
    return 'M' + a.x + ' ' + a.y + ' C ' + a.x + ' ' + my + ', ' + b.x + ' ' + my + ', ' + b.x + ' ' + b.y;
  }

  /** '' for an ordinary road, 'pass' for one that skips a row, 'side' for one along its own row. */
  function roadKind(from, to) {
    return !from || !to ? '' : to.row === from.row + 2 ? 'pass' : to.row === from.row ? 'side' : '';
  }

  /** Two arrowheads halfway along: where the pass slips between two cards, or in the gap a side road crosses. */
  function arrows(parent, a, b, kind, size, cls) {
    var turn = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    make('path', {
      d: kind === 'pass' ? 'M-6-5.500L0 0L-6 5.500M0-5.500L6 0L0 5.500' : 'M-3-5L3 0L-3 5',
      transform: at((a.x + b.x) / 2, (a.y + b.y) / 2) + ' rotate(' + turn.toFixed(1) + ') scale(' + Math.min(1.35, Math.max(0.9, size)).toFixed(2) + ')',
      'class': 'map-arrow is-' + kind + cls
    }, parent);
  }

  /**
   * Fewest and most stops from here to the boss, the boss counted: from a stop, the ones
   * after it; from the party, the ones still to walk.
   */
  function stopsLeft(byId, ids) {
    var known = {};
    function from(id) {
      if (known[id]) return known[id];
      var n = byId[id], out = { min: 1, max: 1 };
      var on = n && n.type !== 'BOSS' ? (n.next || []).filter(function (k) { return byId[k]; }).map(from) : [];
      if (on.length) {
        out = {
          min: 1 + Math.min.apply(null, on.map(function (o) { return o.min; })),
          max: 1 + Math.max.apply(null, on.map(function (o) { return o.max; }))
        };
      }
      return (known[id] = out);
    }
    var all = (ids || []).filter(function (id) { return byId[id]; }).map(from);
    return all.length ? {
      min: Math.min.apply(null, all.map(function (o) { return o.min; })),
      max: Math.max.apply(null, all.map(function (o) { return o.max; }))
    } : null;
  }

  function drawDefs(svg, lay) {
    var defs = make('defs', {}, svg);
    var clip = make('clipPath', { id: 'bcClip' }, defs);
    make('rect', { x: -CARD_W / 2 + 1.5, y: -CARD_H / 2 + 1.5, width: CARD_W - 3, height: CARD_H - 3, rx: 5 }, clip);
    var mat = make('clipPath', { id: 'bcMat' }, defs);
    make('path', { d: matPath(lay, 0) }, mat);
    var token = make('clipPath', { id: 'bcToken' }, defs);
    make('circle', { r: 17 }, token);
    make('path', { d: 'M1-20L-4-8 3-2-3 5 3 10-1 20H-24V-20z' }, make('clipPath', { id: 'bcCrackl' }, defs));
    make('path', { d: 'M1-20L-4-8 3-2-3 5 3 10-1 20H24V-20z' }, make('clipPath', { id: 'bcCrackr' }, defs));
    var face = make('linearGradient', { id: 'bcPaper', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    make('stop', { offset: 0, 'stop-color': '#fdf3d6' }, face);
    make('stop', { offset: 1, 'stop-color': '#e2cc9c' }, face);
    var glow = make('radialGradient', { id: 'bcGlow' }, defs);
    make('stop', { offset: 0, 'stop-color': '#ffd58a', 'stop-opacity': 0.62 }, glow);
    make('stop', { offset: 0.45, 'stop-color': '#ffb454', 'stop-opacity': 0.26 }, glow);
    make('stop', { offset: 1, 'stop-color': '#ff9a3c', 'stop-opacity': 0 }, glow);
    var dark = make('radialGradient', { id: 'bcDark', gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: lay.step * (lay.wide ? 5 : 5.6) }, defs);
    make('stop', { offset: 0, 'stop-color': '#050616', 'stop-opacity': 0 }, dark);
    make('stop', { offset: 0.36, 'stop-color': '#050616', 'stop-opacity': 0.03 }, dark);
    make('stop', { offset: 1, 'stop-color': '#050616', 'stop-opacity': 0.42 }, dark);
  }

  function matPath(lay, inset) {
    var m = 3 + inset, W = lay.W, H = lay.H, k = lay.lean * W / 2, r = 14;
    var a = [k + m, m], b = [W - k - m, m], c = [W - m, H - m], d = [m, H - m];
    function near(p, q) { var l = Math.hypot(q[0] - p[0], q[1] - p[1]); return (p[0] + (q[0] - p[0]) * r / l) + ' ' + (p[1] + (q[1] - p[1]) * r / l); }
    return 'M' + near(a, b) + 'L' + near(b, a) + 'Q' + b.join(' ') + ' ' + near(b, c) + 'L' + near(c, b) + 'Q' + c.join(' ') + ' ' + near(c, d) +
      'L' + near(d, c) + 'Q' + d.join(' ') + ' ' + near(d, a) + 'L' + near(a, d) + 'Q' + a.join(' ') + ' ' + near(a, b) + 'Z';
  }

  function drawMat(svg, lay, opts) {
    var g = make('g', { 'class': 'board-mat' }, svg);
    make('path', { d: matPath(lay, 0), 'class': 'mat-base' }, g);
    if (opts.landArt) make('image', { href: opts.landArt, x: 0, y: 0, width: lay.W, height: lay.H, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#bcMat)', 'class': 'mat-art' }, g);
    make('path', { d: matPath(lay, 0), 'class': 'mat-edge' }, g);
    make('path', { d: matPath(lay, 6), 'class': 'mat-stitch' }, g);
  }

  function drawCard(svg, n, ahead, opts) {
    var p = B.lay.pos(n);
    var hidden = n.type === 'HIDDEN';
    var g = make('g', {
      'class': 'map-node-g' + (n.cleared ? ' cleared' : '') + (n.current ? ' current' : '') + (n.reachable ? ' reachable' : '') +
        (n.sealed ? ' sealed' : '') + (hidden ? ' face-down sign-' + n.sign : '') + ' type-' + n.type +
        (!n.cleared && !n.current && !ahead[n.id] ? ' off' : ''),
      transform: at(p.x, p.y), 'data-id': n.id
    }, svg);
    // Dealt by hand: each card sits a hair off square, always the same way for that card.
    var tilt = ((n.id * 37) % 7 - 3) * 0.7;
    var s = p.s * (n.type === 'BOSS' ? 1.16 : n.reachable ? 1.08 : 1);
    var body = make('g', { transform: 'rotate(' + tilt + ') scale(' + s.toFixed(3) + ')' }, g);
    make('rect', { x: -CARD_W / 2 + 1, y: -CARD_H / 2 + 4, width: CARD_W, height: CARD_H, rx: 6, 'class': 'bc-shadow' }, body);
    if (n.reachable) make('rect', { x: -CARD_W / 2 - 4, y: -CARD_H / 2 - 4, width: CARD_W + 8, height: CARD_H + 8, rx: 9, 'class': 'map-halo' }, body);
    make('rect', { x: -CARD_W / 2 - 4, y: -CARD_H / 2 - 4, width: CARD_W + 8, height: CARD_H + 8, rx: 9, 'class': 'bc-reach' }, body);
    var flip = make('g', { 'class': 'bc-flip' }, body);
    paintCard(flip, n);
    B.cards[n.id] = { g: g, body: body, flip: flip };
    g.setAttribute('aria-label', describe(n, B.run));
    if (!n.reachable) { g.setAttribute('role', 'img'); return; }
    // The finger gets at least 44px whatever size the card is drawn at.
    var w = Math.max(48, CARD_W * s + 10), h = Math.max(48, CARD_H * s + 6);
    make('rect', { x: -w / 2, y: -h / 2, width: w, height: h, 'class': 'bc-hit' }, g);
    g.setAttribute('role', 'button');
    g.setAttribute('tabindex', '0');
    g.setAttribute('data-node-id', n.id);
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opts.onPick(n, true); } });
    g.addEventListener('click', function () { opts.onPick(n, false); });
  }

  /** The knight from the dock's button, standing on the table: same portrait, same gold ring. */
  function drawPiece(svg, run, size) {
    var g = make('g', { 'class': 'board-piece', 'aria-hidden': 'true' }, svg);
    var s = make('g', { transform: 'scale(' + (size * 0.82).toFixed(3) + ')' }, g);
    make('ellipse', { cy: 16, rx: 17, ry: 5.5, 'class': 'piece-shadow' }, s);
    var hop = make('g', { 'class': 'piece-hop' }, s);
    make('path', { d: 'M-9 4L-13 15Q0 21 13 15L9 4Z', 'class': 'piece-foot' }, hop);
    var top = make('g', { transform: 'translate(0,-11)' }, hop);
    make('circle', { r: 20.5, 'class': 'piece-rim-dark' }, top);
    make('circle', { r: 18.5, 'class': 'piece-rim' }, top);
    make('circle', { r: 17, fill: '#0a1528' }, top);
    var art = run.knight && run.knight.artUrl;
    if (art) make('image', { href: art, x: -23, y: -20.600, width: 46, height: 66, preserveAspectRatio: 'xMidYMin slice', 'clip-path': 'url(#bcToken)' }, top);
    B.piece = g; B.hop = hop;
  }

  function movePiece(x, y) {
    B.at = { x: x, y: y };
    B.piece.setAttribute('transform', at(x, y));
    B.glow.setAttribute('transform', at(x, y));
    B.shade.setAttribute('transform', at(x, y));
  }

  /** The pool of light: wide while the way ahead is known, close when it is not. */
  function setLight(run, pulse) {
    var blind = (run.map || []).some(function (n) { return n.reachable && n.type === 'HIDDEN'; });
    B.svg.classList.toggle('is-blind', blind);
    if (!pulse) return;
    B.svg.classList.remove('is-lit');
    void B.svg.getBoundingClientRect();
    B.svg.classList.add('is-lit');
  }

  // ---- beats ---------------------------------------------------------------

  /** Walks the piece along the road to a stop. Resolves when it arrives. */
  function walk(id) {
    var b = B, n = b && b.byId[id];
    if (!n) return Promise.resolve();
    b.svg.classList.add('is-walking');
    var to = perch(n);
    if (reduced()) { movePiece(to.x, to.y); lookAt(to.x, to.y); return Promise.resolve(); }
    var path = b.edges[(b.here ? b.here.id : 'start') + '>' + id];
    var from = b.at, len = path ? path.getTotalLength() : 0;
    sound('step');
    setTimeout(function () { sound('step'); }, WALK_MS * 0.45);
    return new Promise(function (done) {
      var t0 = performance.now(), over = false;
      function end() { if (over) return; over = true; if (skipBeat === end) skipBeat = null; if (b === B) { movePiece(to.x, to.y); b.hop.removeAttribute('transform'); } done(); }
      skipBeat = end;
      // A hidden tab stops animation frames; the road must still be walked.
      setTimeout(end, WALK_MS + 250);
      requestAnimationFrame(function step(now) {
        if (over || b !== B) return end();
        var t = Math.min(1, Math.max(0, (now - t0) / WALK_MS)), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        var p = path ? path.getPointAtLength(len * e) : { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
        // The road runs card to card; the piece stands a little lower on each.
        var a = path ? path.getPointAtLength(0) : from, z = path ? path.getPointAtLength(len) : to;
        movePiece(p.x + (from.x - a.x) * (1 - e) + (to.x - z.x) * e, p.y + (from.y - a.y) * (1 - e) + (to.y - z.y) * e);
        b.hop.setAttribute('transform', 'translate(0,' + (-5 * Math.abs(Math.sin(t * Math.PI * 3))).toFixed(1) + ')');
        lookAt(b.at.x, b.at.y);
        if (t < 1) requestAnimationFrame(step); else end();
      });
    });
  }

  /** A failed step: back to where the server says the party is. */
  function comeBack() {
    if (!B) return;
    var p = B.here ? perch(B.here) : B.lay.start;
    B.svg.classList.remove('is-walking');
    movePiece(p.x, p.y); lookAt(p.x, p.y);
  }

  function turnOver(n) {
    var c = B.cards[n.id];
    if (!c) return;
    B.byId[n.id] = n;
    if (reduced()) { paintCard(c.flip, n); return; }
    // The shadow is the whole card's width, so it lifts with the card or shows as a dark slab behind it.
    c.g.classList.add('is-turning');
    c.flip.classList.add('is-edge');
    setTimeout(function () { paintCard(c.flip, n); c.flip.classList.remove('is-edge'); }, FLIP_MS / 2);
    setTimeout(function () { c.g.classList.remove('is-turning'); }, FLIP_MS);
  }

  /** Lantern: the light swells and the cards in it turn over, nearest first. */
  function light(run, ids) {
    var nodes = pick(run, ids);
    setLight(run, true);
    sound('lantern');
    setMood('wide');
    nodes.forEach(function (n, i) { setTimeout(function () { sound('flip'); turnOver(n); }, reduced() ? 0 : 140 + i * 70); });
    return wait(160 + nodes.length * 70 + FLIP_MS + 120);
  }

  /** A Siegeling leaves the dock's button, hops to the card, and the card turns over where it lands. */
  function scout(run, id, face, from) {
    var node = pick(run, [id])[0], c = node && B.cards[id];
    if (!c) return Promise.resolve();
    var box = B.svg.parentNode, scroll = keepInView(B.lay.pos(node));
    // The tray that sent the scout has only just closed: the table is still sliding back and may
    // be about to scroll. Aim for where the card will come to rest, not for where it is now.
    var m = getComputedStyle(B.svg).transform, drift = m && m !== 'none' ? new DOMMatrix(m) : { e: 0, f: 0 }, slid = B.slid || { x: 0, y: 0 };
    var a = from.getBoundingClientRect(), z = c.flip.getBoundingClientRect();
    var moveX = slid.x - drift.e, moveY = slid.y - drift.f + box.scrollTop - scroll;
    if (reduced() || !document.body.animate || !a.width) { sound('flip'); turnOver(node); return wait(BEAT_MS); }
    face.setAttribute('aria-hidden', 'true');
    document.body.appendChild(face);
    var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, dx = z.left + moveX + z.width / 2 - x0, dy = z.top + moveY + z.height * 0.35 - y0;
    face.style.left = x0 + 'px';
    face.style.top = y0 + 'px';
    var hops = 3, frames = [];
    for (var i = 0; i <= hops * 2; i++) {
      var t = i / (hops * 2);
      frames.push({ transform: 'translate(-50%,-50%) translate(' + (dx * t).toFixed(1) + 'px,' + (dy * t - (i % 2 ? 26 : 0)).toFixed(1) + 'px)', easing: i % 2 ? 'ease-in' : 'ease-out' });
    }
    var hop = face.animate(frames, { duration: 600, fill: 'both' });
    sound('step');
    setTimeout(function () { sound('step'); }, 200);
    // The card turns when the Siegeling is there, however slowly the phone draws the way over.
    return new Promise(function (done) {
      function land() { if (skipBeat === land) skipBeat = null; hop.onfinish = null; hop.finish(); done(); }
      hop.onfinish = land;
      skipBeat = land;
      setTimeout(land, 1600);
    }).then(function () {
      sound('flip');
      turnOver(node);
      face.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 220, fill: 'both' });
      setTimeout(function () { face.remove(); }, 520);
      return wait(FLIP_MS + 200);
    });
  }

  /** A small plaque that rises off a card: the coin a dark step pays, the item a seal held. */
  function chip(p, text) {
    var g = make('g', { 'class': 'board-coin', transform: at(p.x, p.y - 46 * p.s) }, B.svg);
    var inner = make('g', { 'class': 'board-coin-in' }, g);
    var plate = make('rect', { y: -13, height: 26, rx: 13 }, inner);
    var words = word(inner, text, 5, 'board-coin-word');
    var w = Math.max(80, (words.getComputedTextLength ? words.getComputedTextLength() : text.length * 7.5) + 26);
    plate.setAttribute('x', -w / 2);
    plate.setAttribute('width', w);
    // On a narrow table a long name would run off the edge.
    var room = B.lay.W / 2 - Math.abs(p.x - B.lay.W / 2) - 4;
    if (w / 2 > room) g.setAttribute('transform', at(p.x + (p.x > B.lay.W / 2 ? -1 : 1) * Math.min(w / 2 - room, B.lay.W / 2), p.y - 46 * p.s));
    return g;
  }

  /**
   * A step in the dark: the card turns and pays, and while the coin is still rising the
   * boss answers with its seal. One beat, not two, so the fight is never far off.
   */
  function dark(run, ev) {
    var b = B, node = pick(run, [ev.nodeId])[0], c = node && b.cards[node.id];
    if (!c) return Promise.resolve();
    // The boss does not see a side road, so it keeps still and only the gold shows.
    if (!ev.unseen) setMood('narrow');
    sound('flip');
    turnOver(node);
    chip(b.lay.pos(node), '+' + ev.gold + ' gold');
    if (ev.unseen) return wait(FLIP_MS + BEAT_MS);
    return wait(FLIP_MS).then(function () {
      var target = ev.sealNodeId == null ? null : pick(run, [ev.sealNodeId])[0];
      say(ev.sealNodeId == null ? 'keep' : 'seal');
      setSeals(ev.seals, true);
      if (!target || !b.cards[target.id]) return wait(BEAT_MS + 160);
      var t = b.lay.pos(target), tc = b.cards[target.id];
      lookAt(t.x, t.y);
      keepInView(t);
      var wax = make('g', { transform: at(t.x, t.y) + ' scale(' + (t.s * 1.5).toFixed(2) + ')' }, b.svg);
      drawWax(make('g', { 'class': 'board-slam' }, wax), 0, 0, 1);
      return wait(240).then(function () {
        sound('seal');
        tc.g.classList.add('is-struck');
        turnOver(target);
        return wait(BEAT_MS + 60);
      });
    });
  }

  /**
   * The winning walk back: the wax on the cleared stop cracks in two, what it held shows,
   * the mark drops off the boss, and only then does the boss say what it thinks of that.
   */
  function broken(run, ev) {
    var b = B, node = b && b.byId[ev.nodeId];
    if (!node) return Promise.resolve();
    var p = b.lay.pos(node);
    setSeals(ev.seals + 1, false);
    lookAt(p.x, p.y);
    keepInView(p);
    var wax = make('g', { 'class': 'board-crack', transform: at(p.x, p.y) + ' scale(' + (p.s * 1.7).toFixed(2) + ')' }, b.svg);
    // Two halves of one seal: each is the whole wax, cut along the same ragged line.
    ['l', 'r'].forEach(function (half) {
      var g = make('g', { 'class': 'crack-half is-' + half }, wax);
      drawWax(make('g', { 'clip-path': 'url(#bcCrack' + half + ')' }, g), 0, 0, 1);
    });
    make('path', { d: 'M1-17L-4-8 3-2-3 5 3 10-1 17', 'class': 'crack-line' }, wax);
    return wait(380).then(function () {
      if (b !== B) return null;
      sound('seal');
      wax.classList.add('is-open');
      if (ev.item) chip(p, ev.item);
      var mark = b.host && b.host.querySelector('.mw-seal:last-of-type');
      if (mark) mark.classList.add('is-gone');
      setMood('wide', true);
      return wait(520);
    }).then(function () {
      if (b !== B) return null;
      if (wax.parentNode) wax.parentNode.removeChild(wax);
      setSeals(ev.seals, false);
      say('broken');
      return wait(300);
    });
  }

  /**
   * The chosen card comes up off the table until it is the screen. Resolves once it covers
   * everything; the caller draws the next screen under it and calls the function it gets to
   * fade the card away.
   */
  function dive(n) {
    var c = B && n && B.cards[n.id];
    if (!c || reduced() || !document.body.animate) return Promise.resolve(function () { });
    var box = c.flip.getBoundingClientRect();
    if (!box.width) return Promise.resolve(function () { });
    var face = document.createElement('div');
    face.className = 'board-dive';
    face.setAttribute('aria-hidden', 'true');
    face.style.setProperty('--tint', TINT[n.type] || '#4d6a94');
    face.innerHTML = '<svg viewBox="' + [-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H].join(' ') + '" class="siege-board"></svg>';
    face.firstChild.appendChild(c.flip.cloneNode(true));
    document.body.appendChild(face);
    c.g.style.visibility = 'hidden';
    // Drawn at full size and shrunk to the card, so it arrives sharp.
    var W = innerWidth, H = innerHeight;
    var small = 'translate(' + (box.left + box.width / 2 - W / 2).toFixed(1) + 'px,' + (box.top + box.height / 2 - H / 2).toFixed(1) + 'px) scale(' + (box.width / W).toFixed(4) + ',' + (box.height / H).toFixed(4) + ')';
    face.animate([{ transform: small, borderRadius: '12vmin' }, { transform: 'none', borderRadius: '0' }], { duration: DIVE_MS, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'both' });
    return wait(DIVE_MS).then(function () {
      return function () {
        face.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' });
        setTimeout(function () { face.remove(); }, 240);
      };
    });
  }

  /**
   * Stops of a fresh server state, as the table knows them. The server counts rows from the
   * start of the run and the table from the start of the Land, so each keeps the row it was
   * drawn on; without that nothing past Land 1 has a place. A stop not on the table is left out.
   */
  function pick(run, ids) {
    return (ids || []).map(function (id) {
      var n = (run.map || []).filter(function (m) { return m.id === id; })[0], drawn = B && B.byId[id];
      return n && drawn ? Object.assign({}, n, { row: drawn.row }) : null;
    }).filter(Boolean);
  }

  /** On a short phone the board scrolls: bring a stop up before something lands on it. Returns where the scroll will stop. */
  function keepInView(p) {
    var box = B.svg.parentNode, pad = parseFloat(getComputedStyle(box).paddingTop) || 0;
    if (box.scrollHeight <= box.clientHeight + 2) return box.scrollTop;
    var top = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, p.y - (box.clientHeight - pad) * 0.35));
    box.scrollTo({ top: top, behavior: reduced() ? 'auto' : 'smooth' });
    return top;
  }

  /**
   * Rows that have run under the boss's strip fade out over about a card's height.
   * `keep` is the top of a card the player is being asked about, which must stay clear.
   */
  function sinkTop(keep) {
    var scroll = B && B.svg.parentNode;
    if (!scroll || B.lay.wide) { if (scroll) scroll.style.removeProperty('--cut'); return; }
    var hidden = scroll.scrollTop - Math.min(0, B.slid ? B.slid.y : 0);
    var room = keep == null ? 58 : keep - scroll.getBoundingClientRect().top - (parseFloat(getComputedStyle(scroll).paddingTop) || 0) - 4;
    var cut = hidden > 6 ? Math.max(0, Math.min(58, room)) : 0;
    scroll.style.setProperty('--cut', cut.toFixed(0) + 'px');
  }

  /**
   * Slides the table so these cards show past an open tray, and back when it closes.
   * Upright, the tray covers the near rows, so the table moves away; on a wide screen
   * it covers the middle, so the table moves aside.
   */
  function clearOf(tray, ids) {
    if (!B) return;
    var dx = 0, dy = 0, cards = (ids || []).map(function (id) { return B.byId[id] && B.lay.pos(B.byId[id]); }).filter(Boolean);
    if (tray && cards.length) {
      // offset* sizes, not the rect: the tray is still sliding in.
      var svg = B.svg.getBoundingClientRect(), now = B.slid || { x: 0, y: 0 };
      var left = svg.left - now.x, top = svg.top - now.y, half = CARD_W / 2 + 8, tall = CARD_H / 2 + 8;
      var t = { l: tray.offsetLeft, r: tray.offsetLeft + tray.offsetWidth, t: tray.offsetTop };
      if (B.lay.wide) {
        var hit = cards.filter(function (c) { return top + c.y + tall * c.s > t.t && left + c.x + half * c.s > t.l && left + c.x - half * c.s < t.r; });
        if (hit.length) {
          var far = Math.max.apply(null, cards.map(function (c) { return left + c.x + half * c.s; }));
          var near = Math.min.apply(null, cards.map(function (c) { return left + c.x - half * c.s; }));
          // Whichever way is shorter, as long as the cards stay on screen.
          var goLeft = t.l - far, goRight = t.r - near;
          dx = near + goLeft >= 4 && (Math.abs(goLeft) <= goRight || far + goRight > innerWidth) ? goLeft
            : far + goRight <= innerWidth ? goRight : 4 - near;
        }
      } else {
        dy = Math.min(0, t.t - Math.max.apply(null, cards.map(function (c) { return top + c.y + tall * c.s; })));
      }
    }
    B.slid = { x: dx, y: dy };
    sinkTop();
    if (dy) sinkTop(top + dy + Math.min.apply(null, cards.map(function (c) { return c.y - tall * c.s; })));
    B.svg.style.transform = dx || dy ? 'translate(' + dx.toFixed(0) + 'px,' + dy.toFixed(0) + 'px)' : '';
  }

  /** Rings the cards a light would turn over (ids), or none. */
  function showReach(ids) {
    if (!B) return;
    var on = {};
    (ids || []).forEach(function (id) { on[id] = true; });
    Object.keys(B.cards).forEach(function (id) { B.cards[id].g.classList.toggle('in-reach', !!on[id]); });
  }

  // ---- the boss across the table --------------------------------------------

  // Nine heads, three to a rank. Each one hints at its habit: those who seal hearths are
  // hooded and drowsy, those after treasure are sharp or hoard things, and those who close
  // the road are the plain wide shape in the middle of it. The first of a rank is its default.
  var HELM = [
    { of: 'Squire Bram', tier: 0, shape: 'M20 60C22 49 33 45 43 44V25C43 12 50 6 60 6s17 6 17 19v19c10 1 21 5 23 16z',
      trim: 'M29 27Q60 13 91 27L88 31Q60 20 32 31zM60 6V1',
      slot: 'M44 29Q60 23 76 29V41Q60 50 44 41z', eyes: [52, 68], y: 35, ry: [4.6, 4.6] },
    { of: 'Squire Odo', tier: 0, shape: 'M20 60C22 50 33 46 42 45C37 33 41 14 55 8C70 1 90 5 95 24C87 15 80 17 78 23C83 32 81 40 78 45C88 46 98 50 100 60z',
      trim: 'M37 24Q59 14 82 24L82 31Q59 21 38 31zM95 20a5.500 5.500 0 1 0 .1 0z',
      slot: 'M42 31Q60 24 78 31V42Q60 51 42 42z', eyes: [51, 69], y: 37, ry: [3.2, 3.2] },
    { of: 'Squire Vex', tier: 0, shape: 'M20 60C22 49 33 45 43 44L39 27L27 1L50 12Q60 9 70 12L93 1L81 27L77 44c10 1 21 5 23 16z',
      trim: 'M36 9L48 15L42 22zM84 9L72 15L78 22zM60 13a5 5 0 1 0 .1 0z',
      slot: 'M40 28L60 25L80 28L77 40Q60 46 43 40z', eyes: [51, 69], y: 33, ry: [5.4, 3.8] },
    { of: 'Ser Malachar', tier: 1, shape: 'M12 60C15 48 29 44 41 44L39 18Q48 8 60 8t21 10L79 44c12 0 26 4 29 16z',
      trim: 'M60 8Q66-6 88-3 76 1 72 12zM58 40h4V56h-4zM41 46Q60 54 79 46L78 50Q60 58 42 50z',
      slot: 'M40 25L57 28 60 31 63 28 80 25 79 36 63 38 60 42 57 38 41 36z', eyes: [50, 70], y: 32, ry: [3.4, 3.4] },
    { of: 'Dame Cressida', tier: 1, shape: 'M12 60C15 49 28 45 37 44C35 28 46 14 60-6C74 14 85 28 83 44c9 1 22 5 25 16z',
      trim: 'M39 25Q60 14 81 25L82 30Q60 19 38 30zM60 9L64 15L60 21L56 15zM84 26C100 32 105 45 102 57C95 47 90 42 83 41zM36 26C20 32 15 45 18 57C25 47 30 42 37 41z',
      slot: 'M41 31Q60 23 79 31Q78 43 60 47Q42 43 41 31z', eyes: [51, 69], y: 35, ry: [2.8, 2.8] },
    { of: 'The Fallen Knight', tier: 1, shape: 'M12 60C15 48 29 44 41 44L37 20L46 8L52 15L57 3L65 15L75 9L83 21L79 44c12 0 26 4 29 16z',
      trim: 'M97-6L100-3L74 20L71 17zM101-10L108-8L103-1L96-3zM60 16L57 23L62 25L59 30L55 24zM41 47L56 50L52 54L42 51zM64 50L79 47L78 51L68 54z',
      slot: 'M40 27L58 30L62 34L80 26L78 37L61 41L42 37z', eyes: [50, 70], y: 33, ry: [3.6, 1.7] },
    { of: 'Siegelord Vareth', tier: 2, shape: 'M4 60C9 45 27 42 40 43L37 22 60 9 83 22 80 43c13-1 31 2 36 17z',
      trim: 'M38 24C22 24 13 13 14-3 21 9 30 13 40 14zM82 24C98 24 107 13 106-3 99 9 90 13 80 14zM40 20L44 5 51 13 60 0 69 13 76 5 80 20 60 12zM30 46L20 38 24 51zM90 46L100 38 96 51z',
      slot: 'M39 25L57 30 60 34 63 30 81 25 78 37 64 38 60 45 56 38 42 37z', eyes: [49, 71], y: 32.500, ry: [3, 3] },
    { of: 'The Hollow Warden', tier: 2, shape: 'M4 60C9 45 24 41 35 45C28 24 42 4 60-6C78 4 92 24 85 45C96 41 111 45 116 60z',
      trim: 'M60 0C44 9 35 26 39 45L43 44C40 28 48 14 60 7C72 14 80 28 77 44L81 45C85 26 76 9 60 0zM15 48V32H22V44zM98 44V32H105V48zM18 30C14 25 21 23 18 16C25 21 23 27 18 30zM102 30C98 25 105 23 102 16C109 21 107 27 102 30z',
      slot: 'M60 9C49 16 42 29 45 43Q60 53 75 43C78 29 71 16 60 9z', eyes: [53, 67], y: 32, ry: [2.4, 2.4] },
    { of: 'Umbral Titan', tier: 2, shape: 'M-4 60C1 37 21 28 36 32L34 20L43 12H77L86 20L84 32C99 28 119 37 124 60z',
      trim: 'M3 44L0 19L17 34zM19 33L22 6L35 31zM117 44L120 19L103 34zM101 33L98 6L85 31zM45 13L49 0L55 10L60-7L65 10L71 0L75 13zM54 42L60 38L66 42L60 52z',
      slot: 'M41 22H79L76 34H44z', eyes: [51, 69], y: 28, ry: [3.4, 3.4] }
  ];
  function helmOf(name, tier) {
    return HELM.filter(function (h) { return h.of === name; })[0] || HELM[tier * 3];
  }
  var LINES = {
    'Squire Odo': { greet: 'Cozy fires out here. Shame about them.', dark: 'You did not even look!', seal: 'No bed for you.', keep: 'I will save this one.', wide: 'Hey. No fair, a lamp.', broken: 'I only had so many!', pass: 'Skipping? I wanted to nap first.', fight: 'Make it quick. I had a nap planned.', near: 'Um. You got here fast.',
      offer: 'Play sitting down. Best kind.', won: 'Fine. Take it. Yawn.', lost: 'I will keep it warm for you.' },
    'Dame Cressida': { greet: 'Rest while you can, dear.', dark: 'Brave. Or tired?', seal: 'That camp is mine now.', keep: 'This seal I shall wear.', wide: 'Do mind the oil.', broken: 'Careless of me.', pass: 'In such a hurry, dear?', fight: 'Do sit. This will only hurt once.', near: 'You look exhausted.',
      offer: 'Something dear to you, please.', won: 'How rude of you to win.', lost: 'It suits me better, dear.' },
    'The Hollow Warden': { greet: 'No hearth burns on my road.', dark: 'The dark walks with you.', seal: 'The fire goes out.', keep: 'I keep what you give.', wide: 'Light. How it itches.', broken: 'One less candle to snuff.', pass: 'You run toward the cold.', fight: 'Here is where the warmth ends.', near: 'Come in from the cold.',
      offer: 'Put it where the fire was.', won: 'It still has some warmth.', lost: 'Cold hands hold it now.' },
    'Squire Vex': { greet: 'Finders keepers, right?', dark: 'Ooh, risky!', seal: 'Dibs on that one!', keep: 'Shiny. Keeping it.', wide: 'Aw, you peeked.', broken: 'Give that back!', pass: 'Ha! All that loot, left for me.', fight: 'Winner keeps everything!', near: 'I spent it all already.',
      offer: 'Bet one you would miss.', won: 'Hey! That was mine already!', lost: 'Finders keepers. Come and get it.' },
    'The Fallen Knight': { greet: 'All that glitters here was mine.', dark: 'I fell the same way.', seal: 'You will not have it.', keep: 'Another scar to wear.', wide: 'Look closely, then.', broken: 'It was never worth much.', pass: 'I hurried once too.', fight: 'One of us still wants this.', near: 'Show me how you hold a blade.',
      offer: 'I lost mine at a table like this.', won: 'Keep it longer than I did.', lost: 'Now you know how it felt.' },
    'Umbral Titan': { greet: 'I count every coin you miss.', dark: 'You step inside my shadow.', seal: 'Mine.', keep: 'I grow.', wide: 'Small light.', broken: 'You chip at a mountain.', pass: 'Less of you to crush.', fight: 'Now you see how large I am.', near: 'Now I stand up.',
      offer: 'Small thing. Show me.', won: 'Take it. I have plenty.', lost: 'Mine.' },
    'Squire Bram': { greet: 'I will just stand in the way.', dark: 'Oof. Mind your feet.', seal: 'Not that way either!', keep: 'I will hold on to this.', wide: 'Fine, look around.', broken: 'You walked right through it?', pass: 'Hey, that is not the long way!', fight: 'Nobody gets by me. Mostly.', near: 'Last gate. It is me.',
      offer: 'I know one game. This one.', won: 'Oh. Well done, you.', lost: 'It is behind me now. Like everything.' },
    'Ser Malachar': { greet: 'Every road here ends at me.', dark: 'Blind. Good.', seal: 'That road is closed.', keep: 'A plate for my armor.', wide: 'See what waits, then.', broken: 'You prefer the hard way.', pass: 'Good. Come to me sooner.', fight: 'All roads. One end.', near: 'No more forks.',
      offer: 'Lay it down.', won: 'It will not save you.', lost: 'You know where to find it.' },
    'Siegelord Vareth': { greet: 'I have watched longer marches fail.', dark: 'You trust the dark. So do I.', seal: 'Closed, by my hand.', keep: 'Your nerve, on my shoulders.', wide: 'Burn it all. It ends the same.', broken: 'Then I shall do it myself.', pass: 'Haste. The last mistake of many.', fight: 'You chose your road. I chose this ground.', near: 'Kneel, or draw.',
      offer: 'Wager what you lead with.', won: 'Good. Bring it to me.', lost: 'You armed me yourself.' }
  };
  var spoken = '';

  /** The same head for the fight, so the face across the table is the one the party meets. */
  function mask(name, tier) {
    var helm = helmOf(name, tier);
    return '<svg class="mw-mask" viewBox="-6 -8 132 68" aria-hidden="true"><path class="mw-shape" d="' + helm.shape + '"/><path class="mw-slot" d="' + helm.slot + '"/><path class="mw-trim" d="' + helm.trim + '"/>' +
      helm.eyes.map(function (x, i) {
        return '<ellipse class="mw-eye" cx="' + x + '" cy="' + helm.y + '" rx="6.200" ry="' + helm.ry[i] + '"/>';
      }).join('') + '</svg>';
  }

  function drawWatcher(run, host) {
    B.host = host;
    var w = run.watcher;
    host.classList.toggle('hidden', !w);
    if (!w) return;
    var tier = Math.max(0, Math.min(2, w.tier || 0));
    if (host.getAttribute('data-boss') !== w.name) {
      host.setAttribute('data-boss', w.name);
      var helm = helmOf(w.name, tier);
      host.innerHTML = '<span class="mw-id"><span class="mw-name"></span><span class="mw-seals"></span></span>' +
        '<span class="mw-head"><svg class="mw-helm" viewBox="0 0 120 60" aria-hidden="true">' +
          '<defs><linearGradient id="mwSteel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d3a63"/><stop offset=".55" stop-color="#1b1938"/><stop offset="1" stop-color="#0b0a1c"/></linearGradient></defs>' +
          '<path class="mw-shape" d="' + helm.shape + '"/><path class="mw-slot" d="' + helm.slot + '"/><path class="mw-trim" d="' + helm.trim + '"/>' +
          helm.eyes.map(function (x, i) {
            return '<g transform="translate(' + x + ',' + helm.y + ') rotate(' + (tier ? (i ? -9 : 9) * tier * 0.8 : 0) + ')"><g class="mw-lid"><ellipse class="mw-eye" rx="6.200" ry="' + helm.ry[i] + '"/><circle class="mw-pupil" r="1.900"/></g></g>';
          }).join('') + '</svg><i class="mw-held hidden"></i></span>' +
        '<span class="mw-line" aria-live="polite"></span>';
      host.querySelector('.mw-name').textContent = w.name;
    }
    setSeals(w.seals, false);
    // The move it won at its table, tucked under its head until it falls.
    var held = host.querySelector('.mw-held');
    held.classList.toggle('hidden', !w.holds);
    held.style.backgroundImage = w.holds && B.opts.heldArt ? 'url("' + B.opts.heldArt.replace(/"/g, '%22') + '")' : '';
    host.setAttribute('aria-label', w.name + ', boss of this Land. Holds ' + w.seals + (w.seals === 1 ? ' seal' : ' seals') + (w.holds ? ' and your ' + w.holds : '') + '. Read about seals.');
    var last = B.here && B.nodes.some(function (n) { return n.reachable && n.type === 'BOSS'; });
    var key = run.token + ':' + w.name;
    // A new boss waits for the Land's title card to lift, or it greets an empty room.
    if (spoken !== key && !B.here) { if (!B.opts.hushed || !B.opts.hushed()) { spoken = key; say('greet'); } }
    else if (last && spoken !== key + ':near') { spoken = key + ':near'; say('near'); }
  }

  function setSeals(count, fresh) {
    var box = B && B.host && B.host.querySelector('.mw-seals');
    if (!box) return;
    var html = '';
    for (var i = 0; i < Math.min(5, count); i++) html += '<i class="mw-seal' + (fresh && i === Math.min(5, count) - 1 ? ' is-new' : '') + '"></i>';
    box.innerHTML = html + (count > 5 ? '<b>' + count + '</b>' : '');
  }

  function say(kind) {
    var w = B && B.run.watcher, box = B && B.host && B.host.querySelector('.mw-line');
    var text = w && box && (LINES[w.name] || LINES['Ser Malachar'])[kind];
    if (!text) return;
    box.textContent = text;
    box.classList.add('is-on');
    clearTimeout(say._t);
    say._t = setTimeout(function () { box.classList.remove('is-on'); }, 3600);
  }

  /** The greeting a title card held back. */
  function greet() {
    if (B && B.host && B.run.watcher) drawWatcher(B.run, B.host);
  }

  function setMood(mood, quiet) {
    if (!B || !B.host) return;
    var host = B.host;
    host.classList.remove('is-narrow', 'is-wide');
    host.classList.add('is-' + mood);
    if (!quiet) say(mood === 'narrow' ? 'dark' : 'wide');
    clearTimeout(setMood._t);
    setMood._t = setTimeout(function () { host.classList.remove('is-narrow', 'is-wide'); }, 1900);
  }

  /** The pupils follow a point on the board. */
  function lookAt(x, y) {
    var helm = B && B.host && B.host.querySelector('.mw-helm');
    if (!helm) return;
    var box = B.svg.getBoundingClientRect(), h = helm.getBoundingClientRect();
    var dx = box.left + x - (h.left + h.width / 2), dy = box.top + y - (h.top + h.height / 2);
    var far = Math.max(1, Math.hypot(dx, dy));
    helm.style.setProperty('--look-x', (dx / far * 3.4).toFixed(2) + 'px');
    helm.style.setProperty('--look-y', (Math.max(-1, dy / far) * 1.3).toFixed(2) + 'px');
  }

  document.addEventListener('pointerdown', function () { if (skipBeat) skipBeat(); }, true);

  window.SiegeBoard = {
    render: render, walk: walk, comeBack: comeBack, light: light, scout: scout, dark: dark, broken: broken, dive: dive, greet: greet,
    mask: mask, isBoss: function (name) { return LINES.hasOwnProperty(name); }, fightLine: function (name) { return (LINES[name] || {}).fight || ''; },
    /** What the boss says at its table: 'offer', 'won' or 'lost', each from the player's side. */
    tableLine: function (name, kind) { return (LINES[name] || {})[kind] || ''; },
    roadTo: function (id) { return B ? roadKind(B.here, B.byId[id]) : ''; },
    /** Stops to the boss from where the party stands, or counted from one of the stops ahead. */
    stopsLeft: function (id) {
      if (!B) return null;
      return stopsLeft(B.byId, id != null ? [id] : B.nodes.filter(function (n) { return n.reachable; }).map(function (n) { return n.id; }));
    },
    showReach: showReach, clearOf: clearOf, say: say, lookAt: lookAt, signs: SIGNS, tint: TINT,
    /** Where a stop sits, for tests and for scrolling to it. */
    posOf: function (id) { var n = B && B.byId[id]; return n ? B.lay.pos(n) : null; },
    signSvg: function (sign) {
      return '<svg viewBox="0 0 24 24" class="sign-glyph" aria-hidden="true"><path d="' + (SIGNS[sign] || SIGNS.UNKNOWN).path + '"/></svg>';
    }
  };
})();
