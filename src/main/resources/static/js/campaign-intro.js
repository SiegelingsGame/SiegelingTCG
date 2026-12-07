/*
 * Campaign intro: the title scene and the SiegeKnight's welcome, played before
 * the Old South Road prologue on a new campaign.
 *
 * Both scenes draw into a tiny canvas (240 logical pixels wide) that CSS scales
 * up with hard pixels, so the game's own art (Aerovane's card art, Bob's walk
 * frames, Pyla and Draco's sprite strips) reads as handheld-era pixel art.
 *   1. Title: Aerovane soars over the sea while Squire Bob runs the shoreline;
 *      clouds, sea shimmer and grass scroll past at their own speeds.
 *   2. Welcome: Pyla on a lit platform introduces the world of Siegelings and
 *      sends out her partner Draco, line by line in a dialogue box.
 * Tap / click / Enter advances; Skip ends it. Presentation only: no game state.
 * Godot: a SubViewport at 240px with nearest filtering, two Parallax2D layers
 * and an AnimatedSprite2D per actor; the dialogue is a RichTextLabel.
 */
(function () {
  'use strict';

  // Logical width; size() sets it from the screen (240 on a phone).
  var W = 240;
  var ART = {
    legend: '/swarm/art/aerovane.webp',
    bob: ['/img/sprites/squire-bob/left-walk-a.webp', '/img/sprites/squire-bob/left-idle.webp',
      '/img/sprites/squire-bob/left-walk-b.webp', '/img/sprites/squire-bob/left-idle.webp'],
    // The single-pose frames are waist-up; the overworld sheet has her full body
    // (DOWN column, idle row) on an opaque background that cutCell keys out.
    knight: { sheet: '/img/sprites/pyla/overworld-sheet.webp', cell: [40, 76, 257, 218] },
    partner: { src: '/img/sprites/draco/draco-idle.webp', w: 254, h: 153, frames: 8 }
  };
  var WELCOME = [
    { line: 'Hello there! Welcome to the world of Siegelings!' },
    { line: 'My name is Pyla. Folks around here call me a SiegeKnight.' },
    { line: 'This world is home to creatures called Siegelings. Come on out, Draco!', partner: true },
    { line: 'Some people keep Siegelings as friends. Some battle beside them. Knights like me guard the realms with ours.' },
    { line: 'But lately, raiders have been stealing Siegelings from all four realms.' },
    { line: 'And you must be the new squire! Your own adventure starts on the Old South Road. Ready?' }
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
    var br = d[0], bg = d[1], bb = d[2], seen = new Uint8Array(w * h), stack = [];
    function near(i) { return Math.abs(d[i] - br) + Math.abs(d[i + 1] - bg) + Math.abs(d[i + 2] - bb) < 40; }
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

  function drawWelcome(ctx, H, t, partnerAt) {
    // Teal backdrop in flat bands, like a stage lit from above.
    var bands = ['#cfe9e3', '#bfe1da', '#acd6ce', '#93c7bd', '#79b5aa', '#5f9e94'];
    var bh = H / bands.length;
    for (var i = 0; i < bands.length; i++) { ctx.fillStyle = bands[i]; ctx.fillRect(0, Math.round(i * bh), W, Math.ceil(bh)); }
    // The lit platform.
    var cx = W / 2, cy = Math.round(H * 0.64), rx = 70, ry = 13;
    ctx.fillStyle = '#e9fbf6'; ellipse(ctx, cx, cy, rx, ry);
    ctx.fillStyle = '#c4eee4'; ellipse(ctx, cx, cy, rx - 6, ry - 3);
    ctx.fillStyle = '#e9fbf6'; ellipse(ctx, cx, cy - 1, rx - 18, ry - 6);
    var knight = cutCell(ART.knight.sheet, ART.knight.cell);
    if (knight) {
      // Her cell's feet (and the sheet's own shadow) sit near its bottom.
      var kh = Math.round(Math.min(H * 0.36, 120)), kw = Math.round(kh * knight.width / knight.height);
      var breathe = Math.floor(t * 2) % 2;
      ctx.drawImage(knight, Math.round(cx - kw / 2 - (partnerAt ? 24 : 0)), cy - kh + Math.round(kh * 0.1) - breathe, kw, kh);
    }
    if (partnerAt) {
      var since = t - partnerAt, p = ART.partner, sheet = img(p.src);
      if (since < 0.45) {
        // A white burst where Draco appears.
        var r = Math.round(4 + since * 60);
        ctx.fillStyle = 'rgba(255,255,255,' + (1 - since / 0.45).toFixed(2) + ')';
        ellipse(ctx, cx + 30, cy - 14, r, r);
      } else if (ready(sheet)) {
        var f = Math.floor(t * 8) % p.frames, dh = 34, dw = Math.round(dh * p.w / p.h);
        ctx.drawImage(sheet, f * p.w, 0, p.w, p.h, Math.round(cx + 30 - dw / 2), cy - dh + 4, dw, dh);
      }
    }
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
    var scene = 'title', line = -1, shown = 0, typingFrom = 0, partnerAt = 0, start = performance.now();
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
      else drawWelcome(ctx, canvas.height, t, partnerAt);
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
      if (WELCOME[line].partner && !partnerAt) partnerAt = (performance.now() - start) / 1000;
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
