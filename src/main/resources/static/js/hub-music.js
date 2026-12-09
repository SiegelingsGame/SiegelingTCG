/* Hub soundtrack: the biome themes plus the main and battle tracks, shuffled, behind one on/off preference.

   The hub is a single page that re-renders its screens by emptying
   document.body, and removing a media element from the document pauses it. So
   the player is never attached to the DOM at all: a detached <audio> plays
   fine, and switching from Home to Cards cannot stop the song. Controls in the shell are plain elements
   carrying data-music-* attributes; this module wires them by delegation and
   repaints them on every change, so a re-rendered top bar needs no rebinding.

   Browsers refuse audible autoplay until a gesture, so a saved "on" preference
   arms a one-shot starter on the first tap, exactly as the Keep does. Tracks use
   preload="none" and only the current one is ever fetched: each is ~5-6 MB. */
(function () {
  'use strict';

  var KEY = 'sgHubMusicOn';
  // The Arena speaker (sounds.js) is a master mute. While it is on, music is
  // held off without forgetting that the player had wanted it; unmuting the
  // speaker puts the song back only if this flag says it was playing.
  var EFFECTS_MUTE_KEY = 'sieglingsSoundMuted';
  var HELD_BY_SPEAKER_KEY = 'sgHubMusicHeldBySpeakerMute';
  var VOLUME = 0.32;
  // ?v= because Hosting serves mp3 as immutable for a year.
  var TRACKS = [
    { id: 'fire',     title: 'Fire Biome',     el: 'FIRE' },
    { id: 'water',    title: 'Water Biome',    el: 'WATER' },
    { id: 'wind',     title: 'Wind Biome',     el: 'WIND' },
    { id: 'electric', title: 'Electric Biome', el: 'ELECTRIC' },
    { id: 'desert',   title: 'Desert Biome',   el: 'EARTH' },
    { id: 'cave',     title: 'Cave Biome',     el: 'SHADOW' },
    { id: 'earth',    title: 'Earth Biome',    el: 'EARTH' },
    { id: 'ice',      title: 'Ice Biome',      el: 'ICE' },
    { id: 'poison',   title: 'Poison Biome',   el: 'POISON' },
    { id: 'metal',    title: 'Metal Biome',    el: 'METAL' },
    { id: 'light',    title: 'Light Biome',    el: 'LIGHT' },
    { id: 'undead',   title: 'Undead Biome',   el: 'UNDEAD' }
  ].map(function (t) { t.src = '/audio/biomes/' + t.id + '.mp3?v=1'; return t; }).concat([
    // The rest of the soundtrack: the Keep and Siege play these in place, and
    // the hub player is where every song can be heard on demand.
    { id: 'main',          title: 'Siegelings Theme',     el: 'NEUTRAL',  src: '/audio/sieglings-theme.mp3?v=1' },
    { id: 'loading',       title: 'Loading Theme',       el: 'NEUTRAL',  src: '/audio/sieglings-loading-theme.mp3?v=1' },
    { id: 'battle',        title: 'Battle Theme',        el: 'NEUTRAL',  src: '/audio/sieglings-battle-theme.mp3?v=1' },
    { id: 'battle-2',      title: 'Battle Theme II',     el: 'NEUTRAL',  src: '/audio/battle/sieglings-battle-theme-2.mp3?v=1' },
    { id: 'desert-gym',    title: 'Desert Gym Battle',   el: 'EARTH',    src: '/audio/battle/desert-gym-battle.mp3?v=1' },
    { id: 'electric-gym',  title: 'Electric Gym Battle', el: 'ELECTRIC', src: '/audio/battle/electric-gym-battle.mp3?v=1' },
    { id: 'fire-gym',      title: 'Fire Gym Battle',     el: 'FIRE',     src: '/audio/battle/fire-gym-battle.mp3?v=1' },
    { id: 'water-gym',     title: 'Water Gym Battle',    el: 'WATER',    src: '/audio/battle/water-gym-battle.mp3?v=1' },
    { id: 'earth-gym',     title: 'Earth Gym Battle',    el: 'EARTH',    src: '/audio/battle/earth-gym-battle.mp3?v=1' },
    { id: 'wind-gym',      title: 'Wind Gym Battle',     el: 'WIND',     src: '/audio/battle/wind-gym-battle.mp3?v=1' },
    { id: 'ice-gym',       title: 'Ice Gym Battle',      el: 'ICE',      src: '/audio/battle/ice-gym-battle.mp3?v=1' },
    { id: 'cave-gym',      title: 'Cave Gym Battle',     el: 'SHADOW',   src: '/audio/battle/cave-gym-battle.mp3?v=1' },
    { id: 'metal-gym',     title: 'Metal Gym Battle',    el: 'METAL',    src: '/audio/battle/metal-gym-battle.mp3?v=1' },
    { id: 'poison-gym',    title: 'Poison Gym Battle',   el: 'POISON',   src: '/audio/battle/poison-gym-battle.mp3?v=1' },
    { id: 'light-gym',     title: 'Light Gym Battle',    el: 'LIGHT',    src: '/audio/battle/light-gym-battle.mp3?v=1' }
  ]);

  var audio = null;
  var order = [];
  var pos = 0;
  /* A scene can take the player over: an Arena match plays the two knights'
     battle themes, a Siege Land its biome song. While one holds, the queue
     is the scene's own (looping) and the shuffle waits where it was, picking
     up from the same second when the scene ends. A song the player picks by
     hand ends the scene until a different one starts. */
  var ctx = null;          // { id, list: [track index], at, label }
  var dismissed = null;    // id of a scene the player overrode
  var hubSeek = 0;         // the shuffle's place while a scene holds
  var on = true;
  var started = false;   // true once a gesture has let play() through
  var pendingSeek = 0;   // where a restored song picks up, applied once it loads

  /* One player for the whole visit. From the landing page the rest of the site
     opens in a full-screen frame (music-shell.js), and the landing's document
     never unloads, so neither does its <audio> element. The copy of this module
     in each page inside the frame borrows that element (a lease) instead of
     making its own: it takes over the landing player's place (song, shuffle,
     queue, scene), and gives it back when the page goes, so the song plays
     straight through the change while the landing's player minds it. Only the
     current holder reacts to the element's events. */
  var api = {};
  var bus = null;
  var leased = false;
  try {
    var parentWin = window.parent;
    if (parentWin !== window && parentWin.__sgMusicBus && parentWin.SiegelingsMusicShell &&
        parentWin.SiegelingsMusicShell.hosts(window)) {
      bus = parentWin.__sgMusicBus;
      leased = true;
    }
  } catch (e) { bus = null; }
  if (!bus) bus = window.__sgMusicBus = { root: api, owner: api, audio: null };
  function mine() { return bus.owner === api; }

  /* The player's own controls, kept across visits: favourites (track ids, in
     the order starred - they lead the list), shuffle, and repeat (off, all,
     one). The queue is the songs the player has lined up to play next; it
     rides the resume state, so it survives a page change but not a new visit. */
  var PREFS_KEY = 'sgHubMusicPrefs';
  var favs = [];
  var shuffleOn = true;
  var repeat = 'all';      // the soundtrack has always looped, so 'all' stays the default
  var queue = [];          // track indexes
  var view = 'all';        // what the panel's list shows: every song, or the queue
  function readPrefs() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved) return;
    if (Array.isArray(saved.favs)) favs = saved.favs.filter(function (id) { return trackIndex(id) >= 0; });
    if (typeof saved.shuffle === 'boolean') shuffleOn = saved.shuffle;
    if (saved.repeat === 'off' || saved.repeat === 'all' || saved.repeat === 'one') repeat = saved.repeat;
  }
  function writePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ favs: favs, shuffle: shuffleOn, repeat: repeat })); } catch (e) { /* private mode */ }
  }

  /* Resume across page loads. A full navigation (the gacha return to /shop, a
     sign-in redirect, Siege and back) tears the player down, and restarting a
     fresh shuffle from 0:00 every time made the soundtrack feel like it reset.
     The shuffle order, the song and its position are saved as the page goes
     and restored on the next load, so the same song carries on from the same
     second. Stale state (a visit hours later) starts a fresh shuffle instead.
     The time the page change itself took is added back, so the song picks up
     where it would have been rather than a beat behind, and it fades in rather
     than snapping on. The browser still decides when sound may start: where a
     new page needs its own tap (iOS Safari), the first tap continues the song. */
  var RESUME_KEY = 'sgHubMusicResume2';
  var RESUME_TTL_MS = 30 * 60 * 1000;
  var lastSave = 0;

  function saveResume() {
    if (!order.length || !mine()) return;
    try {
      localStorage.setItem(RESUME_KEY, JSON.stringify({
        order: order, pos: pos,
        t: ctx ? hubSeek : (!retunePending && audio && audio.currentTime ? Math.round(audio.currentTime * 10) / 10 : pendingSeek),
        // Only a song that was sounding keeps running through the page change.
        playing: Boolean(!ctx && audio && !audio.paused),
        queue: queue,
        at: Date.now()
      }));
    } catch (e) { /* private mode */ }
  }

  function restoreResume() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || !Array.isArray(saved.order) || Date.now() - (saved.at || 0) > RESUME_TTL_MS) return false;
    // The track list may have changed since the save; only an exact permutation is trusted.
    if (saved.order.length !== TRACKS.length) return false;
    var seen = {};
    for (var i = 0; i < saved.order.length; i++) {
      var n = saved.order[i];
      if (typeof n !== 'number' || n < 0 || n >= TRACKS.length || seen[n]) return false;
      seen[n] = true;
    }
    order = saved.order.slice();
    pos = Math.max(0, Math.min(order.length - 1, Number(saved.pos) || 0));
    queue = Array.isArray(saved.queue) ? saved.queue.filter(function (n) {
      return typeof n === 'number' && n >= 0 && n < TRACKS.length;
    }) : [];
    pendingSeek = Math.max(0, Number(saved.t) || 0);
    // A page change takes a second or two; a longer gap means the player
    // left, and the song waits where it stopped.
    var gap = (Date.now() - (saved.at || 0)) / 1000;
    if (saved.playing && gap > 0 && gap < CARRY_MAX_S) pendingSeek += gap;
    savedRecently = Date.now() - (saved.at || 0) < CONTINUE_WINDOW_MS;
    fadeIn = pendingSeek > 0;
    return true;
  }
  var CARRY_MAX_S = 20;
  var CONTINUE_WINDOW_MS = 10 * 60 * 1000;
  var savedRecently = false;   // a song was playing on this site in the last few minutes
  var fadeIn = false;          // the next start continues a song, so it swells in

  // Continuing mid-song after a page change: ramp up instead of cutting in.
  var swellMs = 900;
  function swellIn() {
    if (!fadeIn || !audio || !mine()) return;
    fadeIn = false;
    var start = Date.now(), DURATION = swellMs;
    swellMs = 900;
    audio.volume = 0;
    (function tick() {
      var k = Math.min(1, (Date.now() - start) / DURATION);
      audio.volume = VOLUME * k;
      if (k < 1) requestAnimationFrame(tick);
    })();
  }

  function readPref() {
    try { return (localStorage.getItem(KEY) || '1') === '1'; } catch (e) { return true; }
  }
  function writePref() {
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* private mode */ }
  }
  function effectsMuted() {
    try { return localStorage.getItem(EFFECTS_MUTE_KEY) === '1'; } catch (e) { return false; }
  }
  // The hold has to live in memory. Private mode and a full storage quota throw
  // on write, and a hold that existed only in localStorage then read back as
  // false, so unmute never restored the song. Storage is just how the hold
  // survives a navigation.
  var heldBySpeaker = (function () {
    try { return localStorage.getItem(HELD_BY_SPEAKER_KEY) === '1'; } catch (e) { return false; }
  })();
  function readHeld() { return heldBySpeaker; }
  function writeHeld(held) {
    heldBySpeaker = Boolean(held);
    try {
      if (heldBySpeaker) localStorage.setItem(HELD_BY_SPEAKER_KEY, '1');
      else localStorage.removeItem(HELD_BY_SPEAKER_KEY);
    } catch (e) { /* private mode */ }
  }

  // Every visit opens on the Loading Theme then the Siegelings Theme; the rest is
  // shuffled per visit, with the aggressive battle tracks held for the end.
  var LEAD_IDS = ['loading', 'main'];
  function isBattle(t) { return t.id.indexOf('battle') === 0 || /-gym$/.test(t.id); }

  function shuffled(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  function shuffle() {
    var lead = [], calm = [], battle = [];
    LEAD_IDS.forEach(function (id) {
      for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === id) lead.push(i);
    });
    TRACKS.forEach(function (t, i) {
      if (lead.indexOf(i) >= 0) return;
      (isBattle(t) ? battle : calm).push(i);
    });
    order = lead.concat(shuffled(calm), shuffled(battle));
  }

  // Shuffle off plays the list as the panel shows it: favourites first, then
  // Biomes, Themes and Battle.
  function displayOrder() {
    var out = favs.map(trackIndex).filter(function (i) { return i >= 0; });
    ['biome', 'theme', 'battle'].forEach(function (k) {
      TRACKS.forEach(function (t, i) { if (kind(t) === k && out.indexOf(i) < 0) out.push(i); });
    });
    return out;
  }

  // Re-deals the order around the song that is playing, as players do: turning
  // shuffle on keeps this song and shuffles what follows it; turning it off
  // returns to list order from this song's place.
  function rebuildOrder() {
    var cur = order.length ? order[pos] : -1;
    if (shuffleOn) {
      var rest = [];
      for (var i = 0; i < TRACKS.length; i++) if (i !== cur) rest.push(i);
      order = (cur >= 0 ? [cur] : []).concat(shuffled(rest));
      pos = 0;
    } else {
      order = displayOrder();
      pos = Math.max(0, order.indexOf(cur));
    }
  }

  function current() { return ctx ? TRACKS[ctx.list[ctx.at]] : TRACKS[order[pos]]; }

  // Scenes name songs by id or by file, whichever the page already has.
  function trackIndex(ref) {
    for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === ref || TRACKS[i].src === ref) return i;
    return -1;
  }

  // The battle theme for an element: its gym song. Psychic fights to the
  // desert gym as Siege's Dreamfold does; an element with no gym song yet
  // (Undead, Neutral) gets the main battle theme.
  var GYM = { FIRE: 'fire-gym', WATER: 'water-gym', EARTH: 'earth-gym', WIND: 'wind-gym', ICE: 'ice-gym',
    ELECTRIC: 'electric-gym', SHADOW: 'cave-gym', METAL: 'metal-gym', POISON: 'poison-gym',
    LIGHT: 'light-gym', PSYCHIC: 'desert-gym' };
  function battleTrackFor(el) { return GYM[String(el || '').toUpperCase()] || 'battle'; }

  function setContext(id, refs, label) {
    if (!id) { clearContext(); return; }
    if (ctx && ctx.id === id) {
      // The page that came next claimed the scene it inherited: it stays.
      if (adoptedScene === id) adoptedScene = null;
      return;
    }
    if (dismissed === id) return;
    var list = [];
    (refs || []).forEach(function (r) {
      var i = trackIndex(r);
      if (i >= 0 && list.indexOf(i) < 0) list.push(i);
    });
    if (!list.length) { clearContext(); return; }
    ensureAudio();
    if (!ctx) hubSeek = (!retunePending && audio.currentTime) ? Math.floor(audio.currentTime) : pendingSeek;
    dismissed = null;
    adoptedScene = null;
    ctx = { id: id, list: list, at: 0, label: label || '' };
    pendingSeek = 0;
    retune();
  }

  function clearContext() {
    dismissed = null;
    if (!ctx) return;
    ctx = null;
    adoptedScene = null;
    ensureAudio();
    pendingSeek = hubSeek;
    retune();
  }

  /* A scene change (into a battle, the Arena, a Siege land, out again) dips
     the old song out and swells the new one in, rather than cutting. A song
     that is not sounding just switches. iOS keeps page audio at full volume,
     so there it is a short pause and a clean cut. */
  var FADE_OUT_MS = 320;
  var SCENE_SWELL_MS = 700;
  var fadeTimer = 0;
  var retunePending = false;
  function stopFade() {
    if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = 0; }
  }
  function retune() {
    ensureAudio();
    stopFade();
    if (!on || !started || audio.paused || !mine()) {
      retunePending = false;
      load();
      if (on) play(); else paint();
      return;
    }
    retunePending = true;
    paint();
    var from = audio.volume, t0 = Date.now();
    fadeTimer = setInterval(function () {
      var k = Math.min(1, (Date.now() - t0) / FADE_OUT_MS);
      try { audio.volume = from * (1 - k); } catch (e) { /* read-only volume */ }
      if (k >= 1) finishRetune();
    }, 30);
  }
  function finishRetune() {
    stopFade();
    if (!retunePending) return;
    retunePending = false;
    fadeIn = true;
    swellMs = SCENE_SWELL_MS;
    load();
    if (on) play(); else paint();
  }

  /* A page inside the frame inherits whatever scene the page before it was
     playing. It keeps that song only if it asks for the same scene once it has
     loaded (a Siege land reloaded); otherwise, a few seconds after loading,
     the shuffle comes back as it would have on a fresh page. */
  var adoptedScene = null;
  var SCENE_CLAIM_MS = 3000;
  function settleAdoptedScene() {
    var id = adoptedScene;
    adoptedScene = null;
    if (id && ctx && ctx.id === id && mine()) clearContext();
  }

  function exportState() {
    return JSON.stringify({ order: order, pos: pos, ctx: ctx, hubSeek: hubSeek, started: started,
      pendingSeek: pendingSeek, queue: queue, fadeIn: fadeIn, retunePending: retunePending });
  }
  function importState(json) {
    var s = null;
    try { s = JSON.parse(json); } catch (e) { s = null; }
    if (!s || !Array.isArray(s.order) || s.order.length !== TRACKS.length) return false;
    order = s.order;
    pos = Math.max(0, Math.min(order.length - 1, Number(s.pos) || 0));
    ctx = s.ctx && Array.isArray(s.ctx.list) && s.ctx.list.length ? s.ctx : null;
    hubSeek = Number(s.hubSeek) || 0;
    started = Boolean(s.started);
    pendingSeek = Number(s.pendingSeek) || 0;
    queue = Array.isArray(s.queue) ? s.queue : [];
    fadeIn = Boolean(s.fadeIn);
    retunePending = false;
    dismissed = null;
    return true;
  }
  // The holder stops its own fades before another copy takes over; a switch
  // half way through its fade lands on the new song first, so the element and
  // the state handed over agree.
  function yieldLease() {
    if (retunePending) finishRetune();
    stopFade();
    if (audio && !fadeIn) { try { audio.volume = VOLUME; } catch (e) { /* read-only */ } }
  }
  function takeLease() {
    var prev = bus.owner;
    var json = null;
    try { if (prev && prev !== api) { prev.yieldLease(); json = prev.exportState(); } } catch (e) { json = null; }
    if (!json) { try { json = bus.root.exportState(); } catch (e) { json = null; } }
    bus.owner = api;
    if (!json || !importState(json)) return false;
    if (ctx) adoptedScene = ctx.id;
    return true;
  }
  function releaseLease() {
    if (!leased || !mine()) return;
    saveResume();
    yieldLease();
    var json = exportState();
    detachAudio();
    bus.owner = bus.root;
    try { bus.root.importState(json); bus.root.sync(); } catch (e) { /* the landing went too */ }
  }
  // The landing's own player takes the song back (the frame is closing).
  function reclaim() {
    if (mine()) return;
    var prev = bus.owner, json = null;
    try { prev.yieldLease(); json = prev.exportState(); } catch (e) { json = null; }
    bus.owner = api;
    if (json) importState(json);
    if (ctx) clearContext(); else paint();
  }

  var handlers = [];
  function listen(type, fn) {
    var h = function (e) { if (mine()) fn(e); };
    handlers.push([type, h]);
    audio.addEventListener(type, h);
  }
  function detachAudio() {
    if (!audio) return;
    handlers.forEach(function (p) { audio.removeEventListener(p[0], p[1]); });
    handlers = [];
  }

  function ensureAudio() {
    if (audio) return audio;
    var shared = Boolean(bus.audio);
    // The element always belongs to the landing's document when there is a
    // frame, so it outlives every page inside it.
    audio = bus.audio || (bus.audio = document.createElement('audio'));
    if (!shared) {
      audio.preload = 'none';
      audio.volume = VOLUME;
    }
    listen('ended', function () {
      if (!on) return;
      // The old song ran out during a scene switch's fade: finish the switch.
      if (retunePending) { finishRetune(); return; }
      if (repeat === 'one') {
        try { audio.currentTime = 0; } catch (e) { /* not seekable */ }
        play();
        return;
      }
      step(1, true);
    });
    listen('loadedmetadata', function () {
      if (!pendingSeek) return;
      var to = pendingSeek;
      pendingSeek = 0;
      // A position at the very end would just fire 'ended'; start that song over.
      if (isFinite(audio.duration) && to < audio.duration - 2) {
        try { audio.currentTime = to; } catch (e) { /* not seekable yet */ }
      }
    });
    listen('timeupdate', function () {
      paintProgress();
      var now = Date.now();
      if (now - lastSave > 3000) { lastSave = now; saveResume(); }
    });
    listen('play', paint);
    listen('playing', swellIn);
    listen('durationchange', paintProgress);
    listen('pause', paint);
    // A missing or undecodable file skips on rather than leaving silence.
    listen('error', function () { if (on && started) step(1, true); });
    // A borrowed element is already on the right song.
    if (!shared || !audio.getAttribute('src')) load();
    return audio;
  }

  function load() {
    // Any switch replaces one still fading out.
    stopFade();
    retunePending = false;
    audio.src = current().src;
    if (!fadeIn) { try { audio.volume = VOLUME; } catch (e) { /* read-only */ } }
  }

  function play() {
    if (!on || document.hidden || !mine()) return;
    // A carried-over song starts silent and swells in once it is sounding.
    if (fadeIn) ensureAudio().volume = 0;
    var p = ensureAudio().play();
    if (p && p.then) {
      p.then(function () { started = true; paint(); }, function () { /* waits for a gesture */ });
    } else {
      started = true;
    }
  }

  // auto: the song ended on its own (or failed), as opposed to a Next/Back tap.
  function step(delta, auto) {
    ensureAudio();
    if (delta > 0 && queue.length) {
      // A queued song goes before anything else, a scene included.
      var next = queue.shift();
      if (ctx) { dismissed = ctx.id; ctx = null; }
      pos = Math.max(0, order.indexOf(next));
    } else if (ctx) {
      ctx.at = (ctx.at + delta + ctx.list.length) % ctx.list.length;
    } else {
      var to = pos + delta;
      if (to >= order.length && auto && repeat === 'off') {
        // The end of the list with repeat off: stop, cued at the top.
        pos = 0;
        pendingSeek = 0;
        load();
        saveResume();
        setOn(false);
        return;
      }
      if (to >= order.length && shuffleOn) {
        // Each lap of a shuffled list is a fresh deal.
        var last = order[pos];
        order = shuffled(order.slice());
        if (order.length > 1 && order[0] === last) order.push(order.shift());
        to = 0;
      }
      pos = (to + order.length) % order.length;
    }
    pendingSeek = 0;
    load();
    saveResume();
    if (on) play(); else paint();
  }

  function setOn(next, fromSpeaker) {
    on = Boolean(next);
    writePref();
    // Choosing a song, or the music control itself, is not the speaker's hold.
    if (!fromSpeaker) writeHeld(false);
    if (on) play(); else if (audio) audio.pause();
    paint();
  }

  // Speaker mute silences the song and remembers to bring it back. Turning the
  // speaker off again resumes only a song the speaker itself held.
  function applySpeakerMute(muted) {
    if (muted) {
      if (on) {
        writeHeld(true);
        setOn(false, true);
      } else if (audio && !audio.paused) {
        audio.pause();
        paint();
      }
    } else if (readHeld()) {
      writeHeld(false);
      setOn(true, true);
    }
  }

  function playing() { return Boolean(audio && !audio.paused); }

  var ICON = {
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M19 5l-10 7 10 7z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M5 5l10 7-10 7z"/></svg>',
    play: '<svg class="hm-ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>',
    pause: '<svg class="hm-ic-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V10a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    queue: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h13M3 12h13M3 18h8M18 14v8M14 18h8"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  var EQ = '<span class="hm-eq" aria-hidden="true"><i></i><i></i><i></i></span>';

  /* "Now playing" panel, opened from the top-bar note on any screen and in
     either orientation - the landscape stage has its own pill, but a portrait
     player had no way to change songs. Built on open into the current shell
     (a screen change re-renders the shell and so simply closes it).
     It wears the hub's glass sheet: it swells out of the note button, and the
     playing song's element dresses it - its land as the hero art, its notch
     as the song's mark, its colour as the tint - the same marks a card uses. */
  var EL_LAND = { FIRE: 'fire', EARTH: 'earth', WIND: 'wind', WATER: 'water', ICE: 'ice',
    ELECTRIC: 'electric', METAL: 'metal', PSYCHIC: 'psychic', SHADOW: 'shadow',
    POISON: 'poison', LIGHT: 'light', UNDEAD: 'undead', NEUTRAL: 'relic' };
  function landArt(el) { return '/img/lands/' + (EL_LAND[el] || 'relic') + '.webp'; }
  function notchArt(el) { return '/img/notches/notch-' + String(el || 'NEUTRAL').toLowerCase() + '.webp'; }
  function kind(t) { return isBattle(t) ? 'battle' : (t.id === 'main' || t.id === 'loading') ? 'theme' : 'biome'; }
  var KIND_LABEL = { biome: 'Biomes', theme: 'Themes', battle: 'Battle' };
  var KIND_ONE = { biome: 'Biome theme', theme: 'Siegelings soundtrack', battle: 'Battle track' };

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    sec = Math.floor(sec);
    return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60);
  }

  // docked: the same player built into a host the page owns (the Arena's FAB
  // tray), which opens and closes it, so it has no close button of its own.
  function pickRow(i) {
    var t = TRACKS[i];
    return '<button type="button" class="hm-pick" data-music-pick="' + i + '" data-el="' + t.el + '">' +
      '<img class="hm-notch" src="' + notchArt(t.el) + '" alt="" decoding="async">' +
      '<span>' + t.title + '</span>' + EQ + '</button>';
  }

  function songRow(i) {
    var t = TRACKS[i];
    var fav = favs.indexOf(t.id) >= 0;
    var queued = queue.indexOf(i) >= 0;
    return '<li class="hm-row">' + pickRow(i) +
      '<button type="button" class="hm-act hm-fav' + (fav ? ' is-on' : '') + '" data-music-fav="' + i + '"' +
        ' aria-pressed="' + fav + '" aria-label="' + (fav ? 'Unfavorite ' : 'Favorite ') + t.title + '">' + ICON.star + '</button>' +
      '<button type="button" class="hm-act hm-qadd' + (queued ? ' is-on' : '') + '" data-music-qadd="' + i + '"' +
        ' aria-label="' + (queued ? t.title + ' is queued' : 'Play ' + t.title + ' next') + '">' + (queued ? ICON.check : ICON.plus) + '</button>' +
      '</li>';
  }

  // The songs that play after this one if nothing changes, for the queue view.
  function upNext(limit) {
    var out = [];
    if (repeat === 'one') return out;
    if (ctx) {
      for (var c = 1; c < ctx.list.length && out.length < limit; c++) out.push(ctx.list[(ctx.at + c) % ctx.list.length]);
      return out;
    }
    for (var k = 1; k < order.length && out.length < limit; k++) {
      var at = pos + k;
      if (at >= order.length) {
        if (repeat === 'off' || shuffleOn) break;   // a reshuffled lap can't be foretold
        at -= order.length;
      }
      out.push(order[at]);
    }
    return out;
  }

  function listMarkup() {
    if (view === 'queue') {
      var html = '<li class="hm-group"><h4>Up next \u00b7 your queue' +
        (queue.length ? '<button type="button" class="hm-clear" data-music-qclear>Clear</button>' : '') + '</h4><ul>';
      if (!queue.length) html += '<li class="hm-empty">Tap + beside a song to play it next.</li>';
      queue.forEach(function (n, qi) {
        var t = TRACKS[n];
        html += '<li class="hm-row">' +
          '<button type="button" class="hm-pick" data-music-qplay="' + qi + '" data-el="' + t.el + '">' +
            '<b class="hm-qnum">' + (qi + 1) + '</b><img class="hm-notch" src="' + notchArt(t.el) + '" alt="" decoding="async">' +
            '<span>' + t.title + '</span></button>' +
          '<button type="button" class="hm-act" data-music-qremove="' + qi + '" aria-label="Remove ' + t.title + ' from the queue">' + ICON.x + '</button></li>';
      });
      html += '</ul></li>';
      var then = upNext(5);
      html += '<li class="hm-group"><h4>' + (queue.length ? 'Then' : 'Up next') + '</h4><ul>';
      if (repeat === 'one') html += '<li class="hm-empty">Repeat one is on: this song plays again.</li>';
      else if (!then.length) html += '<li class="hm-empty">' + (repeat === 'off' ? 'The list ends after this song.' : 'A fresh shuffle starts after this song.') + '</li>';
      then.forEach(function (n) { html += '<li class="hm-row">' + pickRow(n) + '</li>'; });
      return html + '</ul></li>';
    }
    var favRows = favs.map(trackIndex).filter(function (i) { return i >= 0; });
    var groups = favRows.length
      ? '<li class="hm-group hm-group-fav"><h4>' + ICON.star + 'Favorites</h4><ul>' + favRows.map(songRow).join('') + '</ul></li>'
      : '';
    groups += ['biome', 'theme', 'battle'].map(function (k) {
      var rows = TRACKS.map(function (t, i) {
        if (kind(t) !== k || favRows.indexOf(i) >= 0) return '';
        return songRow(i);
      }).join('');
      return rows ? '<li class="hm-group"><h4>' + KIND_LABEL[k] + '</h4><ul>' + rows + '</ul></li>' : '';
    }).join('');
    return groups;
  }

  function renderLists() {
    var lists = document.querySelectorAll('[data-music-panel] .hm-list');
    var html = listMarkup();
    for (var i = 0; i < lists.length; i++) {
      var top = lists[i].scrollTop;
      lists[i].innerHTML = html;
      lists[i].scrollTop = top;
    }
  }

  // docked: the same player built into a host the page owns (the Arena's FAB
  // tray), which opens and closes it, so it has no close button of its own.
  function panelMarkup(docked) {
    return '<div class="hm-panel ' + (docked ? 'hm-docked' : 'hm-tray') + '" data-music-panel' +
      (docked ? ' role="region"' : ' role="dialog"') + ' aria-label="Music">' +
      '<section class="hm-hero">' +
        '<div class="hm-hero-art" data-music-art aria-hidden="true"></div>' +
        '<div class="hm-head"><strong>Now Playing</strong><span class="hm-head-acts">' +
          '<button type="button" class="hm-qbtn" data-music-view aria-pressed="false" aria-label="Show queue">' +
            ICON.queue + '<span>Queue</span><b data-music-qcount></b></button>' +
          (docked ? '' : '<button type="button" class="hm-close" data-music-close aria-label="Close">\u00d7</button>') + '</span></div>' +
        '<div class="hm-now">' +
          '<img class="hm-now-notch" data-music-notch alt="" decoding="async">' +
          '<div class="hm-now-text"><span class="hm-now-title" data-music-title></span>' +
            '<span class="hm-now-sub" data-music-sub></span></div>' + EQ +
        '</div>' +
        '<div class="hm-progress">' +
          '<span data-music-elapsed>0:00</span>' +
          '<input type="range" min="0" max="1000" value="0" step="1" data-music-seek aria-label="Seek">' +
          '<span data-music-duration>0:00</span>' +
        '</div>' +
        '<div class="hm-controls">' +
          '<button type="button" class="hm-mode" data-music-shuffle aria-label="Shuffle">' + ICON.shuffle + '</button>' +
          '<button type="button" data-music-prev aria-label="Previous song">' + ICON.prev + '</button>' +
          '<button type="button" class="hm-main" data-music-toggle aria-label="Pause music">' + ICON.play + ICON.pause + '</button>' +
          '<button type="button" data-music-next aria-label="Next song">' + ICON.next + '</button>' +
          '<button type="button" class="hm-mode hm-repeat" data-music-repeat aria-label="Repeat">' + ICON.repeat + '<b>1</b></button>' +
        '</div>' +
      '</section>' +
      '<ul class="hm-list">' + listMarkup() + '</ul>' +
    '</div>';
  }

  // The floating panel is the one a tap elsewhere closes; a docked one belongs
  // to its host. Painting covers both.
  function panel() { return document.querySelector('[data-music-panel]:not(.hm-docked)'); }
  function panels() { return document.querySelectorAll('[data-music-panel]'); }

  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function closePanel() {
    var p = panel();
    var opens = document.querySelectorAll('[data-music-open]');
    for (var i = 0; i < opens.length; i++) opens[i].setAttribute('aria-expanded', 'false');
    if (!p || p.classList.contains('is-closing')) return;
    if (reduceMotion.matches) { p.parentNode.removeChild(p); return; }
    // Irises back into the FAB (or the button), then goes — on the iris's own
    // animationend, so a busy frame can't cut the shrink short; the timer
    // only covers engines that never fire it.
    p.classList.add('is-closing');
    var gone = false;
    var remove = function () { if (gone) return; gone = true; if (p.parentNode) p.parentNode.removeChild(p); };
    p.addEventListener('animationend', function (e) { if (e.target === p) remove(); });
    setTimeout(remove, 600);
  }

  function scrollToCurrent(p) {
    var cur = p.querySelector('[data-music-pick].on');
    var list = p.querySelector('.hm-list');
    if (!cur || !list) return;
    // Measured against the list itself: offsetTop is relative to the nearest
    // positioned ancestor (the panel), which put the song a group off.
    var at = cur.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    list.scrollTop = Math.max(0, at - list.clientHeight / 2 + cur.offsetHeight / 2);
  }

  // Builds the player into a host element (replacing what it held) and returns it.
  function mountPanel(host) {
    if (!host) return null;
    var open = panel();
    if (open && open.parentNode) open.parentNode.removeChild(open);
    view = 'all';
    host.innerHTML = panelMarkup(true);
    var p = host.firstChild;
    paint();
    scrollToCurrent(p);
    return p;
  }

  // The main button's meaning: a song refused autoplay starts; otherwise play/pause.
  function toggle() {
    if (on && !playing()) { play(); return; }
    setOn(!on);
  }

  /* The player is one of the FAB's trays wherever it opens, as in the Arena:
     its foot rests on the S medallion, a gold-rimmed divot clears the FAB,
     and it irises open out of the FAB's centre. A page with no centre FAB
     (the landing) rests the tray just above the button that opened it. */
  var trayOpener = null;
  // The S medallion: the shield FAB, or the landing's own. Only one near the
  // bottom centre is docked onto; a corner FAB would put the divot in the
  // tray's corner, so the tray then rests above its opener instead.
  function visibleFab() {
    var fabs = document.querySelectorAll('.sn-fab, .landing-fab-toggle');
    var vw = window.innerWidth;
    for (var i = 0; i < fabs.length; i++) {
      if (fabs[i].closest('[hidden]')) continue;
      var r = fabs[i].getBoundingClientRect();
      if (r.width && r.bottom > 0 && Math.abs(r.left + r.width / 2 - vw / 2) < vw * 0.15) {
        return { rect: r, el: fabs[i] };
      }
    }
    return null;
  }

  // The FAB row's layer: the tray goes one below it, so the flanks' gold rims
  // lap over its foot as they do over the Arena's trays.
  function fabLayer(el) {
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.position === 'fixed' && cs.zIndex !== 'auto') return Number(cs.zIndex) || 0;
    }
    return 0;
  }

  // The buttons that flank the FAB on its row (the Arena's and landing's
  // .sn-flank wings, the hub's Siege / Dominion plates).
  function fabFlanks(fab) {
    var out = [];
    var cy = fab.top + fab.height / 2;
    var nodes = document.querySelectorAll('.sn-flank, .sg-stage-mode');
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].closest('[hidden]')) continue;
      // Wings parked out of sight (the landing keeps two hidden for later) don't count.
      var cs = getComputedStyle(nodes[i]);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
      var r = nodes[i].getBoundingClientRect();
      if (r.width && Math.abs(r.top + r.height / 2 - cy) < fab.height / 2) out.push({ el: nodes[i], rect: r });
    }
    return out;
  }

  function cssPx(name, fallback) {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return isFinite(v) && v > 0 ? v : fallback;
  }

  function placeTray(p) {
    if (!p) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var w = p.offsetWidth;
    var found = visibleFab();
    var fab = found && found.rect;
    var bottom, cx, cyUp, rad, dy, docked = false, trayLeft = null;
    var hasLeftWing = false, hasRightWing = false;
    if (fab) {
      cx = fab.left + fab.width / 2;
      cyUp = vh - (fab.top + fab.height / 2);
      rad = cssPx('--sn-flank-r', fab.width / 2 + 5);
      var flanks = fabFlanks(fab);
      var hasLeft = flanks.some(function (f) { return f.rect.right <= cx; });
      var hasRight = flanks.some(function (f) { return f.rect.left >= cx; });
      hasLeftWing = hasLeft; hasRightWing = hasRight;
      // The Arena's docked look only holds with a wing on each side: they
      // hide the tray's foot and their cuts close the ring round the S. One
      // wing or none would leave the foot hanging in the open, so the tray
      // then floats just clear of the FAB row instead.
      docked = hasLeft || hasRight;
      // Docked, the foot follows the wings' top edge; floating, it clears the
      // whole row, S included.
      var wingTop = Infinity;
      flanks.forEach(function (f) { wingTop = Math.min(wingTop, f.rect.top); });
      var top = docked ? wingTop : Math.min(fab.top, wingTop);
      if (docked) {
        // The Arena's geometry (style.css .drawer.is-fab-tray): the foot sits
        // 2px below the wings' top edge so the rims overlap, and the divot is
        // the wings' own cut circle round the S.
        var layers = [fabLayer(found.el)];
        var inPage = false;
        flanks.forEach(function (f) {
          var layer = fabLayer(f.el);
          if (layer) layers.push(layer); else inPage = true;
        });
        bottom = Math.round(vh - top - (inPage ? 0 : 2));
        // Wings drawn in the page itself (the hub's) can't be layered over the
        // tray: the foot meets their top edge, and the tray stays on top of
        // the page (under the FAB row it would sit beneath the hub's layers).
        var z = Math.min.apply(null, layers.filter(function (n) { return n > 1; }).concat([100000]));
        p.style.zIndex = !inPage && z < 100000 ? String(z - 1) : '';
        // Side edges land on the wings' top corners, 16px in from each pointed
        // tip, as the Arena's --arena-tray-w does for its own flanks.
        var lo = Infinity, hi = -Infinity;
        flanks.forEach(function (f) { lo = Math.min(lo, f.rect.left); hi = Math.max(hi, f.rect.right); });
        if (hasLeft && hasRight) {
          w = Math.round(hi - lo - 32);
          p.style.width = w + 'px';
          trayLeft = Math.round(lo + 16);
        } else {
          // One wing (the landing's Music): that side lands on the wing's
          // corner, the open side mirrors it about the S and ends rounded.
          var reach = hasLeft ? cx - (lo + 16) : (hi - 16) - cx;
          w = Math.round(reach * 2);
          p.style.width = w + 'px';
          trayLeft = Math.round(cx - reach);
        }
      } else {
        bottom = Math.round(vh - top + 10);
        p.style.zIndex = '';
        p.style.width = '';
        w = p.offsetWidth;
      }
      dy = bottom - cyUp;
    } else {
      var r = trayOpener && trayOpener.getBoundingClientRect();
      var low = r && r.width && r.top > vh / 2;
      bottom = low ? Math.round(vh - r.top + 10) : 16;
      cx = r && r.width ? r.left + r.width / 2 : vw / 2;
      cyUp = r && r.width ? vh - (r.top + r.height / 2) : 0;
      rad = r && r.width ? Math.max(r.width, r.height) / 2 : 24;
      dy = bottom - cyUp;
      p.style.zIndex = '';
    }
    var left = trayLeft !== null ? trayLeft
      : Math.max(8, Math.min(vw - w - 8, Math.round(fab ? cx - w / 2 : (vw - w) / 2)));
    // hm-on-fab: docked foot and divot. The iris grows from the S either way.
    p.classList.toggle('hm-on-fab', docked);
    // A side with no wing under it gets a rounded foot corner instead of
    // a square one hanging in the open.
    p.classList.toggle('hm-open-left', docked && !hasLeftWing);
    p.classList.toggle('hm-open-right', docked && !hasRightWing);
    p.style.left = left + 'px';
    p.style.bottom = bottom + 'px';
    p.style.setProperty('--hm-bottom', bottom + 'px');
    p.style.setProperty('--hm-dx', Math.round(cx - left) + 'px');
    p.style.setProperty('--hm-dy', Math.round(dy) + 'px');
    p.style.setProperty('--hm-dr', Math.round(rad) + 'px');
    // How far the iris must open to cover the tray: from its centre (the S,
    // below the foot) to the farther top corner, plus a margin for the rim.
    var ph = p.offsetHeight, ox = cx - left, oy = ph + dy;
    var reach = Math.sqrt(Math.max(ox * ox, (w - ox) * (w - ox)) + oy * oy) + 8;
    p.style.setProperty('--hm-reach', Math.ceil(reach) + 'px');
  }

  function openPanel(btn) {
    var open = panel();
    if (open && !open.classList.contains('is-closing')) { closePanel(); return; }
    if (open) open.parentNode.removeChild(open);
    view = 'all';
    var wrap = document.createElement('div');
    wrap.innerHTML = panelMarkup();
    var p = wrap.firstChild;
    // Viewport-fixed on <body>: the tray docks to the FAB, wherever the
    // button that opened it lives (the hub's top bar, Siege's, the landing's).
    document.body.appendChild(p);
    trayOpener = btn || null;
    placeTray(p);
    if (btn) btn.setAttribute('aria-expanded', 'true');
    paint();
    // The playing song is in view without hunting for it.
    scrollToCurrent(p);
  }

  function pick(trackIndex) {
    var at = order.indexOf(trackIndex);
    if (at < 0) return;
    var wasScene = Boolean(ctx);
    if (ctx) { dismissed = ctx.id; ctx = null; }
    if (!on) { on = true; writePref(); }
    writeHeld(false);
    var queued = queue.indexOf(trackIndex);
    if (queued >= 0) { queue.splice(queued, 1); renderLists(); }
    if (at === pos && playing() && !wasScene) return;
    ensureAudio();
    pos = at;
    pendingSeek = 0;
    load();
    saveResume();
    play();
    paint();
  }

  function paint() {
    var t = current();
    var isOn = on;
    var opens = document.querySelectorAll('[data-music-open]');
    for (var o = 0; o < opens.length; o++) {
      opens[o].classList.toggle('is-muted', !isOn);
      opens[o].classList.toggle('is-playing', playing());
      opens[o].setAttribute('data-el', t.el);
    }
    // The queue view's "up next" moves with every song.
    if (view === 'queue') renderLists();
    var picks = document.querySelectorAll('[data-music-pick]');
    for (var q = 0; q < picks.length; q++) {
      var cur = Number(picks[q].getAttribute('data-music-pick')) === (ctx ? ctx.list[ctx.at] : order[pos]);
      picks[q].classList.toggle('on', cur);
      picks[q].classList.toggle('is-playing', cur && playing());
      picks[q].setAttribute('aria-current', cur ? 'true' : 'false');
    }
    var all = panels();
    for (var a = 0; a < all.length; a++) all[a].classList.toggle('is-playing', playing());
    var nodes = document.querySelectorAll('[data-music-toggle]');
    for (var i = 0; i < nodes.length; i++) {
      var b = nodes[i];
      b.classList.toggle('is-muted', !isOn);
      b.classList.toggle('is-playing', playing());
      b.setAttribute('aria-pressed', String(isOn));
      // The panel's main button is play/pause; the stage pill's bars are a mute.
      var verb = b.classList.contains('hm-main')
        ? (playing() ? 'Pause music' : 'Play music')
        : (isOn ? 'Mute music' : 'Play music');
      b.setAttribute('aria-label', verb);
      b.title = verb;
    }
    var shuf = document.querySelectorAll('[data-music-shuffle]');
    for (var sh = 0; sh < shuf.length; sh++) {
      shuf[sh].classList.toggle('is-on', shuffleOn);
      shuf[sh].setAttribute('aria-pressed', String(shuffleOn));
      shuf[sh].setAttribute('aria-label', shuffleOn ? 'Shuffle on' : 'Shuffle off');
      shuf[sh].title = shuf[sh].getAttribute('aria-label');
    }
    var reps = document.querySelectorAll('[data-music-repeat]');
    for (var rp = 0; rp < reps.length; rp++) {
      reps[rp].classList.toggle('is-on', repeat !== 'off');
      reps[rp].setAttribute('data-mode', repeat);
      reps[rp].setAttribute('aria-label', 'Repeat ' + (repeat === 'one' ? 'one' : repeat === 'all' ? 'all' : 'off'));
      reps[rp].title = reps[rp].getAttribute('aria-label');
    }
    var qb = document.querySelectorAll('[data-music-view]');
    for (var qv = 0; qv < qb.length; qv++) {
      qb[qv].classList.toggle('is-on', view === 'queue');
      qb[qv].setAttribute('aria-pressed', String(view === 'queue'));
      qb[qv].setAttribute('aria-label', view === 'queue' ? 'Show all songs' : 'Show queue');
      var count = qb[qv].querySelector('[data-music-qcount]');
      if (count) count.textContent = queue.length ? String(queue.length) : '';
    }
    var titles = document.querySelectorAll('[data-music-title]');
    for (var k = 0; k < titles.length; k++) {
      titles[k].textContent = t.title;
      titles[k].setAttribute('data-el', t.el);
    }
    for (var pi = 0; pi < all.length; pi++) {
      var p = all[pi];
      p.setAttribute('data-el', t.el);
      var art = p.querySelector('[data-music-art]');
      var url = landArt(t.el);
      if (art && art.getAttribute('data-src') !== url) {
        art.setAttribute('data-src', url);
        // A fresh layer per song so the land crossfades instead of snapping.
        var layer = document.createElement('i');
        layer.style.backgroundImage = "url('" + url + "')";
        art.appendChild(layer);
        var old = art.querySelectorAll('i');
        for (var m = 0; m < old.length - 2; m++) art.removeChild(old[m]);
      }
      var notch = p.querySelector('[data-music-notch]');
      if (notch && notch.getAttribute('src') !== notchArt(t.el)) notch.setAttribute('src', notchArt(t.el));
      var sub = p.querySelector('[data-music-sub]');
      if (sub) sub.textContent = ctx && ctx.label ? ctx.label : KIND_ONE[kind(t)];
    }
    paintProgress();
    // Hosts that mirror playback elsewhere (the Arena FAB's Play/Pause flank).
    try { document.dispatchEvent(new CustomEvent('sg-hub-music-change')); } catch (e) { /* old engines */ }
  }

  var seeking = false;
  function paintProgress() {
    var all = panels();
    for (var i = 0; i < all.length; i++) paintProgressIn(all[i]);
  }
  function paintProgressIn(p) {
    var d = audio && isFinite(audio.duration) ? audio.duration : 0;
    var c = audio ? audio.currentTime || 0 : 0;
    var el = p.querySelector('[data-music-elapsed]');
    var du = p.querySelector('[data-music-duration]');
    var seek = p.querySelector('[data-music-seek]');
    if (el) el.textContent = fmt(c);
    if (du) du.textContent = d ? fmt(d) : '--:--';
    if (seek && !seeking) {
      seek.value = d ? String(Math.round(c / d * 1000)) : '0';
      seek.disabled = !d;
    }
    if (seek) seek.style.setProperty('--hm-fill', (seek.value / 10) + '%');
  }

  var CONTROLS = '[data-music-toggle],[data-music-next],[data-music-prev],[data-music-pick],[data-music-open],[data-music-close],' +
    '[data-music-shuffle],[data-music-repeat],[data-music-view],[data-music-fav],[data-music-qadd],[data-music-qplay],[data-music-qremove],[data-music-qclear]';
  var REPEAT_NEXT = { off: 'all', all: 'one', one: 'off' };

  function onClick(e) {
    var el = e.target && e.target.closest && e.target.closest(CONTROLS);
    if (!el) {
      // A tap anywhere else closes the panel, like the notification tray.
      if (panel() && !(e.target.closest && e.target.closest('[data-music-panel]'))) closePanel();
      return;
    }
    e.preventDefault();
    if (el.hasAttribute('data-music-open')) { openPanel(el); return; }
    if (el.hasAttribute('data-music-close')) { closePanel(); return; }
    if (el.hasAttribute('data-music-pick')) { pick(Number(el.getAttribute('data-music-pick'))); return; }
    if (el.hasAttribute('data-music-toggle')) {
      // Still silent because autoplay was refused: the control reads "on", so
      // the player's tap means "start", not "mute".
      toggle();
      return;
    }
    if (el.hasAttribute('data-music-shuffle')) {
      shuffleOn = !shuffleOn;
      rebuildOrder();
      writePrefs(); saveResume(); renderLists(); paint();
      return;
    }
    if (el.hasAttribute('data-music-repeat')) {
      repeat = REPEAT_NEXT[repeat] || 'all';
      writePrefs(); paint();
      return;
    }
    if (el.hasAttribute('data-music-view')) {
      view = view === 'queue' ? 'all' : 'queue';
      renderLists();
      var lists = document.querySelectorAll('[data-music-panel] .hm-list');
      for (var li = 0; li < lists.length; li++) lists[li].scrollTop = 0;
      paint();
      if (view === 'all') { var all = panels(); for (var pi = 0; pi < all.length; pi++) scrollToCurrent(all[pi]); }
      return;
    }
    if (el.hasAttribute('data-music-fav')) {
      var id = TRACKS[Number(el.getAttribute('data-music-fav'))].id;
      var at = favs.indexOf(id);
      if (at >= 0) favs.splice(at, 1); else favs.push(id);
      // List order follows the list, so a new favourite moves in shuffle-off play too.
      if (!shuffleOn) rebuildOrder();
      writePrefs(); saveResume(); renderLists(); paint();
      return;
    }
    if (el.hasAttribute('data-music-qadd')) {
      var n = Number(el.getAttribute('data-music-qadd'));
      if (queue.indexOf(n) < 0) queue.push(n);
      saveResume(); renderLists(); paint();
      return;
    }
    if (el.hasAttribute('data-music-qremove')) {
      queue.splice(Number(el.getAttribute('data-music-qremove')), 1);
      saveResume(); renderLists(); paint();
      return;
    }
    if (el.hasAttribute('data-music-qclear')) {
      queue = [];
      saveResume(); renderLists(); paint();
      return;
    }
    if (el.hasAttribute('data-music-qplay')) {
      var qn = queue.splice(Number(el.getAttribute('data-music-qplay')), 1)[0];
      if (typeof qn === 'number') pick(qn);
      renderLists(); paint();
      return;
    }
    // Skipping a track is asking to hear one, so it also unmutes.
    if (!on) { on = true; writePref(); }
    writeHeld(false);
    // Back restarts a song that is under way, as players do; a second tap goes back.
    if (el.hasAttribute('data-music-prev') && audio && audio.currentTime > 3) {
      try { audio.currentTime = 0; } catch (err) { /* not seekable */ }
      play();
      paint();
      return;
    }
    step(el.hasAttribute('data-music-next') ? 1 : -1);
  }

  function armGestureStart() {
    // Every event a browser counts as the user's go-ahead for sound: iOS Safari
    // takes touchend and click (not pointerdown or touchstart), Chrome and
    // Firefox take pointerdown, pointerup, click and keydown. play() runs
    // straight inside the handler so the browser sees it as part of the tap.
    var events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
    function starter(e) {
      // A tap on a music control, the Arena speaker, or a page control that
      // drives the player through the API (data-music-self) handles itself.
      // Starting here too would blip the song on before that tap mutes it.
      // Opening the panel is not a playback choice, so it still counts as the
      // first gesture.
      if (e && e.target && e.target.closest &&
          e.target.closest('[data-music-toggle],[data-music-next],[data-music-prev],[data-music-pick],[data-music-qplay],[data-music-self],#btnMuteSound')) return;
      if (started) { off(); return; }
      play();
      if (started || !on) off();
    }
    function off() { events.forEach(function (n) { document.removeEventListener(n, starter, true); }); }
    events.forEach(function (n) { document.addEventListener(n, starter, true); });
  }

  var ready = false;

  function init() {
    if (ready) return;
    ready = true;
    ensureAudio();
    // A borrowed song the player has since switched off (or the speaker holds) stops here.
    if (!on && audio && !audio.paused && mine()) audio.pause();
    document.addEventListener('click', onClick);
    // The seek bar: dragging previews the time, letting go moves the song.
    document.addEventListener('input', function (e) {
      if (!e.target.matches || !e.target.matches('[data-music-seek]')) return;
      seeking = true;
      var d = audio && isFinite(audio.duration) ? audio.duration : 0;
      var host = e.target.closest('[data-music-panel]');
      var el = host && host.querySelector('[data-music-elapsed]');
      if (el && d) el.textContent = fmt(e.target.value / 1000 * d);
      e.target.style.setProperty('--hm-fill', (e.target.value / 10) + '%');
    });
    document.addEventListener('change', function (e) {
      if (!e.target.matches || !e.target.matches('[data-music-seek]')) return;
      seeking = false;
      var d = audio && isFinite(audio.duration) ? audio.duration : 0;
      if (d) { try { audio.currentTime = e.target.value / 1000 * d; } catch (err) { /* not seekable */ } }
      paintProgress();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });
    // Rotation or the iOS toolbar moves the FAB; the open tray follows it.
    window.addEventListener('resize', function () { placeTray(panel()); });
    // pagehide is the reliable "leaving" signal on iOS, where unload never fires.
    window.addEventListener('pagehide', function () { if (leased) releaseLease(); else saveResume(); });
    document.addEventListener('visibilitychange', function () {
      if (!mine()) return;
      if (document.hidden) { saveResume(); if (audio) audio.pause(); }
      else if (on) play();
    });
    if (leased && adoptedScene) {
      var settleLater = function () { setTimeout(settleAdoptedScene, SCENE_CLAIM_MS); };
      if (document.readyState === 'complete') settleLater();
      else window.addEventListener('load', settleLater);
    }
    // Try again once the page has finished loading, and when it comes back from
    // the back/forward cache: a browser that allows sound without a tap (Chrome
    // and Edge once the player has used the site, or Safari with Auto-Play set
    // to Allow) starts it then. One that still holds it waits for the first tap
    // or key anywhere on the page (armGestureStart).
    function retry() { if (on && !playing()) play(); }
    if (document.readyState === 'complete') setTimeout(retry, 0);
    else window.addEventListener('load', retry);
    window.addEventListener('pageshow', function (e) { if (e.persisted) retry(); });
    if (on) { play(); armGestureStart(); }
    paint();
    // Autoinit runs from <head>, before the note button exists, so a muted
    // reload would otherwise leave that button looking live until the next event.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint);
  }

  // Settled at load, not in init(): the shell paints its controls (sync) before
  // init() runs, and they should already show the right state and song.
  on = readPref();
  readPrefs();
  if (leased && takeLease()) {
    // Carrying on the landing player's song: nothing to restore.
  } else if (!restoreResume()) {
    if (shuffleOn) shuffle();
    else { order = displayOrder(); pos = Math.max(0, order.indexOf(trackIndex(LEAD_IDS[0]))); }
  } else if (!shuffleOn && order.join() !== displayOrder().join()) {
    rebuildOrder();
  }
  // A reload while the speaker is muted must not start the song the player
  // just silenced. Hold the preference so the next unmute can restore it.
  if (on && effectsMuted()) {
    writeHeld(true);
    on = false;
    writePref();
  }

  var exported = {
    init: init,
    sync: paint,
    setContext: setContext,
    clearContext: clearContext,
    battleTrackFor: battleTrackFor,
    setOn: setOn,
    toggle: toggle,
    mountPanel: mountPanel,
    applySpeakerMute: applySpeakerMute,
    tracks: function () { return TRACKS.slice(); },
    element: function () { return audio; },
    state: function () {
      return { on: on, playing: playing(), track: current().id, title: current().title, started: started,
        scene: ctx ? ctx.id : null, heldBySpeaker: readHeld(),
        shuffle: shuffleOn, repeat: repeat, favorites: favs.slice(),
        queue: queue.map(function (n) { return TRACKS[n].id; }),
        upNext: (queue.length ? queue : []).concat(upNext(5)).map(function (n) { return TRACKS[n].id; }),
        lease: leased ? (mine() ? 'held' : 'lent') : (mine() ? 'root' : 'lent') };
    },
    // For the music shell and the lease between pages.
    reclaim: reclaim,
    exportState: exportState,
    importState: importState,
    yieldLease: yieldLease
  };
  for (var k in exported) if (Object.prototype.hasOwnProperty.call(exported, k)) api[k] = exported[k];
  window.SiegelingsHubMusic = api;

  // Pages other than the hub ask for the player with data-autoinit on the tag.
  // It starts at once, from <head>, so the song is already going while a
  // page's loading screen is up rather than after everything has loaded.
  // data-autoinit="continue" (the landing page) only carries on a song the
  // player was already listening to; a first visit there stays quiet.
  // data-autoinit="landing" plays on every visit: a song already under way
  // carries on, otherwise the visit opens on the Loading Theme (LEAD_IDS).
  // Browsers that hold sound until a gesture start it on the first tap
  // (armGestureStart); a player who switched music off stays off.
  var self = document.currentScript;
  if (self && self.hasAttribute('data-autoinit')) {
    var mode = self.getAttribute('data-autoinit');
    var continueOnly = mode === 'continue';
    if (leased) {
      init();
    } else if (mode === 'landing') {
      if (!(on && savedRecently)) {
        shuffle();
        pos = 0;
        pendingSeek = 0;
      }
      init();
      document.documentElement.classList.add('hm-continuing');
    } else if (!continueOnly || (on && savedRecently)) {
      init();
      if (continueOnly) document.documentElement.classList.add('hm-continuing');
    }
  }
})();
