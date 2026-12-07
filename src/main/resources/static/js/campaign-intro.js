/*
 * Campaign intro: the title scene and Medic Maddi's welcome, played before
 * the Old South Road prologue on a new campaign.
 *
 * Both scenes draw into a tiny canvas (240 logical pixels wide) that CSS scales
 * up with hard pixels, so the game's own art (Aerovane's card art, Bob's walk
 * frames, Medic Maddi's Checkpoint cart, the Knights' overworld frames) reads
 * as handheld-era pixel art.
 *   1. Title: Squire Bob runs through four biomes in turn, each with its
 *      legendary: Aerovane soaring over the coast, Glaciemperor plodding across
 *      a frozen sea, Gymstone walking the far ridge of a red-rock canyon, and
 *      Pylord stomping through a volcanic plain. The next biome sweeps in
 *      behind a dithered seam (BIOMES, ZONE, SWEEP). Scenery is pixel art; the
 *      legendaries and Bob are drawn sharp on an overlay canvas at screen
 *      resolution, so the card art keeps its detail.
 *   2. Welcome: Medic Maddi, the story's narrator, pops up behind her Checkpoint
 *      cart on a lit platform and introduces the four SiegeKnights, then the
 *      Siegelings, then Squire Bob, who has no Siegeling yet but makes his first
 *      bond today. Each line names who stands on the platform; the cast swaps
 *      with a quick fade.
 *   3. Paper cutscene: the pixel stage gives way to a papercraft diorama (DOM +
 *      CSS 3D). Cutouts with white paper borders pop up from the ground like a
 *      pop-up book; raiders slide in, folding paper cages spring up around the
 *      Siegelings, the SiegeKnights pop up to stop them, and Bob wanders in.
 *      Each line of Maddi's narration is one beat (PAPER_BEATS); beats add
 *      classes that CSS turns into motion, so the cast only ever moves forward.
 * Tap / click / Enter advances; Skip ends it. Presentation only: no game state.
 * Godot: a SubViewport at 240px with nearest filtering, two Parallax2D layers
 * and an AnimatedSprite2D per actor; the dialogue is a RichTextLabel. The paper
 * diorama is a Node3D of unshaded Sprite3D cutouts (outlined), cages built from
 * four hinged MeshInstance3D faces, and one AnimationPlayer track per beat.
 */
(function () {
  'use strict';

  // Logical width; size() sets it from the screen (240 on a phone).
  var W = 240;
  // Full-body frames from the overworld sheets (DOWN column, idle row), whose
  // opaque backdrop cutCell keys out. The single-pose frames are waist-up.
  // Each sheet's grid sits slightly differently, so the cell is measured per
  // character ([x, y, w, h], a few pixels inside its grid lines).
  var OVERWORLD_DOWN = {
    'pyla': [40, 76, 256, 218], 'tweeg': [20, 68, 266, 230], 'glacia': [39, 74, 255, 219],
    'ser-airek': [19, 75, 260, 226], 'squire-bob': [42, 82, 251, 211]
  };
  function overworld(id) { return { sheet: '/img/sprites/' + id + '/overworld-sheet.webp', cell: OVERWORLD_DOWN[id] }; }
  var ART = {
    bob: ['/img/sprites/squire-bob/left-walk-a.webp', '/img/sprites/squire-bob/left-idle.webp',
      '/img/sprites/squire-bob/left-walk-b.webp', '/img/sprites/squire-bob/left-idle.webp'],
    // Medic Maddi's Checkpoint cart (tools/sprites/build-medic-maddi.py): 'up' plays
    // once as she stands up from the counter, then 'idle' loops.
    maddi: { up: { src: '/img/sprites/medic-maddi/medic-maddi-up.webp', frames: 4, fps: 8 },
      idle: { src: '/img/sprites/medic-maddi/medic-maddi-idle.webp', frames: 6, fps: 6 }, w: 256, h: 300 },
    knights: [overworld('pyla'), overworld('tweeg'), overworld('glacia'), overworld('ser-airek')],
    squire: overworld('squire-bob'),
    // The four starters' card art (transparent).
    siegelings: ['sundile', 'cacty', 'fawny', 'breezee'].map(function (id) { return '/swarm/art/' + id + '.webp'; })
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

  var images = {};
  function img(src, clean) {
    if (images[src]) return images[src];
    var im = new Image();
    im.decoding = 'async';
    im.src = src;
    // Bob's frames carry a light matte the opening map already knows how to clean.
    if (clean && window.CampaignAdventureMap && window.CampaignAdventureMap.cleanOpeningSprite) {
      window.CampaignAdventureMap.cleanOpeningSprite(im);
    }
    images[src] = im;
    return im;
  }
  function ready(im) { return im && im.complete && im.naturalWidth > 0; }

  /** One cell of a sheet with an opaque backdrop, the backdrop flood-filled away
   *  from the cell's edges (so light colours inside the figure survive). */
  var cells = {};
  function cutCell(src, cell) {
    var key = src + cell.join(',');
    if (cells[key]) return cells[key];
    var sheet = img(src);
    if (!ready(sheet)) return null;
    var w = cell[2], h = cell[3], cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(sheet, cell[0], cell[1], w, h, 0, 0, w, h);
    var data = cx.getImageData(0, 0, w, h), d = data.data;
    // Seed from the brightest corner: a corner can sit on a faint grid shadow.
    var best = 0;
    [0, w - 1, (h - 1) * w, h * w - 1].forEach(function (n) {
      if (d[n * 4] + d[n * 4 + 1] + d[n * 4 + 2] > d[best * 4] + d[best * 4 + 1] + d[best * 4 + 2]) best = n;
    });
    var br = d[best * 4], bg = d[best * 4 + 1], bb = d[best * 4 + 2], seen = new Uint8Array(w * h), stack = [];
    function near(i) { return Math.abs(d[i] - br) + Math.abs(d[i + 1] - bg) + Math.abs(d[i + 2] - bb) < 48; }
    for (var x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
    for (var y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
    while (stack.length) {
      var n = stack.pop();
      if (seen[n]) continue;
      seen[n] = 1;
      if (!near(n * 4)) continue;
      d[n * 4 + 3] = 0;
      var px = n % w, py = (n - px) / w;
      if (px > 0) stack.push(n - 1);
      if (px < w - 1) stack.push(n + 1);
      if (py > 0) stack.push(n - w);
      if (py < h - 1) stack.push(n + w);
    }
    cx.putImageData(data, 0, 0);
    cells[key] = cv;
    return cv;
  }

  // ---- Title scene ---------------------------------------------------------

  // Cosmetic randomness only (cloud shapes); fixed seed so it looks the same each time.
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var clouds = [];
  for (var c = 0; c < 7; c++) {
    clouds.push({ x: rnd() * 320 - 40, y: 6 + rnd() * 70, w: 26 + rnd() * 34, speed: 3 + rnd() * 4 });
  }

  function drawCloud(ctx, x, y, w) {
    var h = Math.round(w * 0.34);
    ctx.fillStyle = '#c9c3ea';
    ctx.fillRect(Math.round(x + 2), Math.round(y + h - 3), Math.round(w - 4), 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(x), Math.round(y + h * 0.4), Math.round(w), Math.round(h * 0.45));
    ctx.fillRect(Math.round(x + w * 0.15), Math.round(y + h * 0.15), Math.round(w * 0.45), Math.round(h * 0.4));
    ctx.fillRect(Math.round(x + w * 0.45), Math.round(y), Math.round(w * 0.32), Math.round(h * 0.5));
  }

  // Bands of flat colour, checker-dithered for 3 rows where two meet (the handheld-era gradient).
  function bands(ctx, colors, y0, y1) {
    var band = (y1 - y0) / colors.length;
    for (var i = 0; i < colors.length; i++) {
      var y = Math.round(y0 + i * band);
      ctx.fillStyle = colors[i];
      ctx.fillRect(0, y, W, Math.ceil(band) + 1);
      if (i) {
        ctx.fillStyle = colors[i - 1];
        for (var dy = 0; dy < 3; dy++) for (var dx = (dy % 2); dx < W; dx += 2) ctx.fillRect(dx, y + dy, 1, 1);
      }
    }
  }
  /** x of something scrolling right at `speed` px/s (Bob runs left), wrapped over a `span`-wide strip. */
  function drift(base, t, speed, span) { return ((base + t * speed) % span + span) % span; }
  // Stepped mountain/mesa silhouette: one column per pixel, heights from a few sines.
  function ridge(ctx, color, baseY, amp, t, speed, seedA, flat) {
    ctx.fillStyle = color;
    var off = t * speed;
    for (var x = 0; x < W; x++) {
      var u = (x - off) * 0.035 + seedA;
      var h = Math.abs(Math.sin(u) * 0.6 + Math.sin(u * 2.3 + 1.7) * 0.3 + Math.sin(u * 0.5) * 0.5);
      if (flat) h = Math.min(h, 0.55) * 1.2;          // mesas: flat-topped plateaus
      var top = Math.round(baseY - amp * h);
      ctx.fillRect(x, top, 1, baseY - top + 1);
    }
  }

  /* The title's four biomes, one after another while Bob runs. Each paints the low-res pixel layer; the legendary is
     drawn sharp on the overlay (drawLegend). horizon/shore are fractions of the height. Godot: one ParallaxBackground
     per biome, swapped with a shader wipe. */
  var ZONE = 6.5, SWEEP = 1.6;   // seconds per biome; seconds for the next biome to sweep across
  // legend: the legendary's walk (or flight) cycle, a strip of frames built from its card's OVERLAY art by
  // tools/sprites/build-legendary-walks.py (sizes mirror img/sprites/legendaries/walk.json).
  // Godot: an AnimatedSprite2D / SpriteFrames per legendary.
  function walkStrip(id, w, fps) { return { src: '/img/sprites/legendaries/' + id + '-walk.webp', w: w, h: 380, frames: 8, fps: fps }; }
  var BIOMES = [
    { id: 'coast', legend: walkStrip('aerovane', 357, 9), paint: paintCoast },
    { id: 'ice', legend: walkStrip('glaciemperor', 424, 9), paint: paintIce },
    { id: 'canyon', legend: walkStrip('gymstone', 258, 6), paint: paintCanyon },
    { id: 'volcano', legend: walkStrip('pylord', 305, 8), paint: paintVolcano }
  ];
  function layout(H) { return { horizon: Math.round(H * 0.5), shore: Math.round(H * 0.68) }; }

  function paintCoast(ctx, H, t) {
    var L = layout(H), horizon = L.horizon, shore = L.shore;
    bands(ctx, ['#8fd3ff', '#9bdaff', '#a9e0ff', '#b9e8ff', '#cdf0ff'], 0, horizon);
    clouds.forEach(function (cl) {
      var x = ((cl.x + t * cl.speed) % (W + 90)) - 50;
      drawCloud(ctx, x, cl.y * horizon / 110, cl.w);
    });
    ctx.fillStyle = '#f4fbff'; ctx.fillRect(0, horizon - 2, W, 2);
    bands(ctx, ['#7fb6f0', '#6aa4ec', '#5b93e6', '#4f84de'], horizon, shore);
    ctx.fillStyle = '#cfe6ff';
    ctx.fillRect(W * 0.3, horizon + 2, W * 0.4, 2);
    ctx.fillRect(W * 0.36, horizon + 6, W * 0.28, 1);
    ctx.fillStyle = '#a9cdf6';
    for (var k = 0; k < 14; k++) {
      var sx = drift(k * 53, t, 8 + (k % 3) * 4, W + 30) - 15;
      var sy = horizon + 4 + ((k * 7) % Math.max(4, shore - horizon - 6));
      ctx.fillRect(Math.round(sx), Math.round(sy), 6 + (k % 4) * 3, 1);
    }
    ground(ctx, H, t, shore, '#7dbd5a', '#9ad870', '#2f5a2a', '#6aa94a');
  }

  function paintIce(ctx, H, t) {
    var L = layout(H), horizon = L.horizon, shore = L.shore, i;
    bands(ctx, ['#3b4f8f', '#4f6aa8', '#7090c4', '#9cb8dc', '#cfe2f2'], 0, horizon);
    // Aurora: two wavy ribbons of pixels.
    [['#7ff0c8', 0.18], ['#9fd8ff', 0.26]].forEach(function (rb, j) {
      ctx.fillStyle = rb[0];
      for (var x = 0; x < W; x += 2) {
        var y = Math.round(horizon * rb[1] + Math.sin(x * 0.05 + t * 0.8 + j * 2) * 6 + Math.sin(x * 0.013 + j) * 8);
        ctx.fillRect(x, y, 2, 2 + ((x + j) % 6 === 0 ? 2 : 0));
      }
    });
    ridge(ctx, '#b6c8e6', horizon, horizon * 0.34, t, 2, 1.3);
    ridge(ctx, '#e8f2fb', horizon, horizon * 0.2, t, 4, 4.1);
    // Frozen sea: pale ice in bands, crack lines and glints scrolling slowly.
    bands(ctx, ['#dff1fb', '#cce8f7', '#bddff3', '#aed4ee'], horizon, shore);
    ctx.fillStyle = '#93bfdf';
    for (i = 0; i < 9; i++) {
      var cx = drift(i * 61, t, 10, W + 40) - 20, cy = horizon + 3 + (i * 11) % Math.max(4, shore - horizon - 5);
      ctx.fillRect(Math.round(cx), cy, 7, 1); ctx.fillRect(Math.round(cx + 7), cy + 1, 5, 1); ctx.fillRect(Math.round(cx + 12), cy, 4, 1);
    }
    ctx.fillStyle = '#ffffff';
    for (i = 0; i < 6; i++) if (Math.floor(t * 2 + i) % 3 === 0) ctx.fillRect(Math.round(drift(i * 47, t, 10, W)), horizon + 2 + (i * 9) % Math.max(3, shore - horizon - 4), 2, 1);
    ground(ctx, H, t, shore, '#e9f3fb', '#ffffff', '#8fb0d0', '#c6dbee');
    // Snow falling (drifting right with the run).
    ctx.fillStyle = '#ffffff';
    for (i = 0; i < 40; i++) {
      var fx = drift(i * 37, t, 14 + (i % 4) * 4, W + 10) - 5, fy = (i * 23 + t * (16 + (i % 3) * 6)) % H;
      ctx.fillRect(Math.round(fx), Math.round(fy), i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    }
  }

  function paintCanyon(ctx, H, t) {
    var L = layout(H), horizon = L.horizon, shore = L.shore, i;
    bands(ctx, ['#f3a35b', '#f6b56c', '#f8c682', '#fad79c', '#fbe4b8'], 0, horizon);
    ctx.fillStyle = '#fff1c9'; ellipse(ctx, Math.round(W * 0.22), Math.round(horizon * 0.3), 13, 13);
    // The far ridge Gymstone walks on: a long flat-topped mesa line (see canyonRidgeY).
    ctx.fillStyle = '#b86a52';
    var ry = canyonRidgeY(H);
    ctx.fillRect(0, ry, W, horizon - ry + 8);
    ctx.fillStyle = '#c97c5f'; ctx.fillRect(0, ry, W, 2);
    for (var x = 0; x < W; x += 1) {           // a few buttes break the skyline
      var u = (x - t * 2) * 0.04;
      var b = Math.max(0, Math.sin(u) * 1.6 - 1.1) * horizon * 0.25;
      if (b > 0) { ctx.fillStyle = '#b86a52'; ctx.fillRect(x, Math.round(ry - b), 1, Math.round(b)); }
    }
    // Mid buttes: flat-topped red rock with steep sides and a pale strata line.
    var amp = horizon * 0.2, off = t * 7;
    for (var bx = 0; bx < W; bx++) {
      var v = (bx - off) * 0.03, sv = Math.sin(v) + 0.5 * Math.sin(v * 2.1 + 1);
      var bh = sv > 0.35 ? amp : sv > 0.15 ? amp * (sv - 0.15) / 0.2 : 0;
      if (bh < 1) continue;
      var top = Math.round(horizon + 6 - bh);
      ctx.fillStyle = '#a4492f'; ctx.fillRect(bx, top, 1, horizon + 7 - top);
      ctx.fillStyle = '#c46a48'; ctx.fillRect(bx, top, 1, 2);
      if (bh > amp * 0.6) { ctx.fillStyle = '#8c3b25'; ctx.fillRect(bx, Math.round(top + bh * 0.45), 1, 1); }
    }
    // Valley floor.
    bands(ctx, ['#d98a4e', '#cf7c42', '#c26f38'], horizon + 6, shore);
    ctx.fillStyle = '#8f4a26';
    for (i = 0; i < 8; i++) ctx.fillRect(Math.round(drift(i * 59, t, 16, W + 20) - 10), horizon + 9 + (i * 7) % Math.max(4, shore - horizon - 10), 3, 2);
    ground(ctx, H, t, shore, '#c9783f', '#dc9256', '#7a3d1f', '#a85e2f');
  }
  function canyonRidgeY(H) { return Math.round(layout(H).horizon * 0.72); }

  function paintVolcano(ctx, H, t) {
    var L = layout(H), horizon = L.horizon, shore = L.shore, i;
    bands(ctx, ['#2a0f1c', '#4a1420', '#7a1f1e', '#b33b1c', '#e0662a'], 0, horizon);
    // The volcano: a stepped cone, a glowing crater and smoke rising.
    var vx = Math.round(W * 0.68 + Math.sin(t * 0.05) * 2), vy = horizon, vh = Math.round(horizon * 0.62);
    ctx.fillStyle = '#2b1416';
    for (var y = 0; y < vh; y++) {
      var half = Math.round(10 + (y / vh) * W * 0.32);
      ctx.fillRect(vx - half, vy - vh + y, half * 2, 1);
    }
    ctx.fillStyle = '#ffb03a'; ctx.fillRect(vx - 9, vy - vh - 1, 18, 2);
    ctx.fillStyle = '#ff5a1f';
    for (i = 0; i < 3; i++) {   // lava runs down the flank
      var lx = vx - 6 + i * 6;
      for (var ly = 0; ly < vh * (0.5 + i * 0.15); ly += 1) ctx.fillRect(Math.round(lx + Math.sin(ly * 0.2 + i) * 2 + (i - 1) * ly * 0.25), vy - vh + 1 + ly, 2, 1);
    }
    ctx.fillStyle = 'rgba(70,40,45,.85)';
    for (i = 0; i < 6; i++) {
      var k = (t * 0.25 + i / 6) % 1;
      var r = 4 + k * 12;
      ellipse(ctx, Math.round(vx + Math.sin(k * 4 + i) * 6 + k * 18), Math.round(vy - vh - 4 - k * horizon * 0.5), Math.round(r), Math.round(r * 0.6));
    }
    ridge(ctx, '#3a1a18', horizon, horizon * 0.14, t, 5, 3.3);
    // The fiery plain: basalt with lava rivers.
    bands(ctx, ['#4a2420', '#3d1d1a', '#321714'], horizon, shore);
    for (i = 0; i < 5; i++) {
      var ry = horizon + 3 + i * Math.max(2, (shore - horizon - 4) / 5);
      ctx.fillStyle = i % 2 ? '#ff7a26' : '#ffb347';
      for (var x2 = 0; x2 < W; x2 += 3) {
        var on = Math.sin((x2 - t * 14) * 0.05 + i * 1.7) > 0.55;
        if (on) ctx.fillRect(x2, Math.round(ry + Math.sin(x2 * 0.08 + i) * 1.5), 3, 1);
      }
    }
    ground(ctx, H, t, shore, '#2e1714', '#4a2420', '#120807', '#ff6a1f');
    // Embers rising.
    for (i = 0; i < 30; i++) {
      var ex = drift(i * 41, t, 10 + (i % 3) * 5, W + 6) - 3, ey = H - ((i * 29 + t * (18 + (i % 4) * 7)) % H);
      ctx.fillStyle = i % 3 ? '#ffb347' : '#ff5a1f';
      ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1 + (i % 2));
    }
  }

  /** The strip Bob runs on: a jagged edge over two tones, with tufts racing past. */
  function ground(ctx, H, t, shore, base, light, edgeCol, tuft) {
    ctx.fillStyle = base; ctx.fillRect(0, shore + 5, W, H - shore);
    ctx.fillStyle = light; ctx.fillRect(0, shore + 2, W, Math.round((H - shore) * 0.22));
    var edge = (t * 40) % 8;
    ctx.fillStyle = edgeCol;
    for (var gx = -8; gx < W + 8; gx += 4) {
      var tall = ((gx + 8) / 4) % 2 ? 2 : 4;
      ctx.fillRect(Math.round(gx + edge), shore + 2 - tall, 2, tall + 1);
    }
    ctx.fillStyle = light;
    for (var gx2 = -8; gx2 < W + 8; gx2 += 4) ctx.fillRect(Math.round(gx2 + edge), shore + 3, 4, 2);
    ctx.fillStyle = tuft;
    for (var tf = 0; tf < 12; tf++) {
      var tx = drift(tf * 37, t, 70, W + 20) - 10;
      var ty = shore + 10 + (tf * 13) % Math.max(6, H - shore - 14);
      ctx.fillRect(Math.round(tx), Math.round(ty), 5, 1);
      ctx.fillRect(Math.round(tx + 1), Math.round(ty - 1), 1, 1);
      ctx.fillRect(Math.round(tx + 3), Math.round(ty - 1), 1, 1);
    }
  }

  /** Where the title is in its loop: the biome showing, and (while sweeping) the next one and the seam's x. */
  function titleState(t) {
    var n = Math.floor(t / ZONE), u = t - n * ZONE;
    var cur = n % BIOMES.length, next = (n + 1) % BIOMES.length;
    var sweep = u > ZONE - SWEEP ? (u - (ZONE - SWEEP)) / SWEEP : -1;
    // Ease the seam so it starts and lands softly; it travels left to right (the world scrolls right as Bob runs left).
    var e = sweep < 0 ? 0 : sweep * sweep * (3 - 2 * sweep);
    return { cur: cur, next: next, u: u, sweep: sweep, seam: sweep < 0 ? -1 : e * (W + 24) - 12 };
  }

  function drawTitle(ctx, H, t, hi) {
    var st = titleState(t);
    BIOMES[st.cur].paint(ctx, H, t);
    if (st.sweep >= 0) {
      // The next biome, clipped left of the seam, with a 6px checker-dithered edge.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, Math.max(0, Math.floor(st.seam)), H);
      for (var y = 0; y < H; y += 2) for (var dx = 0; dx < 6; dx += 2) ctx.rect(Math.floor(st.seam) + dx + ((y / 2) % 2), y, 1, 2);
      ctx.clip();
      BIOMES[st.next].paint(ctx, H, t);
      ctx.restore();
    }
    if (hi) drawTitleHi(hi, H, t, st);
  }

  /**
   * The sharp layer: legendaries from their full card art (smoothed) and Bob (crisp), on a canvas at screen resolution
   * over the pixel scenery. k converts logical pixels to overlay pixels. Godot: a second CanvasLayer above the
   * SubViewport. While biomes sweep, each legendary is clipped to its own side of the seam.
   */
  function drawTitleHi(hi, H, t, st) {
    var g = hi.ctx, k = hi.k;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, hi.canvas.width, hi.canvas.height);
    function side(biome, u, x0, x1) {
      g.save();
      g.beginPath(); g.rect(x0 * k, 0, (x1 - x0) * k, H * k); g.clip();
      drawLegend(g, k, H, t, u, biome);
      g.restore();
    }
    img(BIOMES[(st.cur + 1) % BIOMES.length].legend.src);   // fetch the next walk strip ahead of its sweep
    if (st.sweep < 0) side(st.cur, st.u, 0, W);
    else {
      side(st.cur, st.u, st.seam, W);
      side(st.next, st.u - ZONE, 0, st.seam);   // the next legendary is already on its way in
    }
    // Squire Bob running along the shore, his walk cycle at a running pace (kept as crisp pixels).
    var frame = img(ART.bob[Math.floor(t * 8) % ART.bob.length], true);
    if (ready(frame)) {
      var L = layout(H), bh = Math.round(Math.min(H * 0.24, 90)), bw = Math.round(bh * frame.naturalWidth / frame.naturalHeight);
      var bob = (Math.floor(t * 8) % 2) ? 1 : 0;
      g.imageSmoothingEnabled = false;
      g.drawImage(frame, Math.round(W * 0.6) * k, Math.round(L.shore + (H - L.shore) * 0.7 - bh - bob) * k, bw * k, bh * k);
    }
  }

  /** One legendary in its biome. u: seconds into its biome (negative while it sweeps in). */
  function drawLegend(g, k, H, t, u, biome) {
    var S = BIOMES[biome].legend, im = img(S.src);
    if (!ready(im)) return;
    // The strip's frames carry a little padding for lifted feet and flapping wings, so size the frame a bit larger.
    var L = layout(H), horizon = L.horizon, shore = L.shore, aspect = S.h / S.w;
    var f = Math.floor(Math.max(0, t) * S.fps) % S.frames;
    var p = Math.max(-0.3, Math.min(1.3, u / ZONE));   // progress through the zone
    var id = BIOMES[biome].id, w, h, x, y, tilt = 0;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    if (id === 'coast') {
      // Aerovane soars across the sky, rising and dipping.
      w = Math.min(W * 0.4, (horizon * 0.7) / aspect); h = w * aspect;
      // Right of the title, so the logo stays clear.
      // On a narrow screen the logo sits well above the sky's middle, so Aerovane can stay centred.
      x = W * (W > 300 ? 0.72 : 0.5) - w / 2 + Math.sin(t * 0.5) * W * 0.08;
      y = Math.max(horizon * 0.34, horizon - h - 6) + Math.sin(t * 1.3) * 3;
      tilt = Math.sin(t * 0.5 + 1.2) * 0.05;
    } else if (id === 'ice') {
      // Glaciemperor plods across the frozen sea, reflected in the ice.
      h = Math.min(H * 0.3, (shore - horizon) * 1.9, W * 0.42 * aspect); w = h / aspect;
      x = W * (0.82 - p * 0.55) - w / 2; y = horizon + (shore - horizon) * 0.7 - h;
      tilt = Math.sin(t * 2.6) * 0.012;
    } else if (id === 'canyon') {
      // Gymstone walks slowly along the far ridge, small with distance.
      h = Math.min(H * 0.17, W * 0.2 * aspect); w = h / aspect;
      x = W * (0.88 - p * 0.2) - w / 2; y = canyonRidgeY(H) - h + 1;
      tilt = Math.sin(t * 1.8) * 0.01;
    } else {
      // Pylord stomps through the fiery plain, glowing.
      h = Math.min(H * 0.33, W * 0.44 * aspect); w = h / aspect;
      x = W * (0.1 + p * 0.5) - w / 2; y = shore + 2 - h;
      tilt = Math.sin(t * 2.2) * 0.012;
    }
    x = Math.max(2, Math.min(W - w - 2, x));        // never cut off at the screen edge
    g.save();
    g.translate((x + w / 2) * k, (y + h) * k);      // pivot at the feet
    g.rotate(tilt);
    if (id === 'ice') {                               // reflection on the ice, kept to the ice band
      g.save();
      g.beginPath(); g.rect(-W * k, 0, W * 2 * k, (shore - (y + h)) * k); g.clip();
      g.scale(1, -0.45); g.globalAlpha = 0.22;
      g.drawImage(im, f * S.w, 0, S.w, S.h, -w / 2 * k, -h * k, w * k, h * k);
      g.restore();
    }
    if (id === 'volcano') { g.shadowColor = 'rgba(255,120,40,.85)'; g.shadowBlur = 18 * k / 2; }
    if (id === 'canyon') { g.shadowColor = 'rgba(120,50,30,.35)'; g.shadowBlur = 4 * k; }
    g.drawImage(im, f * S.w, 0, S.w, S.h, -w / 2 * k, -h * k, w * k, h * k);
    g.restore();
  }

  // ---- Welcome scene -------------------------------------------------------

  function drawWelcome(ctx, H, t, cast) {
    // Teal backdrop in flat bands, like a stage lit from above.
    var bands = ['#cfe9e3', '#bfe1da', '#acd6ce', '#93c7bd', '#79b5aa', '#5f9e94'];
    var bh = H / bands.length;
    for (var i = 0; i < bands.length; i++) { ctx.fillStyle = bands[i]; ctx.fillRect(0, Math.round(i * bh), W, Math.ceil(bh)); }
    // The lit platform.
    var cx = W / 2, cy = Math.round(H * 0.64), rx = Math.round(Math.min(W * 0.42, 110)), ry = Math.round(rx * 0.19);
    ctx.fillStyle = '#e9fbf6'; ellipse(ctx, cx, cy, rx, ry);
    ctx.fillStyle = '#c4eee4'; ellipse(ctx, cx, cy, rx - 6, ry - 3);
    ctx.fillStyle = '#e9fbf6'; ellipse(ctx, cx, cy - 1, rx - 18, ry - 6);
    if (!cast.stage) return;
    // The cast fades in over a quarter second whenever it changes.
    var since = t - cast.at;
    ctx.globalAlpha = Math.max(0, Math.min(1, since / 0.25));
    if (cast.stage === 'maddi') drawMaddi(ctx, H, cx, cy, since);
    else if (cast.stage === 'knights') drawLineup(ctx, H, cx, cy, ART.knights, t);
    else if (cast.stage === 'siegelings') drawCritters(ctx, H, cx, cy, t);
    else {
      drawLineup(ctx, H, cx, cy, [ART.squire], t);
      if (cast.stage === 'bond') drawSparkles(ctx, H, cx, cy, t);
    }
    ctx.globalAlpha = 1;
  }

  function drawMaddi(ctx, H, cx, cy, since) {
    var m = ART.maddi, upFrames = m.up.frames / m.up.fps;
    var pose = since < upFrames ? m.up : m.idle;
    var sheet = img(pose.src);
    if (!ready(sheet)) return;
    var f = since < upFrames ? Math.floor(since * m.up.fps) : Math.floor((since - upFrames) * m.idle.fps) % m.idle.frames;
    var h = Math.round(Math.min(H * 0.42, 160)), w = Math.round(h * m.w / m.h);
    // The cart's wheels rest on the platform.
    ctx.drawImage(sheet, f * m.w, 0, m.w, m.h, Math.round(cx - w / 2), cy - h + Math.round(h * 0.06), w, h);
  }

  function drawLineup(ctx, H, cx, cy, list, t) {
    var cut = list.map(function (a) { return cutCell(a.sheet, a.cell); });
    if (cut.some(function (c) { return !c; })) return;
    var n = cut.length;
    // A figure fills about 60% of its cell's width, so neighbours sit 0.62 cells
    // apart; the row is sized to fit the screen.
    var ratio = cut[0].width / cut[0].height, spread = 1 + (n - 1) * 0.62;
    var h = Math.round(Math.min(H * (n > 1 ? 0.3 : 0.36), n > 1 ? 104 : 120, (W * 0.94 / spread) / ratio));
    var w = Math.round(h * ratio);
    var step = w * 0.62;
    var left = cx - ((n - 1) * step) / 2;
    cut.forEach(function (c, i) {
      var breathe = Math.floor(t * 2 + i) % 2;
      ctx.drawImage(c, Math.round(left + i * step - w / 2), cy - h + Math.round(h * 0.1) - breathe, w, h);
    });
  }
  /** The four starters in a row, each hopping on its own beat. */
  function drawCritters(ctx, H, cx, cy, t) {
    var list = ART.siegelings.map(function (src) { return img(src); });
    if (list.some(function (im) { return !ready(im); })) return;
    var h = Math.round(Math.min(H * 0.2, 64)), gap = 4;
    var widths = list.map(function (im) { return h * im.naturalWidth / im.naturalHeight; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (list.length - 1);
    var k = Math.min(1, (W * 0.92) / total);
    var x = cx - (total * k) / 2;
    list.forEach(function (im, i) {
      var w = Math.round(widths[i] * k), hh = Math.round(h * k);
      var hop = Math.round(Math.max(0, Math.sin(t * 5 + i * 1.6)) * 5);
      ctx.drawImage(im, Math.round(x), cy - hh + 2 - hop, w, hh);
      x += widths[i] * k + gap * k;
    });
  }

  /** Gold pixel sparkles twinkling around Bob: the bond to come. */
  function drawSparkles(ctx, H, cx, cy, t) {
    var spots = [[-34, -70], [30, -86], [40, -40], [-42, -30], [4, -104]];
    ctx.fillStyle = '#ffd84a';
    spots.forEach(function (p, i) {
      var r = Math.floor((t * 4 + i * 0.9) % 4);   // 0..2: grow to a peak, 3: gone
      if (r === 3) return;
      var x = Math.round(cx + p[0]), y = Math.round(cy + p[1] * Math.min(1, H / 260));
      ctx.fillRect(x - r - 2, y, r * 2 + 5, 1);
      ctx.fillRect(x, y - r - 2, 1, r * 2 + 5);
      if (r > 0) ctx.fillRect(x - 1, y - 1, 3, 3);
    });
  }

  // ---- Paper cutscene ------------------------------------------------------

  /** A cut sprite as an image URL for the paper scene (falls back to a plain frame). */
  function cutUrl(a, fallback) {
    var c = cutCell(a.sheet, a.cell);
    return c ? c.toDataURL() : fallback;
  }

  /** A cutout on a paper stand. x is % across the diorama, z is depth in px
   *  (+ toward the camera), h is height in --pu units, d the pop-up delay. */
  function cutout(cls, src, x, z, h, d, inBeat, extra) {
    return '<div class="pp-actor ' + cls + '" style="--x:' + x + '%;--z:' + z + 'px;--h:' + h + ';--d:' + d + 's">' +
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

  function paperHtml() {
    var knightFallback = ['pyla', 'tweeg', 'glacia', 'ser-airek'].map(function (id) { return '/img/sprites/' + id + '/down-idle.webp'; });
    var squire = cutUrl(ART.squire, '/img/sprites/squire-bob/down-idle.webp');
    var critters = [[46, -30], [56, 40], [66, -70], [76, 10]];
    var html = '<div class="cm-paper" aria-hidden="true">' +
      '<div class="pp-sky"><i class="pp-sun"></i>' +
        '<i class="pp-cloud" style="--x:8%;--y:10%;--s:1.1"></i><i class="pp-cloud" style="--x:46%;--y:4%;--s:.8"></i>' +
        '<i class="pp-cloud" style="--x:74%;--y:16%;--s:1"></i></div>' +
      '<div class="pp-world">' +
        '<div class="pp-layer" style="--lz:-520px">' +
          hill(-4, 46, 30, '#9fd08a', 0) + hill(28, 52, 38, '#8cc47a', 0.05) + hill(62, 48, 32, '#a8d796', 0.1) + hill(88, 40, 26, '#93c982', 0.15) +
        '</div>' +
        '<div class="pp-layer" style="--lz:-320px">' +
          hill(8, 34, 18, '#6fb35c', 0.2) + tree(22, 22, 0.25) + hill(46, 40, 22, '#79bb64', 0.25) + tree(68, 26, 0.3) + hill(84, 30, 16, '#6fb35c', 0.3) + tree(94, 20, 0.35) +
        '</div>' +
        [0, 1, 2, 3, 4, 5].map(function (i) { return '<div class="pp-ground" style="--gi:' + i + '"><i class="pp-road"></i></div>'; }).join('');
    ART.siegelings.forEach(function (src, i) {
      html += cutout('pp-critter', src, critters[i][0], critters[i][1], 13, 0.35 + i * 0.08, 'meadow', cage(i));
    });
    // The generic raider, facing left toward the Siegelings.
    var raider = '/img/sprites/raider/down-left-idle.webp', raiderSide = '/img/sprites/raider/left-idle.webp';
    // Raider frames are 160x200 with the figure in the lower 64%, so the image is taller than the Knights' cut cells.
    html += cutout('pp-raider pp-raider-a', raiderSide, 87, -40, 35, 0, 'meadow') +
      cutout('pp-raider pp-raider-b', raider, 95, 50, 35, 0, 'meadow');
    ART.knights.forEach(function (a, i) {
      html += cutout('pp-knight', cutUrl(a, knightFallback[i]), 8 + i * 9, i % 2 ? 70 : 10, 27, i * 0.14, 'knights');
    });
    html += cutout('pp-bob', squire, 41, -260, 24, 0.2, 'standoff', '<b class="pp-bubble">?</b>');
    return html + '</div></div>';
  }

  function ellipse(ctx, cx, cy, rx, ry) {
    // Pixel-stepped ellipse: one rectangle per row, so the edge stays crisp.
    for (var y = -ry; y <= ry; y++) {
      var half = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry)));
      ctx.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2, 1);
    }
  }

  // ---- Player --------------------------------------------------------------

  function play(onDone) {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var root = document.createElement('div');
    root.className = 'cm-intro';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Campaign intro');
    root.innerHTML =
      '<canvas class="cm-intro-canvas" aria-hidden="true"></canvas>' +
      '<canvas class="cm-intro-hi" aria-hidden="true"></canvas>' +
      '<div class="cm-intro-title">' +
        '<span class="cm-intro-kicker">Siegelings</span>' +
        '<h1>Rally of the<br>Realms</h1>' +
      '</div>' +
      '<p class="cm-intro-press">Tap to start</p>' +
      '<div class="cm-intro-box" hidden><p></p><i aria-hidden="true">&#9660;</i></div>' +
      '<button type="button" class="cm-intro-skip">Skip</button>';
    document.body.appendChild(root);
    var canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d');
    // The sharp overlay (legendaries and Bob on the title), at screen resolution.
    var hiCanvas = root.querySelector('.cm-intro-hi'), hi = { canvas: hiCanvas, ctx: hiCanvas.getContext('2d'), k: 1 };
    var box = root.querySelector('.cm-intro-box'), text = box.querySelector('p');
    var scene = 'title', line = -1, shown = 0, typingFrom = 0, start = performance.now();
    var cast = { stage: null, at: 0 };
    var raf = 0, finished = false, paper = null;

    function size() {
      var r = root.getBoundingClientRect();
      // Screen pixels per logical pixel: 240 across on a phone, about 300 tall on
      // a wide screen, so the pixels stay a similar, readable size everywhere.
      var scale = Math.max(1.6, Math.min(r.width / 240, r.height / 300));
      W = Math.max(160, Math.round(r.width / scale));
      canvas.width = W;
      canvas.height = Math.max(150, Math.round(r.height / scale));
      ctx.imageSmoothingEnabled = false;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      hiCanvas.width = Math.round(r.width * dpr);
      hiCanvas.height = Math.round(r.height * dpr);
      hi.k = hiCanvas.width / W;   // overlay pixels per logical pixel
    }
    size();
    window.addEventListener('resize', size);

    function frame(now) {
      // rAF can stamp the first frame just before start; a negative t would index past the walk cycle.
      var t = reduce ? 0 : Math.max(0, (now - start) / 1000);
      if (scene === 'title') drawTitle(ctx, canvas.height, t, hi);
      else if (!paper) drawWelcome(ctx, canvas.height, t, cast);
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
      if (WELCOME[line].stage !== cast.stage) cast = { stage: WELCOME[line].stage, at: reduce ? -10 : (performance.now() - start) / 1000 };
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
      if (scene === 'title') {
        scene = 'welcome';
        hi.ctx.setTransform(1, 0, 0, 1, 0, 0);
        hi.ctx.clearRect(0, 0, hiCanvas.width, hiCanvas.height);
        root.classList.add('is-welcome');
        box.hidden = false;
        nextLine();
        return;
      }
      var full = WELCOME[line].line;
      if (shown < full.length) { typingFrom = -1e9; return; }   // first tap completes the line
      nextLine();
    }
    function finish() {
      if (finished) return;
      finished = true;
      root.classList.add('is-leaving');
      setTimeout(function () {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', size);
        document.removeEventListener('keydown', onKey);
        root.remove();
        if (onDone) onDone();
      }, reduce ? 0 : 450);
    }
    function onKey(ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); advance(); }
      else if (ev.key === 'Escape') finish();
    }
    root.addEventListener('click', function (ev) {
      if (ev.target.closest('.cm-intro-skip')) { finish(); return; }
      advance();
    });
    document.addEventListener('keydown', onKey);
    return { skip: finish };
  }

  window.CampaignIntro = { play: play };
})();
