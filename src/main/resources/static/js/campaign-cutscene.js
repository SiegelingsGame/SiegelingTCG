/*
 * Campaign cutscenes: a paper stage over the map with the cast standing on it and one line of story at a time
 * (tap or Space to go on). Used for the knighting reveals and the end of Quest 1 (campaign.js playKnighting).
 * Presentation only: the lines are data in js/campaign-story.js (REVEAL), the server records what was seen.
 *
 * CampaignCutscene.play({
 *   backdrop: url, ctx: { key: text },              // {key} in a line is filled from ctx
 *   cast: { id: { name, img, card?, late? } | { name, actions } }, // img: a still (stage.webp), card: frame it as a
 *                                                   // card; actions: a rival's actions.webp; late: off stage until they speak
 *   left: [ids], right: [ids],                       // who stands where, outermost first
 *   lines: [{ who, act, say }],                      // who: a cast id or 'scene'; act: an actions.webp row
 *   end: { kicker, title, sub, button }              // optional closing card
 * }) -> Promise, resolved when the scene closes.
 *
 * Godot: a CanvasLayer cutscene scene; rivals are AnimatedSprite2D with the actions.webp SpriteFrames
 * (4 frames x 6 rows), lines come from the same REVEAL Resource.
 */
(function () {
  'use strict';

  var ROWS = ['idle', 'walk', 'attack', 'cheer', 'hurt', 'fainted'];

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
    f.className = 'cs-fig' + (who.late ? ' is-off' : '');
    f.dataset.who = id;
    if (who.actions) {
      f.innerHTML = '<div class="cs-anim" style="background-image:url(\'' + who.actions + '\')"></div>';
      setRow(f, 'idle');
    } else if (who.card) {
      f.classList.add('is-card');
      f.innerHTML = '<div class="cs-card"><img alt="" src="' + esc(who.img) + '"></div>';
    } else {
      f.innerHTML = '<img alt="" src="' + esc(who.img) + '">';
    }
    f.insertAdjacentHTML('beforeend', '<span class="cs-name">' + esc(who.name) + '</span>');
    return f;
  }
  function setRow(fig, act) {
    var a = fig && fig.querySelector('.cs-anim');
    if (!a) return;
    var r = Math.max(0, ROWS.indexOf(act || 'idle'));
    a.style.backgroundPositionY = (r / (ROWS.length - 1) * 100) + '%';
    a.dataset.row = ROWS[r];
  }

  function play(opts) {
    return new Promise(function (resolve) {
      var ctx = opts.ctx || {}, cast = opts.cast || {}, lines = opts.lines || [];
      var root = document.createElement('div');
      root.className = 'cs-scene';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-label', opts.label || 'Story scene');
      root.innerHTML =
        '<div class="cs-backdrop"' + (opts.backdrop ? ' style="background-image:url(\'' + esc(opts.backdrop) + '\')"' : '') + '></div>' +
        '<div class="cs-stage"><div class="cs-side is-left"></div><div class="cs-side is-right"></div></div>' +
        '<div class="cs-box" aria-live="polite"><b class="cs-speaker"></b><p class="cs-text"></p>' +
        '<span class="cs-next">Tap to continue ▸</span></div>' +
        '<button type="button" class="cs-skip">Skip ▸▸</button>';
      var figs = {};
      [['left', '.is-left'], ['right', '.is-right']].forEach(function (pair) {
        var side = root.querySelector(pair[1]);
        (opts[pair[0]] || []).forEach(function (id) {
          if (!cast[id]) return;
          figs[id] = figure(id, cast[id]);
          side.appendChild(figs[id]);
        });
      });
      document.body.appendChild(root);
      requestAnimationFrame(function () { root.classList.add('is-on'); });

      var i = -1, done = false;
      function show() {
        var line = lines[i], who = line.who;
        if (figs[who]) figs[who].classList.remove('is-off');
        Object.keys(figs).forEach(function (id) {
          figs[id].classList.toggle('is-speaking', id === who);
          figs[id].classList.toggle('is-quiet', who !== 'scene' && id !== who);
        });
        if (line.act && figs[who]) setRow(figs[who], line.act);
        var speaker = who === 'scene' ? '' : (cast[who] && cast[who].name) || '';
        root.querySelector('.cs-speaker').textContent = speaker;
        root.querySelector('.cs-box').classList.toggle('is-narration', !speaker);
        root.querySelector('.cs-text').textContent = fill(line.say, ctx);
      }
      function next() {
        if (done) return;
        i++;
        if (i < lines.length) { show(); return; }
        finish();
      }
      function finish() {
        if (done) return;
        done = true;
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
        var btn = card.querySelector('.cs-end-btn');
        btn.addEventListener('click', close);
        setTimeout(function () { try { btn.focus(); } catch (err) {} }, 50);
      }
      function close() {
        root.classList.remove('is-on');
        setTimeout(function () { root.remove(); resolve(); }, 260);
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
      next();
    });
  }

  window.CampaignCutscene = { play: play, rows: ROWS };
})();
