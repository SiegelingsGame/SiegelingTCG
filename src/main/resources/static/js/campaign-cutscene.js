/*
 * Campaign cutscenes: a paper stage over the map with the cast standing on it and one line of story at a time
 * (tap or Space to go on). Used for the knighting reveals, the end of Quest 1, Quest 2 (the Outer Knight and the
 * Outer trials) and the interrupted knighting that ends Act 1 (docs/STORYBOARD.md 1.5-1.8).
 * Presentation only: the lines are data in js/campaign-story.js, the server records what was seen.
 *
 * CampaignCutscene.play({
 *   backdrop: url, ctx: { key: text },              // {key} in a line is filled from ctx
 *   cast: { id: { name, img, card?, late?, sky? } | { name, actions } },   // no img and no actions: a blank silhouette
 *                                                   // img: a still (stage.webp), card: frame it as a card; actions: a
 *                                                   // rival's actions.webp; late: off stage until they speak or enter;
 *                                                   // sky: stands in the sky above the stage (Cosmosis)
 *   left: [ids], right: [ids], center: [ids],        // who stands where, outermost first
 *   mood: 'day',                                     // colour grade + particles: day dawn dusk night festival storm void scarred ember snow
 *   cinema: true,                                    // letterbox bars (default on)
 *   lines: [{ who, act, say,                         // who: a cast id or 'scene'; act: an actions.webp row
 *             shot, fx, pose, target, enter, exit,   // camera, effect, a pose on `target` (default the speaker)
 *             mood, hold, card }],                   // hold: ms then go on by itself; card: { kicker, title, sub } title card
 *   end: { kicker, title, sub, button }              // optional closing card
 * }) -> Promise, resolved when the scene closes.
 *
 * Shots: wide (default), close (on the speaker or target), push (slow zoom in), pull (slow zoom out), low (heroic,
 * looking up), sky (tilt up to the sky), two (both sides), pan-left, pan-right. A line without `shot` keeps the last.
 * Effects: flash, shake, quake, tear / mend (the sky cracks open), blackout / fade-in, dim / undim, glow / unglow.
 * Poses: kneel, rise, bow, step (toward the centre), recoil, fall, float.
 * Plain lines (who/act/say) still work, so older scenes play as before, now with bars and a typewriter.
 * prefers-reduced-motion: no camera moves, shakes or particles; lines appear whole.
 *
 * Godot: a CanvasLayer cutscene scene with a Camera2D (zoom/offset tweens per shot), a ColorRect letterbox, a
 * GPUParticles2D per mood, and AnimationPlayer tracks for fx/poses; lines come from the same Resource.
 */
(function () {
  'use strict';

  var ROWS = ['idle', 'walk', 'attack', 'cheer', 'hurt', 'fainted'];
  var MOODS = { day: null, dawn: 'motes', dusk: 'motes', night: 'stars', festival: 'petals', storm: 'ash',
    void: 'void', scarred: 'ash', ember: 'embers', snow: 'snow' };
  var reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CPS = 52; // typewriter characters per second
  var current = null; // test hook: what is on screen now

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function fill(text, ctx) {
    return String(text).replace(/\{(\w+)\}/g, function (all, k) { return ctx && ctx[k] != null ? ctx[k] : all; });
  }

  function figure(id, who) {
    var f = document.createElement('div');
    f.className = 'cs-fig' + (who.late ? ' is-off' : '') + (who.sky ? ' is-sky' : '');
    f.dataset.who = id;
    if (who.actions) {
      f.innerHTML = '<div class="cs-anim" style="background-image:url(\'' + who.actions + '\')"></div>';
      setRow(f, 'idle');
    } else if (who.card) {
      f.classList.add('is-card');
      f.innerHTML = '<div class="cs-card"><img alt="" src="' + esc(who.img) + '"></div>';
    } else if (who.img) {
      f.innerHTML = '<img alt="" src="' + esc(who.img) + '">';
    } else {
      // No art yet (a Knight without a card picture): a plain paper silhouette, so nobody stands in as someone else.
      f.classList.add('is-blank');
      f.innerHTML = '<div class="cs-blank" aria-hidden="true"></div>';
    }
    if (who.sky) f.insertAdjacentHTML('afterbegin', '<i class="cs-halo" aria-hidden="true"></i>');
    if (who.name && !who.sky) f.insertAdjacentHTML('beforeend', '<span class="cs-name">' + esc(who.name) + '</span>');
    return f;
  }
  function setRow(fig, act) {
    var a = fig && fig.querySelector('.cs-anim');
    if (!a) return;
    var r = Math.max(0, ROWS.indexOf(act || 'idle'));
    a.style.backgroundPositionY = (r / (ROWS.length - 1) * 100) + '%';
    a.dataset.row = ROWS[r];
  }

  /* ---- Particles: one small canvas, a hundred-odd dots at most, paused while the tab is hidden ---- */
  function Particles(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.kind = null;
    this.dots = [];
    this.raf = 0;
    this.last = 0;
  }
  Particles.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(r.width * d);
    this.canvas.height = Math.round(r.height * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  Particles.prototype.spawn = function (fresh) {
    var k = this.kind, w = this.w, h = this.h, p = { x: Math.random() * w, y: fresh ? Math.random() * h : 0, t: Math.random() * 6.28 };
    if (k === 'embers') { p.y = fresh ? Math.random() * h : h + 6; p.vx = (Math.random() - .5) * 14; p.vy = -18 - Math.random() * 30; p.r = 1 + Math.random() * 2; p.c = Math.random() < .5 ? '#ffb347' : '#ff7a3d'; }
    else if (k === 'snow') { p.y = fresh ? p.y : -6; p.vx = -6 + Math.random() * 12; p.vy = 14 + Math.random() * 22; p.r = 1 + Math.random() * 2.2; p.c = '#ffffff'; }
    else if (k === 'petals') { p.y = fresh ? p.y : -8; p.vx = 10 + Math.random() * 18; p.vy = 18 + Math.random() * 20; p.r = 2.5 + Math.random() * 2.5; p.c = ['#ffd84a', '#ff9fc1', '#ffffff', '#8fd7ff'][Math.floor(Math.random() * 4)]; p.leaf = true; }
    else if (k === 'ash') { p.y = fresh ? p.y : -6; p.vx = -10 + Math.random() * 8; p.vy = 10 + Math.random() * 14; p.r = 1 + Math.random() * 2; p.c = Math.random() < .2 ? '#ff6a3d' : '#9a93a6'; }
    else if (k === 'stars') { p.y = Math.random() * h * .7; p.vx = 0; p.vy = 0; p.r = .6 + Math.random() * 1.4; p.c = '#ffffff'; p.twinkle = true; }
    else if (k === 'motes') { p.vx = -4 + Math.random() * 8; p.vy = -4 - Math.random() * 6; p.y = fresh ? p.y : h; p.r = .8 + Math.random() * 1.6; p.c = '#fff3c4'; p.twinkle = true; }
    else if (k === 'void') {
      // Sparks pulled in a spiral toward the rift at the top of the sky.
      p.cx = w / 2; p.cy = h * .24; p.a = Math.random() * 6.28; p.d = Math.max(w, h) * (.35 + Math.random() * .5);
      p.r = .8 + Math.random() * 2; p.c = Math.random() < .5 ? '#c18bff' : '#6ee7ff';
    }
    return p;
  };
  Particles.prototype.set = function (kind) {
    if (kind === this.kind) return;
    this.kind = kind;
    this.dots = [];
    if (!kind || reduced) { this.stop(); this.clear(); return; }
    this.resize();
    var n = kind === 'stars' ? 90 : kind === 'void' ? 140 : kind === 'petals' ? 46 : 64;
    for (var i = 0; i < n; i++) this.dots.push(this.spawn(true));
    this.start();
  };
  Particles.prototype.clear = function () { if (this.ctx) this.ctx.clearRect(0, 0, this.w || 0, this.h || 0); };
  Particles.prototype.start = function () {
    var self = this;
    if (this.raf) return;
    this.last = 0;
    var frame = function (now) {
      self.raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      var dt = self.last ? Math.min(.05, (now - self.last) / 1000) : 0;
      self.last = now;
      self.step(dt, now / 1000);
    };
    this.raf = requestAnimationFrame(frame);
  };
  Particles.prototype.stop = function () { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; };
  Particles.prototype.step = function (dt, t) {
    var c = this.ctx, w = this.w, h = this.h, k = this.kind;
    c.clearRect(0, 0, w, h);
    for (var i = 0; i < this.dots.length; i++) {
      var p = this.dots[i];
      if (k === 'void') {
        p.a += dt * (1.6 + 120 / p.d);
        p.d -= dt * (40 + 2600 / Math.max(30, p.d));
        if (p.d < 6) { this.dots[i] = this.spawn(false); continue; }
        p.x = p.cx + Math.cos(p.a) * p.d * 1.3;
        p.y = p.cy + Math.sin(p.a) * p.d * .45;
      } else {
        p.t += dt;
        p.x += (p.vx + (p.leaf ? Math.sin(p.t * 2) * 16 : 0)) * dt;
        p.y += p.vy * dt;
        if (p.y > h + 10 || p.y < -12 || p.x < -12 || p.x > w + 12) { this.dots[i] = this.spawn(false); continue; }
      }
      c.globalAlpha = p.twinkle ? .35 + .65 * Math.abs(Math.sin(t * 1.7 + p.t * 3)) : .85;
      c.fillStyle = p.c;
      c.beginPath();
      if (p.leaf) c.ellipse(p.x, p.y, p.r * 1.6, p.r * .8, p.t * 2, 0, 6.283);
      else c.arc(p.x, p.y, p.r, 0, 6.283);
      c.fill();
    }
    c.globalAlpha = 1;
  };

  /* ---- The crack that tears the sky open (fx 'tear'): a jagged rift, lit from behind, that widens ---- */
  function tearSvg() {
    var pts = [], x = -2, y = 30;
    while (x < 102) { pts.push([x, y]); x += 4 + Math.random() * 7; y = Math.max(8, Math.min(52, y + (Math.random() - .5) * 18)); }
    pts.push([102, y]);
    var top = pts.map(function (q) { return q[0].toFixed(1) + ',' + (q[1] - 1.6 - Math.random() * 2).toFixed(1); });
    var bottom = pts.slice().reverse().map(function (q) { return q[0].toFixed(1) + ',' + (q[1] + 1.6 + Math.random() * 2).toFixed(1); });
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><radialGradient id="csRift" cx="50%" cy="30%" r="60%"><stop offset="0" stop-color="#fff"/>' +
      '<stop offset=".25" stop-color="#d9b8ff"/><stop offset=".6" stop-color="#6a2bd8"/><stop offset="1" stop-color="#12062a"/></radialGradient></defs>' +
      '<polygon points="' + top.concat(bottom).join(' ') + '" fill="url(#csRift)"/></svg>';
  }

  function play(opts) {
    return new Promise(function (resolve) {
      var ctx = opts.ctx || {}, cast = opts.cast || {}, lines = opts.lines || [];
      var root = document.createElement('div');
      root.className = 'cs-scene' + (opts.cinema === false ? '' : ' is-cinema');
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-label', opts.label || 'Story scene');
      root.dataset.mood = opts.mood || 'day';
      root.innerHTML =
        '<div class="cs-world">' +
          '<div class="cs-backdrop"' + (opts.backdrop ? ' style="background-image:url(\'' + esc(opts.backdrop) + '\')"' : '') + '></div>' +
          '<div class="cs-grade" aria-hidden="true"></div>' +
          '<div class="cs-sky"></div>' +
          '<div class="cs-stage"><div class="cs-side is-left"></div><div class="cs-side is-center"></div><div class="cs-side is-right"></div></div>' +
        '</div>' +
        '<canvas class="cs-particles" aria-hidden="true"></canvas>' +
        '<div class="cs-tear" aria-hidden="true"></div>' +
        '<div class="cs-flash" aria-hidden="true"></div>' +
        '<div class="cs-black" aria-hidden="true"></div>' +
        '<div class="cs-bars" aria-hidden="true"><i></i><i></i></div>' +
        '<div class="cs-title" aria-live="polite"></div>' +
        '<div class="cs-box" aria-live="polite"><b class="cs-speaker"></b><p class="cs-text"></p>' +
        '<span class="cs-next">Tap to continue ▸</span></div>' +
        '<button type="button" class="cs-skip">Skip ▸▸</button>';
      var figs = {};
      [['left', '.is-left'], ['center', '.is-center'], ['right', '.is-right']].forEach(function (pair) {
        var side = root.querySelector(pair[1]);
        (opts[pair[0]] || []).forEach(function (id) {
          if (!cast[id]) return;
          figs[id] = figure(id, cast[id]);
          figs[id].dataset.side = pair[0];
          (cast[id].sky ? root.querySelector('.cs-sky') : side).appendChild(figs[id]);
        });
      });
      document.body.appendChild(root);
      var world = root.querySelector('.cs-world'), box = root.querySelector('.cs-box'), textEl = root.querySelector('.cs-text');
      var particles = new Particles(root.querySelector('.cs-particles'));
      function setMood(mood) {
        root.dataset.mood = mood || 'day';
        particles.set(MOODS[mood || 'day'] || null);
      }
      requestAnimationFrame(function () { root.classList.add('is-on'); setMood(opts.mood); });

      var i = -1, done = false, typing = 0, typed = true, holdTimer = 0, lastShot = 'wide', fxTimer = 0;

      /** The camera: scale and offset on the world, eased by CSS (slow for push/pull, a hard cut between faces). */
      function camera(shot, focus) {
        if (reduced) shot = 'wide';
        var s = 1, x = 0, y = 0, ms = 700, ease = 'cubic-bezier(.3,.1,.2,1)';
        if ((shot === 'close' || shot === 'low') && focus && !focus.classList.contains('is-off')) {
          var fr = focus.getBoundingClientRect(), wr = root.getBoundingClientRect();
          // Undo the current camera so the focus is measured where it stands on the unmoved stage.
          var m = new DOMMatrixReadOnly(getComputedStyle(world).transform === 'none' ? undefined : getComputedStyle(world).transform);
          var fx = ((fr.left + fr.width / 2) - wr.width / 2 - m.e) / m.a, fy = ((fr.top + fr.height * .35) - wr.height / 2 - m.f) / m.d;
          s = shot === 'close' ? 1.38 : 1.16;
          x = -fx / wr.width * 100 * s * .85;
          y = shot === 'close' ? -fy / wr.height * 100 * s * .55 : 6;
          if (shot === 'close' && lastShot === 'close') ms = 0;
        } else if (shot === 'low') { s = 1.14; y = 7; }
        else if (shot === 'push') { s = 1.18; ms = 7000; ease = 'linear'; }
        else if (shot === 'pull') { s = 1; ms = 6000; ease = 'linear'; world.style.transition = 'none'; world.style.transform = 'scale(1.2)'; void world.offsetWidth; }
        else if (shot === 'sky') { s = 1.12; y = 22; ms = 1800; }
        else if (shot === 'two') { s = 1.06; }
        else if (shot === 'pan-left') { s = 1.18; x = 9; ms = 5200; ease = 'ease-in-out'; }
        else if (shot === 'pan-right') { s = 1.18; x = -9; ms = 5200; ease = 'ease-in-out'; }
        world.style.transition = ms ? 'transform ' + ms + 'ms ' + ease : 'none';
        world.style.transform = 'translate(' + x.toFixed(2) + '%,' + y.toFixed(2) + '%) scale(' + s + ')';
        lastShot = shot;
      }

      function effect(fx, target) {
        if (!fx) return;
        [].concat(fx).forEach(function (f) {
          if (f === 'flash') { root.classList.remove('fx-flash'); void root.offsetWidth; root.classList.add('fx-flash'); }
          else if ((f === 'shake' || f === 'quake') && !reduced) {
            root.classList.remove('fx-shake', 'fx-quake'); void root.offsetWidth; root.classList.add('fx-' + f);
            clearTimeout(fxTimer);
            fxTimer = setTimeout(function () { root.classList.remove('fx-shake', 'fx-quake'); }, f === 'quake' ? 2400 : 600);
          } else if (f === 'tear') {
            root.querySelector('.cs-tear').innerHTML = tearSvg();
            root.classList.add('fx-tear');
          } else if (f === 'mend') root.classList.remove('fx-tear');
          else if (f === 'blackout') root.classList.add('fx-black');
          else if (f === 'fade-in') root.classList.remove('fx-black');
          else if (f === 'dim') root.classList.add('fx-dim');
          else if (f === 'undim') root.classList.remove('fx-dim');
          else if (f === 'glow' && target) target.classList.add('is-glow');
          else if (f === 'unglow') Object.keys(figs).forEach(function (id) { figs[id].classList.remove('is-glow'); });
        });
      }

      function pose(fig, name) {
        if (!fig || !name) return;
        ['kneel', 'bow', 'step', 'recoil', 'fall', 'float'].forEach(function (p) { fig.classList.remove('pose-' + p); });
        if (name !== 'rise') fig.classList.add('pose-' + name);
      }

      function typeOut(text) {
        clearInterval(typing);
        typed = false;
        if (reduced || !text) { textEl.textContent = text; typed = true; armHold(); return; }
        var n = 0;
        textEl.textContent = '';
        typing = setInterval(function () {
          n = Math.min(text.length, n + 2);
          textEl.textContent = text.slice(0, n);
          if (n >= text.length) { clearInterval(typing); typed = true; armHold(); }
        }, 2000 / CPS);
      }

      function armHold() {
        var line = lines[i];
        clearTimeout(holdTimer);
        if (line && line.hold != null) holdTimer = setTimeout(next, line.hold);
      }

      function showCard(card) {
        var t = root.querySelector('.cs-title');
        if (!card) { root.classList.remove('is-titled'); return; }
        t.innerHTML = (card.kicker ? '<span>' + esc(fill(card.kicker, ctx)) + '</span>' : '') +
          '<h2>' + esc(fill(card.title || '', ctx)) + '</h2>' + (card.sub ? '<p>' + esc(fill(card.sub, ctx)) + '</p>' : '');
        root.classList.remove('is-titled'); void t.offsetWidth; root.classList.add('is-titled');
      }

      function show() {
        var line = lines[i], who = line.who, say = line.say ? fill(line.say, ctx) : '';
        [].concat(line.enter || []).concat(figs[who] ? [who] : []).forEach(function (id) {
          if (figs[id] && figs[id].classList.contains('is-off')) {
            figs[id].classList.remove('is-off', 'is-leaving');
            figs[id].classList.add('is-entering');
            setTimeout(function () { if (figs[id]) figs[id].classList.remove('is-entering'); }, 900);
          }
        });
        [].concat(line.exit || []).forEach(function (id) { if (figs[id]) figs[id].classList.add('is-leaving'); });
        Object.keys(figs).forEach(function (id) {
          figs[id].classList.toggle('is-speaking', id === who);
          figs[id].classList.toggle('is-quiet', !!figs[who] && id !== who && !figs[id].classList.contains('is-sky'));
        });
        var target = figs[line.target || who];
        if (line.act && figs[who]) setRow(figs[who], line.act);
        if (line.mood) setMood(line.mood);
        if (line.pose) pose(target, line.pose);
        effect(line.fx, target);
        showCard(line.card);
        if (line.shot || i === 0) camera(line.shot || 'wide', target);
        var speaker = who === 'scene' ? '' : (cast[who] && cast[who].name) || '';
        root.querySelector('.cs-speaker').textContent = speaker;
        box.classList.toggle('is-narration', !speaker);
        box.classList.toggle('is-hidden', !say);
        current = { index: i, who: who, say: say, shot: lastShot, mood: root.dataset.mood };
        if (say) typeOut(say); else { textEl.textContent = ''; typed = true; armHold(); }
      }
      function next() {
        if (done) return;
        clearTimeout(holdTimer);
        // The first tap on a line still typing shows it whole; the next goes on.
        if (!typed) { clearInterval(typing); textEl.textContent = lines[i] ? fill(lines[i].say || '', ctx) : ''; typed = true; armHold(); return; }
        i++;
        if (i < lines.length) { show(); return; }
        finish();
      }
      function finish() {
        if (done) return;
        done = true;
        clearInterval(typing); clearTimeout(holdTimer);
        document.removeEventListener('keydown', onKey, true);
        if (!opts.end) { close(); return; }
        var e = opts.end, card = document.createElement('div');
        card.className = 'cs-end';
        card.innerHTML = '<div class="cs-end-card">' +
          (e.kicker ? '<span class="cs-end-kicker">' + esc(fill(e.kicker, ctx)) + '</span>' : '') +
          '<h2>' + esc(fill(e.title, ctx)) + '</h2>' +
          (e.sub ? '<p>' + esc(fill(e.sub, ctx)) + '</p>' : '') +
          '<button type="button" class="cs-end-btn">' + esc(e.button || 'Continue') + '</button></div>';
        root.appendChild(card);
        root.classList.add('is-ended');
        current = { index: lines.length, ended: true };
        var btn = card.querySelector('.cs-end-btn');
        btn.addEventListener('click', close);
        setTimeout(function () { try { btn.focus(); } catch (err) {} }, 50);
      }
      function close() {
        root.classList.remove('is-on');
        particles.stop();
        current = null;
        setTimeout(function () { root.remove(); resolve(); }, 320);
      }
      function onKey(e) {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') { e.preventDefault(); e.stopPropagation(); next(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(); }
      }
      root.addEventListener('click', function (e) {
        if (e.target.closest('.cs-end')) return;
        if (e.target.closest('.cs-skip')) { finish(); return; }
        next();
      });
      document.addEventListener('keydown', onKey, true);
      // A beat for the bars to close in before the first line.
      setTimeout(next, opts.cinema === false || reduced ? 0 : 380);
    });
  }

  window.CampaignCutscene = { play: play, rows: ROWS, state: function () { return current; } };
})();
