/*
 * Campaign intro: the title scene and Medic Maddi's welcome, played before
 * the Old South Road prologue on a new campaign.
 *
 * The title and the welcome are a paper pop-up book drawn at screen resolution:
 * every shape is a cutout with an ink edge, a white card border and a hard
 * shadow, scenery folds up out of the ground as it comes on screen, and the
 * game's art (legendary walk cycles, Bob, Medic Maddi, the Knights, the
 * starters) becomes paper stickers.
 *   1. Title: Squire Bob runs through four biomes in turn, each with its
 *      legendary: Aerovane soaring over the coast (palms, trees, rocks),
 *      Glaciemperor plodding across a frozen sea (snowmen, snowballs, pines,
 *      crystals), Gymstone walking the far ridge of a red-rock canyon (cacti,
 *      boulders, tumbleweeds) and Pylord stomping through a volcanic plain
 *      whose volcano erupts in paper chunks. The next biome's page sweeps in
 *      behind a torn edge (BIOMES, ZONE, SWEEP).
 *   2. Welcome: Medic Maddi, the story's narrator, pops up behind her Checkpoint
 *      cart on a cardboard platform and introduces the four SiegeKnights, then
 *      the Siegelings, then Squire Bob, who has no Siegeling yet but makes his
 *      first bond today. Each line names who stands on the platform; the cast
 *      folds up out of the platform whenever it changes.
 *   3. Paper cutscene: the stage gives way to a papercraft diorama (DOM +
 *      CSS 3D). Cutouts with white paper borders pop up from the ground like a
 *      pop-up book; raiders slide in, folding paper cages spring up around the
 *      Siegelings, the SiegeKnights pop up to stop them, and Bob wanders in.
 *      Each line of Maddi's narration is one beat (PAPER_BEATS); beats add
 *      classes that CSS turns into motion, so the cast only ever moves forward.
 * Tap / click / Enter advances; Skip ends it. Presentation only: no game state.
 * Godot: Polygon2D cutouts and outlined Sprite2D stickers under a paper-grain
 * CanvasLayer, props tweening scale.y on entry; the dialogue is a RichTextLabel. The paper
 * diorama is a Node3D of unshaded Sprite3D cutouts (outlined), cages built from
 * four hinged MeshInstance3D faces, and one AnimationPlayer track per beat.
 */
(function () {
  'use strict';

  // Stage size in CSS pixels; size() sets them from the screen.
  var W = 960, H = 600;
  // Full-body stage cutouts of the Knights and Bob, cut cleanly from their overworld sheets (DOWN column, idle row)
  // by tools/sprites/build-stage-figures.py: no floor oval, no scraps of neighbouring cells. The single-pose frames
  // are waist-up.
  function stage(id) { return '/img/sprites/' + id + '/stage.webp'; }
  var ART = {
    bob: ['/img/sprites/squire-bob/left-walk-a.webp', '/img/sprites/squire-bob/left-idle.webp',
      '/img/sprites/squire-bob/left-walk-b.webp', '/img/sprites/squire-bob/left-idle.webp'],
    // Medic Maddi's Checkpoint cart (tools/sprites/build-medic-maddi.py): 'up' plays
    // once as she stands up from the counter, then 'idle' loops.
    maddi: { up: { src: '/img/sprites/medic-maddi/medic-maddi-up.webp', frames: 4, fps: 8 },
      idle: { src: '/img/sprites/medic-maddi/medic-maddi-idle.webp', frames: 6, fps: 6 }, w: 256, h: 300 },
    knights: [stage('pyla'), stage('tweeg'), stage('glacia'), stage('ser-airek')],
    squire: stage('squire-bob'),
    // The four starters' card art (transparent).
    siegelings: ['sundile', 'cacty', 'fawny', 'breezee'].map(function (id) { return '/img/siegelings/' + id + '.webp'; })
  };
  // stage: who stands on the platform for this line ('maddi' | 'knights' |
  // 'siegelings' | 'bob' | 'bond'), or 'paper' for a beat of the paper cutscene.
  var WELCOME = [
    { stage: 'maddi', line: 'Hello there! Welcome to the world of Siegelings!' },
    { stage: 'maddi', line: 'I’m Medic Maddi. I run the Checkpoint, patching up Siegelings and everyone brave enough to travel beside them.' },
    { stage: 'knights', line: 'Four realms keep the peace, each guarded by a SiegeKnight: Pyla of Emberfall, Tweeg of Rootwild, Glacia of Frostveil and Ser Airek of Zephyr Reach.' },
    { stage: 'siegelings', line: 'And these are Siegelings! Sundile, Cacty, Fawny and Breezee are just a few of the creatures who live across the four realms.' },
    { stage: 'siegelings', line: 'People travel with them and battle beside them. But a Siegeling can’t be bought: it chooses its partner, and that bond lasts a lifetime.' },
    { stage: 'bob', line: 'And this is Bob, a squire of the Order. He doesn’t have a Siegeling of his own yet…' },
    { stage: 'bond', line: '…but today, he’ll make his very first bond.' },
    { stage: 'maddi', line: 'If you or your Siegelings ever get hurt, come find me at a Checkpoint. Now, let me show you how it all began…' },
    { stage: 'paper', beat: 'meadow', line: 'Out on the Old South Road, wild Siegelings play in the meadows between the four realms.' },
    { stage: 'paper', beat: 'raiders', line: 'But lately, raiders have been sneaking in to steal them.' },
    { stage: 'paper', beat: 'cages', line: 'Snap! Their folding cages spring up around the Siegelings before they can run.' },
    { stage: 'paper', beat: 'knights', line: 'Today, though, the four SiegeKnights were waiting for them.' },
    { stage: 'paper', beat: 'standoff', line: 'And one quiet squire was walking right into the middle of it all…' }
  ];

  /** Who a welcome stage shows: stages that show the same cutout share a figure, so moving between them is no pop. */
  function stageFigure(s) { return s === 'bond' ? 'bob' : s; }

  var images = {};
  function img(src) {
    if (images[src]) return images[src];
    var im = new Image();
    im.decoding = 'async';
    im.src = src;
    images[src] = im;
    return im;
  }
  function ready(im) { return im && im.complete && im.naturalWidth > 0; }

  // ---- Paper stage: shared cutout helpers ------------------------------------
  /* The title and the welcome are a pop-up book drawn at screen resolution. Every shape is a paper cutout (an ink edge,
     a white card border and a hard drop shadow), props fold up out of the ground as they come on screen, and a paper
     grain sits over everything. Coordinates are CSS pixels (W x H); the context carries the device-pixel scale.
     Godot: Polygon2D cutouts with an outline shader under a grain CanvasLayer; each prop is a Node2D whose scale.y
     tweens 0 -> 1 with TRANS_BACK as it enters, and sprites are Sprite2D with the same outline shader. */
  var INK = '#2b203a', CARD = '#fffdf6', SHADE = 'rgba(43,25,58,.24)';
  var DPR = 1;

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(a, b, x) { var v = clamp01((x - a) / (b - a)); return v * v * (3 - 2 * v); }
  /** The pop-up spring: 0, an overshoot, then 1. */
  function springUp(p) { p = clamp01(p); var c = 2.2; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
  /** Cosmetic noise with a fixed seed, so the scenery looks the same every time. */
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  /** Fill a path as a paper cutout. o.edge: white border (px, 0 for none); o.shadow: drop (px); o.line: ink line only. */
  function paper(g, path, fill, o) {
    o = o || {};
    var e = o.edge == null ? 3 : o.edge, s = o.shadow == null ? 4 : o.shadow;
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (s) {
      g.translate(s * 0.35, s);
      path(g); g.fillStyle = SHADE; g.fill();
      if (e) { g.lineWidth = e * 2 + 2; g.strokeStyle = SHADE; g.stroke(); }
      g.translate(-s * 0.35, -s);
    }
    path(g);
    if (e) {
      g.lineWidth = e * 2 + 2.4; g.strokeStyle = INK; g.stroke();
      g.lineWidth = e * 2; g.strokeStyle = o.card || CARD; g.stroke();
    } else if (o.line) { g.lineWidth = o.line; g.strokeStyle = INK; g.stroke(); }
    g.fillStyle = fill; g.fill();
    g.restore();
  }
  function poly(pts) {
    return function (g) {
      g.beginPath(); g.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.closePath();
    };
  }
  /** Overlapping circles [[x, y, r], ...] as one cutout (clouds, canopies, snowmen). */
  function blobs(list) {
    return function (g) {
      g.beginPath();
      list.forEach(function (c) { g.moveTo(c[0] + c[2], c[1]); g.arc(c[0], c[1], c[2], 0, Math.PI * 2); });
    };
  }
  function oval(x, y, rx, ry) { return function (g) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }; }
  /** Rounded rectangles [[x, y, w, h, r], ...] as one cutout (cacti). */
  function pills(list) {
    return function (g) {
      g.beginPath();
      list.forEach(function (b) {
        var x = b[0], y = b[1], w = b[2], h = b[3], r = Math.min(b[4], w / 2, h / 2);
        g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
      });
    };
  }
  /** A layer of paper whose top edge is yFn(x), down to `bottom`. */
  function sheet(yFn, bottom) {
    return function (g) {
      g.beginPath(); g.moveTo(-30, bottom);
      for (var x = -30; x <= W + 30; x += 8) g.lineTo(x, yFn(x));
      g.lineTo(W + 30, bottom); g.closePath();
    };
  }
  /** A zig-zag cut leaf (palm fronds, flames): from (x, y) along angle a, drooping as it goes. */
  function leaf(x, y, a, len, wid, droop) {
    return function (g) {
      var pts = [], px = x, py = y, i;
      for (i = 1; i <= 7; i++) {
        var f = i / 7, ang = a + droop * f;
        px += Math.cos(ang) * len / 7; py += Math.sin(ang) * len / 7;
        pts.push([px, py, ang, wid * Math.sin(Math.min(f, 0.92) * Math.PI) * (i % 2 ? 1 : 0.6)]);
      }
      g.beginPath(); g.moveTo(x, y);
      pts.forEach(function (p) { g.lineTo(p[0] + Math.cos(p[2] - 1.57) * p[3], p[1] + Math.sin(p[2] - 1.57) * p[3]); });
      for (i = pts.length - 1; i >= 0; i--) { var p = pts[i]; g.lineTo(p[0] + Math.cos(p[2] + 1.57) * p[3], p[1] + Math.sin(p[2] + 1.57) * p[3]); }
      g.closePath();
    };
  }
  function star(x, y, r, points, inner) {
    return function (g) {
      g.beginPath();
      for (var i = 0; i < points * 2; i++) {
        var a = -Math.PI / 2 + i * Math.PI / points, rr = i % 2 ? r * (inner || 0.45) : r;
        g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.closePath();
    };
  }

  // Paper grain over the whole stage: noise plus a few fibres, multiplied in.
  var grain = null;
  function paperGrain(g) {
    if (!grain) {
      var c = document.createElement('canvas'); c.width = c.height = 180;
      var x = c.getContext('2d'), d = x.createImageData(180, 180);
      for (var i = 0; i < d.data.length; i += 4) {
        var v = 205 + hash(i * 0.37) * 50;
        d.data[i] = v; d.data[i + 1] = v - 3; d.data[i + 2] = v - 8; d.data[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      x.strokeStyle = 'rgba(120,105,90,.35)'; x.lineWidth = 0.7;
      for (var f = 0; f < 80; f++) {
        var fx = hash(f) * 180, fy = hash(f + 99) * 180, a = hash(f + 7) * 6.28;
        x.beginPath(); x.moveTo(fx, fy); x.quadraticCurveTo(fx + Math.cos(a + 1) * 5, fy + Math.sin(a + 1) * 5, fx + Math.cos(a) * 11, fy + Math.sin(a) * 11); x.stroke();
      }
      grain = g.createPattern(c, 'repeat');
    }
    g.save();
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.18;
    g.fillStyle = grain; g.fillRect(0, 0, W, H);
    g.restore();
  }

  /** A sprite (or one frame of a sheet) as a paper sticker: ink edge and white card border, built once per frame.
   *  up: build at this multiple of the source size; crisp: keep pixel art hard-edged while scaling up. */
  var stickers = {};
  function sticker(key, source, sx, sy, sw, sh, up, crisp) {
    if (stickers[key]) return stickers[key];
    if (!source || (source instanceof HTMLImageElement && !ready(source))) return null;
    up = up || 1;
    var aw = Math.round(sw * up), ah = Math.round(sh * up);
    var edge = Math.max(3, Math.round(Math.max(aw, ah) * 0.018)), pad = edge + 4;
    var w = aw + pad * 2, h = ah + pad * 2;
    function layer(color) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d');
      x.imageSmoothingEnabled = !crisp;
      x.drawImage(source, sx, sy, sw, sh, pad, pad, aw, ah);
      // Drop the faint haze some art carries at its edges, so the border hugs the figure itself.
      var data = x.getImageData(0, 0, w, h), d = data.data;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 48) d[i] = 0; else if (color) d[i] = 255;
      x.putImageData(data, 0, 0);
      if (color) { x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, w, h); }
      return c;
    }
    var art = layer(null), ink = layer(INK), card = layer(CARD);
    var out = document.createElement('canvas'); out.width = w; out.height = h;
    var o = out.getContext('2d'), i, a;
    for (i = 0; i < 24; i++) { a = i / 24 * Math.PI * 2; o.drawImage(ink, Math.cos(a) * (edge + 1.6), Math.sin(a) * (edge + 1.6)); }
    for (i = 0; i < 24; i++) { a = i / 24 * Math.PI * 2; o.drawImage(card, Math.cos(a) * edge, Math.sin(a) * edge); }
    o.drawImage(card, 0, 0);   // seal pinholes in thin parts of the art
    o.drawImage(art, 0, 0);
    stickers[key] = { canvas: out, pad: pad, aw: aw, ah: ah };
    return stickers[key];
  }
  /** Draw a sticker so its art fills the box (x, y, dw, dh), with a hard drop shadow. */
  function drawSticker(g, st, x, y, dw, dh) {
    var kx = dw / st.aw, ky = dh / st.ah;
    g.save();
    g.shadowColor = SHADE; g.shadowOffsetX = 2 * DPR; g.shadowOffsetY = 5 * DPR;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(st.canvas, x - st.pad * kx, y - st.pad * ky, st.canvas.width * kx, st.canvas.height * ky);
    g.restore();
  }
  /** Fold something up from its base at (x, y): s is the pop (0 flat .. 1 standing, with overshoot). */
  function popAt(g, x, y, s, draw) {
    if (s <= 0.02) return;
    g.save();
    g.translate(x, y);
    g.transform(1, 0, (1 - Math.min(1, s)) * 0.45, s, 0, 0);   // leans back while it is still folding up
    draw(g);
    g.restore();
  }

  // ---- Props: pop-up scenery, each drawn standing on (0, 0) and z tall ----------

  var PROPS = {
    tree: function (g, z) {
      paper(g, poly([-z * 0.07, 0, -z * 0.04, -z * 0.55, z * 0.04, -z * 0.55, z * 0.07, 0]), '#8a5a3b', { edge: 2 });
      paper(g, blobs([[0, -z * 0.7, z * 0.27], [-z * 0.22, -z * 0.55, z * 0.2], [z * 0.21, -z * 0.56, z * 0.21], [0, -z * 0.9, z * 0.19]]), '#5fae4e');
      paper(g, blobs([[-z * 0.08, -z * 0.8, z * 0.1], [z * 0.12, -z * 0.62, z * 0.08], [-z * 0.22, -z * 0.56, z * 0.07]]), '#86cc6a', { edge: 0, shadow: 0 });
    },
    palm: function (g, z, t) {
      paper(g, function (c) {
        c.beginPath(); c.moveTo(-z * 0.06, 0); c.quadraticCurveTo(-z * 0.03, -z * 0.5, z * 0.09, -z * 0.9);
        c.lineTo(z * 0.16, -z * 0.88); c.quadraticCurveTo(z * 0.06, -z * 0.5, z * 0.06, 0); c.closePath();
      }, '#b8834f', { edge: 2 });
      var sway = Math.sin(t * 1.6) * 0.06;
      [-2.95, -2.35, -1.7, -1.0, -0.35].forEach(function (a, i) {
        paper(g, leaf(z * 0.12, -z * 0.9, a + sway, z * 0.5, z * 0.09, a < -1.6 ? -0.9 : 0.9), i % 2 ? '#4c9a45' : '#5fb552', { edge: 2, shadow: 3 });
      });
      paper(g, blobs([[z * 0.08, -z * 0.86, z * 0.045], [z * 0.17, -z * 0.85, z * 0.04]]), '#7a4b2a', { edge: 1.5, shadow: 0 });
    },
    bush: function (g, z) {
      paper(g, blobs([[-z * 0.35, -z * 0.3, z * 0.32], [z * 0.05, -z * 0.5, z * 0.42], [z * 0.42, -z * 0.28, z * 0.3]]), '#4f9e48');
      paper(g, blobs([[-z * 0.05, -z * 0.62, z * 0.16], [z * 0.38, -z * 0.35, z * 0.1]]), '#74c062', { edge: 0, shadow: 0 });
      [[-z * 0.3, -z * 0.45], [z * 0.2, -z * 0.7], [z * 0.5, -z * 0.3]].forEach(function (p, i) {
        paper(g, star(p[0], p[1], z * 0.09, 5, 0.5), i % 2 ? '#ffd84a' : '#ff8fb1', { edge: 1.2, shadow: 0 });
      });
    },
    rock: function (g, z, t, col) {
      col = col || ['#8f8a96', '#b4afbb'];
      paper(g, poly([-z * 0.72, 0, -z * 0.62, -z * 0.55, -z * 0.15, -z, z * 0.45, -z * 0.82, z * 0.74, -z * 0.3, z * 0.68, 0]), col[0]);
      paper(g, poly([-z * 0.52, -z * 0.52, -z * 0.14, -z * 0.9, z * 0.12, -z * 0.64, -z * 0.2, -z * 0.4]), col[1], { edge: 0, shadow: 0 });
    },
    boulder: function (g, z, t) { PROPS.rock(g, z, t, ['#a4492f', '#cd7350']); },
    flowers: function (g, z) {
      [[-z * 0.5, 0.8], [0, 1], [z * 0.45, 0.7]].forEach(function (f, i) {
        g.strokeStyle = '#3f7f3a'; g.lineWidth = Math.max(1.5, z * 0.06);
        g.beginPath(); g.moveTo(f[0], 0); g.lineTo(f[0], -z * f[1]); g.stroke();
        paper(g, star(f[0], -z * f[1], z * 0.22, 6, 0.55), ['#ff8fb1', '#ffd84a', '#ffffff'][i], { edge: 1.5, shadow: 2 });
        paper(g, oval(f[0], -z * f[1], z * 0.07, z * 0.07), '#ffb03a', { edge: 0, shadow: 0 });
      });
    },
    snowman: function (g, z, t) {
      var white = '#f5f9ff';
      paper(g, blobs([[0, -z * 0.24, z * 0.25]]), white);
      g.strokeStyle = '#6b4a2e'; g.lineWidth = Math.max(2, z * 0.025); g.lineCap = 'round';
      var wave = Math.sin(t * 3) * z * 0.05;
      g.beginPath(); g.moveTo(-z * 0.14, -z * 0.58); g.lineTo(-z * 0.38, -z * 0.7 + wave); g.lineTo(-z * 0.44, -z * 0.78 + wave); g.stroke();
      g.beginPath(); g.moveTo(z * 0.14, -z * 0.58); g.lineTo(z * 0.38, -z * 0.66); g.lineTo(z * 0.45, -z * 0.62); g.stroke();
      paper(g, blobs([[0, -z * 0.58, z * 0.18]]), white);
      paper(g, blobs([[0, -z * 0.84, z * 0.14]]), white);
      paper(g, poly([-z * 0.15, -z * 0.73, z * 0.15, -z * 0.73, z * 0.15, -z * 0.67, z * 0.08, -z * 0.67, z * 0.12, -z * 0.5,
        z * 0.03, -z * 0.5, z * 0.0, -z * 0.67, -z * 0.15, -z * 0.67]), '#e8485a', { edge: 1.5, shadow: 2 });
      paper(g, poly([0, -z * 0.86, z * 0.2, -z * 0.83, 0, -z * 0.8]), '#ff8a2a', { edge: 1.2, shadow: 0 });
      paper(g, poly([-z * 0.17, -z * 0.95, z * 0.17, -z * 0.95, z * 0.17, -z * 0.99, z * 0.1, -z * 0.99, z * 0.1, -z * 1.16,
        -z * 0.1, -z * 1.16, -z * 0.1, -z * 0.99, -z * 0.17, -z * 0.99]), '#2f2c40', { edge: 1.5, shadow: 2 });
      g.fillStyle = INK;
      [[-z * 0.05, -z * 0.89], [z * 0.05, -z * 0.89], [0, -z * 0.6], [0, -z * 0.45], [0, -z * 0.3]].forEach(function (p) {
        g.beginPath(); g.arc(p[0], p[1], Math.max(1.4, z * 0.017), 0, Math.PI * 2); g.fill();
      });
    },
    snowballs: function (g, z) {
      var r = z * 0.3;
      [[-r * 0.95, -r], [r * 0.95, -r], [0, -r * 2.55]].forEach(function (b) {
        paper(g, blobs([[b[0], b[1], r]]), '#f5f9ff');
        paper(g, blobs([[b[0] - r * 0.35, b[1] - r * 0.35, r * 0.3]]), '#ffffff', { edge: 0, shadow: 0 });
        paper(g, poly([b[0] + r * 0.1, b[1] + r * 0.6, b[0] + r * 0.7, b[1] + r * 0.2, b[0] + r * 0.4, b[1] + r * 0.75]), '#cfe0f2', { edge: 0, shadow: 0 });
      });
    },
    pine: function (g, z) {
      paper(g, poly([-z * 0.05, 0, -z * 0.05, -z * 0.2, z * 0.05, -z * 0.2, z * 0.05, 0]), '#6b4a3a', { edge: 1.5 });
      for (var i = 0; i < 3; i++) {
        var y = -z * 0.15 - i * z * 0.25, w = z * (0.36 - i * 0.08), h = z * 0.42;
        paper(g, poly([-w, y, 0, y - h, w, y]), '#3f7f86');
        paper(g, poly([-w * 0.45, y - h * 0.55, 0, y - h, w * 0.45, y - h * 0.55, w * 0.2, y - h * 0.46, 0, y - h * 0.6, -w * 0.2, y - h * 0.46]),
          '#f5f9ff', { edge: 0, shadow: 0 });
      }
    },
    crystal: function (g, z) {
      [[-z * 0.22, -0.2, 0.65, '#bfe8fb'], [z * 0.2, 0.3, 0.55, '#9fd8f5'], [0, 0, 1, '#d8f3ff']].forEach(function (c) {
        g.save(); g.translate(c[0], 0); g.rotate(c[1] * 0.5);
        var hh = z * c[2], ww = z * 0.14;
        paper(g, poly([-ww, 0, -ww, -hh * 0.75, 0, -hh, ww, -hh * 0.75, ww, 0]), c[3], { edge: 2, shadow: 3 });
        paper(g, poly([0, -hh, ww, -hh * 0.75, ww, 0, 0, 0]), 'rgba(255,255,255,.55)', { edge: 0, shadow: 0 });
        g.restore();
      });
    },
    cactus: function (g, z) {
      var w = z * 0.2;
      paper(g, pills([[-w / 2, -z, w, z + 2, w / 2], [-z * 0.36, -z * 0.58, z * 0.3, w * 0.8, w * 0.4], [-z * 0.36, -z * 0.86, w * 0.8, z * 0.36, w * 0.4],
        [z * 0.06, -z * 0.46, z * 0.3, w * 0.8, w * 0.4], [z * 0.36 - w * 0.8, -z * 0.74, w * 0.8, z * 0.36, w * 0.4]]), '#5f9e4a');
      g.strokeStyle = '#447a35'; g.lineWidth = Math.max(1.2, z * 0.012);
      g.beginPath(); g.moveTo(0, -z * 0.93); g.lineTo(0, -z * 0.05); g.stroke();
      paper(g, star(0, -z * 1.0, z * 0.07, 5, 0.5), '#ff8fb1', { edge: 1, shadow: 0 });
    },
    tumbleweed: function (g, z, t) {
      g.save(); g.translate(0, -z * 0.5); g.rotate(t * 3);
      paper(g, oval(0, 0, z * 0.5, z * 0.5), '#c89a5a', { edge: 2, shadow: 3 });
      g.strokeStyle = '#8a6334'; g.lineWidth = Math.max(1, z * 0.04);
      for (var i = 0; i < 5; i++) { g.beginPath(); g.arc(0, 0, z * (0.12 + i * 0.07), i, i + 3.5); g.stroke(); }
      g.restore();
    },
    deadTree: function (g, z, t) {
      paper(g, poly([-z * 0.07, 0, -z * 0.04, -z * 0.5, -z * 0.3, -z * 0.78, -z * 0.26, -z * 0.82, -z * 0.02, -z * 0.6, 0, -z,
        z * 0.05, -z, z * 0.05, -z * 0.62, z * 0.28, -z * 0.86, z * 0.32, -z * 0.82, z * 0.06, -z * 0.48, z * 0.07, 0]), '#5a3f3c', { edge: 2 });
      var glow = 0.6 + Math.sin(t * 5) * 0.4;
      [[-z * 0.28, -z * 0.8], [0.02 * z, -z], [z * 0.3, -z * 0.84]].forEach(function (p) {
        paper(g, oval(p[0], p[1], z * 0.03, z * 0.03), 'rgba(255,' + Math.round(120 + glow * 80) + ',40,1)', { edge: 0, shadow: 0 });
      });
    },
    lavaRock: function (g, z, t) {
      PROPS.rock(g, z, t, ['#3a2420', '#54342c']);
      g.strokeStyle = '#ff7a26'; g.lineWidth = Math.max(1.5, z * 0.05); g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-z * 0.4, -z * 0.2); g.lineTo(-z * 0.1, -z * 0.45); g.lineTo(z * 0.05, -z * 0.3); g.lineTo(z * 0.35, -z * 0.6); g.stroke();
    }
  };

  /** A row of pop-up props scrolling right (Bob runs left). Each folds up as it scrolls on, and in turn as its page
   *  sweeps in (u: seconds into the biome, negative while its page is still sweeping across). */
  function propRow(g, list, t, u, speed, baseY) {
    var span = W + 320;
    list.forEach(function (p) {
      var x = ((p.at * span + t * speed) % span) - 160;
      if (x < -160 || x > W + 160) return;
      var z = p.z * H;
      var enter = springUp((x + z * 0.4) / Math.max(120, W * 0.14));
      var reveal = springUp((u + SWEEP - clamp01(x / W) * SWEEP + 0.1) / 0.5);
      var s = Math.min(enter, reveal);
      if (s <= 0.02) return;
      g.save();
      g.fillStyle = 'rgba(43,25,58,.16)';
      g.beginPath(); g.ellipse(x + z * 0.06, baseY + (p.dy || 0) * H + 2, z * 0.42 * Math.min(1, s), z * 0.06, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      popAt(g, x, baseY + (p.dy || 0) * H, s, function (c) { PROPS[p.k](c, z, t); });
    });
  }
  /** Paper sky: overlapping bands, each with a softly waved bottom edge casting a shadow on the next. */
  function sky(g, colors, y1, k) {
    for (var i = colors.length - 1; i >= 0; i--) {
      (function (by, i) {
        paper(g, function (c) {
          c.beginPath(); c.moveTo(-30, -30); c.lineTo(W + 30, -30);
          for (var x = W + 30; x >= -30; x -= 10) c.lineTo(x, by + Math.sin(x * 0.012 + i * 1.7 + k) * 5 + Math.sin(x * 0.031 + i) * 2);
          c.closePath();
        }, colors[i], { edge: 0, shadow: 3 });
      })(y1 * (i + 1) / colors.length, i);
    }
  }
  function cloud(g, x, y, w) {
    paper(g, blobs([[x, y, w * 0.2], [x + w * 0.24, y - w * 0.12, w * 0.24], [x + w * 0.5, y - w * 0.04, w * 0.2], [x + w * 0.7, y + w * 0.04, w * 0.14],
      [x + w * 0.3, y + w * 0.06, w * 0.18]]), '#ffffff', { edge: 2.5, shadow: 4 });
  }
  /** Scalloped ground or wave strip scrolling right; amp/freq shape the top edge. */
  function strip(g, top, amp, freq, t, speed, fill, o) {
    paper(g, sheet(function (x) { return top + Math.sin((x - t * speed) * freq) * amp + Math.sin((x - t * speed) * freq * 2.7 + 1) * amp * 0.35; }, H + 30), fill, o);
  }
  /** Flat-topped mesas/buttes or peaks along a scrolling band (canyon, ice and volcano backdrops). */
  function range(g, list, t, speed, base, fill, o, cap) {
    var span = W + 400;
    list.forEach(function (m) {
      var x = ((m.at * span + t * speed) % span) - 200, w = m.w * H, h = m.h * H;
      var pts = m.peak ? [x - w, base, x - w * 0.12, base - h, x + w * 0.1, base - h * 0.96, x + w, base]
        : [x - w / 2 - h * 0.25, base, x - w / 2, base - h, x + w / 2, base - h, x + w / 2 + h * 0.25, base];
      paper(g, poly(pts), m.c || fill, o);
      if (cap && m.peak) paper(g, poly([x - w * 0.12 - h * 0.28, base - h * 0.7, x - w * 0.12, base - h, x + w * 0.1, base - h * 0.96, x + w * 0.1 + h * 0.3, base - h * 0.68,
        x + w * 0.02, base - h * 0.76, x - w * 0.06, base - h * 0.66]), cap, { edge: 0, shadow: 0 });
      if (cap && !m.peak) paper(g, poly([x - w / 2, base - h * 0.62, x + w / 2, base - h * 0.62, x + w / 2 + h * 0.03, base - h * 0.55, x - w / 2 - h * 0.03, base - h * 0.55]), cap, { edge: 0, shadow: 0 });
    });
  }

  // ---- Title scene ---------------------------------------------------------

  /* Bob runs through four biomes, one after another; each is a page of the pop-up book that sweeps in from the left
     behind a torn edge. back() paints scenery behind the legendary and Bob, front() the props in front of Bob.
     Godot: one Node2D page per biome, revealed by a torn-edge clip shader. */
  var ZONE = 6.5, SWEEP = 1.6;   // seconds per biome; seconds for the next page to sweep across
  // legend: the legendary's walk (or flight) cycle, a strip of frames built from its card's OVERLAY art by
  // tools/sprites/build-legendary-walks.py (sizes mirror img/sprites/legendaries/walk.json).
  // Godot: an AnimatedSprite2D / SpriteFrames per legendary.
  function walkStrip(id, w, fps) { return { src: '/img/sprites/legendaries/' + id + '-walk.webp', w: w, h: 380, frames: 8, fps: fps }; }
  // Props per biome: k (PROPS key), at (place along the loop, 0..1), z (height as a fraction of the screen height).
  var BIOMES = [
    { id: 'coast', legend: walkStrip('aerovane', 357, 9), back: backCoast, front: frontCoast,
      mid: [{ k: 'palm', at: 0.02, z: 0.3 }, { k: 'rock', at: 0.16, z: 0.07 }, { k: 'tree', at: 0.3, z: 0.25 }, { k: 'palm', at: 0.47, z: 0.27 },
        { k: 'bush', at: 0.6, z: 0.08 }, { k: 'tree', at: 0.74, z: 0.22 }, { k: 'palm', at: 0.88, z: 0.32 }],
      fore: [{ k: 'flowers', at: 0.05, z: 0.06 }, { k: 'bush', at: 0.3, z: 0.09 }, { k: 'rock', at: 0.55, z: 0.06 }, { k: 'flowers', at: 0.78, z: 0.05 }] },
    { id: 'ice', legend: walkStrip('glaciemperor', 424, 9), back: backIce, front: frontIce,
      mid: [{ k: 'pine', at: 0.03, z: 0.27 }, { k: 'snowman', at: 0.17, z: 0.17 }, { k: 'pine', at: 0.32, z: 0.22 }, { k: 'snowballs', at: 0.47, z: 0.1 },
        { k: 'pine', at: 0.6, z: 0.3 }, { k: 'snowman', at: 0.76, z: 0.15 }, { k: 'crystal', at: 0.9, z: 0.12 }],
      fore: [{ k: 'snowballs', at: 0.1, z: 0.07 }, { k: 'crystal', at: 0.38, z: 0.08 }, { k: 'snowman', at: 0.62, z: 0.12 }, { k: 'snowballs', at: 0.85, z: 0.06 }] },
    { id: 'canyon', legend: walkStrip('gymstone', 258, 6), back: backCanyon, front: frontCanyon,
      mid: [{ k: 'boulder', at: 0.02, z: 0.14 }, { k: 'cactus', at: 0.15, z: 0.2 }, { k: 'boulder', at: 0.3, z: 0.2 }, { k: 'tumbleweed', at: 0.44, z: 0.06 },
        { k: 'cactus', at: 0.56, z: 0.24 }, { k: 'boulder', at: 0.72, z: 0.11 }, { k: 'cactus', at: 0.86, z: 0.17 }],
      fore: [{ k: 'rock', at: 0.08, z: 0.06 }, { k: 'tumbleweed', at: 0.35, z: 0.07 }, { k: 'boulder', at: 0.6, z: 0.08 }, { k: 'cactus', at: 0.85, z: 0.1 }] },
    { id: 'volcano', legend: walkStrip('pylord', 305, 8), back: backVolcano, front: frontVolcano,
      mid: [{ k: 'deadTree', at: 0.04, z: 0.22 }, { k: 'lavaRock', at: 0.18, z: 0.12 }, { k: 'deadTree', at: 0.36, z: 0.18 }, { k: 'lavaRock', at: 0.52, z: 0.16 },
        { k: 'deadTree', at: 0.68, z: 0.25 }, { k: 'lavaRock', at: 0.84, z: 0.09 }],
      fore: [{ k: 'lavaRock', at: 0.12, z: 0.06 }, { k: 'deadTree', at: 0.42, z: 0.1 }, { k: 'lavaRock', at: 0.7, z: 0.07 }] }
  ];
  // Later story pages use the actual transparent card overlay, trimmed and served
  // locally so the paper stencil never reads pixels from a cross-origin canvas.
  var CHAPTERS = [
    ['water', 'conchious', 'Conchious', 'Tidal Grotto', ['#124a70','#287da5','#6bc6ce'], ['#155f88','#39a4ac','#b2edef'], 'shell'],
    ['metal', 'siegebot', 'Siegebot', 'Ironworks', ['#39394e','#667684','#a5b7ba'], ['#4b5664','#78858c','#f1ae70'], 'gear'],
    ['poison', 'toxsleaf', 'Toxsleaf', 'Sporefen', ['#243741','#56674f','#acaa6b'], ['#4e563f','#74884b','#d2de71'], 'mushroom'],
    ['electric', 'new-siegli', 'Zeel', 'Storm Ridge', ['#302857','#5765a9','#a6b9ed'], ['#434b83','#6b7dba','#ffe271'], 'bolt'],
    ['light', 'patience', 'Patience', 'Dawn Sanctum', ['#9d7a9f','#ddb7ad','#ffe6ad'], ['#b9949d','#e2ba78','#fff3bd'], 'window'],
    ['shadow', 'penitence', 'Penitence', 'Eclipse Ruins', ['#24213f','#4e3c70','#8775a0'], ['#393250','#62507a','#d1a0e4'], 'eclipse'],
    ['psychic', 'gos', 'Gos', 'Astral Observatory', ['#332656','#765590','#cf92bf'], ['#584471','#9c6d9d','#ffd0ee'], 'orbit'],
    ['undead', 'mors', 'Mors', 'Lantern Necropolis', ['#222f42','#41546b','#839587'], ['#35475b','#63766c','#adf3c1'], 'lantern']
  ].reduce(function (pages, row) {
    pages[row[0]] = { id: row[0], legend: { src: '/img/sprites/legendaries/' + row[1] + '-paper.webp' },
      name: row[2], subtitle: row[3], sky: row[4], paper: row[5], motif: row[6] };
    return pages;
  }, {});

  function chapterProp(g, z, t, page) {
    var c = page.paper, mode = page.motif;
    if (mode === 'shell') {
      paper(g, blobs([[-z*.22,-z*.32,z*.25],[0,-z*.52,z*.34],[z*.23,-z*.34,z*.26]]), c[2]);
      [-.34,-.15,.15,.34].forEach(function (x) { paper(g, poly([0,-z*.12,z*x,-z*.64,z*(x+.023),-z*.62]), c[1], {edge:0,shadow:0}); });
    } else if (mode === 'gear') {
      paper(g, star(0,-z*.49,z*.49,12,.8), c[2]);
      paper(g, oval(0,-z*.49,z*.18,z*.18), c[0]);
    } else if (mode === 'mushroom') {
      paper(g, pills([[-z*.11,-z*.52,z*.22,z*.54,z*.07]]), c[2]);
      paper(g, blobs([[-z*.22,-z*.53,z*.21],[0,-z*.72,z*.28],[z*.24,-z*.53,z*.2]]), c[1]);
      paper(g, oval(-z*.08,-z*.76,z*.08,z*.048), c[2], {edge:0,shadow:0});
    } else if (mode === 'bolt') {
      paper(g, poly([z*.16,-z,-z*.34,-z*.42,-z*.02,-z*.42,-z*.19,0,z*.36,-z*.62,z*.03,-z*.62]), c[2]);
    } else if (mode === 'window') {
      paper(g, poly([-z*.29,0,-z*.29,-z*.62,0,-z,z*.29,-z*.62,z*.29,0]), c[2]);
      paper(g, star(0,-z*.48,z*.21,6,.42), c[1], {edge:0,shadow:0});
    } else if (mode === 'eclipse') {
      paper(g, oval(0,-z*.51,z*.46,z*.46), c[2]);
      paper(g, oval(z*.13,-z*.59,z*.35,z*.35), c[0], {edge:0,shadow:0});
    } else if (mode === 'orbit') {
      paper(g, oval(0,-z*.44,z*.52,z*.15), c[2]);
      paper(g, oval(0,-z*.44,z*.42,z*.07), c[0], {edge:0,shadow:0});
      paper(g, star(0,-z*.55,z*.29,4,.42), c[2]);
    } else {
      paper(g, poly([-z*.27,-z*.2,-z*.21,-z*.71,0,-z*.92,z*.21,-z*.71,z*.27,-z*.2]), c[0]);
      paper(g, poly([-z*.13,-z*.3,-z*.1,-z*.63,0,-z*.75,z*.1,-z*.63,z*.13,-z*.3]), c[2], {edge:0,shadow:0});
    }
  }

  function chapterScene(g, t, page, still) {
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    var L = layout(), c = page.paper, im = img(page.legend.src);
    sky(g, page.sky, L.horizon + 60, 1);
    for (var i = 0; i < 7; i++) {
      var sx = (i + .5) * W / 7, sy = L.horizon * (.56 + hash(i + 6) * .32);
      paper(g, star(sx, sy, 4 + hash(i + 20) * 7, 4, .4), c[2], {edge:0,shadow:0});
    }
    strip(g, L.horizon, H*.045, .01, t, 9, c[1], {edge:2,shadow:4});
    strip(g, L.shore, H*.018, .016, t, 13, c[0], {edge:3,shadow:4});
    if (ready(im)) {
      var art = sticker(page.legend.src, im, 0, 0, im.naturalWidth, im.naturalHeight, 1, false);
      var h = Math.min(H*.33, W*.59*im.naturalHeight/im.naturalWidth);
      var w = h * im.naturalWidth/im.naturalHeight;
      popAt(g, W*.49, L.shore + H*.015, still ? 1 : springUp((t-.25)/.72), function (ctx) {
        drawSticker(ctx, art, -w/2, -h, w, h);
      });
    }
    [[.12,.24,.22],[.83,.22,.47],[.96,.15,.67],[.23,.105,.74],[.74,.10,.91]].forEach(function (v, n) {
      var isFront = n >= 3;
      popAt(g, W*v[0], isFront ? H*.984 : L.mid, still ? 1 : springUp((t-v[2])/.45), function (ctx) {
        chapterProp(ctx, H*v[1], t, page);
      });
    });
    var f = still ? 1 : Math.floor(t * 8) % ART.bob.length, frame = img(ART.bob[f]);
    if (ready(frame)) {
      var bs = sticker('bob-run-' + f, frame, 0, 0, frame.naturalWidth, frame.naturalHeight, 2, true);
      var bh = Math.min(H*.20, 180), bw = bh * frame.naturalWidth / frame.naturalHeight;
      drawSticker(g, bs, W*(still ? .61 : .70 - Math.min(t/5,.9)*.16), L.feet-bh, bw, bh);
    }
    paperGrain(g);
  }

  function layout() {
    var horizon = Math.round(H * 0.5), shore = Math.round(H * 0.68);
    return { horizon: horizon, shore: shore, mid: shore + (H - shore) * 0.1, feet: shore + (H - shore) * 0.7, fore: H + 4 };
  }
  var CLOUDS = [0.05, 0.27, 0.46, 0.7, 0.88].map(function (at, i) { return { at: at, y: 0.1 + hash(i + 3) * 0.24, w: 0.07 + hash(i + 9) * 0.06, speed: 6 + hash(i) * 6 }; });

  function backCoast(g, t, u, legend) {
    var L = layout(), hz = L.horizon, sh = L.shore;
    sky(g, ['#7cc4f4', '#8fcdfb', '#a2d8ff', '#b6e3ff', '#cdeeff'], hz + 8, 0);
    // The sun, a paper disc with cut rays turning slowly.
    var sx = W * 0.14, sy = hz * 0.3, sr = Math.min(W, H) * 0.06;
    g.save(); g.translate(sx, sy); g.rotate(t * 0.15);
    paper(g, star(0, 0, sr * 1.7, 12, 0.66), '#ffe48a', { edge: 2, shadow: 3 });
    g.restore();
    paper(g, oval(sx, sy, sr, sr), '#ffcf3f', { edge: 3, shadow: 4 });
    CLOUDS.forEach(function (c) {
      var span = W + 300, x = ((c.at * span + t * c.speed) % span) - 200;
      cloud(g, x, c.y * hz, c.w * W + 40);
    });
    // The sea in waved strips, each with foam crescents.
    [['#79b8f2', 0, 6], ['#5d9fe8', 0.33, 10], ['#4b8bdc', 0.66, 16]].forEach(function (s, i) {
      var top = hz + (sh - hz) * s[1];
      strip(g, top, 3, 0.05, t, s[2], s[0], { edge: 0, shadow: 3, line: 1.4 });
      for (var j = 0; j < 6; j++) {
        var span = W + 80, fx = ((j / 6 * span + hash(j + i * 7) * 60 + t * s[2]) % span) - 40;
        paper(g, oval(fx, top + (sh - hz) * 0.16, 9 + hash(j) * 8, 2.2), '#eaf6ff', { edge: 0, shadow: 0 });
      }
    });
    strip(g, sh - 6, 3, 0.03, t, 30, '#f3dca0', { edge: 3, shadow: 4 });   // beach
    legend();   // Aerovane flies behind the palms and trees
    propRow(g, BIOMES[0].mid, t, u, 30, L.mid);
    strip(g, sh + (H - sh) * 0.3, 4, 0.045, t, 50, '#8fd16a', { edge: 3, shadow: 4 });   // grass Bob runs on
  }
  function frontCoast(g, t, u) {
    var L = layout();
    strip(g, H * 0.96, 3, 0.06, t, 70, '#6fb954', { edge: 3, shadow: 4 });
    propRow(g, BIOMES[0].fore, t, u, 70, L.fore);
  }

  function backIce(g, t, u, legend) {
    var L = layout(), hz = L.horizon, sh = L.shore, i;
    sky(g, ['#2f3f7c', '#3e5394', '#5670ac', '#7a95c8', '#a9c0e2'], hz, 2);
    for (i = 0; i < 18; i++) {   // stars twinkling
      var tw = 0.6 + Math.sin(t * 3 + i * 1.3) * 0.4;
      paper(g, star(hash(i + 40) * W, hash(i + 60) * hz * 0.6, 3 + tw * 3, 4, 0.35), '#fdf8d8', { edge: 0, shadow: 0 });
    }
    // The aurora: two ribbons of paper, rippling.
    [['rgba(127,240,200,.75)', 0.2, 0], ['rgba(159,216,255,.7)', 0.3, 2]].forEach(function (rb) {
      paper(g, function (c) {
        c.beginPath();
        for (var x = -20; x <= W + 20; x += 10) c.lineTo(x, hz * rb[1] + Math.sin(x * 0.01 + t * 0.8 + rb[2]) * 18 + Math.sin(x * 0.004 + rb[2]) * 20);
        for (x = W + 20; x >= -20; x -= 10) c.lineTo(x, hz * rb[1] + 14 + Math.sin(x * 0.01 + t * 0.8 + rb[2] + 0.4) * 18 + Math.sin(x * 0.004 + rb[2]) * 20);
        c.closePath();
      }, rb[0], { edge: 0, shadow: 0 });
    });
    range(g, [{ at: 0.05, w: 0.22, h: 0.26, peak: 1 }, { at: 0.3, w: 0.26, h: 0.32, peak: 1 }, { at: 0.55, w: 0.2, h: 0.22, peak: 1 },
      { at: 0.78, w: 0.28, h: 0.3, peak: 1 }], t, 3, hz + 4, '#9fb3d8', { edge: 3, shadow: 5 }, '#f5f9ff');
    range(g, [{ at: 0.15, w: 0.16, h: 0.14, peak: 1 }, { at: 0.42, w: 0.2, h: 0.17, peak: 1 }, { at: 0.7, w: 0.15, h: 0.12, peak: 1 },
      { at: 0.92, w: 0.18, h: 0.15, peak: 1 }], t, 6, hz + 4, '#c9d8ef', { edge: 3, shadow: 5 }, '#ffffff');
    // The frozen sea, with ink cracks and glints sliding by.
    strip(g, hz, 1.5, 0.02, t, 10, '#d9eef9', { edge: 2, shadow: 3 });
    strip(g, hz + (sh - hz) * 0.5, 2, 0.03, t, 14, '#c3e3f5', { edge: 0, shadow: 2, line: 1.2 });
    g.save(); g.strokeStyle = 'rgba(43,32,58,.45)'; g.lineWidth = 1.2;
    for (i = 0; i < 7; i++) {
      var span = W + 120, cx = ((i / 7 * span + t * 12) % span) - 60, cy = hz + 8 + hash(i + 5) * (sh - hz - 16);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 14, cy + 3); g.lineTo(cx + 24, cy - 2); g.lineTo(cx + 34, cy + 2); g.stroke();
    }
    g.restore();
    legend();   // Glaciemperor walks the ice behind the snowbank, pines and snowmen
    strip(g, sh - 4, 4, 0.035, t, 30, '#eef5fc', { edge: 3, shadow: 4 });   // snowbank
    propRow(g, BIOMES[1].mid, t, u, 30, L.mid);
    strip(g, sh + (H - sh) * 0.3, 4, 0.05, t, 50, '#f8fbff', { edge: 3, shadow: 4 });
  }
  function frontIce(g, t, u) {
    var L = layout(), i;
    strip(g, H * 0.96, 3, 0.06, t, 70, '#e1edf9', { edge: 3, shadow: 4 });
    propRow(g, BIOMES[1].fore, t, u, 70, L.fore);
    for (i = 0; i < 46; i++) {   // snow: little paper flakes drifting with the run
      var span = W + 20, x = ((hash(i) * span + t * (16 + (i % 4) * 5)) % span) - 10, y = (hash(i + 50) * H + t * (24 + (i % 3) * 10)) % H;
      paper(g, oval(x, y, i % 5 ? 2.2 : 3.4, i % 5 ? 2.2 : 3.4), '#ffffff', { edge: 0, shadow: 1.5 });
    }
  }

  function canyonRidgeY() { return Math.round(layout().horizon * 0.72); }
  function backCanyon(g, t, u, legend) {
    var L = layout(), hz = L.horizon, sh = L.shore, ry = canyonRidgeY();
    sky(g, ['#ef9550', '#f3a35b', '#f6b56c', '#f8c682', '#fbdca8'], ry + 10, 4);
    var sx = W * 0.2, sy = hz * 0.3, sr = Math.min(W, H) * 0.055;
    paper(g, oval(sx, sy, sr * 1.45, sr * 1.45), 'rgba(255,241,201,.55)', { edge: 0, shadow: 0 });
    paper(g, oval(sx, sy, sr, sr), '#fff1c9', { edge: 3, shadow: 4 });
    // The far ridge Gymstone walks along: a long mesa line with buttes breaking the skyline.
    range(g, [{ at: 0.1, w: 0.12, h: 0.08 }, { at: 0.45, w: 0.08, h: 0.11 }, { at: 0.8, w: 0.14, h: 0.06 }], t, 2, ry + 2, '#b86a52', { edge: 2, shadow: 3 });
    paper(g, sheet(function () { return ry; }, hz + 20), '#b86a52', { edge: 3, shadow: 4 });
    legend();   // Gymstone walks the lighter far ridge, behind the big red buttes
    // The big red buttes top out at the ridge line, so they hide only Gymstone's feet as he passes behind them.
    range(g, [{ at: 0.02, w: 0.3, h: 0.13 }, { at: 0.35, w: 0.22, h: 0.1 }, { at: 0.62, w: 0.34, h: 0.15 }, { at: 0.9, w: 0.2, h: 0.09 }],
      t, 7, hz + 10, '#a4492f', { edge: 3, shadow: 5 }, '#c96a48');
    strip(g, hz + 8, 2, 0.02, t, 12, '#d98a4e', { edge: 2, shadow: 4 });
    strip(g, hz + (sh - hz) * 0.55, 2.5, 0.03, t, 18, '#cf7c42', { edge: 0, shadow: 3, line: 1.2 });
    strip(g, sh - 4, 4, 0.035, t, 30, '#e0a066', { edge: 3, shadow: 4 });
    propRow(g, BIOMES[2].mid, t, u, 30, L.mid);
    strip(g, sh + (H - sh) * 0.3, 4, 0.05, t, 50, '#dc9256', { edge: 3, shadow: 4 });
  }
  function frontCanyon(g, t, u) {
    var L = layout();
    strip(g, H * 0.96, 3, 0.06, t, 70, '#c9783f', { edge: 3, shadow: 4 });
    propRow(g, BIOMES[2].fore, t, u, 70, L.fore);
  }

  /** The volcano erupts every few seconds, throwing paper chunks of lava that pop open in the air and tumble down. */
  function volcano(g, x, base, h, t) {
    var top = base - h, half = h * 0.95, P = 3.4, k = Math.floor(t / P), a = t - k * P;
    var jolt = a < 0.25 ? Math.sin(a * 40) * 2 : 0;
    // Smoke puffs: grey paper clouds rising from the crater.
    for (var j = 0; j < 6; j++) {
      var q = (t * 0.2 + j / 6) % 1, r = h * 0.07 * (0.6 + q * 1.8);
      g.save(); g.globalAlpha = 1 - q * q;
      paper(g, blobs([[x + q * h * 0.5 + Math.sin(q * 6 + j) * h * 0.05, top - q * h * 1.0, r], [x + q * h * 0.5 + r * 0.8, top - q * h * 1.0 + r * 0.3, r * 0.7]]),
        j % 2 ? '#5a4048' : '#6e5560', { edge: 2, shadow: 3 });
      g.restore();
    }
    g.save(); g.translate(jolt, 0);
    paper(g, poly([x - half, base, x - h * 0.17, top, x + h * 0.17, top, x + half, base]), '#3b1f22', { edge: 4, shadow: 6 });
    paper(g, poly([x - half * 0.97, base, x - h * 0.17, top + 2, x - h * 0.05, top + 2, x - half * 0.4, base]), '#4d2a2a', { edge: 0, shadow: 0 });
    paper(g, function (c) {   // lava runs down the flank
      c.beginPath(); c.moveTo(x - h * 0.08, top + 2);
      c.quadraticCurveTo(x - h * 0.2, top + h * 0.4, x - h * 0.32, base - 4); c.lineTo(x - h * 0.24, base - 4);
      c.quadraticCurveTo(x - h * 0.08, top + h * 0.45, x + h * 0.02, top + 2);
      c.moveTo(x + h * 0.06, top + 2); c.quadraticCurveTo(x + h * 0.14, top + h * 0.5, x + h * 0.36, base - 4); c.lineTo(x + h * 0.42, base - 4);
      c.quadraticCurveTo(x + h * 0.2, top + h * 0.4, x + h * 0.13, top + 2);
    }, '#ff6a1f', { edge: 1.5, shadow: 0 });
    paper(g, oval(x, top + 1, h * 0.17, h * 0.035), '#ffb03a', { edge: 2, shadow: 0 });
    g.restore();
    if (a < 0.5) {   // the blast: a paper starburst at the crater
      g.save(); g.translate(x, top - h * 0.05); g.scale(springUp(a * 4), springUp(a * 4)); g.globalAlpha = 1 - clamp01((a - 0.3) / 0.2);
      paper(g, star(0, 0, h * 0.22, 9, 0.5), '#ffd84a', { edge: 3, shadow: 3 });
      paper(g, star(0, 0, h * 0.11, 9, 0.5), '#ff5a1f', { edge: 0, shadow: 0 });
      g.restore();
    }
    for (var i = 0; i < 16; i++) {   // lava chunks flung out, spinning, folding open as they fly
      var n = k * 31 + i, ang = -Math.PI / 2 + (hash(n) - 0.5) * 1.9, sp = h * (0.6 + hash(n + 1) * 0.7);
      var px = x + Math.cos(ang) * sp * a, py = top + Math.sin(ang) * sp * a + 0.5 * h * 1.4 * a * a;
      if (py > base + 30) continue;
      var r = h * 0.05 * (0.6 + hash(n + 2) * 0.9);
      g.save(); g.translate(px, py); g.rotate(a * (hash(n + 3) * 8 - 4)); g.scale(springUp(a * 5), springUp(a * 5));
      paper(g, poly([-r, -r * 0.6, r * 0.2, -r, r, -r * 0.2, r * 0.5, r * 0.8, -r * 0.7, r * 0.5]), ['#ff5a1f', '#ffb347', '#ffd84a', '#e2381d'][i % 4], { edge: 2, shadow: 3 });
      g.restore();
    }
  }
  function backVolcano(g, t, u, legend) {
    var L = layout(), hz = L.horizon, sh = L.shore, i;
    sky(g, ['#2a0f1c', '#4a1420', '#7a1f1e', '#b33b1c', '#e0662a'], hz, 6);
    volcano(g, W * 0.68, hz + 6, hz * 0.62, t);
    range(g, [{ at: 0.1, w: 0.2, h: 0.08, peak: 1 }, { at: 0.38, w: 0.16, h: 0.06, peak: 1 }, { at: 0.86, w: 0.22, h: 0.09, peak: 1 }],
      t, 5, hz + 6, '#3a1a18', { edge: 3, shadow: 4 });
    strip(g, hz + 4, 2, 0.02, t, 12, '#4a2420', { edge: 2, shadow: 4 });
    for (i = 0; i < 3; i++) {   // lava rivers across the plain
      var y = hz + 10 + i * (sh - hz - 14) / 3;
      paper(g, function (c) {
        c.beginPath();
        for (var x = -20; x <= W + 20; x += 10) c.lineTo(x, y + Math.sin((x - t * 14) * 0.02 + i * 1.7) * 4);
        for (x = W + 20; x >= -20; x -= 10) c.lineTo(x, y + 4 + Math.sin((x - t * 14) * 0.02 + i * 1.7) * 4 + Math.sin(x * 0.05 + i) * 1.5);
        c.closePath();
      }, i % 2 ? '#ff7a26' : '#ffb347', { edge: 0, shadow: 2, line: 1.2 });
    }
    strip(g, sh - 4, 4, 0.035, t, 30, '#3b201c', { edge: 3, shadow: 4 });
    legend();   // Pylord stomps behind the dead trees and lava rocks
    propRow(g, BIOMES[3].mid, t, u, 30, L.mid);
    strip(g, sh + (H - sh) * 0.3, 4, 0.05, t, 50, '#4a2420', { edge: 3, shadow: 4 });
  }
  function frontVolcano(g, t, u) {
    var L = layout(), i;
    strip(g, H * 0.96, 3, 0.06, t, 70, '#2e1714', { edge: 3, shadow: 4 });
    propRow(g, BIOMES[3].fore, t, u, 70, L.fore);
    for (i = 0; i < 26; i++) {   // embers: paper sparks rising
      var span = W + 10, x = ((hash(i) * span + t * (10 + (i % 3) * 5)) % span) - 5, y = H - ((hash(i + 30) * H + t * (30 + (i % 4) * 10)) % H);
      g.save(); g.translate(x, y); g.rotate(t * 2 + i);
      paper(g, poly([0, -4, 2.5, 0, 0, 4, -2.5, 0]), i % 3 ? '#ffb347' : '#ff5a1f', { edge: 0, shadow: 0 });
      g.restore();
    }
  }

  /** Where the title is in its loop: the biome showing, and (while sweeping) the next one and the seam's x. */
  function titleState(t) {
    var n = Math.floor(t / ZONE), u = t - n * ZONE;
    var cur = n % BIOMES.length, next = (n + 1) % BIOMES.length;
    var sweep = u > ZONE - SWEEP ? (u - (ZONE - SWEEP)) / SWEEP : -1;
    // Ease the seam so it starts and lands softly; it travels left to right (the world scrolls right as Bob runs left).
    var e = sweep < 0 ? 0 : sweep * sweep * (3 - 2 * sweep);
    return { cur: cur, next: next, u: u, sweep: sweep, seam: sweep < 0 ? -1 : e * (W + 60) - 30 };
  }
  /** The torn edge of the incoming page, as a path left of the seam. */
  function tornPath(seam) {
    return function (g) {
      g.beginPath(); g.moveTo(-40, -20);
      for (var y = -20, i = 0; y <= H + 20; y += 16, i++) g.lineTo(seam + (hash(i * 3.1) - 0.5) * 16, y);
      g.lineTo(-40, H + 20); g.closePath();
    };
  }

  function drawTitle(g, t) {
    var st = titleState(t);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    img(BIOMES[(st.cur + 1) % BIOMES.length].legend.src);   // fetch the next walk strip ahead of its sweep
    function page(biome, u, part) {
      // Each biome draws its legendary at its own depth: behind the props, in front of the far scenery.
      if (part === 'back') BIOMES[biome].back(g, t, u, function () { drawLegend(g, t, u, biome); });
      else BIOMES[biome].front(g, t, u);
    }
    function both(part) {
      if (st.sweep < 0) { page(st.cur, st.u, part); return; }
      g.save(); outside(st.seam); g.clip('evenodd');   // the old page, right of the torn edge
      page(st.cur, st.u, part);
      g.restore();
      g.save(); tornPath(st.seam)(g); g.clip();
      page(st.next, st.u - ZONE, part);
      g.restore();
    }
    function outside(seam) { tornPath(seam)(g); g.rect(-50, -50, W + 100, H + 100); }
    both('back');
    // Squire Bob running along the shore, his walk cycle at a running pace, as a paper sticker.
    // Raw frames: they are already clean cutouts, and the map's matte cleaner punched holes and left edge pixels that the
    // sticker border then outlined.
    var f = Math.floor(t * 8) % ART.bob.length, frame = img(ART.bob[f]);
    var bs = ready(frame) && sticker('bob-run-' + f, frame, 0, 0, frame.naturalWidth, frame.naturalHeight, 2, true);
    if (bs) {
      var L = layout(), bh = Math.min(H * 0.24, 230), bw = bh * frame.naturalWidth / frame.naturalHeight;
      drawSticker(g, bs, W * 0.6, L.feet - bh - Math.abs(Math.sin(t * Math.PI * 4)) * bh * 0.025, bw, bh);   // a soft bounce per step
    }
    both('front');
    if (st.sweep >= 0) {   // the incoming page's torn edge: a shadow on the old page, then a white cut edge
      g.save(); outside(st.seam); g.clip('evenodd');
      g.translate(7, 3); tornPath(st.seam)(g); g.fillStyle = SHADE; g.fill(); g.restore();
      g.save(); tornPath(st.seam)(g); g.lineJoin = 'round';
      g.lineWidth = 7; g.strokeStyle = INK; g.stroke(); g.lineWidth = 5; g.strokeStyle = CARD; g.stroke(); g.restore();
    }
    paperGrain(g);
  }

  /** One legendary in its biome, as a paper sticker playing its walk cycle. u: seconds into its biome (negative while its page sweeps in). */
  function drawLegend(g, t, u, biome) {
    var S = BIOMES[biome].legend, im = img(S.src);
    if (!ready(im)) return;
    var f = Math.floor(Math.max(0, t) * S.fps) % S.frames;
    var st = sticker(S.src + '#' + f, im, f * S.w, 0, S.w, S.h, 1, false);
    if (!st) return;
    var L = layout(), horizon = L.horizon, shore = L.shore, aspect = S.h / S.w;
    var p = Math.max(-0.3, Math.min(1.3, u / ZONE));   // progress through the zone
    var id = BIOMES[biome].id, w, h, x, y, tilt = 0;
    if (id === 'coast') {
      // Aerovane flies across the sky from left to right over the zone, rising and dipping, leaning into the flight.
      w = Math.min(W * 0.4, (horizon * 0.8) / aspect); h = w * aspect;
      x = W * (0.1 + p * 0.8) - w / 2;
      y = Math.max(horizon * 0.3, horizon - h) + Math.sin(t * 1.3) * 8;
      tilt = 0.06 + Math.sin(t * 1.3 + 1.2) * 0.03;
    } else if (id === 'ice') {
      // Glaciemperor plods across the frozen sea, reflected in the ice.
      h = Math.min(H * 0.32, (shore - horizon) * 2.0, W * 0.42 * aspect); w = h / aspect;
      x = W * (0.82 - p * 0.55) - w / 2; y = horizon + (shore - horizon) * 0.72 - h;
      tilt = Math.sin(t * 2.6) * 0.012;
    } else if (id === 'canyon') {
      // Gymstone walks slowly along the far ridge, small with distance.
      h = Math.min(H * 0.18, W * 0.2 * aspect); w = h / aspect;
      x = W * (0.88 - p * 0.2) - w / 2; y = canyonRidgeY() - h + 3;
      tilt = Math.sin(t * 1.8) * 0.01;
    } else {
      // Pylord stomps through the fiery plain, glowing.
      h = Math.min(H * 0.36, W * 0.44 * aspect); w = h / aspect;
      x = W * (0.1 + p * 0.5) - w / 2; y = shore + 4 - h;
      tilt = Math.sin(t * 2.2) * 0.012;
    }
    x = Math.max(4, Math.min(W - w - 4, x));        // never cut off at the screen edge
    // Pop up on arrival, like the props.
    var s = springUp((u + SWEEP - clamp01((x + w / 2) / W) * SWEEP + 0.15) / 0.55);
    if (s <= 0.02) return;
    g.save();
    g.translate(x + w / 2, y + h);                    // pivot at the feet
    g.rotate(tilt);
    if (id === 'ice') {                               // reflection on the ice, kept to the ice band
      g.save();
      g.beginPath(); g.rect(-W, 0, W * 2, shore - (y + h)); g.clip();
      g.scale(1, -0.45 * s); g.globalAlpha = 0.22;
      g.drawImage(st.canvas, -w / 2 - st.pad * w / st.aw, -h - st.pad * h / st.ah, st.canvas.width * w / st.aw, st.canvas.height * h / st.ah);
      g.restore();
    }
    g.transform(1, 0, (1 - Math.min(1, s)) * 0.45, s, 0, 0);
    if (id === 'volcano') {
      g.save(); g.globalAlpha = 0.45 + Math.sin(t * 3) * 0.1;
      paper(g, oval(0, -h * 0.5, w * 0.6, h * 0.55), 'rgba(255,120,40,.35)', { edge: 0, shadow: 0 });
      g.restore();
    }
    drawSticker(g, st, -w / 2, -h, w, h);
    g.restore();
  }

  // ---- Welcome scene -------------------------------------------------------

  /* Medic Maddi's stage: a pop-up book page in teal paper with bunting across the top and a cardboard platform. The cast
     are paper stickers that fold up out of the platform whenever they change. Godot: the same page as a Node2D, cast as
     outlined Sprite2D with a scale.y tween. */
  function drawWelcome(g, t, cast, open) {
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    sky(g, ['#d8f0ea', '#c6e8e0', '#b1dcd2', '#9acfc3', '#84c1b4', '#6eb2a5'], H * 0.8, 1);
    strip(g, H * 0.78, 3, 0.02, 0, 0, '#5f9e94', { edge: 3, shadow: 4 });
    // Pop-up wings: paper bushes and trees at both sides of the page.
    [[0.04, 'tree', 0.3], [0.13, 'bush', 0.1], [0.96, 'tree', 0.26], [0.86, 'bush', 0.09]].forEach(function (p, i) {
      popAt(g, W * p[0], H * 0.84, springUp((open - 0.1 - i * 0.08) / 0.6), function (c) { PROPS[p[1]](c, p[2] * H, t); });
    });
    // Bunting: a string of paper flags swaying across the top.
    var flags = Math.max(8, Math.round(W / 70));
    g.save(); g.strokeStyle = INK; g.lineWidth = 2;
    g.beginPath();
    for (var i = 0; i <= flags; i++) { var bx = i / flags * W; g.lineTo(bx, H * 0.06 + Math.sin(i / flags * Math.PI) * H * 0.05); }
    g.stroke(); g.restore();
    for (i = 0; i < flags; i++) {
      var fx = (i + 0.5) / flags * W, fy = H * 0.06 + Math.sin((i + 0.5) / flags * Math.PI) * H * 0.05, fw = W / flags * 0.36;
      g.save(); g.translate(fx, fy); g.rotate(Math.sin(t * 1.5 + i) * 0.08);
      paper(g, poly([-fw, 0, fw, 0, 0, fw * 1.6]), ['#ff8fb1', '#ffd84a', '#ffffff', '#7fd6c4'][i % 4], { edge: 1.5, shadow: 3 });
      g.restore();
    }
    // The platform: a cardboard disc with its rim showing.
    var cx = W / 2, cy = Math.round(H * 0.64), rx = Math.min(W * 0.42, 420), ry = rx * 0.19;
    paper(g, oval(cx, cy + ry * 0.35, rx, ry), '#3f8f85', { edge: 3, shadow: 6 });
    paper(g, oval(cx, cy, rx, ry), '#f0fffa', { edge: 3, shadow: 0 });
    paper(g, oval(cx, cy, rx * 0.8, ry * 0.72), '#d3f4ec', { edge: 0, shadow: 0, line: 1.2 });
    if (!cast.stage) { paperGrain(g); return; }
    var since = t - cast.at;
    if (cast.stage === 'maddi') drawMaddi(g, cx, cy, since);
    else if (cast.stage === 'knights') drawLineup(g, cx, cy, ART.knights, t, since);
    else if (cast.stage === 'siegelings') drawCritters(g, cx, cy, t, since);
    else {
      drawLineup(g, cx, cy, [ART.squire], t, since);
      if (cast.stage === 'bond') drawSparkles(g, cx, cy, t);
    }
    paperGrain(g);
  }

  function drawMaddi(g, cx, cy, since) {
    var m = ART.maddi, upFrames = m.up.frames / m.up.fps;
    var pose = since < upFrames ? m.up : m.idle, which = since < upFrames ? 'up' : 'idle';
    var sheetImg = img(pose.src);
    if (!ready(sheetImg)) return;
    var f = since < upFrames ? Math.floor(Math.max(0, since) * m.up.fps) : Math.floor((since - upFrames) * m.idle.fps) % m.idle.frames;
    var st = sticker('maddi-' + which + f, sheetImg, f * m.w, 0, m.w, m.h, 2, true);
    if (!st) return;
    var h = Math.min(H * 0.5, 470, W * 0.78 * m.h / m.w), w = h * m.w / m.h;
    popAt(g, cx, cy + h * 0.06, springUp(since / 0.55), function (c) { drawSticker(c, st, -w / 2, -h, w, h); });
  }

  /** A row of stage figures (the Knights, or Bob alone), each folding up in turn. Heights keep the figures'
   *  relative sizes (the cutouts share one source scale). */
  function drawLineup(g, cx, cy, list, t, since) {
    var ims = list.map(function (src) { return img(src); });
    if (ims.some(function (im) { return !ready(im); })) return;
    var tallest = Math.max.apply(null, ims.map(function (im) { return im.naturalHeight; }));
    var gap = 0.04, widths = ims.map(function (im) { return im.naturalWidth / tallest; });
    var span = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (ims.length - 1);
    var h = Math.min(H * (ims.length > 1 ? 0.3 : 0.4), ims.length > 1 ? 300 : 380, (W * 0.94) / span);
    var x = cx - (span * h) / 2;
    ims.forEach(function (im, i) {
      var st = sticker('stage-' + list[i], im, 0, 0, im.naturalWidth, im.naturalHeight, 2, true);
      var w = widths[i] * h, hh = h * im.naturalHeight / tallest;
      var breathe = 1 + Math.sin(t * 2.4 + i) * 0.012;
      popAt(g, x + w / 2, cy + h * 0.06, springUp((since - i * 0.1) / 0.55) * breathe, function (k) { drawSticker(k, st, -w / 2, -hh, w, hh); });
      x += w + gap * h;
    });
  }
  /** The four starters in a row, each hopping on its own beat. */
  function drawCritters(g, cx, cy, t, since) {
    var list = ART.siegelings.map(function (src) { return img(src); });
    if (list.some(function (im) { return !ready(im); })) return;
    var h = Math.min(H * 0.22, 210), gap = 14;
    var widths = list.map(function (im) { return h * im.naturalWidth / im.naturalHeight; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (list.length - 1);
    var k = Math.min(1, (W * 0.9) / total), x = cx - (total * k) / 2;
    list.forEach(function (im, i) {
      var w = widths[i] * k, hh = h * k, st = sticker(ART.siegelings[i], im, 0, 0, im.naturalWidth, im.naturalHeight, 1, false);
      var hop = Math.max(0, Math.sin(t * 5 + i * 1.6)) * hh * 0.08;
      popAt(g, x + w / 2, cy + 4 - hop, springUp((since - i * 0.1) / 0.55), function (c) { drawSticker(c, st, -w / 2, -hh, w, hh); });
      x += w + gap * k;
    });
  }

  /** Paper stars twinkling around Bob: the bond to come. */
  function drawSparkles(g, cx, cy, t) {
    var spots = [[-0.32, -0.62], [0.28, -0.78], [0.38, -0.36], [-0.4, -0.26], [0.04, -0.94]], u = Math.min(H * 0.42, 390);
    spots.forEach(function (p, i) {
      var s = Math.sin(t * 3 + i * 1.3);
      if (s < 0) return;
      g.save(); g.translate(cx + p[0] * u, cy + p[1] * u); g.rotate(t + i); g.scale(s, s);
      paper(g, star(0, 0, 14, 4, 0.38), '#ffd84a', { edge: 2.5, shadow: 3 });
      g.restore();
    });
  }

  // ---- Paper cutscene ------------------------------------------------------

  /** A cutout on a paper stand. x is % across the diorama, z is depth in px
   *  (+ toward the camera), h is height in --pu units, d the pop-up delay. */
  function cutout(cls, src, x, z, h, d, inBeat, extra) {
    // x/z null: the stylesheet places the actor (the prologue stage lays out per orientation).
    // z: depth toward the camera as a plain number of px (campaign.css projects it in 2D, see .pp-actor).
    var at = x === null ? '' : '--x:' + x + '%;--z:' + z + ';';
    return '<div class="pp-actor ' + cls + '" style="' + at + '--h:' + h + ';--d:' + d + 's">' +
      (extra || '') +
      '<div class="pp-pop" data-in="' + inBeat + '"><img src="' + src + '" alt=""><i class="pp-stand"></i></div></div>';
  }
  function cage(i) {
    var faces = [0, 90, 180, 270].map(function (a) { return '<i class="pp-face" style="--a:' + a + 'deg"></i>'; }).join('');
    return '<div class="pp-cage" style="--cd:' + (i * 0.12).toFixed(2) + 's">' + faces + '<i class="pp-roof"></i></div>';
  }
  function hill(x, w, h, color, d) {
    return '<i class="pp-hill pp-pop" data-in="meadow" style="--x:' + x + '%;--w:' + w + ';--h:' + h + ';--c:' + color + ';--d:' + d + 's"></i>';
  }
  function tree(x, h, d) {
    return '<i class="pp-tree pp-pop" data-in="meadow" style="--x:' + x + '%;--h:' + h + ';--d:' + d + 's"><b></b></i>';
  }

  /** The paper Sanctuary City for the prologue's arrive beat; every piece pops up with data-in="city". */
  function cityHtml() {
    function piece(cls, x, w, h, d, extra) {
      return '<i class="pp-city-piece ' + cls + ' pp-pop" data-in="city" style="--x:' + x + '%;--w:' + w + '%;--h:' + h + ';--d:' + d + 's">' + (extra || '') + '</i>';
    }
    return '<div class="pp-layer pp-city" style="--lz:-420">' +
        piece('pp-arena', 30, 40, 44, 0.1, '<b></b>') +
      '</div>' +
      '<div class="pp-layer pp-city" style="--lz:-260">' +
        piece('pp-tower', 0, 11, 40, 0.25) + piece('pp-wall', 10, 30, 27, 0.3) +
        piece('pp-gatehouse', 38, 24, 46, 0.4, '<b>Sanctuary City</b>') +
        piece('pp-wall', 60, 30, 27, 0.3) + piece('pp-tower', 89, 11, 40, 0.25) +
      '</div>';
  }

  /** The diorama. With no options it is Pyla's welcome cutscene; with { starters } it is the
   *  standing stage of the Old South Road prologue (campaign.js), where every actor is up from
   *  the start and campaign.css moves them per beat from #screenStart[data-prologue]. */
  function paperHtml(opts) {
    var story = !!(opts && opts.starters);
    var cast = story ? opts.starters.map(function (s) { return { id: s.id, el: String(s.element || '').toUpperCase(), src: '/img/siegelings/' + s.id + '.webp' }; })
      : ART.siegelings.map(function (src) { return { id: '', src: src }; });
    var critters = [[46, -30], [56, 40], [66, -70], [76, 10]];
    var html = '<div class="cm-paper' + (story ? ' pp-story pp-meadow pp-raiders pp-cages pp-knights' : '') + '" aria-hidden="true">' +
      '<div class="pp-sky"><i class="pp-sun"></i>' +
        '<i class="pp-cloud" style="--x:8%;--y:10%;--s:1.1"></i><i class="pp-cloud" style="--x:46%;--y:4%;--s:.8"></i>' +
        '<i class="pp-cloud" style="--x:74%;--y:16%;--s:1"></i></div>' +
      '<div class="pp-world"><i class="pp-floor"></i>' +
        '<div class="pp-layer" style="--lz:-520">' +
          hill(-4, 46, 30, '#9fd08a', 0) + hill(28, 52, 38, '#8cc47a', 0.05) + hill(62, 48, 32, '#a8d796', 0.1) + hill(88, 40, 26, '#93c982', 0.15) +
        '</div>' +
        '<div class="pp-layer" style="--lz:-320">' +
          hill(8, 34, 18, '#6fb35c', 0.2) + tree(22, 22, 0.25) + hill(46, 40, 22, '#79bb64', 0.25) + tree(68, 26, 0.3) + hill(84, 30, 16, '#6fb35c', 0.3) + tree(94, 20, 0.35) +
        '</div>' +
        '<i class="pp-road"></i>';
    // On the prologue stage campaign.css places every actor from its index (--i, --odd for a
    // staggered row) with one layout for landscape and one for portrait.
    function idx(i) { return '--i:' + i + ';--odd:' + (i % 2) + ';'; }
    // Each freed Siegeling's Knight (the one of its element), by the Knights' order below: they leave together.
    var KNIGHT_AT = { FIRE: 0, EARTH: 1, ICE: 2, WIND: 3 };
    cast.slice(0, 4).forEach(function (c, i) {
      // On the story stage the cage is its own actor so it stays put when its Siegeling runs off.
      var extra = story ? '<b class="pp-heart">&#9829;</b>' : cage(i);
      if (story) html += '<div class="pp-actor pp-cage-spot" style="' + idx(i) + '--h:13">' + cage(i) + '</div>';
      if (!story) { html += cutout('pp-critter', c.src, critters[i][0], critters[i][1], 13, 0.35 + i * 0.08, 'meadow', extra); return; }
      html += cutout('pp-critter', c.src, null, 0, 13, 0.35 + i * 0.08, 'meadow', extra)
        .replace('class="pp-actor pp-critter" style="', 'class="pp-actor pp-critter" data-captive="' + c.id + '" style="' + idx(i) +
          '--k:' + (KNIGHT_AT[c.el] != null ? KNIGHT_AT[c.el] : i) + ';');
    });
    // The generic raider, facing left toward the Siegelings.
    var raider = '/img/sprites/raider/down-left-idle.webp', raiderSide = '/img/sprites/raider/left-idle.webp';
    // Raider frames are 160x200 with the figure in the lower 64%, so the image is taller than the Knights' cut cells.
    html += story ? cutout('pp-raider pp-raider-a', raiderSide, null, 0, 35, 0, 'meadow') + cutout('pp-raider pp-raider-b', raider, null, 0, 35, 0, 'meadow')
      : cutout('pp-raider pp-raider-a', raiderSide, 87, -40, 35, 0, 'meadow') + cutout('pp-raider pp-raider-b', raider, 95, 50, 35, 0, 'meadow');
    // Comic paper bursts over the fight (the ambush beat only). Each raider has a hit box that stands where it stands
    // (campaign.css .pp-hits), so the bursts land on the raiders in either orientation; --bx is across in --pu from the
    // raider's centre line, --by down from the top of its frame (the figure fills the lower two thirds).
    function pow(word, cls, bx, by, d) {
      return '<i class="pp-pow ' + cls + '" style="--bx:' + bx + ';--by:' + by + '%;--d:' + d + 's">' + word + '</i>';
    }
    if (story) {
      html += '<div class="pp-actor pp-hits pp-hits-a" style="--h:35">' + pow('POW!', 'is-pow', -5, 40, 0.35) + pow('WHAM!', 'is-wham', 6, 72, 0.85) + '</div>' +
        '<div class="pp-actor pp-hits pp-hits-b" style="--h:35">' + pow('BAM!', 'is-bam', 2, 46, 0.6) + '</div>';
    }
    var keys = ['pyla', 'tweeg', 'glacia', 'ser-airek'];
    ART.knights.forEach(function (src, i) {
      html += story ? cutout('pp-knight cm-prologue-knight', src, null, 0, 24, 0.3 + i * 0.14, 'knights')
          .replace('style="', 'data-knight="' + keys[i] + '" style="' + idx(i))
        : cutout('pp-knight', src, 8 + i * 9, i % 2 ? 70 : 10, 24, i * 0.14, 'knights');
    });
    if (story) {
      // Bob up front.
      html += cutout('pp-bob', ART.squire, null, 0, 22, 0.1, 'meadow', '<b class="pp-bubble">!</b>');
    } else {
      html += cutout('pp-bob', ART.squire, 41, -260, 21, 0.2, 'standoff', '<b class="pp-bubble">?</b>');
    }
    // Sanctuary City, folded flat until the party reaches it (the arrive beat): walls, the gatehouse, the Arena.
    if (story) html += cityHtml();
    html += '</div>';
    return html + '</div>';
  }

  // ---- Player --------------------------------------------------------------

  /*
   * opts.mode: 'new' (Start opens Maddi's welcome) or 'continue' (Continue ends the scene at once and onDone gets
   * 'continue'). The title and the welcome carry the game's FAB row: Recap on the left flank, Start/Continue (then
   * Next) on the right, and the host's centre FAB above it (body.cm-intro-on raises it over the scene).
   * opts.onTitleEnd runs once when the title gives way (Start, Continue or Skip).
   * opts.onLine(entry) runs as each welcome line starts, with { speaker, line, section }, for the host's Recap log.
   * opts.onRecap() runs when Recap is pressed. While opts.paused() is true (the host's tray is open) taps and keys do
   * not advance; a tap on the scene calls opts.onResume() instead.
   * Godot: the title is a Control with the shared FabRow scene; Start/Continue emit a signal the campaign scene handles.
   */
  function play(onDone, opts) {
    opts = opts || {};
    var chapter = opts.chapter;
    var previousFocus = chapter ? document.activeElement : null;
    var mode = opts.mode === 'continue' ? 'continue' : 'new';
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var root = document.createElement('div');
    root.className = 'cm-intro';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Campaign intro');
    root.innerHTML =
      '<canvas class="cm-intro-hi" aria-hidden="true"></canvas>' +
      '<div class="cm-intro-title">' +
        '<span class="cm-intro-kicker">Siegelings</span>' +
        '<h1>Rally of the Realms</h1>' +
      '</div>' +
      (chapter ? '<p class="cm-intro-press">Continue journey</p>' :
        '<div class="cm-cta sn-dock cm-intro-dock">' +
          '<button type="button" class="sn-flank is-left cm-intro-recap" aria-label="Recap: everything said so far">Recap</button>' +
          '<button type="button" class="sn-flank is-right is-gold cm-intro-go"></button>' +
        '</div>') +
      '<div class="cm-intro-box" hidden><p></p><i aria-hidden="true">&#9660;</i></div>' +
      '<button type="button" class="cm-intro-skip">Skip</button>';
    if (chapter) {
      root.setAttribute('aria-label', chapter.name + ' paper chapter');
      root.setAttribute('aria-modal', 'true');
      root.dataset.legendaryChapter = chapter.id;
      root.querySelector('.cm-intro-kicker').textContent = chapter.id + ' · ' + chapter.subtitle;
      root.querySelector('h1').textContent = chapter.name;
      root.querySelector('.cm-intro-skip').textContent = 'Continue';
    }
    document.body.appendChild(root);
    if (chapter) root.querySelector('.cm-intro-skip').focus({ preventScroll: true });
    var goBtn = root.querySelector('.cm-intro-go');
    function setMode(m) {
      mode = m === 'continue' ? 'continue' : 'new';
      if (goBtn) goBtn.textContent = mode === 'continue' ? 'Continue' : 'Start';
    }
    setMode(mode);
    if (!chapter) document.body.classList.add('cm-title-on', 'cm-intro-on');
    // The title's colours follow the legendary walking across it (campaign.css [data-legend]).
    var LEGEND_OF = { coast: 'wind', ice: 'ice', canyon: 'earth', volcano: 'fire' }, legendShown = '';
    function showLegend(t) {
      var st = titleState(t), id = LEGEND_OF[BIOMES[st.sweep > 0.5 ? st.next : st.cur].id] || 'wind';
      if (id !== legendShown) { legendShown = id; root.dataset.legend = id; }
    }
    if (!chapter) showLegend(0);
    var titleEnded = false;
    function endTitle() {
      if (chapter || titleEnded) return;
      titleEnded = true;
      document.body.classList.remove('cm-title-on');
      if (opts.onTitleEnd) opts.onTitleEnd();
    }
    // The paper stage (title and welcome), drawn at screen resolution.
    var canvas = root.querySelector('.cm-intro-hi'), g = canvas.getContext('2d');
    var box = root.querySelector('.cm-intro-box'), text = box.querySelector('p');
    var scene = 'title', line = -1, shown = 0, typingFrom = 0, start = performance.now();
    var cast = { stage: null, at: 0 };
    var raf = 0, finished = false, paper = null, welcomeAt = 0;

    // The canvas must match the box it is shown in, or the browser stretches it. Phones change the visible area after
    // load (toolbars collapsing, safe areas, resuming a home-screen app) without always sending a resize event, so the
    // size is checked every frame and the canvas rebuilt whenever the box or the pixel ratio differs.
    var shownW = 0, shownH = 0;
    function size() {
      var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (r.width === shownW && r.height === shownH && dpr === DPR && canvas.width) return;
      shownW = r.width; shownH = r.height; DPR = dpr;
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
    }
    size();
    window.addEventListener('resize', size);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', size);

    function frame(now) {
      // rAF can stamp the first frame just before start; a negative t would index past the walk cycle.
      // Reduced motion holds the clock still, a few seconds in so every prop already stands.
      var t = reduce ? 3 : Math.max(0, (now - start) / 1000);
      size();
      if (chapter) chapterScene(g, t, chapter, reduce);
      else if (scene === 'title') { drawTitle(g, t); showLegend(t); }
      else if (!paper) drawWelcome(g, t, cast, reduce ? 9 : t - welcomeAt);
      if (scene === 'welcome' && WELCOME[line]) {
        // Typewriter: about 40 characters a second.
        var full = WELCOME[line].line;
        var n = reduce ? full.length : Math.min(full.length, Math.floor((now - typingFrom) / 25));
        if (n !== shown) { shown = n; text.textContent = full.slice(0, n); }
        box.classList.toggle('is-done', n >= full.length);
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    function nextLine() {
      line += 1;
      if (line >= WELCOME.length) return finish();
      shown = 0;
      typingFrom = performance.now();
      text.textContent = '';
      // Reduced motion holds the clock at 0, so the cast is simply there (no fade).
      if (opts.onLine) {
        var said = WELCOME[line];
        opts.onLine({ speaker: said.stage === 'paper' ? '' : 'Medic Maddi', line: said.line,
          section: said.stage === 'paper' ? 'How it began' : 'The Checkpoint' });
      }
      // The cast pops up only when who stands on the platform changes. 'bob' and 'bond' are the same Bob (the bond
      // line only adds sparkles), so he stays standing instead of folding up again.
      var next = WELCOME[line].stage;
      if (next !== cast.stage) {
        cast = { stage: next, at: stageFigure(next) === stageFigure(cast.stage) ? cast.at : reduce ? -10 : (performance.now() - start) / 1000 };
      }
      if (WELCOME[line].beat) {
        if (!paper) {
          // Built on first use, once the pixel scenes have loaded and cut the sprites.
          canvas.insertAdjacentHTML('afterend', paperHtml());
          paper = root.querySelector('.cm-paper');
          root.classList.add('is-paper');
        }
        // Beats only add classes, so every earlier beat's pose holds.
        paper.classList.add('pp-' + WELCOME[line].beat);
      }
    }
    function advance() {
      if (finished) return;
      if (chapter) return finish();
      if (scene === 'title') {
        endTitle();
        if (mode === 'continue') { finish('continue'); return; }
        scene = 'welcome';
        welcomeAt = (performance.now() - start) / 1000;
        root.classList.add('is-welcome');
        if (goBtn) goBtn.textContent = 'Next';
        box.hidden = false;
        nextLine();
        return;
      }
      var full = WELCOME[line].line;
      if (shown < full.length) { typingFrom = -1e9; return; }   // first tap completes the line
      nextLine();
    }
    function finish(result) {
      if (finished) return;
      finished = true;
      endTitle();
      if (!chapter) document.body.classList.remove('cm-intro-on');
      root.classList.add('is-leaving');
      setTimeout(function () {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', size);
        if (window.visualViewport) window.visualViewport.removeEventListener('resize', size);
        document.removeEventListener('keydown', onKey, !!chapter);
        root.remove();
        if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
        if (onDone) onDone(result === 'continue' ? 'continue' : 'done');
      }, reduce ? 0 : 450);
    }
    function paused() { return !chapter && !!(opts.paused && opts.paused()); }
    function onKey(ev) {
      if (paused()) return;   // the host's tray has the keys (Escape closes it)
      if (chapter && ['Enter', ' ', 'Escape', 'Tab'].indexOf(ev.key) >= 0) {
        // The chapter owns its modal keys, not the Journal or HUD behind it.
        ev.stopImmediatePropagation();
        if (ev.key === 'Tab') { ev.preventDefault(); root.querySelector('.cm-intro-skip').focus(); return; }
      }
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); advance(); }
      else if (ev.key === 'Escape') finish(mode === 'continue' && scene === 'title' ? 'continue' : 'done');
    }
    root.addEventListener('click', function (ev) {
      if (ev.target.closest('.cm-intro-skip')) { finish(mode === 'continue' && scene === 'title' ? 'continue' : 'done'); return; }
      if (chapter) { ev.stopPropagation(); advance(); return; }
      if (ev.target.closest('.cm-intro-recap')) { if (opts.onRecap) opts.onRecap(); return; }
      if (paused()) { if (opts.onResume) opts.onResume(); return; }
      if (scene === 'title') {
        // The title waits for its right flank. A tap elsewhere only wakes the music.
        if (ev.target.closest('.cm-intro-go')) advance();
        return;
      }
      advance();
    });
    document.addEventListener('keydown', onKey, !!chapter);
    return { skip: finish, setMode: setMode };
  }

  // The prologue's standing stage (campaign.js renderStarters). starters: [{ id }].
  window.CampaignIntro = { play: play,
    chapter: function (element) { return Object.prototype.hasOwnProperty.call(CHAPTERS, element) ? CHAPTERS[element] : null; },
    playChapter: function (element, done) {
      var page = window.CampaignIntro.chapter(element);
      return page ? play(done, { chapter: page }) : null;
    }, paperStage: function (starters) { return paperHtml({ starters: starters || [] }); } };
})();
