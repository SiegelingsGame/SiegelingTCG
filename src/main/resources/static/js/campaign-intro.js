/*
 * Campaign intro: the title scene and Medic Maddi's welcome, played before
 * the Old South Road prologue on a new campaign.
 *
 * Both scenes draw into a tiny canvas (240 logical pixels wide) that CSS scales
 * up with hard pixels, so the game's own art (Aerovane's card art, Bob's walk
 * frames, Medic Maddi's Checkpoint cart, the Knights' overworld frames) reads
 * as handheld-era pixel art.
 *   1. Title: Aerovane soars over the sea while Squire Bob runs the shoreline;
 *      clouds, sea shimmer and grass scroll past at their own speeds.
 *   2. Welcome: Medic Maddi, the story's narrator, pops up behind her Checkpoint
 *      cart on a lit platform and introduces the world of Siegelings, the four
 *      SiegeKnights and Squire Bob, line by line in a dialogue box. Each line
 *      names who stands on the platform; the cast swaps with a quick fade.
 * Tap / click / Enter advances; Skip ends it. Presentation only: no game state.
 * Godot: a SubViewport at 240px with nearest filtering, two Parallax2D layers
 * and an AnimatedSprite2D per actor; the dialogue is a RichTextLabel.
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
    legend: '/swarm/art/aerovane.webp',
    bob: ['/img/sprites/squire-bob/left-walk-a.webp', '/img/sprites/squire-bob/left-idle.webp',
      '/img/sprites/squire-bob/left-walk-b.webp', '/img/sprites/squire-bob/left-idle.webp'],
    // Medic Maddi's Checkpoint cart (tools/sprites/build-medic-maddi.py): 'up' plays
    // once as she stands up from the counter, then 'idle' loops.
    maddi: { up: { src: '/img/sprites/medic-maddi/medic-maddi-up.webp', frames: 4, fps: 8 },
      idle: { src: '/img/sprites/medic-maddi/medic-maddi-idle.webp', frames: 6, fps: 6 }, w: 256, h: 300 },
    knights: [overworld('pyla'), overworld('tweeg'), overworld('glacia'), overworld('ser-airek')],
    squire: overworld('squire-bob')
  };
  // stage: who stands on the platform for this line ('maddi' | 'knights' | 'bob').
  var WELCOME = [
    { stage: 'maddi', line: 'Hello there! Welcome to the world of Siegelings!' },
    { stage: 'maddi', line: 'I’m Medic Maddi. I run the Checkpoint, patching up Siegelings and everyone brave enough to travel beside them.' },
    { stage: 'maddi', line: 'This world is home to creatures called Siegelings. People live with them, travel with them, and battle beside them.' },
    { stage: 'knights', line: 'Four realms keep the peace, each guarded by a SiegeKnight: Pyla of Emberfall, Tweeg of Rootwild, Glacia of Frostveil and Ser Airek of Zephyr Reach.' },
    { stage: 'knights', line: 'But lately, raiders have been stealing Siegelings from all four realms, and even the SiegeKnights can’t be everywhere at once.' },
    { stage: 'bob', line: 'And this is Bob, a squire of the Order. He hasn’t sworn to a Knight yet…' },
    { stage: 'bob', line: '…but today, his adventure begins on the Old South Road.' },
    { stage: 'maddi', line: 'Good luck out there, Squire! And if you or your Siegelings get hurt, come find me at a Checkpoint.' }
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

  function drawTitle(ctx, H, t) {
    var horizon = Math.round(H * 0.5), shore = Math.round(H * 0.68);
    // Sky: flat bands, checker-dithered where two bands meet.
    var sky = ['#8fd3ff', '#9bdaff', '#a9e0ff', '#b9e8ff', '#cdf0ff'];
    var band = horizon / sky.length;
    for (var i = 0; i < sky.length; i++) {
      ctx.fillStyle = sky[i];
      ctx.fillRect(0, Math.round(i * band), W, Math.ceil(band));
      if (i) {
        ctx.fillStyle = sky[i - 1];
        var y0 = Math.round(i * band);
        for (var dy = 0; dy < 3; dy++) for (var dx = (dy % 2); dx < W; dx += 2) ctx.fillRect(dx, y0 + dy, 1, 1);
      }
    }
    clouds.forEach(function (cl) {
      var x = ((cl.x + t * cl.speed) % (W + 90)) - 50;
      drawCloud(ctx, x, cl.y * horizon / 110, cl.w);
    });
    // Horizon glow and sea.
    ctx.fillStyle = '#f4fbff'; ctx.fillRect(0, horizon - 2, W, 2);
    var sea = ['#7fb6f0', '#6aa4ec', '#5b93e6', '#4f84de'];
    var seaBand = (shore - horizon) / sea.length;
    for (var s = 0; s < sea.length; s++) {
      ctx.fillStyle = sea[s];
      ctx.fillRect(0, Math.round(horizon + s * seaBand), W, Math.ceil(seaBand));
    }
    // Sun glint on the water and drifting shimmer dashes.
    ctx.fillStyle = '#cfe6ff';
    ctx.fillRect(W * 0.3, horizon + 2, W * 0.4, 2);
    ctx.fillRect(W * 0.36, horizon + 6, W * 0.28, 1);
    ctx.fillStyle = '#a9cdf6';
    for (var k = 0; k < 14; k++) {
      var sx = ((k * 53 + t * (8 + (k % 3) * 4)) % (W + 30)) - 15;
      var sy = horizon + 4 + ((k * 7) % Math.max(4, shore - horizon - 6));
      ctx.fillRect(Math.round(sx), Math.round(sy), 6 + (k % 4) * 3, 1);
    }
    // Grass: a jagged edge over two greens, with tufts racing past (Bob runs left).
    ctx.fillStyle = '#7dbd5a'; ctx.fillRect(0, shore + 5, W, H - shore);
    ctx.fillStyle = '#9ad870'; ctx.fillRect(0, shore + 2, W, Math.round((H - shore) * 0.22));
    var edge = (t * 40) % 8;
    ctx.fillStyle = '#2f5a2a';
    for (var gx = -8; gx < W + 8; gx += 4) {
      var tall = ((gx + 8) / 4) % 2 ? 2 : 4;
      ctx.fillRect(Math.round(gx + edge), shore + 2 - tall, 2, tall + 1);
    }
    ctx.fillStyle = '#9ad870';
    for (var gx2 = -8; gx2 < W + 8; gx2 += 4) ctx.fillRect(Math.round(gx2 + edge), shore + 3, 4, 2);
    ctx.fillStyle = '#6aa94a';
    for (var tf = 0; tf < 12; tf++) {
      var tx = ((tf * 37 + t * 70) % (W + 20)) - 10;
      var ty = shore + 10 + (tf * 13) % Math.max(6, H - shore - 14);
      ctx.fillRect(Math.round(tx), Math.round(ty), 5, 1);
      ctx.fillRect(Math.round(tx + 1), Math.round(ty - 1), 1, 1);
      ctx.fillRect(Math.round(tx + 3), Math.round(ty - 1), 1, 1);
    }
    // Aerovane: glides across the sky, rising and dipping, with a soft shadow on the sea.
    var legend = img(ART.legend);
    if (ready(legend)) {
      var aspect = legend.naturalHeight / legend.naturalWidth;
      var lw = Math.round(Math.min(W * 0.56, (horizon * 0.62) / aspect)), lh = Math.round(lw * aspect);
      var lx = W * 0.5 - lw / 2 + Math.sin(t * 0.5) * W * 0.14;
      // Below the title, in the open sky above the horizon.
      var ly = Math.max(horizon * 0.36, horizon - lh - 4) + Math.sin(t * 1.3) * 5;
      ctx.drawImage(legend, Math.round(lx), Math.round(ly), lw, lh);
    }
    // Squire Bob running along the shore, his walk cycle at a running pace.
    var frame = img(ART.bob[Math.floor(t * 8) % ART.bob.length], true);
    if (ready(frame)) {
      var bh = Math.round(Math.min(H * 0.24, 90)), bw = Math.round(bh * frame.naturalWidth / frame.naturalHeight);
      var bob = (Math.floor(t * 8) % 2) ? 1 : 0;
      ctx.drawImage(frame, Math.round(W * 0.6), Math.round(shore + (H - shore) * 0.7 - bh - bob), bw, bh);
    }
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
    else drawLineup(ctx, H, cx, cy, [ART.squire], t);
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
      '<div class="cm-intro-title">' +
        '<span class="cm-intro-kicker">Siegelings</span>' +
        '<h1>Rally of the<br>Realms</h1>' +
      '</div>' +
      '<p class="cm-intro-press">Tap to start</p>' +
      '<div class="cm-intro-box" hidden><p></p><i aria-hidden="true">&#9660;</i></div>' +
      '<button type="button" class="cm-intro-skip">Skip</button>';
    document.body.appendChild(root);
    var canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d');
    var box = root.querySelector('.cm-intro-box'), text = box.querySelector('p');
    var scene = 'title', line = -1, shown = 0, typingFrom = 0, start = performance.now();
    var cast = { stage: null, at: 0 };
    var raf = 0, finished = false;

    function size() {
      var r = root.getBoundingClientRect();
      // Screen pixels per logical pixel: 240 across on a phone, about 300 tall on
      // a wide screen, so the pixels stay a similar, readable size everywhere.
      var scale = Math.max(1.6, Math.min(r.width / 240, r.height / 300));
      W = Math.max(160, Math.round(r.width / scale));
      canvas.width = W;
      canvas.height = Math.max(150, Math.round(r.height / scale));
      ctx.imageSmoothingEnabled = false;
    }
    size();
    window.addEventListener('resize', size);

    function frame(now) {
      var t = reduce ? 0 : (now - start) / 1000;
      if (scene === 'title') drawTitle(ctx, canvas.height, t);
      else drawWelcome(ctx, canvas.height, t, cast);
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
    }
    function advance() {
      if (finished) return;
      if (scene === 'title') {
        scene = 'welcome';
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
