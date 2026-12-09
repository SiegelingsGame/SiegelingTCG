/* Music shell: one song straight through the site, page changes and loading
   screens included.

   Every page of the site is its own document, so a plain link tears the
   <audio> element down and the next page starts it again: a gap on every
   change, and on iPhone a song that waits for a fresh tap on every page.
   From the landing page (also the installed app's start page), links into the
   game open in a full-screen frame instead. The landing's document, and the
   player in it (hub-music.js), never unload, so the song keeps playing while
   pages inside the frame come and go. Each page's own copy of hub-music.js
   borrows that one player (its "lease") and still switches it for its scene
   music: an Arena match, a Siege land, the campaign title.

   The address bar, the tab title, the Back button and the theme colour follow
   the page inside the frame. A reload, or a page with music of its own (the
   Keep), leaves the frame for a normal page. Only pages that play the hub
   music go in; anything else navigates as before.

   Off switch for testing: ?shell=0 turns it off on this device, ?shell=1
   turns it back on. With the music switched off there is nothing to carry,
   so links navigate normally. */
(function () {
  'use strict';

  // Pages that load hub-music.js (see firebase.json for the routes).
  var ALLOWED = /^\/(home|cards|decks|deck-builder|shop|profile|achievements|social|settings|help|next|login|lobbies|events|tournaments|room|gallery|play|battle|siege|gauntlet|campaign|dominion)(\/.*)?$|^\/(home-next|play|adventure|campaign|gauntlet|dominion)\.html$/;

  function parse(url) {
    try { return new URL(url, location.href); } catch (e) { return null; }
  }
  function allowed(url) {
    var u = parse(url);
    if (!u || u.origin !== location.origin) return false;
    if (/^\/social\/lobby\//.test(u.pathname)) return false;   // the legacy hub
    return ALLOWED.test(u.pathname);
  }

  // A page of the site inside the frame. The landing page itself has no place
  // there (it is the frame's host), so it goes to the top.
  if (window.parent !== window) {
    try {
      var host = window.parent.SiegelingsMusicShell;
      if (host && host.hosts(window)) host.leaveTo(location.href);
    } catch (e) { /* not ours */ }
    return;
  }

  var OFF_KEY = 'sgMusicShellOff';
  var disabled = false;
  try {
    var flag = new URLSearchParams(location.search).get('shell');
    if (flag === '0') localStorage.setItem(OFF_KEY, '1');
    if (flag === '1') localStorage.removeItem(OFF_KEY);
    disabled = localStorage.getItem(OFF_KEY) === '1';
  } catch (e) { /* private mode */ }

  var root = document.documentElement;
  var frame = null;
  var leaving = false;
  var watch = 0;
  var landingTitle = document.title;
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  var landingTheme = themeMeta ? themeMeta.getAttribute('content') : '';
  var landingBg = '';

  var css = document.createElement('style');
  css.textContent =
    'html.sg-shell-open,html.sg-shell-open body{overflow:hidden!important;}' +
    'html.sg-shell-open body>:not(.sg-shell-frame){display:none!important;}' +
    // The frame sits inside the safe areas: a page in a frame is told it has
    // no notch or home bar, so the bands around it wear the page's colour.
    '.sg-shell-frame{position:fixed;top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);' +
    'bottom:env(safe-area-inset-bottom,0px);left:env(safe-area-inset-left,0px);' +
    'width:calc(100% - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px));' +
    'height:calc(100% - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));' +
    'border:0;margin:0;padding:0;z-index:2147483647;background:#0a1530;display:block;}';
  (document.head || root).appendChild(css);

  function musicOn() {
    var m = window.SiegelingsHubMusic;
    try { return Boolean(m && m.state().on); } catch (e) { return false; }
  }
  function wanted(url) { return !disabled && !leaving && musicOn() && allowed(url); }

  function childWindow() {
    try { return frame && frame.contentWindow; } catch (e) { return null; }
  }

  // Address, title and colour follow the page inside the frame.
  function sync() {
    var w = childWindow();
    if (!w) return;
    var href, title, theme;
    try {
      href = w.location.href;
      title = w.document.title;
      var m = w.document.querySelector('meta[name="theme-color"]');
      theme = m ? m.getAttribute('content') : '';
    } catch (e) { return; }
    if (!href || href === 'about:blank') return;
    if (href !== location.href) {
      try { history.replaceState({ sgShell: true }, '', href); } catch (e) { /* not same origin */ }
    }
    if (title && document.title !== title) document.title = title;
    if (theme) {
      if (themeMeta) themeMeta.setAttribute('content', theme);
      root.style.backgroundColor = theme;
      if (frame) frame.style.backgroundColor = theme;
    }
  }

  function onFrameLoad() {
    var w = childWindow();
    var href = '';
    try { href = w.location.href; } catch (e) { leaveTo(frame.src); return; }
    if (!href || href === 'about:blank') return;
    // A page the frame shouldn't hold (no hub music, or the legacy hub) got
    // in by a script redirect: it carries on as a normal page.
    if (!allowed(href)) { leaveTo(href, true); return; }
    sync();
    guardChild(w);
  }

  // Inside the frame, a way out of the game's pages (another site, the Keep,
  // the landing) is taken by the whole tab, not the frame.
  function guardChild(w) {
    try {
      if (w.__sgShellGuarded) return;
      w.__sgShellGuarded = true;
      if (w.navigation && w.navigation.addEventListener) {
        w.navigation.addEventListener('navigate', function (e) {
          if (e.destination.sameDocument || e.navigationType === 'reload' || e.navigationType === 'traverse') return;
          if (e.downloadRequest || e.formData) return;
          var url = e.destination.url;
          if (allowed(url) || !e.cancelable) return;
          e.preventDefault();
          leaveTo(url);
        });
      }
      w.document.addEventListener('click', function (e) {
        var a = e.target && e.target.closest && e.target.closest('a[href]');
        if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var t = (a.getAttribute('target') || '').toLowerCase();
        if (t && t !== '_self') return;
        if (a.hasAttribute('download')) return;
        var url = a.href;
        var u = parse(url);
        if (!u || !/^https?:$/.test(u.protocol) || allowed(url)) return;
        if (u.origin === w.location.origin && u.pathname === w.location.pathname && u.hash) return;
        e.preventDefault();
        leaveTo(url);
      });
      w.addEventListener('popstate', function () { setTimeout(sync, 0); });
      w.addEventListener('hashchange', sync);
    } catch (e) { /* the page went */ }
  }

  function open(url, viaHistory) {
    if (!frame) {
      frame = document.createElement('iframe');
      frame.className = 'sg-shell-frame';
      frame.setAttribute('title', 'Siegelings');
      frame.setAttribute('allow', 'autoplay; fullscreen; clipboard-read; clipboard-write; screen-wake-lock; web-share; gamepad');
      frame.setAttribute('allowfullscreen', '');
      frame.addEventListener('load', onFrameLoad);
      // Given its address before it joins the page, so opening it adds no
      // extra Back step of its own.
      frame.src = url;
      landingBg = root.style.backgroundColor;
      document.body.appendChild(frame);
    } else {
      frame.src = url;
    }
    root.classList.add('sg-shell-open');
    if (!viaHistory) history.pushState({ sgShell: true }, '', url);
    clearInterval(watch);
    // Pages change their own address as screens change (the hub's /cards,
    // /shop ...); a light check keeps the tab's address and title with them.
    watch = setInterval(sync, 700);
    try { frame.focus(); } catch (e) { /* not focusable yet */ }
  }

  function close() {
    if (!frame) return;
    clearInterval(watch);
    var m = window.SiegelingsHubMusic;
    // The landing's player takes the song back before the page in the frame goes.
    try { if (m && m.reclaim) m.reclaim(); } catch (e) { /* carry on */ }
    frame.remove();
    frame = null;
    root.classList.remove('sg-shell-open');
    root.style.backgroundColor = landingBg;
    document.title = landingTitle;
    if (themeMeta) themeMeta.setAttribute('content', landingTheme);
    try { window.dispatchEvent(new CustomEvent('sg-shell-close')); } catch (e) { /* old browser */ }
    // The landing measured itself while hidden; let it lay out again.
    try { window.dispatchEvent(new Event('resize')); } catch (e) { /* old browser */ }
  }

  // The whole tab goes to url, as a plain navigation would have.
  function leaveTo(url, replace) {
    leaving = true;
    clearInterval(watch);
    if (replace) location.replace(url); else location.assign(url);
  }

  function go(url) {
    if (!wanted(url)) return false;
    open(parse(url).href, false);
    return true;
  }

  window.SiegelingsMusicShell = {
    go: go,
    leaveTo: leaveTo,
    hosts: function (w) { return Boolean(frame && childWindow() === w); },
    active: function () { return Boolean(frame); },
    allowed: allowed
  };

  if (disabled) return;

  // Back past the first page in the frame comes home to the landing; Forward
  // goes back in.
  window.addEventListener('popstate', function (e) {
    if (e.state && e.state.sgShell) { if (!frame) open(location.href, true); else sync(); }
    else if (frame) close();
  });

  // Links and script navigations from the landing into the game.
  if (window.navigation && window.navigation.addEventListener) {
    window.navigation.addEventListener('navigate', function (e) {
      if (e.destination.sameDocument || e.navigationType === 'reload' || e.navigationType === 'traverse') return;
      if (e.downloadRequest || e.formData || !e.cancelable || frame) return;
      var url = e.destination.url;
      if (!wanted(url)) return;
      e.preventDefault();
      // Opened once this navigation has been cancelled, not inside it.
      setTimeout(function () { open(parse(url).href, false); }, 0);
    });
  } else {
    // No Navigation API: links still go through the frame. Script navigations
    // that call go() themselves (landing.js) do too.
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var t = (a.getAttribute('target') || '').toLowerCase();
      if ((t && t !== '_self') || a.hasAttribute('download')) return;
      if (go(a.href)) e.preventDefault();
    });
  }

})();
