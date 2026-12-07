(function () {
  'use strict';
  // Arrival (shield-navigation.css "Arrival"): the FAB row waits off screen until the
  // bottom safe-area inset and the viewport height have held still for a moment after
  // load, because an installed iOS web app reports the inset late and the row jumped.
  // The cap keeps a page whose viewport never settles from hiding the row for long.
  (function settleArrival() {
    var root = document.documentElement;
    if (root.classList.contains('sn-settled')) return;
    var probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
    (document.body || root).appendChild(probe);
    var key = '', since = 0, start = 0;
    function tick(t) {
      if (!start) start = t;
      var k = Math.round(probe.getBoundingClientRect().height) + ':' + window.innerHeight;
      if (k !== key) { key = k; since = t; }
      if ((document.readyState === 'complete' && t - since >= 220) || t - start >= 1600) {
        if (probe.parentNode) probe.parentNode.removeChild(probe);
        root.classList.add('sn-settled');
        return;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();
  // One persistent overlay; the hub retains ownership of routing and live state.
  var outline = 'M200 12 C155 65 75 72 17 91 C17 260 17 390 45 428 C70 467 161 484 200 522 C239 484 330 467 355 428 C383 390 383 260 383 91 C325 72 245 65 200 12Z';
  var icons = {
    play: '<path d="m5 3 14 14m-1-5 4 4-5 5-4-4M19 3 5 17m1-5-4 4 5 5 4-4"/>',
    collection: '<path d="m3 5 13-2 3 17-13 2zM8 5h13v17H8"/><path d="m14 9 3 4-3 4-3-4z"/>',
    decks: '<path d="M3 3h14v17H3zM7 6h14v17H7zM11 10h6m-6 4h6m-6 4h4"/>',
    shop: '<path d="M3 9h18v12H3zM3 9c0-9 18-9 18 0M3 13h18M10 11h4v5h-4z"/>',
    profile: '<circle cx="12" cy="7" r="4"/><path d="M3 22v-4c0-8 18-8 18 0v4z"/>',
    settings: '<path d="m9 3 1-2h4l1 2 3 2 3 1v4l-2 2 2 3v4l-3 1-3 2h-5l-2-2-4-1v-4l2-3-2-2V6l3-1z"/><circle cx="12" cy="12" r="4"/>',
    home: '<path d="M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10"/>',
    messages: '<path d="M3 5h18v12H8l-5 4z"/><path d="M7 9h10M7 13h6"/>',
    campaign: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2"/>',
    swarm: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="m7 7 3 3m7-3-3 3m-7 7 3-3m7 3-3-3"/>'
  };
  // Beta modes swap in for the main grid, so they share its option styling.
  function betaOption(id, title, sub) {
    return '<button type="button" class="sn-option sn-beta-option" data-destination="' + id + '" data-group="1"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons[id] + '</svg><span>' + title + '<small>' + sub + '</small></span><b aria-hidden="true">›</b><i class="sn-option-light" aria-hidden="true"></i></button>';
  }
  // Settings and Messages ride the shield's top corners, mirroring the close
  // button. Home used to live up there too, which put the most common trip
  // at the top of the shield; it now takes the wide row Settings had.
  function corner(id, label) {
    return '<button type="button" class="sn-corner sn-corner-' + id + '" data-destination="' + id + '" aria-label="' + label + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons[id] + '</svg></button>';
  }
  function gem(cls) { return '<span class="sn-gem ' + cls + '" aria-hidden="true"></span>'; }
  function mount(host, navigate, current) {
    var existing = host.querySelector('.sn-root');
    if (existing) return existing.shieldNavigation;
    var root = document.createElement('div');
    root.className = 'sn-root';
    root.dataset.state = 'closed';
    root.innerHTML = '<div class="sn-overlay" hidden>' +
      '<div class="sn-scrim" aria-hidden="true"></div>' +
      '<section class="sn-shield" role="dialog" aria-modal="true" aria-label="Siegelings navigation" tabindex="-1">' +
        '<svg class="sn-frame" viewBox="0 0 400 540" preserveAspectRatio="none" aria-hidden="true">' +
          '<defs><linearGradient id="sn-gold" x2=".8" y2="1"><stop stop-color="#fff1bd"/><stop offset=".25" stop-color="#a77435"/><stop offset=".5" stop-color="#ffe9a7"/><stop offset=".75" stop-color="#936129"/><stop offset="1" stop-color="#e6bc70"/></linearGradient><linearGradient id="sn-navy" x2=".5" y2="1"><stop stop-color="#142b43"/><stop offset="1" stop-color="#050d1b"/></linearGradient></defs>' +
          '<path class="sn-fill" d="' + outline + '" fill="url(#sn-navy)"/>' +
          '<path class="sn-metal" d="' + outline + '" pathLength="1" fill="none" stroke="url(#sn-gold)" stroke-width="9"/>' +
          '<path d="' + outline + '" fill="none" stroke="#f6daa0" stroke-width="1" transform="translate(12 17) scale(.94 .935)" opacity=".45"/>' +
          '<path class="sn-energy" d="' + outline + '" pathLength="1" fill="none" stroke="#69caff" stroke-width="3"/>' +
          '<path class="sn-sweep" d="' + outline + '" pathLength="1" fill="none" stroke="#fff3c3" stroke-width="5" stroke-dasharray=".07 .93"/>' +
        '</svg>' + gem('sn-crown') + gem('sn-tip') +
        '<div class="sn-content"><div class="sn-brand"><img src="/img/siegelings-icon-256.webp" alt=""><strong>Siegelings</strong><small>YOUR NEXT LEGEND AWAITS</small></div>' +
        '<nav class="sn-options" aria-label="Main navigation">' +
          [['play','Play',0],['collection','Collection',1],['decks','Decks',1],['shop','Shop',2],['profile','Profile',2],['home','Home',3]].map(function (item) {
            return '<button type="button" class="sn-option sn-' + item[0] + '" data-destination="' + item[0] + '" data-group="' + item[2] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons[item[0]] + '</svg><span>' + item[1] + '</span><b aria-hidden="true">›</b><i class="sn-option-light" aria-hidden="true"></i></button>';
          }).join('') + '</nav>' +
          '<nav class="sn-beta" aria-label="Beta modes" hidden><p class="sn-beta-title">Beta modes<small>Early test builds — progress may reset</small></p>' +
            betaOption('campaign', 'Adventure', 'Rally of the Realms') + betaOption('swarm', 'Swarm', '3D survival') + '</nav>' +
          '<nav class="sn-utilities" aria-label="More destinations"><button data-destination="social">Social</button><button data-destination="help">Help</button><button type="button" class="sn-beta-toggle" aria-expanded="false">Beta modes</button></nav></div>' +
        corner('settings', 'Settings') + corner('messages', 'Messages') +
        '<button class="sn-close" type="button" aria-label="Close navigation">×</button>' +
      '</section></div>' +
      '<button class="sn-fab" type="button" aria-label="Summon navigation" aria-haspopup="dialog" aria-expanded="false"><span class="sn-corona" aria-hidden="true"><i class="sn-corona-glow"></i><i class="sn-corona-rays"></i><i class="sn-corona-rays sn-corona-rays-b"></i><i class="sn-corona-rim"></i></span><span class="sn-pulse"></span><span class="sn-emblem"><img src="/img/siegelings-icon-256.webp" alt="">' + gem('sn-core') + '</span></button>';
    host.appendChild(root);
    host.classList.add('has-shield-navigation');
    var overlay = root.querySelector('.sn-overlay'), shield = root.querySelector('.sn-shield');
    var fab = root.querySelector('.sn-fab'), scrim = root.querySelector('.sn-scrim');
    var options = Array.from(root.querySelectorAll('.sn-option'));
    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var animations = [], generation = 0, desired = false, pending = null, restoreFocus = null, blocked = [];
    var collapsed = '';
    function lock() {
      if (blocked.length) return;
      Array.from(host.children).forEach(function (el) {
        if (el !== root && !el.inert) { blocked.push(el); el.inert = true; }
      });
    }
    function unlock() { blocked.forEach(function (el) { el.inert = false; }); blocked = []; }
    function cancel() { generation++; animations.forEach(function (a) { a.cancel(); }); animations = []; }
    function animate(el, frames, duration, delay) {
      var a = el.animate(frames, { duration: duration, delay: delay || 0, fill: 'both', easing: 'cubic-bezier(.2,.7,.2,1)' });
      animations.push(a); return a;
    }
    function measure() {
      // Geometry is measured once per transition, never on an animation frame.
      var f = fab.getBoundingClientRect(), s = shield.getBoundingClientRect();
      collapsed = 'translate(' + (f.left + f.width / 2 - s.left - s.width / 2) + 'px,' +
        (f.top + f.height / 2 - s.top - s.height / 2) + 'px) scale(.12) rotateX(24deg) rotateY(-9deg)';
    }
    var content = root.querySelector('.sn-content'), betaPanel = root.querySelector('.sn-beta');
    var betaToggle = root.querySelector('.sn-beta-toggle');
    function showBeta(on) {
      content.classList.toggle('sn-show-beta', on);
      betaPanel.hidden = !on;
      betaToggle.setAttribute('aria-expanded', String(on));
      betaToggle.textContent = on ? '\u2039 Back' : 'Beta modes';
    }
    function finishClosed(restore) {
      fab.classList.remove('sn-fab-lit');
      showBeta(false);
      cancel(); overlay.hidden = true; root.dataset.state = 'closed';
      root.classList.remove('sn-selecting');
      options.forEach(function (b) { b.classList.remove('sn-selected'); });
      unlock();
      if (restore && restoreFocus && restoreFocus.isConnected) restoreFocus.focus({ preventScroll: true });
    }
    function transition(open) {
      if (desired === open && root.dataset.state !== 'closed') return;
      var interrupted = root.dataset.state === 'opening' || root.dataset.state === 'closing';
      var snapshots = new Map();
      if (interrupted) animations.forEach(function (a) {
        var el = a.effect.target, style = getComputedStyle(el);
        snapshots.set(el, { transform: style.transform, opacity: style.opacity, strokeDashoffset: style.strokeDashoffset });
      });
      cancel(); desired = open;
      var token = generation;
      fab.setAttribute('aria-expanded', String(open));
      fab.setAttribute('aria-label', open ? 'Recall navigation' : 'Summon navigation');
      if (open) {
        pending = null;
        if (overlay.hidden) { restoreFocus = document.activeElement; overlay.hidden = false; measure(); }
        lock(); root.dataset.state = 'opening'; shield.inert = false;
        shield.focus({ preventScroll: true });
      } else {
        root.dataset.state = 'closing'; shield.inert = true; fab.focus({ preventScroll: true });
      }
      function run(el, frames, duration, delay) {
        if (snapshots.has(el)) frames[0] = Object.assign({}, frames[0], snapshots.get(el));
        return animate(el, frames, duration, delay);
      }
      var duration = motion.matches ? (open ? 120 : 100) : (open ? 750 : 320);
      var done;
      if (motion.matches) {
        done = run(overlay, [{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], duration);
      } else if (open) {
        run(scrim, [{opacity:0},{opacity:1}], 350);
        done = run(shield, [
          {transform:collapsed,opacity:0,offset:0},
          {transform:interrupted ? snapshots.get(shield).transform : collapsed,opacity:interrupted ? snapshots.get(shield).opacity : 0,offset:.12},
          {transform:interrupted ? snapshots.get(shield).transform : collapsed.replace('scale(.12)', 'scale(.18)'),opacity:1,offset:.16},
          {transform:'translateY(-6px) scale(1.035) rotateX(-2deg)',opacity:1,offset:.47},
          {transform:'translateY(2px) scale(.995)',opacity:1,offset:.60},
          {transform:'none',opacity:1,offset:.67}, {transform:'none',opacity:1}
        ], duration);
        run(root.querySelector('.sn-metal'), [{strokeDashoffset:1},{strokeDashoffset:0}], 230, 120);
        run(root.querySelector('.sn-energy'), [{strokeDashoffset:1,opacity:0},{strokeDashoffset:.45,opacity:1},{strokeDashoffset:0,opacity:0}], 310, 100);
        run(root.querySelector('.sn-fill'), [{opacity:0},{opacity:1}], 190, 160);
        run(root.querySelector('.sn-sweep'), [{strokeDashoffset:1,opacity:0},{strokeDashoffset:.7,opacity:1},{strokeDashoffset:0,opacity:0}], 240, 350);
        run(root.querySelector('.sn-brand'), [{opacity:0,transform:'translateY(8px) scale(.96)'},{opacity:1,transform:'none'}], 180, 370);
        run(root.querySelector('.sn-crown'), [{opacity:.4},{opacity:1,transform:'rotate(45deg) scale(1.25)'},{opacity:1,transform:'rotate(45deg)'}], 160, 350);
        run(root.querySelector('.sn-emblem'), [{transform:'scale(1)'},{transform:'scale(.9)',offset:.1},{transform:'translateY(-13px) scale(1.06)',offset:.4},{transform:'none'}], 400);
        run(root.querySelector('.sn-core'), [{opacity:.3},{opacity:1},{opacity:.4}], 420);
        run(root.querySelector('.sn-pulse'), [{opacity:0,transform:'scale(.7)'},{opacity:.8,offset:.2},{opacity:0,transform:'scale(2.2)'}], 400);
        options.forEach(function (b) {
          var delay = 450 + Number(b.dataset.group) * 55;
          run(b, [{opacity:0,transform:'translateY(10px) scale(.96)'},{opacity:1,transform:'none'}], 135, delay);
          run(b.querySelector('.sn-option-light'), [{opacity:0},{opacity:b.dataset.group === '0' ? .8 : .45},{opacity:0}], 135, delay);
        });
        run(root.querySelector('.sn-utilities'), [{opacity:0},{opacity:1}], 100, 640);
      } else {
        run(scrim, [{opacity:1},{opacity:0}], duration);
        done = run(shield, [{transform:'none',opacity:1,offset:0},{transform:'scale(1.015)',opacity:1,offset:.25},{transform:collapsed,opacity:0}], duration);
        run(root.querySelector('.sn-brand'), [{opacity:1},{opacity:0}], 100);
        run(root.querySelector('.sn-crown'), [{opacity:1},{opacity:.2}], 100);
        run(root.querySelector('.sn-sweep'), [{opacity:0},{opacity:1},{opacity:0}], 150);
        options.forEach(function (b) {
          run(b, [{opacity:1,transform:'none'},{opacity:0,transform:'translateY(6px) scale(.96)'}], 85, (3 - Number(b.dataset.group)) * 22);
        });
        run(root.querySelector('.sn-utilities'), [{opacity:1},{opacity:0}], 65);
        run(root.querySelector('.sn-emblem'), [{transform:'scale(.9)',opacity:.5},{transform:'scale(1.07)',opacity:1},{transform:'none',opacity:1}], 170, 150);
      }
      done.finished.then(function () {
        if (token !== generation) return;
        if (open) {
          cancel(); root.dataset.state = 'open';
          // After the hub has swapped screens beneath it, Chromium can keep
          // hit-testing the Social/Help row against stale data once the
          // entrance animations are cancelled, so taps land on .sn-content.
          // One re-layout of that row brings its hit-testing up to date.
          var utilities = root.querySelector('.sn-utilities');
          utilities.style.display = 'none'; void utilities.offsetHeight; utilities.style.display = '';
          if (document.activeElement === shield) options[0].focus({ preventScroll: true });
        } else {
          var destination = pending; pending = null;
          finishClosed(!destination);
          if (destination && destination !== current()) navigate(destination);
        }
      }).catch(function () { /* A new gesture owns completion after cancellation. */ });
    }
    var primaryClickHandler = null;
    var SIEGELINGS_ICON = '/img/siegelings-icon-256.webp';
    fab.addEventListener('click', function () {
      if (pending) return;
      // An open shield always closes on a FAB tap, before any page handler
      // (the landing shelf, the battle options) gets a say.
      if (desired) { transition(false); return; }
      if (typeof primaryClickHandler === 'function' && primaryClickHandler({ shieldOpen: desired })) return;
      transition(!desired);
    });
    // Long-press: holding the FAB slowly morphs its face into the S emblem
    // (CSS drives the morph through --sn-hold over HOLD_MS), then opens the S
    // menu and leaves the FAB lit. Releasing early rewinds the morph.
    var HOLD_MS = 800, holdTimer = 0, holdStart = null, suppressClick = false;
    var emblemEl = fab.querySelector('.sn-emblem');
    var holdS = document.createElement('img');
    holdS.className = 'sn-hold-s'; holdS.alt = ''; holdS.src = SIEGELINGS_ICON; holdS.setAttribute('aria-hidden', 'true');
    emblemEl.appendChild(holdS);
    function holdEnd(rewind) {
      clearTimeout(holdTimer); holdTimer = 0; holdStart = null;
      fab.classList.remove('sn-fab-charging');
      if (!rewind) return;
    }
    fab.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || pending || desired) return;
      holdStart = { x: e.clientX, y: e.clientY };
      fab.classList.remove('sn-fab-lit');
      fab.classList.add('sn-fab-charging');
      holdTimer = setTimeout(function () {
        holdTimer = 0; holdStart = null;
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 600);
        fab.classList.remove('sn-fab-charging');
        fab.classList.add('sn-fab-lit');
        if (navigator.vibrate) { try { navigator.vibrate(18); } catch (err) { /* optional */ } }
        transition(true);
      }, motion.matches ? 350 : HOLD_MS);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
      fab.addEventListener(type, function () { if (holdStart) holdEnd(true); });
    });
    fab.addEventListener('pointermove', function (e) {
      if (holdStart && Math.hypot(e.clientX - holdStart.x, e.clientY - holdStart.y) > 14) holdEnd(true);
    });
    fab.addEventListener('contextmenu', function (e) { if (holdStart || suppressClick) e.preventDefault(); });
    fab.addEventListener('click', function (e) {
      if (suppressClick) { suppressClick = false; e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
    root.querySelector('.sn-close').addEventListener('click', function () { transition(false); });
    scrim.addEventListener('click', function () { if (!pending) transition(false); });
    root.querySelectorAll('[data-destination]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (pending || !desired) return;
        pending = button.dataset.destination;
        root.classList.add('sn-selecting'); button.classList.add('sn-selected');
        transition(false);
      });
    });
    betaToggle.addEventListener('click', function () {
      if (pending || !desired) return;
      var on = betaPanel.hidden;
      showBeta(on);
      (on ? betaPanel.querySelector('.sn-option') : options[0]).focus({ preventScroll: true });
    });
    root.addEventListener('keydown', function (e) {
      if (overlay.hidden) return;
      if (e.key === 'Escape' && !betaPanel.hidden && !pending) { e.preventDefault(); e.stopPropagation(); showBeta(false); betaToggle.focus({ preventScroll: true }); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!pending) transition(false); }
      if (e.key === 'Tab') {
        var focusable = Array.from(root.querySelectorAll('button')).filter(function (b) { return !b.closest('[inert]') && b.getClientRects().length; });
        var i = focusable.indexOf(document.activeElement);
        e.preventDefault(); focusable[(i + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
      }
    });
    function reset() {
      pending = null; desired = false;
      fab.setAttribute('aria-expanded','false');
      if (fab.dataset.face !== 'knight') fab.setAttribute('aria-label','Summon navigation');
      finishClosed(false);
    }
    // A changed viewport invalidates the FAB origin. Settle safely instead of
    // flying toward stale coordinates, including on an iOS toolbar resize.
    window.addEventListener('resize', function () { if (!overlay.hidden) reset(); });
    motion.addEventListener('change', reset);
    // Launch screens share their page with a battle or a map, where the FAB has
    // no place; hiding it also settles an open shield.
    function setHidden(hidden) {
      hidden = !!hidden;
      if (hidden === root.hidden) return;
      if (hidden) reset();
      root.hidden = hidden;
    }
    // Arena battle swaps the emblem between the player's SiegeKnight portrait
    // and the Siegelings mark, and can consume the primary click before the
    // shield opens (knight → options menu; Siegelings center → shield).
    var faceSwapTimer = 0;
    var faceSwapToken = 0;
    // opts.fit: a CSS transform framing a card's art in the circle ('card' mode).
    function applyFabFit(img, fit) {
      if (!img) return;
      if (fit) img.style.setProperty('--sn-face-fit', fit);
      else img.style.removeProperty('--sn-face-fit');
    }
    function applyFabFace(mode, src, alt, label, fit) {
      var img = fab.querySelector('.sn-emblem > img:not(.sn-face-outgoing)');
      fab.dataset.face = mode;
      fab.classList.toggle('sn-fab-knight', mode === 'knight');
      fab.classList.toggle('sn-fab-card', mode === 'card');
      if (!img) return;
      applyFabFit(img, mode === 'card' ? fit : '');
      if ((mode === 'knight' || mode === 'icon' || mode === 'card') && src) {
        img.src = src;
        img.alt = alt || '';
        fab.setAttribute('aria-label', label || 'Battle options');
      } else {
        img.src = SIEGELINGS_ICON;
        img.alt = '';
        if (!desired) fab.setAttribute('aria-label', label || 'Summon navigation');
      }
    }
    function setFabFace(opts) {
      opts = opts || {};
      // 'icon': another emblem in the S's frame (e.g. Siege's search face),
      // shown like the S rather than as a cropped knight portrait.
      // 'card': a hand card's art, framed by opts.fit (Arena's picked card).
      var mode = opts.mode === 'knight' ? 'knight'
        : ((opts.mode === 'icon' || opts.mode === 'card') && opts.src ? opts.mode : 'siegelings');
      var fit = mode === 'card' ? (opts.fit || '') : '';
      var src = (mode !== 'siegelings' && opts.src) ? opts.src : SIEGELINGS_ICON;
      var alt = (mode !== 'siegelings') ? (opts.alt || '') : '';
      var label = opts.label || (mode === 'knight' ? 'Battle options' : 'Summon navigation');
      var emblem = fab.querySelector('.sn-emblem');
      var img = emblem && emblem.querySelector('img:not(.sn-face-outgoing)');
      var prevMode = fab.dataset.face || 'siegelings';
      var prevSrc = img ? img.getAttribute('src') : '';
      if (!img) {
        applyFabFace(mode, src, alt, label, fit);
        return;
      }
      // Same face — only refresh label / aria (and a card's framing, which
      // eases into place once its art has been measured).
      if (prevMode === mode && prevSrc === src) {
        if (mode === 'card') { applyFabFit(img, fit); fab.setAttribute('aria-label', label); return; }
        if (mode === 'knight') fab.setAttribute('aria-label', label);
        else if (!desired) fab.setAttribute('aria-label', label);
        return;
      }
      var reduceMotion = false;
      try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
      // Instant swap outside battle (loadout) or when motion is reduced, unless
      // the caller asks for the morph (the hub's player FAB turning into the S).
      if (reduceMotion || (!opts.animate && !document.body.classList.contains('gameplay-active'))) {
        if (faceSwapTimer) { clearTimeout(faceSwapTimer); faceSwapTimer = 0; }
        faceSwapToken += 1;
        fab.classList.remove('sn-fab-face-swap');
        var stale = emblem.querySelector('.sn-face-outgoing');
        if (stale) stale.remove();
        img.classList.remove('sn-face-incoming', 'is-in');
        applyFabFace(mode, src, alt, label, fit);
        return;
      }
      // Crossfade: keep the old portrait as an absolute overlay while the new
      // face scales/fades in underneath, so knight ↔ Siegelings reads as one morph.
      if (faceSwapTimer) { clearTimeout(faceSwapTimer); faceSwapTimer = 0; }
      var staleOut = emblem.querySelector('.sn-face-outgoing');
      if (staleOut) staleOut.remove();
      img.classList.remove('sn-face-incoming', 'is-in');
      fab.classList.remove('sn-fab-face-swap');
      // opts.slow: a longer morph (Arena's picked hand card easing in).
      fab.classList.toggle('sn-fab-face-slow', !!opts.slow);

      var outgoing = img.cloneNode(true);
      outgoing.className = 'sn-face-outgoing' + (prevMode === 'knight' ? ' is-knight' : (prevMode === 'card' ? ' is-card' : ' is-siegelings'));
      outgoing.removeAttribute('id');
      emblem.insertBefore(outgoing, img);

      applyFabFace(mode, src, alt, label, fit);
      img.classList.add('sn-face-incoming');
      fab.classList.add('sn-fab-face-swap');
      // Pin the incoming face at its "from" styles without transitioning from the
      // previous portrait's opacity/scale (otherwise it eases 1→0 then jumps to is-in).
      img.style.setProperty('transition', 'none');
      void img.offsetWidth;
      img.style.removeProperty('transition');
      var token = ++faceSwapToken;

      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (token !== faceSwapToken) return;
          outgoing.classList.add('is-out');
          img.classList.add('is-in');
        });
      });

      var finish = function () {
        if (token !== faceSwapToken) return;
        faceSwapTimer = 0;
        if (outgoing.parentNode) outgoing.parentNode.removeChild(outgoing);
        img.classList.remove('sn-face-incoming', 'is-in');
        img.style.removeProperty('transition');
        fab.classList.remove('sn-fab-face-swap', 'sn-fab-face-slow');
      };
      faceSwapTimer = setTimeout(finish, opts.slow ? 1150 : 580);
    }
    function setPrimaryClickHandler(handler) {
      primaryClickHandler = typeof handler === 'function' ? handler : null;
    }
    root.shieldNavigation = {
      element: root,
      fab: fab,
      reset: reset,
      setHidden: setHidden,
      setFabFace: setFabFace,
      setPrimaryClickHandler: setPrimaryClickHandler,
      openShield: function () { transition(true); },
      closeShield: function () { transition(false); },
      isShieldOpen: function () { return desired; }
    };
    return root.shieldNavigation;
  }
  // The play-mode launch screens (Arena, Siege, Gauntlet, Dominion) are their
  // own pages, so a destination there is a hub URL rather than a hub screen.
  var HUB_PATHS = {
    home: '/home', play: '/home?screen=play', collection: '/cards', decks: '/decks',
    shop: '/shop', profile: '/profile', settings: '/settings', social: '/social',
    messages: '/social', help: '/help',
    // Swarm and Campaign (test modes) are their own pages.
    swarm: '/swarm', campaign: '/campaign'
  };
  function mountLinks() {
    if (navigator.standalone) document.documentElement.classList.add('sg-standalone');
    return mount(document.body, function (destination) {
      window.location.href = HUB_PATHS[destination] || '/home';
    }, function () { return null; });
  }
  window.SiegelingsShieldNavigation = { mount: mount, mountLinks: mountLinks };
})();
