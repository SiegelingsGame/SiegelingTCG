/*
 * Battle transition: a full-screen loading cover for leaving the campaign map for a Siege or Arena battle.
 * Tapping Fight used to freeze the 3D map for the whole API call + page load. Now the cover appears on the tap,
 * the destination's scripts and styles are warmed into the HTTP cache while the server prepares the match, the map's
 * GPU context is released just before navigating, and the destination's loading screen picks up the same art.
 * Presentation only. Godot: a scene-change fade with a threaded ResourceLoader.load_threaded_request.
 */
(function (root) {
  'use strict';

  var CARRY_KEY = 'sgLoadingCarry';
  var el = null, bar = null, status = null, timer = 0, tick = 0, progress = 0, started = 0;
  var STEPS = {
    wild: ['Picking up the trail…', 'Rallying your squad…', 'Sharpening claws…', 'Into the wild!'],
    arena: ['Squaring up…', 'Setting your ArenaTeam…', 'Shuffling the deck…', 'To the arena!']
  };

  function build() {
    var d = document.createElement('div');
    d.className = 'bt-cover';
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.innerHTML = '<div class="bt-plate" data-art-plate aria-hidden="true"></div><div class="bt-veil" aria-hidden="true"></div>' +
      '<div class="bt-body"><img class="bt-mark" src="/img/siegelings-icon-256.webp" alt="">' +
      '<h2 class="bt-title">To battle!</h2><p class="bt-foe"></p>' +
      '<div class="bt-bar" aria-hidden="true"><i></i></div><p class="bt-status"></p><p class="bt-art" data-art-title></p></div>';
    return d;
  }

  /** Fetches the destination page and the scripts/styles it names, so the real navigation finds them cached. */
  function prewarm(url) {
    if (!root.fetch || (navigator.connection && navigator.connection.saveData)) return;
    root.fetch(url, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
      var urls = [], m, re = /<(?:script[^>]+src|link[^>]+href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/gi;
      while ((m = re.exec(html))) if (m[1].charAt(0) === '/' && m[1].charAt(1) !== '/') urls.push(m[1]);
      var queue = urls.slice(0, 40), running = 0;
      (function next() {
        while (running < 6 && queue.length) {
          running++;
          root.fetch(queue.shift(), { credentials: 'same-origin', priority: 'low' }).catch(function () {}).then(function () { running--; next(); });
        }
      })();
    }).catch(function () {});
  }

  function show(opts) {
    opts = opts || {};
    if (!el) el = build();
    if (!el.parentNode) document.body.appendChild(el);
    bar = el.querySelector('.bt-bar i');
    status = el.querySelector('.bt-status');
    el.querySelector('.bt-title').textContent = opts.title || 'To battle!';
    el.querySelector('.bt-foe').textContent = opts.foe ? 'vs ' + opts.foe : '';
    var art = root.SiegelingsLoadingArt, piece = art && art.paint ? art.paint(el) : null;
    if (piece) { try { sessionStorage.setItem(CARRY_KEY, JSON.stringify({ id: piece.id, at: Date.now() })); } catch (e) { /* private mode */ } }
    var steps = STEPS[opts.kind] || STEPS.wild, i = 0;
    status.textContent = steps[0];
    progress = 0.06; started = Date.now();
    clearInterval(timer); clearInterval(tick);
    // Eased creep towards 90%: it always moves, never claims to be done before navigation really starts.
    tick = setInterval(function () { progress += (0.9 - progress) * 0.06; bar.style.transform = 'scaleX(' + progress.toFixed(3) + ')'; }, 90);
    timer = setInterval(function () { i = Math.min(steps.length - 1, i + 1); status.textContent = steps[i]; }, 900);
    el.classList.remove('is-out');
    void el.offsetWidth;
    el.classList.add('is-on');
    if (opts.prewarm) prewarm(opts.prewarm);
  }

  /** Called right before the page navigates: bar fills, steps stop. */
  function finish() {
    if (!el) return;
    clearInterval(timer); clearInterval(tick);
    if (bar) bar.style.transform = 'scaleX(1)';
  }

  function hide() {
    clearInterval(timer); clearInterval(tick);
    if (!el) return;
    el.classList.remove('is-on');
    el.classList.add('is-out');
    setTimeout(function () { if (el && !el.classList.contains('is-on') && el.parentNode) el.parentNode.removeChild(el); }, 260);
  }

  root.SiegelingsBattleTransition = { show: show, finish: finish, hide: hide, prewarm: prewarm, CARRY_KEY: CARRY_KEY };
})(window);
