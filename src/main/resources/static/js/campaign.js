(function () {
  'use strict';
  var RUN_TOKEN_KEY = 'sieglingsCampaignToken';
  var SOLO_TOKEN_KEY = 'sieglingsSoloSessionToken';
  var state = {
    options: null, run: null, selectedStarter: null, formation: {}, formationPick: null,
    busy: false, prologue: 'approach', arrival: null, overworld: null
  };

  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    var el = $('cmToast');
    if (!el) return;
    clearTimeout(toast._t);
    el.hidden = !msg;
    el.textContent = msg || '';
    if (!msg) return;
    toast._t = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function store(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) {}
  }
  function load(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function authHeaders(extra) {
    var h = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
    try {
      var tok = localStorage.getItem('sieglingsAuthToken');
      if (tok) h.Authorization = 'Bearer ' + tok;
    } catch (e) {}
    var runTok = load(RUN_TOKEN_KEY);
    if (runTok) h['X-Campaign-Token'] = runTok;
    return h;
  }
  function api(path, opts) {
    opts = opts || {};
    var init = {
      method: opts.method || 'GET',
      headers: authHeaders(opts.headers),
      credentials: 'same-origin'
    };
    if (opts.body != null) init.body = JSON.stringify(opts.body);
    return fetch(path, init).then(function (r) { return r.json(); }).then(function (data) {
      if (data && data.error) throw new Error(data.error);
      return data;
    });
  }
  function show(screen) {
    document.body.dataset.screen = screen;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function elColor(el) {
    var key = String(el || 'neutral').toLowerCase();
    return 'var(--' + key + ', #95a5a6)';
  }

  // Figure for any Siegeling: its animated sheet, else the card's overlay cutout
  // (sized by its measured body, see fitCutouts), else an element-coloured dot.
  // `still` holds a sheet on its first frame (thumbnails).
  function figureHtml(card, width, still) {
    var S = window.SiegeSprites;
    var id = card && (card.cardId || card.id);
    var sheet = S && S.forCard(id);
    if (sheet) return animHtml(sheet, 'idle', still);
    var url = S && S.overlayUrl(card);
    if (url) {
      // The mirror is the readable, resized copy; if it is unreachable the raw
      // file still draws (unmeasured), and a dead file hides rather than breaks.
      return '<span class="cm-cut" data-cut="' + esc(url) + '" data-w="' + (width || 480) + '">' +
        '<img src="' + esc(S.cutoutSrc(url, width || 480)) + '" alt="" decoding="async" ' +
        'onerror="var r=this.parentNode.getAttribute(\'data-cut\');if(this.getAttribute(\'src\')!==r){this.src=r}else{this.onerror=null;this.style.visibility=\'hidden\'}"></span>';
    }
    // No sheet and no cutout: the element's emblem stands in (a "?" while still a silhouette).
    var el = card && card.element;
    return '<span class="cm-dot" style="--cm-el-c:' + elColor(el) + '"><img src="' + elementIcon(el) + '" alt=""><i aria-hidden="true">?</i></span>';
  }

  function fitCutouts(root) {
    var S = window.SiegeSprites;
    if (!S || !root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.cm-cut[data-cut]:not(.is-fit)'), function (el) {
      el.classList.add('is-fit');
      S.measureCutout(el.getAttribute('data-cut'), Number(el.getAttribute('data-w')) || 480, function (b) {
        var h = Math.max(0.05, b.bottom - b.top);
        el.style.setProperty('--cut-h', (100 / h).toFixed(2) + '%');
        el.style.setProperty('--cut-b', (-100 * (1 - b.bottom) / h).toFixed(2) + '%');
        el.style.setProperty('--cut-dx', ((0.5 - (b.left + b.right) / 2) * 100).toFixed(2) + '%');
      });
    });
  }

  function setOverworldActive(on) {
    if (state.overworld) state.overworld.enable(!!on && !state.chapterPage && !mapOpen() && !(state.talk && state.talk.session));
  }

  function applyRun(run, options) {
    state.run = run;
    if (PaperMap) PaperMap.sync(run);
    if (run) endIntroFab();
    if (run && run.token) store(RUN_TOKEN_KEY, run.token);
    var stats = $('cmStats');
    if (stats) {
      // Do not name this `show` — that shadows the screen-switch helper below.
      var showStats = run && run.phase !== 'OVER' && run.phase !== 'NEW_GAME';
      stats.hidden = !showStats;
      if (showStats) {
        $('cmGold').textContent = '◎ ' + (run.gold || 0);
        $('cmRallies').textContent = '⚑ ' + (run.ralliedLandIds || []).length;
      }
    }
    if (!run) {
      setOverworldActive(false);
      show('start');
      return;
    }
    if (run.phase === 'VICTORY') {
      setOverworldActive(false);
      $('cmVictory').textContent = run.lastMessage || 'Raidlord Akhar falls. The realms stand united.';
      show('victory');
      return;
    }
    if (run.phase === 'WILD_BATTLE' || run.phase === 'ARENA_BATTLE') {
      setOverworldActive(false);
      renderEncounterResume(run);
      show('arenaResume');
      return;
    }
    renderWalking(run, options);
    maybePlayChapter(run);
  }

  // Rallies are today's durable chapter milestone: the legendary's shrine opens
  // then. Future plot chapters can swap this predicate without changing the art.
  function chapterPages(run) {
    var intro = window.CampaignIntro;
    return intro && intro.chapter ? (run.sigils || []).filter(function (sigil) {
      return (sigil.shrineOpen || sigil.earned) && intro.chapter(sigil.element);
    }) : [];
  }

  function showChapter(element) {
    if (state.chapterPage) return false;
    state.chapterPage = window.CampaignIntro.playChapter(element, function () {
      state.chapterPage = null;
      var screen = document.body.dataset.screen;
      setOverworldActive(!menuOpen() && (screen === 'world' || screen === 'land'));
    });
    if (state.chapterPage) setOverworldActive(false);
    return !!state.chapterPage;
  }

  function maybePlayChapter(run) {
    if (run.phase !== 'LAND' || run.interior || !run.token || menuOpen() || state.chapterPage) return;
    var eligible = chapterPages(run).find(function (sigil) { return sigil.landId === run.area; });
    if (!eligible) return;
    var key = 'sieglingsCampaignChapterPages:' + run.token, seen = [];
    try { seen = JSON.parse(load(key) || '[]'); } catch (e) {}
    if (!Array.isArray(seen)) seen = [];
    var memory = state.chapterSeen || (state.chapterSeen = {});
    if (seen.indexOf(eligible.element) >= 0 || memory[key + ':' + eligible.element]) return;
    if (showChapter(eligible.element)) {
      memory[key + ':' + eligible.element] = true;
      seen.push(eligible.element);
      store(key, JSON.stringify(seen));
    }
  }

  function landThumb(s) {
    return s.landId ? '/img/lands/thumbs/' + s.landId + '.webp' : (s.background || '');
  }

  // A looping idle strip: the cell keeps the sheet's aspect, and is scaled so the
  // body (sheet.fit of the cell) fills the box and the feet (sheet.base) meet the floor.
  function animHtml(sheet, pose, still) {
    pose = sheet.frames[pose] ? pose : 'idle';
    var n = sheet.frames[pose] || 1;
    var cellPct = 100 / sheet.fit;
    return '<span class="cm-anim' + (still ? ' is-still' : '') + '" style="aspect-ratio:' + sheet.w + '/' + sheet.h +
      ';height:' + cellPct.toFixed(1) + '%;bottom:' + (-cellPct * (sheet.base || 0)).toFixed(1) + '%">' +
      '<i style="--n:' + n + ';background-image:url(' + esc(sheet.dir + pose + '.webp') + ')"></i></span>';
  }

  function renderStarters(options) {
    var host = $('cmStarters');
    if (!host) return;
    var list = options.starters || [];
    // Paper cards: the Siegeling's sticker on a disc of its element colour.
    host.innerHTML = list.map(function (s) {
      // data-el picks the tap effect in campaign.css (embers, leaves, snow, gusts); the <i>s are its particles.
      return '<button type="button" class="cm-starter" role="radio" aria-checked="false" data-starter="' + esc(s.id) +
        '" data-el="' + esc(String(s.element || 'neutral').toLowerCase()) + '" style="--cm-el-c:' + elColor(s.element) + '">' +
        '<span class="cm-starter-fx" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
        '<span class="cm-starter-art"><img src="/img/siegelings/' + esc(s.id) + '.webp" alt=""></span>' +
        '<span class="cm-starter-name"><b>' + esc(s.name) + '</b><small>' + esc(s.landName || s.element) + '</small></span>' +
        '</button>';
    }).join('');
    // The Old South Road is the paper diorama (campaign-intro.js), built once; the beats only
    // change #screenStart[data-prologue] and campaign.css moves the cutouts.
    var scene = $('cmPrologueScene');
    if (scene && !scene.querySelector('.cm-paper') && window.CampaignIntro && window.CampaignIntro.paperStage) {
      scene.insertAdjacentHTML('afterbegin', window.CampaignIntro.paperStage(list));
    }
    loadStarterLore();
    paintPrologue();
  }

  /* The starter info card reads each Siegeling's binder flavour (the same file the hub's binder uses),
     so a description edited there shows here too. Until it loads, or if it fails, the server's
     one-line blurb stands in. */
  function loadStarterLore() {
    if (state.starterLore || loadStarterLore.pending) return;
    loadStarterLore.pending = true;
    fetch('/assets/creature-descriptions.json', { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('lore ' + r.status);
      return r.text();
    }).then(function (text) {
      var lore = {};
      JSON.parse(text.replace(/^\uFEFF/, '')).forEach(function (c) {
        if (c && c.id && c.description) lore[String(c.id).toLowerCase()] = String(c.description).trim();
      });
      state.starterLore = lore;
      if (state.prologue === 'choose' && state.selectedStarter) paintStarterInfo(true);
    }).catch(function () {
      loadStarterLore.pending = false;
    });
  }
  function starterLore(s) {
    var text = (state.starterLore && state.starterLore[String(s.id).toLowerCase()]) || s.blurb || '';
    return text && !/[.!?]$/.test(text) ? text + '.' : text;
  }

  /** On the choose beat, once a starter is tapped, the dialogue card turns into its info card: name, element and Land, description. */
  function paintStarterInfo(force) {
    var host = $('cmStarterInfo'), card = host && host.parentNode;
    if (!host) return;
    var pick = null;
    if (state.prologue === 'choose') {
      ((state.options && state.options.starters) || []).forEach(function (s) { if (s.id === state.selectedStarter) pick = s; });
    }
    card.classList.toggle('is-info', !!pick);
    host.hidden = !pick;
    if (!pick) { host.dataset.starter = ''; return; }
    if (host.dataset.starter === pick.id && !force) return;
    var el = String(pick.element || 'neutral').toLowerCase();
    var elName = el.charAt(0).toUpperCase() + el.slice(1);
    host.dataset.starter = pick.id;
    host.dataset.el = el;
    host.style.setProperty('--cm-el-c', elColor(pick.element));
    host.innerHTML =
      '<span class="cm-starter-info-name">' + esc(pick.name) + '</span>' +
      '<span class="cm-starter-info-el"><img src="/img/elements/element-' + esc(el) + '-96.webp" alt="">' +
        '<b>' + esc(elName) + '</b>' + (pick.landName ? '<small>' + esc(pick.landName) + '</small>' : '') + '</span>' +
      '<p class="cm-starter-info-text">' + esc(starterLore(pick)) + '</p>';
    card.classList.remove('is-pop');
    void card.offsetWidth;
    card.classList.add('is-pop');
  }

  /**
   * The seam between the paper prologue and the 2.5D city: the paper stage is lifted onto a fixed layer above the
   * page, the city loads underneath, then the paper zooms through the gate and fades away. Returns the function that
   * starts the zoom (call it once the city is showing), or null when there is no paper stage.
   * Godot: a CanvasLayer snapshot of the diorama tweened (scale + modulate) over the newly loaded city scene.
   */
  function enterCityFromPaper() {
    var screen = $('screenStart');
    if (!screen || !screen.querySelector('.cm-paper')) return null;
    // The prologue screen stays up as a fixed layer (its beat styles intact) while the city screen shows beneath.
    screen.classList.add('is-exiting');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var scene = screen.querySelector('.cm-prologue-scene');
    return function () {
      // Bob walks up to the arch while the city builds, then the camera flies through the gate.
      setTimeout(function () {
        // Aim the zoom at the gate's arch, wherever the layout put it.
        var gate = screen.querySelector('.pp-gatehouse');
        if (gate && scene) {
          var g = gate.getBoundingClientRect(), s = scene.getBoundingClientRect();
          if (s.width && s.height) {
            scene.style.transformOrigin = ((g.left + g.width / 2 - s.left) / s.width * 100).toFixed(1) + '% ' +
              ((g.top + g.height * 0.72 - s.top) / s.height * 100).toFixed(1) + '%';
          }
        }
        screen.classList.add('is-leaving');
        setTimeout(function () {
          screen.classList.remove('is-exiting', 'is-leaving');
          if (scene) scene.style.transformOrigin = '';
        }, reduce ? 0 : 1300);
      }, reduce ? 0 : 900);
    };
  }

  /** The title scene and Pyla's welcome (campaign-intro.js), over the road scene. */
  /* The title (CampaignIntro) carries the game's FAB row: Main Menu | Adventure options | Start or Continue.
     The centre FAB wears an options face while the title is up and morphs into the S when the title gives way.
     The title plays the Siegelings Theme (hub-music scene), handed back to the soundtrack once Bob is walking.
     mode: 'new' | 'continue'; onContinue runs when Continue closes the title. Returns the intro's handle. */
  var TITLE_OPTIONS_FACE = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#142b43"/>' +
    '<g fill="#ffd84a" stroke="#6b2a10" stroke-width="2"><rect x="14" y="17" width="36" height="7" rx="3.5"/>' +
    '<rect x="14" y="29" width="36" height="7" rx="3.5"/><rect x="14" y="41" width="36" height="7" rx="3.5"/></g>' +
    '<g fill="#fff6c8" stroke="#6b2a10" stroke-width="2"><circle cx="24" cy="20.5" r="5"/><circle cx="40" cy="32.5" r="5"/><circle cx="28" cy="44.5" r="5"/></g></svg>');
  var TITLE_SONG = 'main';
  function playIntro(mode, onContinue) {
    if (!window.CampaignIntro) { if (mode === 'continue' && onContinue) onContinue(); return null; }
    var M = window.SiegelingsHubMusic;
    if (M && M.setContext) { try { M.setContext('campaign-title', [TITLE_SONG], 'Rally of the Realms'); state.titleSong = true; } catch (e) { /* no music */ } }
    state.titleOn = true;
    if (mode === 'new') state.recap = [];
    // The centre FAB opens the Adventure options for the whole intro (title, welcome, prologue); applyRun hands it back.
    state.introFab = true;
    if (state.nav) state.nav.setFabFace({ mode: 'icon', src: TITLE_OPTIONS_FACE, alt: '', label: 'Adventure options' });
    state.intro = window.CampaignIntro.play(function (result) {
      state.intro = null;
      // The prologue's opening line was painted under the intro; it is said now, so it joins the Recap.
      if (result !== 'continue' && !state.run) logPrologueLine();
      if (result === 'continue' && onContinue) onContinue();
    }, {
      mode: mode,
      onTitleEnd: function () {
        state.titleOn = false;
        if (menuOpen()) closeMenu();
      },
      onLine: function (said) { recapAdd(said.section, said.speaker, said.line); },
      onRecap: toggleRecap,
      paused: menuOpen,
      onResume: closeMenu
    });
    return state.intro;
  }
  /** True from the title until a run is loaded: the title, Maddi's welcome and the Old South Road prologue. */
  function introOn() {
    return !!state.titleOn || (!state.run && (!!state.intro || document.body.dataset.screen === 'start'));
  }
  /** Once a run is loaded, the FAB goes back to the Siegelings face (the SiegelinQ menu). */
  function endIntroFab() {
    if (!state.introFab) return;
    state.introFab = false;
    if (state.nav) state.nav.setFabFace({ mode: 'siegelings', animate: true });
  }

  /* Recap: every line said in the intro, in order, as a log in the options tray. The left flank of the intro's
     dock opens it (and closes it again). Godot: an Array of Dictionaries on the campaign scene, drawn into the
     tray's ScrollContainer as dialogue cards. */
  function recapAdd(section, speaker, line) {
    if (!line) return;
    state.recap = state.recap || [];
    var last = state.recap[state.recap.length - 1];
    if (last && last.line === line && last.speaker === speaker) return;
    state.recap.push({ section: section, speaker: speaker || '', line: line });
    if (menuOpen() && state.menuPanel === 'recap') menuPanel('recap');
  }
  /** The prologue line on screen, into the Recap (repeats are skipped, so it is safe to call on every paint). */
  function logPrologueLine() {
    var step = state.prologue, copy = PROLOGUE[step];
    if (!copy) return;
    var knightBeat = step === 'affinity' || step === 'invite';
    recapAdd('The Old South Road', knightBeat ? affinityKnight().name : copy[0], knightBeat ? affinityLine(step) : copy[1]);
  }
  function toggleRecap() {
    if (menuOpen() && state.menuPanel === 'recap') { closeMenu(); return; }
    if (menuOpen()) { menuPanel('recap'); return; }
    openMenu('recap');
  }
  function recapPanel() {
    var log = state.recap || [];
    if (!log.length) return '<p class="cm-recap-empty">Nothing has been said yet. Every line of the story lands here as it is spoken.</p>';
    var html = '<ol class="cm-recap">', section = null, chapter = 0;
    log.forEach(function (e, i) {
      if (e.section !== section) {
        section = e.section;
        chapter += 1;
        html += '<li class="cm-recap-chapter"><span>Part ' + chapter + '</span><b>' + esc(section) + '</b></li>';
      }
      var latest = i === log.length - 1;
      html += '<li class="cm-recap-entry' + (e.speaker ? '' : ' is-story') + (latest ? ' is-latest' : '') + '">' +
        '<b class="cm-recap-who">' + esc(e.speaker || 'Story') + '</b>' +
        '<p>' + esc(e.line) + '</p>' +
        '<i class="cm-recap-no" aria-hidden="true">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</i>' +
        (latest ? '<em class="cm-recap-now">Now</em>' : '') + '</li>';
    });
    return html + '</ol>';
  }

  /** Once Bob is out walking, the title's song plays to its end and then hands over to the soundtrack. */
  function releaseTitleSong() {
    if (!state.titleSong) return;
    state.titleSong = false;
    var M = window.SiegelingsHubMusic;
    if (!M || !M.clearContext) return;
    function release() {
      try { if ((M.state() || {}).scene === 'campaign-title') M.clearContext(); } catch (e) { /* no music */ }
    }
    var audio = M.element && M.element();
    if (audio && !audio.paused) audio.addEventListener('ended', function () { setTimeout(release, 0); }, { once: true });
    else release();
  }

  /* The opening, one beat per tap: [speaker ('' = narration), line, button].
     Four SiegeKnights subdue the raiders and open the cages. The freed Siegelings
     turn to Bob and one comes to him: the starter he picks. The Knight of its
     element feels the shared affinity and invites him to their Land, which is the
     opening quest (CampaignService#start, run.opening). The other three bond with
     the Knights of their elements and leave with them (depart).
     The last two beats are spoken by that Knight (AFFINITY_KNIGHT). */
  var PROLOGUE_ORDER = ['approach', 'ambush', 'secured', 'shy', 'choose', 'affinity', 'invite', 'depart', 'arrive'];
  var PROLOGUE = {
    approach: ['Squire Bob', 'The road to Sanctuary City is blocked. Four SiegeKnights up ahead, and raiders hauling caged Siegelings!', 'Approach'],
    ambush: ['Pyla', 'Drop those cages, raiders! Tweeg, take the left. Glacia, freeze their boots. Airek, with me!', 'Watch them fight'],
    secured: ['Ser Airek', 'That is the last of them, bound and beaten. Open the cages. Gently, now, they have had a fright.', 'Free the captives'],
    shy: ['', 'The cages fall open. Four small Siegelings tumble out, look past the Knights, and turn toward you, the quiet squire at the back.', 'Kneel down'],
    choose: ['Glacia', 'Gently, Squire. Hold out your hand. Only one will come to you, so choose the one that calls to you.', 'Reach out'],
    affinity: ['', '', 'An affinity?'],
    invite: ['', '', 'Set out'],
    // The road to the city: the freed Siegelings go home with the Knight of their element, Bob follows the party.
    depart: ['', 'The other three Siegelings each trot to the SiegeKnight who shares their element and bond with them on the spot. Then the party sets off up the road.', 'Follow them'],
    arrive: ['Squire Bob', 'Sanctuary City! The Knights are off to the Arena to register their teams before they head home. Maybe I can catch them in town.', 'Enter the city']
  };
  /** The Knight of each starter element, who speaks the affinity and invite beats. */
  var AFFINITY_KNIGHT = {
    FIRE: { key: 'pyla', name: 'Pyla', land: 'Emberfall', el: 'Fire',
      cheer: 'Ha! Did you see that? {s} went straight to you, Squire! That spark is no accident. You two share a Fire affinity, same as me and my first partner.' },
    EARTH: { key: 'tweeg', name: 'Tweeg', land: 'Rootwild', el: 'Earth',
      cheer: 'Well, look at that. {s} picked you without a second thought. Roots know their own, Squire. You two share an Earth affinity.' },
    ICE: { key: 'glacia', name: 'Glacia', land: 'Frostveil', el: 'Ice',
      cheer: 'Oh! {s} chose you, and it is not even shivering. You two share an Ice affinity, Squire. I have not seen a bond form that fast in years.' },
    WIND: { key: 'ser-airek', name: 'Ser Airek', land: 'Zephyr Reach', el: 'Wind',
      cheer: 'Ha! {s} flew right to you, Squire! The wind does not choose lightly. You two share a Wind affinity.' }
  };
  function affinityKnight() {
    var pick = null;
    ((state.options && state.options.starters) || []).forEach(function (s) { if (s.id === state.selectedStarter) pick = s; });
    return (pick && AFFINITY_KNIGHT[String(pick.element || '').toUpperCase()]) || AFFINITY_KNIGHT.FIRE;
  }
  function affinityLine(step) {
    var k = affinityKnight(), name = starterName(state.selectedStarter);
    if (step === 'affinity') return k.cheer.replace('{s}', name);
    return 'Come find me in ' + k.land + '. Rally more ' + k.el + ' Siegelings on the way, then face me in my stadium. ' +
      'Show me what you and ' + name + ' can do! The others will come home with us.';
  }

  function paintPrologue() {
    var step = state.prologue;
    var copy = PROLOGUE[step];
    $('screenStart').dataset.prologue = step;
    var knightBeat = step === 'affinity' || step === 'invite';
    var knight = knightBeat ? affinityKnight() : null;
    $('cmPrologueSpeaker').textContent = knight ? knight.name : copy[0];
    $('cmPrologueSpeaker').hidden = !(knight || copy[0]);
    var line = knightBeat ? affinityLine(step) : copy[1];
    if ($('cmPrologueLine').textContent !== line) {
      $('cmPrologueLine').textContent = line;
      // Each new line pops its paper card again.
      var card = $('cmPrologueLine').parentNode;
      card.classList.remove('is-pop');
      void card.offsetWidth;
      card.classList.add('is-pop');
    }
    if (!state.intro) logPrologueLine();   // under the intro it is not said yet
    // The Knight who shares the starter's affinity steps forward.
    document.querySelectorAll('.cm-prologue-knight').forEach(function (img) {
      img.classList.toggle('is-affinity', !!knight && img.dataset.knight === knight.key);
    });
    $('cmStarters').hidden = step !== 'choose';
    paintStarterInfo();
    var button = $('cmStartBtn');
    button.textContent = copy[2];
    button.disabled = step === 'choose' && !state.selectedStarter;
  }

  function selectStarter(id) {
    if (state.prologue !== 'choose' || !((state.options && state.options.starters) || []).some(function (s) { return s.id === id; })) return;
    state.selectedStarter = id;
    document.querySelectorAll('[data-starter], [data-captive]').forEach(function (node) {
      var selected = (node.dataset.starter || node.dataset.captive) === id;
      node.classList.toggle('is-on', selected);
      if (node.dataset.starter) node.setAttribute('aria-checked', String(selected));
      // One burst of the element on every tap, even a second tap on the same card.
      if (node.dataset.starter && selected) {
        node.classList.remove('is-burst');
        void node.offsetWidth;
        node.classList.add('is-burst');
      }
    });
    paintPrologue();
  }

  /** The Siegeling walking behind Bob: the SiegelinQ follower, else the starter. */
  function starterFollower(run) {
    var want = run.followerId || run.starterId;
    var pick = null;
    (run.rosterCards || []).forEach(function (c) {
      if (!pick && c.id === want) pick = c;
    });
    if (!pick && run.rosterCards && run.rosterCards[0]) pick = run.rosterCards[0];
    return pick ? {
      id: pick.id, artUrl: pick.artUrl, cardArtMode: pick.cardArtMode,
      rarity: pick.rarity || (pick.card && pick.card.rarity)
    } : null;
  }

  // ---- World map (campaign-paper-map.js draws it; the rules and every request stay here) ----

  var PaperMap = window.CampaignPaperMap;
  function mapOpen() { return !!(PaperMap && PaperMap.isOpen()); }
  function isHub(id) { return id === 'sanctuary' || id === 'wildlands'; }

  function mountWorldMap() {
    if (!PaperMap) return;
    PaperMap.init({
      getRun: function () { return state.run; },
      blocked: function () {
        var run = state.run, screen = document.body.dataset.screen, ow = state.overworld;
        if (!run || !ow || (screen !== 'world' && screen !== 'land') || state.busy || menuOpen() || state.chapterPage || !PaperMap.phaseAllows(run)) return true;
        // Travelling would drop Bob out of the room, and lose a village save, without a word.
        // A cave has a map of its own, so there it opens, and campaign-paper-map.js keeps travel shut until Bob is out.
        if (ow.active && run.interior && !(ow.area && ow.area.cave)) return 'Step outside to read the map.';
        if (state.talk) state.talk.leave();   // opening the map is leaving; a squire who has stopped him keeps it shut
        return !ow.active;   // a talk he cannot leave, a cutscene or an ambush has the stage
      },
      objective: mapObjective,
      where: function () {
        var ow = state.overworld, a = ow && ow.area, p = ow && ow.player;
        if (!a || !p || a.indoor && !a.cave) return null;
        if (window.CampaignWalked) window.CampaignWalked.step(ow.token, a, p.x, p.y);   // the ground under him is on the map he opens
        return { id: a.id, x: p.x / a.width, y: p.y / a.height, px: p.x, py: p.y, facing: p.facing, near: ow.standingNear() };
      },
      flat: function () { return !(state.overworld && state.overworld.hd); },
      travel: function (id) {
        if (state.busy) return Promise.reject(new Error('One moment, then try again.'));
        // The foil's fight is on the way out of the city, by road or by map.
        var tale = state.run.story || {};
        if (tale.sparOpen && state.run.area === 'sanctuary' && !isHub(id)) return Promise.reject(new Error((tale.foil || 'A squire') + ' is waiting outside the south gate. Go to the Wildlands first.'));
        state.busy = true;
        // Realms go through enter-land only: /area takes a realm id without checking its seal.
        return (isHub(id) ? requestArea(id) : requestLand(id)).finally(function () { state.busy = false; });
      },
      arrive: function (id, run) { if (isHub(id)) arriveInArea(id, run); else applyRun(run); },
      dock: syncDock,
      openFan: function () { openMenu('home'); var b = document.querySelector('.cm-fan-btn.is-map'); if (b) b.focus({ preventScroll: true }); },
      onOpen: function () {
        setOverworldActive(false);
        if (state.nav) state.nav.setFabFace({ label: 'Close map' });
      },
      onClose: function () {
        var screen = document.body.dataset.screen;
        setOverworldActive(!menuOpen() && (screen === 'world' || screen === 'land'));
      },
      banner: function (text) { if (state.overworld) state.overworld.setBanner(text); }
    });
    // The site shield, held open over the map, leaves its own label on the button when it shuts.
    if (state.nav) new MutationObserver(function () {
      if (mapOpen() && !state.nav.isShieldOpen()) state.nav.setFabFace({ label: 'Close map' });
    }).observe(state.nav.element, { attributes: true, attributeFilter: ['data-state'] });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'm' && ev.key !== 'M' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var el = ev.target;
      if (state.nav && state.nav.isShieldOpen()) return;
      if (el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName))) return;
      if (mapOpen()) PaperMap.close(); else PaperMap.open();
    });
  }

  /**
   * Where the story points next, from the same facts as the Quests tray: { id, text }, or no id when the choice is the
   * player's. The map lights that place, so this never guesses.
   */
  function mapObjective(run) {
    var story = run.story || {}, lands = run.lands || [], sigils = run.sigils || [], op = run.opening;
    function land(id) { return lands.filter(function (l) { return l.id === id; })[0] || {}; }
    function sigil(id) { return sigils.filter(function (x) { return x.landId === id; })[0] || {}; }
    if (story.questOneComplete) {
      var outer = (story.outerKnight || {}).name || 'your Outer Knight';
      if (story.outerNext === 'TRAINING') return { id: 'wildlands', text: 'Drive the raiders out of the Wildlands caves (' + (story.trainingCaves || 0) + '/' + (story.trainingCavesNeeded || 2) + ').' };
      if (story.outerNext === 'MEET') return { id: 'sanctuary', spot: 'fountain', text: 'Meet ' + outer + ' by the Sanctuary fountain.' };
      if (story.outerNext === 'SIEGE' || story.outerNext === 'ARENA') return { id: 'sanctuary', text: 'Pass the Outer trials in Sanctuary City (' + (story.outerTrials || 0) + '/' + ((story.outerTrialList || []).length || 4) + ').' };
      if (story.outerNext === 'CEREMONY') return { id: 'sanctuary', spot: 'arena', text: 'Your knighting awaits at the Sanctuary Arena.' };
      // Every Act 2 beat is held in Sanctuary City (CampaignService.advanceAct2).
      if (story.actOneComplete && (story.act2 || {}).next && story.act2.next !== 'DONE') return { id: 'sanctuary', text: 'Your next chapter waits in Sanctuary City.' };
      return run.akharUnlocked ? { id: 'sanctuary', text: 'Challenge Raidlord Akhar from the Sanctuary.' } : null;
    }
    if (op && !land(op.landId).rallied) return { id: op.landId, text: openingText(run, op, land(op.landId)) };
    if (story.ceremonyReady && KNIGHT_NAMES[story.homeLandId]) return { id: story.homeLandId, text: 'Bring your four Sigils to ' + knightName(story.homeLandId) + ' in ' + land(story.homeLandId).name + '.' };
    var core = Object.keys(KNIGHT_NAMES), held = core.filter(function (id) { return sigil(id).earned; }).length;
    var show = core.filter(function (id) { return id !== story.homeLandId && sigil(id).earned && (story.knightingsSeen || []).indexOf(id) < 0; });
    if (show.length === 1) return { id: show[0], text: 'Show ' + knightName(show[0]) + ' your Sigil in ' + land(show[0]).name + '.' };
    var temples = core.filter(function (id) { return land(id).rallied && !sigil(id).earned; });
    if (temples.length === 1) return { id: temples[0], text: 'Take on ' + (sigil(temples[0]).templeName || 'the Legendary Temple') + ' in ' + land(temples[0]).name + '.' };
    return { id: null, text: 'Earn the four core Sigils (' + held + '/4). Choose your next realm.' };
  }

  /**
   * The side goal of the first visit to Sanctuary City: the four Knights are about town until Bob leaves (the server lets
   * the rest go then). Nothing waits on it. { met, of, text }, or null.
   */
  function knightsToFind(run) {
    var left = (run.cityKnights || []).length, of = run.cityKnightsTotal || 4;
    if (!left || run.area !== 'sanctuary') return null;
    return { met: of - left, of: of, text: 'They are about Sanctuary City until you leave: one by the Arena, three in the shops (' + (of - left) + '/' + of + ').' };
  }

  /** The opening quest in words, shared by the Quests tray and the world map. */
  function openingText(run, op, opLand) {
    var target = op.rallyTarget || 2, have = Math.min(openingRallied(run, op), target);
    var elName = op.element.charAt(0) + op.element.slice(1).toLowerCase();
    return opLand.rallied ? 'You beat ' + op.knight + ' in ' + op.landName + '.'
      : have < target ? 'Travel to ' + op.landName + ' and rally ' + target + ' more ' + elName + ' Siegelings (' + have + '/' + target + ').'
      : !opLand.rivalCleared ? 'Beat ' + op.landName + '’s rival at the Rival Arena.'
      : 'Challenge ' + op.knight + ' in ' + op.landName + '.';
  }
  function openingRallied(run, op) {
    return (run.rosterCards || []).filter(function (c) { return c.id !== run.starterFormId && String(c.element || '').toUpperCase() === op.element; }).length;
  }

  // Campaign duels use the Battle Table. Roaming encounters use Siege.
  // Cover the map the instant a fight starts: the API call and page load used to leave a frozen, stuttering 3D scene.
  var BT = window.SiegelingsBattleTransition;
  function coverBattle(kind, foe) {
    if (!BT) return;
    if (state.overworld && state.overworld.setActive) { try { setOverworldActive(false); } catch (e) {} }
    BT.show({ kind: kind, foe: foe, prewarm: kind === 'arena' ? '/play?campaign=1' : '/siege?campaign=1' });
  }
  function uncoverBattle() { if (BT) BT.hide(); }
  function leaveFor(url) {
    if (BT) BT.finish();
    // Two frames so the full bar and the cover are painted before the page tears the scene down.
    requestAnimationFrame(function () { requestAnimationFrame(function () { window.location.href = url; }); });
  }
  window.addEventListener('pageshow', function (e) { if (e.persisted) uncoverBattle(); });

  function startArena(body) {
    coverBattle('arena', body && body.label);
    return api('/api/campaign/arena/start', { method: 'POST', body: Object.assign({}, body, { stand: undefined }) }).then(function (data) {
      if (!data.soloToken) throw new Error('No battle token.');
      rememberBattleLocation('', body && body.stand);
      goToArena(data.soloToken);
    }).catch(function (e) { uncoverBattle(); throw e; });
  }

  var BATTLE_LOCATION_KEY = 'sieglingsAdventureBattleLocation';

  // kind: 'spar' for the foil's friendly Siege, whose return reopens the talk with the foil (sparReturn).
  // stand: where he should be put down instead of where he stands now.
  function rememberBattleLocation(kind, stand) {
    var ow = state.overworld;
    if (!ow) return;
    var position = ow.snapshot();
    try {
      sessionStorage.setItem(BATTLE_LOCATION_KEY, JSON.stringify({
        token: state.run.token, area: position.area, player: stand || position.player, kind: kind || '', at: Date.now()
      }));
    } catch (e) {}
  }

  /* Coming back from a battle this run started in this tab (Return to Adventure): the page skips the title and
     drops Bob back where he stood. A note older than a few hours is a stale tab, and gets the title as usual. */
  var BATTLE_RETURN_MAX_MS = 3 * 60 * 60 * 1000;
  function returningFromBattle(token) {
    try {
      var saved = JSON.parse(sessionStorage.getItem(BATTLE_LOCATION_KEY));
      return !!(saved && token && saved.token === token && Date.now() - (saved.at || 0) < BATTLE_RETURN_MAX_MS);
    } catch (e) { return false; }
  }

  function battleArrival(run) {
    try {
      var saved = JSON.parse(sessionStorage.getItem(BATTLE_LOCATION_KEY));
      if (saved && saved.token === run.token) {
        sessionStorage.removeItem(BATTLE_LOCATION_KEY);
        if (saved.kind === 'spar') state.sparReturn = true;
        if (saved.area === (run.interior || run.area)) return saved.player;
      }
    } catch (e) {}
    return null;
  }

  function startWildBattle(cardId) {
    coverBattle('wild');
    return api('/api/campaign/wild/start', { method: 'POST', body: { cardId: cardId, area: state.run.area } }).then(function (run) {
      rememberBattleLocation();
      applyRun(run);
      leaveFor('/siege?campaign=1');
    }).catch(function (e) { uncoverBattle(); throw e; });
  }

  /**
   * A raider springs an ambush (in a cave, or now and then on the open Wildlands): the ambush plays (flash, letterbox,
   * stamp, the raider leaping down in front of Bob), then Bob and the raider talk. Most raiders (7 in 10) want a Siege,
   * three against three the old way; the rest want an Arena duel, a strategic challenge. Their talk says which, and the
   * fight that follows is the one they asked for. A raider Bob has beaten before keeps it short: a quick card, one line,
   * one button. Godot: an AnimationPlayer intro, then the dialogue scene.
   */
  function raiderAmbush(actor) {
    if (state.busy || menuOpen() || mapOpen()) return false;   // the map keeps the camp armed and tries again
    var ow = state.overworld, pref = Math.random() < 0.7 ? 'siege' : 'arena';
    if (ow.clearInput) ow.clearInput();
    setOverworldActive(false);
    state.busy = true;
    if (ow.showAmbusher) ow.showAmbusher(actor);
    playAmbushIntro(pref, actor.beaten, function () {
      state.busy = false;
      // Its own memory by place: beaten here, been here, or a new raider, who skips the speech once Bob has heard one like it.
      var book = talkBook(), at = 'raider@' + (actor.ambushPoint || (state.run && state.run.interior) || 'road'), heard = book['raider-' + pref];
      var tree = 'raider-' + (actor.beaten ? 'again-' : book[at] ? 'back-' : heard ? 'new-' : '') + pref;
      book[at] = book[at] || { n: 0, told: {}, met: {} };
      talkTo(tree, actor, function () {
        if (pref === 'siege') busy(function () { return startRaiderSiege(actor.ambushPoint); });
        else openPreBattle({ kind: 'ambush', ambushPoint: actor.ambushPoint || undefined }, 'the raider');
      }, { must: true, starter: starterName(state.run && state.run.starterId) }, function (act) {
        if ((act !== 'battle' || pref === 'arena') && ow.hideAmbusher) ow.hideAmbusher();
      });
    });
    return true;
  }

  /** The ambush card: a flash, letterbox bars, and an AMBUSH! stamp with the raider's face and what they want. */
  function playAmbushIntro(pref, again, done) {
    var el = document.createElement('div');
    el.className = 'cm-ambush' + (again ? ' is-again' : '');
    el.setAttribute('data-pref', pref);
    el.setAttribute('role', 'alert');
    el.innerHTML = '<i class="cm-amb-flash"></i><i class="cm-amb-bar is-top"></i><i class="cm-amb-bar is-bottom"></i>' +
      '<div class="cm-amb-stamp"><img src="/img/sprites/raider/portrait.webp" alt="" decoding="async">' +
      '<b>Ambush!</b><small>' + (again ? 'The raider is back' : pref === 'siege' ? 'A raider wants a Siege, the old way' : 'A raider wants an Arena duel') + '</small></div>';
    document.body.appendChild(el);
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () { el.classList.add('is-out'); }, again ? 650 : reduced ? 900 : 1700);
    setTimeout(function () { el.remove(); done(); }, again ? 850 : reduced ? 1100 : 2050);
  }

  /** A Siege raider's fight: their three-a-side pack in the Siege screen (nothing to catch, loot on a win). */
  function startRaiderSiege(ambushPoint) {
    coverBattle('wild', 'the raider');
    return api('/api/campaign/raider/start', { method: 'POST', body: ambushPoint ? { ambushPoint: ambushPoint } : {} }).then(function (run) {
      rememberBattleLocation();
      applyRun(run);
      leaveFor('/siege?campaign=1');
    }).catch(function (e) {
      uncoverBattle();
      var ow = state.overworld;
      if (ow && ow.hideAmbusher) ow.hideAmbusher();
      setOverworldActive(!menuOpen());
      throw e;
    });
  }

  function engageWild(actor, ambush) {
    if (state.busy) return;
    var map = state.overworld;
    setOverworldActive(false);
    if (ambush) map.setBanner('A wild ' + actor.label + ' appeared!');
    busy(function () {
      return startWildBattle(actor.cardId).catch(function (error) {
        map.setBanner(state.run.lastMessage);
        if (!menuOpen() && !mapOpen()) setOverworldActive(true);
        throw error;
      });
    });
  }

  function requestLand(landId) {
    return api('/api/campaign/enter-land', { method: 'POST', body: { landId: landId } });
  }
  function requestArea(area) {
    return api('/api/campaign/area', { method: 'POST', body: { area: area } });
  }

  function travelToLand(landId) {
    return requestLand(landId).then(applyRun);
  }

  function walkToArea(area) {
    return requestArea(area).then(function (run) { arriveInArea(area, run); });
  }

  /** Bob steps into the Wildlands at the gate he came from. */
  function arriveInArea(area, run) {
    var from = state.run.area;
    var gates = { ice: { x: 2500, y: 470 }, wind: { x: 530, y: 2100 }, fire: { x: 4470, y: 2100 }, earth: { x: 4000, y: 3520 } };
    // Back through Sanctuary's gate he stands inside it, out of its reach; the first arrival uses the map's own start.
    state.arrival = area === 'wildlands' ? gates[from] : area === 'sanctuary' && from !== 'sanctuary' ? window.CampaignAdventureMap.sanctuaryGate : null;
    state.gateExit = area === 'wildlands' && from === 'sanctuary';
    applyRun(run);
  }

  function visitRoom(roomId) {
    var inside = state.run.interior;
    // A hamlet's house opens off the hamlet, which is itself a room: leaving one puts Bob back on its step there.
    var leaving = inside && (CampaignRooms.villageDoor(inside) || CampaignRooms.doors[inside] ||
      window.CampaignAdventureMap.cityDoors(state.run).concat(window.CampaignAdventureMap.homesOf(state.run.area)).find(function (door) { return door.roomId === inside; }));
    setOverworldActive(false);
    busy(function () {
      return api('/api/campaign/room', { method: 'POST', body: { roomId: roomId } }).then(function (run) {
        var outside = leaving && (leaving.inRoom ? run.interior === leaving.inRoom : !run.interior);
        if (outside) state.arrival = {
          x: leaving.x, y: leaving.y + (leaving.village ? 56 : leaving.house ? 16 : 28), atlas: 1
        };
        applyRun(run);
        if (outside && state.overworld && state.overworld.comeOut) state.overworld.comeOut(leaving);
      }).catch(function (error) {
        if (state.overworld && state.overworld.backOut) state.overworld.backOut();
        setOverworldActive(true);
        throw error;
      });
    });
  }

  function updatePlace(path, payload, panel) {
    busy(function () {
      return api(path, { method: 'POST', body: payload }).then(function (run) {
        // One surface owns each receipt: the map bubble, an inline room result, or a menu toast.
        var inMenu = !!(panel && menuOpen() && state.menuPanel === panel);
        toast(null);
        applyRun(run, { showBanner: !inMenu, repeatBanner: !inMenu });
        if (inMenu) {
          menuPanel(panel);
          if (panel.indexOf('room:') === 0 && run.lastMessage) {
            var receipt = document.createElement('p');
            receipt.className = 'cm-room-result';
            receipt.setAttribute('role', 'status');
            receipt.textContent = run.lastMessage;
            $('cmMenuBody').prepend(receipt);
            return;
          }
        }
        if (inMenu) toast(run.lastMessage);
      });
    });
  }

  /**
   * An elemental well: its wild guardians are fought in the Siege, and the first win wakes it.
   */
  function challengeWell(actor) {
    setOverworldActive(false);
    busy(function () {
      coverBattle('wild', 'the well’s guardians');
      return api('/api/campaign/well', { method: 'POST', body: { wellId: actor.wellId } }).then(function (run) {
        rememberBattleLocation();
        applyRun(run);
        leaveFor('/siege?campaign=1');
      }).catch(function (e) {
        uncoverBattle();
        setOverworldActive(!menuOpen());
        throw e;
      });
    });
  }

  // Sights found while walking: collected for a moment and sent in one call. Bob keeps walking, so only the purse and
  // the message change; the map is not rebuilt.
  var sightQueue = [], sightTimer = 0;
  function findSights(ids) {
    sightQueue = sightQueue.concat(ids);
    clearTimeout(sightTimer);
    sightTimer = setTimeout(sendSights, 700);
  }
  function sendSights() {
    if (!sightQueue.length || !state.run) return;
    if (state.busy) { sightTimer = setTimeout(sendSights, 1500); return; }
    var ids = sightQueue.splice(0), token = state.run.token;
    api('/api/campaign/sights', { method: 'POST', body: { ids: ids } }).then(function (fresh) {
      var run = state.run, ow = state.overworld;
      if (!run || run.token !== token || !fresh || (fresh.sights || []).length <= (run.sights || []).length) return;
      run.sights = fresh.sights; run.gold = fresh.gold; run.journal = fresh.journal || run.journal;
      $('cmGold').textContent = '◎ ' + (run.gold || 0);
      if (PaperMap) PaperMap.sync(run);
      if (ow) ow.noteReceipt(run, fresh.lastMessage);
    }).catch(function () { /* found again on the next visit */ });
  }

  // What Bob makes of a corner of a realm city: the kind of corner, then the realm's own element. No names, no story.
  var LOOK_LINES = {
    yard: ['Tools by the door, washing on the line. Somebody works hard here.', 'A tidy yard. The path is worn smooth by a hundred small errands.'],
    stone: ['Old stones, older than the houses. They are warm to the touch.', 'The marks are worn, but the element still runs through them.']
  };
  var LOOK_REALM = {
    fire: 'Heat rises between the stones, and the ground glows a little with every breath.', ice: 'Frost creeps along the cracks and rings when you tap it.',
    wind: 'The air never quite settles here. It tugs at your cloak and lets go.', earth: 'Roots push up through the paving, slow and strong.',
    water: 'You can hear water moving under the street.', metal: 'Everything hums, like a bell just after it is struck.', electric: 'The hair on your arms stands up.',
    poison: 'Something bubbles under the grate. Better not lean too close.', light: 'Even the shadows look bright here.', shadow: 'Your own shadow seems to arrive a moment late.',
    psychic: 'For a second you are sure you have stood here before.', undead: 'The mist parts for you, then closes behind.'
  };
  function lookOver(actor) {
    var ow = state.overworld, lines = LOOK_LINES[actor.look] || LOOK_LINES.yard, n = actor.sightId.charCodeAt(actor.sightId.length - 1);
    ow.setBanner(lines[n % lines.length] + ' ' + (LOOK_REALM[actor.landId] || ''));
    if (!actor.seen) { actor.seen = true; findSights([actor.sightId]); }
  }

  function handleOverworldAct(act, actor) {
    if (act === 'sights') { findSights(actor.found.map(function (s) { return s.id; })); return; }
    if (state.busy) return false;
    if (act === 'enter-room' || act === 'leave-room') {
      if (act === 'enter-room' && state.overworld && state.overworld.goIn) state.overworld.goIn(actor, function () { visitRoom(actor.roomId); });
      else visitRoom(act === 'enter-room' ? actor.roomId : null);
    } else if (act === 'home-note') {
      talkTo(actor.tree, actor, null, { who: actor.roomId });
    } else if (act === 'room-keeper' && actor.tree) {   // at home on one of a town's blocks
      talkTo(actor.tree, actor, null, { who: actor.roomId, speaker: actor.speaker, role: actor.role, portraitSprite: actor.sprite });
    } else if (act === 'room-keeper') {
      if (actor.kind) {
        talkTo(actor.kind === 'home' ? actor.roomId : 'city-' + actor.kind, actor, null,
          { who: actor.roomId, speaker: actor.speaker, role: actor.role, portraitSprite: actor.sprite });
      } else talkTo(window.CampaignDialogue && window.CampaignDialogue.roomKeepers[actor.roomId], actor, null);
    } else if (act === 'quest-find') {
      updatePlace('/api/campaign/quest', { id: actor.questId, action: 'inspect' });
    } else if (act === 'exit' || act === 'woods') {
      busy(function () { return walkToArea(act === 'exit' ? 'sanctuary' : 'wildlands'); });
    } else if (act === 'realms') {
      if (PaperMap) PaperMap.open();
    } else if (act === 'travel' && actor.landId) {
      busy(function () { return travelToLand(actor.landId); });
    } else if (act === 'wild-foe' || act === 'wild-ambush') {
      engageWild(actor, act === 'wild-ambush');
    } else if (act === 'preset') {
      openPresetFrom();
    } else if (act === 'challenger' && actor && actor.challenger) {
      var c = actor.challenger, lead = c.members[0], partner = c.members[1];
      talkTo('optional-challenger', actor, function () {
        openPreBattle({ kind: 'challenger', challengerId: c.id, label: c.name,
          intro: partner ? '/img/sprites/challengers/' + c.id + '.webp' : null }, c.name);
      }, { who: 'challenger-' + c.id, speaker: lead.name, opening: lead.line, duo: !!partner, role: partner ? 'Duo duel' : 'Friendly duel',
        partner: partner ? partner.name : '', followup: partner ? partner.line : '',
        cleared: c.cleared, firstSolo: !partner && !c.cleared, repeatSolo: !partner && c.cleared });
    } else if (act === 'road-rival') {
      var fightRival = function () { openPreBattle({ kind: 'rival', roadLandId: actor.landId, stand: standBack(actor) }, actor.label); };
      var story = window.CampaignStory, rival = story && story.RIVALS[actor.person];
      if (!rival) { fightRival(); return; }
      if (metSquire(rival.id)) { squareUp(actor, 'road-' + rival.id, fightRival); return; }
      // A first chat with the rival squire; "Let's battle!" starts the road duel.
      var foil = story.foilFor(state.run && state.run.starterElement), tale = (state.run && state.run.story) || {};
      talkTo('road-' + rival.id, actor, fightRival, { must: true, starter: starterName(state.run && state.run.starterId), foil: !!(foil && foil.id === rival.id),
        sparred: !!tale.sparDone && !(foil && foil.id === rival.id), foilName: tale.foil || '' },
        function (act) { if (act !== 'battle') squareUp(actor, 'road-' + rival.id, fightRival); });
    } else if (act === 'spar-rival') {
      talkToFoil(actor);
    } else if (act === 'knighted') {
      talkTo('new-knight', actor, null, { who: 'knighted-' + actor.label, speaker: actor.label, role: actor.sub, knight: knightName(state.run && state.run.area) });
    } else if (act === 'talk' && knightingScene()) {
      playKnighting(actor, knightingScene());
    } else if (act === 'talk' || act === 'knight' || act === 'rival') {
      talkTo(act === 'rival' ? 'squire-bob' : actor.person, actor, function () { openPreBattle({ kind: act }, actor.label); });
    } else if (act === 'cave-ambush' || act === 'raider-ambush') {
      return raiderAmbush(actor);
    } else if (act === 'well') {
      challengeWell(actor);
    } else if (act === 'look') {
      lookOver(actor);
    } else if (act === 'cave-chest') {
      updatePlace('/api/campaign/cave/loot', { chestId: actor.chestId });
    } else if (act === 'village-rest' || act === 'village-save') {
      updatePlace('/api/campaign/village/point', { action: act === 'village-rest' ? 'rest' : 'save' });
    } else if (act === 'villager') {
      var D = window.CampaignDialogue;
      if (actor.folk && D && D.folk[actor.folk]) talkTo('passer-by', actor, null, { who: 'street-' + actor.folk, line: D.folkLine(actor.folk, talkBook()) });
      else talkTo(actor.person, actor, null, { village: !!actor.roomId });
    } else if (act === 'city-knight') {
      talkToCityKnight(actor);
    } else if (act === 'legendary') {
      openPreBattle({ kind: act }, actor.label);
    } else if (act === 'temple' || act === 'temple-shut') {
      enterTemple();
    } else if (act === 'outer-knight') {
      talkToOuterKnight(actor);
    } else if (act === 'ceremony') {
      playFinale();
    } else if (act === 'act2-arena') {
      act2Arena();
    }
  }

  // ---- Act 1 story (docs/STORYBOARD.md 1.3-1.8): the foil's friendly Siege and the knighting reveals ----

  var KNIGHT_NAMES = { fire: 'Lady Pyla', earth: 'Tweeg', ice: 'Glacia', wind: 'Ser Airek' };
  var KNIGHT_SPRITE = { fire: 'pyla', earth: 'tweeg', ice: 'glacia', wind: 'ser-airek' };
  function knightName(landId) { return KNIGHT_NAMES[landId] || 'the SiegeKnight'; }

  /** The foil at the Sanctuary gate: a friendly chat, then "Ready!" starts Bob's first battle, a Siege. */
  function talkToFoil(actor) {
    if (metSquire(actor.person)) { squareUp(actor, 'spar-' + actor.person, startSpar); return; }
    talkTo('spar-' + actor.person, actor, startSpar, { must: true, starter: starterName(state.run && state.run.starterId) },
      function (act) { if (act !== 'battle') squareUp(actor, 'spar-' + actor.person, startSpar); });
  }

  function startSpar() {
    var map = state.overworld;
    setOverworldActive(false);
    busy(function () {
      coverBattle('wild', (state.run.story && state.run.story.foil) || 'your rival');
      return api('/api/campaign/spar', { method: 'POST', body: {} }).then(function (run) {
        rememberBattleLocation('spar');
        applyRun(run);
        leaveFor('/siege?campaign=1');
      }).catch(function (error) {
        uncoverBattle();
        if (map) map.setBanner(error.message || 'Not now.');
        if (!menuOpen()) setOverworldActive(true);
        throw error;
      });
    });
  }

  /** The short way to a squire's fight, for one Bob has met. Escape shuts any talk, so this one simply starts again. */
  function squareUp(actor, tree, fight) {
    var t = window.CampaignDialogue && window.CampaignDialogue.trees[tree];
    talkTo('squire-again', actor, fight, { must: true, who: actor.person + '@again', speaker: t && t.speaker, role: t && t.role }, function (act) { if (act !== 'battle') squareUp(actor, tree, fight); });
  }
  /** Whether Bob has already heard this squire's whole hello in this campaign. */
  function metSquire(id) { var me = talkBook()[id]; return !!(me && me.n); }
  /** Where Bob stands after a road duel: on the side he came from, just out of the squire's sight, so a loss does not carry him past. */
  function standBack(actor) {
    var ow = state.overworld, p = ow.player, d = Math.hypot(p.x - actor.x, p.y - actor.y) || 1, far = window.CampaignAdventureMap.sentryReach + 70;
    return { x: actor.x + (p.x - actor.x) / d * far, y: actor.y + (p.y - actor.y) / d * far, facing: p.facing, atlas: 1 };
  }

  /** Walking out of the Sanctuary gate while the foil waits there: they stop Bob, on every way out until they are beaten. */
  function greetFoilAtGate() {
    var story = state.run && state.run.story, ow = state.overworld;
    if (!story || !story.sparOpen || !ow || !ow.area) return;
    var foil = (ow.area.actors || []).filter(function (a) { return a.act === 'spar-rival'; })[0];
    if (!foil) return;
    ow.setBanner(foil.label + ': “Hey! Bob! Over here!”');
    if (ow.clearInput) ow.clearInput();
    setOverworldActive(false);   // nobody walks off while being called
    setTimeout(function call() {
      if (document.body.dataset.screen !== 'world' || (state.run && state.run.area) !== 'wildlands') return;
      if (state.busy || menuOpen() || mapOpen()) { setTimeout(call, 400); return; }
      talkToFoil(foil);
    }, 900);
  }

  /**
   * Back from the foil's friendly Siege: Bob is still at the gate, talking to them. The foil's own words come from the
   * server (finishSpar's lastMessage). A loss offers a rematch or the way back inside: the road stays shut until they are beaten.
   */
  function sparReturn(run) {
    if (!state.sparReturn) return false;
    state.sparReturn = false;
    var story = run.story || {}, S = window.CampaignStory, foil = S && S.rivalByName(story.foil);
    if (!foil || run.area !== 'wildlands' || run.interior) return false;
    var won = !!story.sparDone, name = story.foil;
    var line = run.lastMessage && run.lastMessage.indexOf(name) === 0 ? run.lastMessage
      : (won ? name + ' grins. “You can really fight!”' : name + ' helps you up. “Again whenever you are ready.”');
    if (state.overworld && state.overworld.clearInput) state.overworld.clearInput();
    // The map loads with the foil's line in Bob's bubble too; the talk below says it, once.
    if (state.overworld && state.overworld.hideSay) state.overworld.hideSay();
    var D = window.CampaignDialogue, sparTree = D && D.trees['spar-' + foil.id];
    talkTo('spar-after', { person: foil.id }, won ? null : startSpar,
      { speaker: name, role: (sparTree && sparTree.role) || 'Squire', line: line, won: won, lost: !won, must: !won },
      function (act) { if (!won && act !== 'battle') busy(function () { return walkToArea('sanctuary'); }); });
    return true;
  }

  /** What talking to this Land's Knight plays now: 'reveal', 'ceremony', 'early' or null (an ordinary talk). */
  function knightingScene() {
    var run = state.run || {}, story = run.story, land = run.currentLand, id = run.area;
    if (!story || !land || !land.sigilEarned || !KNIGHT_NAMES[id] || !window.CampaignCutscene || !window.CampaignStory) return null;
    if (id !== story.homeLandId) return (story.knightingsSeen || []).indexOf(id) >= 0 ? null : 'reveal';
    if (story.ceremonyReady) return 'ceremony';
    if (story.questOneComplete) return null;
    return state.earlySeen === id ? null : 'early';
  }

  /**
   * Bob shows a Knight their realm's Sigil. Another Knight has already knighted the rival beside them; Bob's own
   * Knight is last, and knights the foil as he arrives, then sends him to an Outer Knight: the end of Quest 1.
   * The lines are data (CampaignStory.REVEAL); the server records the reveal (/api/campaign/show-sigil).
   */
  function playKnighting(actor, kind) {
    var run = state.run, story = run.story || {}, id = run.area, S = window.CampaignStory, R = S.REVEAL;
    var knighted = (story.knighted || {})[id], rival = S.rivalByName(knighted);
    var outer = story.outerKnight || {}, land = run.currentLand || {};
    var starter = ((state.options && state.options.starters) || []).filter(function (s) { return s.id === run.starterId; })[0] || {};
    var titleCase = function (t) { t = String(t || '').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
    var ctx = {
      knight: knightName(id), squire: knighted || 'a squire', foil: story.foil || 'your rival', realm: land.name || id,
      starter: starterName(run.starterId), starterEl: titleCase(starter.element || run.starterElement),
      outer: outer.name || 'an Outer Knight', outerEl: titleCase(outer.element)
    };
    var sprite = function (k) { return '/img/sprites/' + k + '/stage.webp'; };
    var cast = {
      bob: { name: 'Squire Bob', img: sprite('squire-bob') },
      knight: { name: ctx.knight, img: sprite(KNIGHT_SPRITE[id]) }
    };
    if (rival) cast.squire = cast.foil = { name: rival.name, actions: '/img/sprites/' + rival.id + '/actions.webp' };
    var opts = { backdrop: '/img/lands/thumbs/' + id + '.webp', ctx: ctx, cast: cast, left: ['bob'], label: 'The knighting of ' + ctx.squire };
    if (kind === 'reveal') {
      opts.right = ['knight', 'squire'];
      opts.lines = R.other;
    } else if (kind === 'early') {
      opts.right = ['knight'];
      opts.lines = [{ who: 'knight', say: R.early }];
    } else {
      cast.outer = { name: ctx.outer, img: outer.artUrl || sprite('squire-bob'), card: !!outer.artUrl, late: true };
      opts.right = ['knight', 'foil'];
      opts.left = ['bob', 'outer'];
      opts.lines = R.ceremony;
      opts.end = { kicker: 'Quest 1 complete', title: 'Squire to ' + ctx.outer,
        sub: 'Your training with ' + ctx.outer + ' is the next chapter, still to come. Until then the realms are yours: explore, catch Siegelings and battle.',
        button: 'Keep exploring' };
    }
    setOverworldActive(false);
    if (kind === 'early') state.earlySeen = id;
    var server = kind === 'early' ? Promise.resolve(null)
      : api('/api/campaign/show-sigil', { method: 'POST', body: {} }).catch(function (e) { toast(e.message); return null; });
    window.CampaignCutscene.play(opts).then(function () { return server; }).then(function (fresh) {
      if (fresh) state.run = fresh;
      var ow = state.overworld;
      if (ow && ow.setBanner && fresh && fresh.lastMessage) ow.setBanner(fresh.lastMessage);
      setOverworldActive(!menuOpen());
      // Bob's own Knight before the ceremony: the line, then the usual talk.
      if (kind === 'early') talkTo(actor.person, actor, function () { openPreBattle({ kind: 'talk' }, actor.label); });
    });
  }

  /** At the altar of the Land's Legendary Temple: its next trial (Siege or Arena), then the Legendary. Sealed doors say why. */
  function enterTemple() {
    var land = (state.run && state.run.currentLand) || {};
    var next = land.templeNext, name = land.templeName || 'the Legendary Temple';
    var map = state.overworld;
    if (next === 'SIEGE') {
      setOverworldActive(false);
      map.setBanner(name + ': its guardians stir!');
      busy(function () {
        coverBattle('wild', name + ' guardians');
        return api('/api/campaign/temple/siege', { method: 'POST', body: {} }).then(function (run) {
          rememberBattleLocation();
          applyRun(run);
          leaveFor('/siege?campaign=1');
        }).catch(function (error) {
          uncoverBattle();
          map.setBanner(error.message || 'The temple doors stay shut.');
          if (!menuOpen()) setOverworldActive(true);
          throw error;
        });
      });
    } else if (next === 'ARENA') {
      openPreBattle({ kind: 'temple' }, 'the Temple Warden');
    } else if (next === 'LEGENDARY') {
      openPreBattle({ kind: 'legendary' }, (land.legendary && land.legendary.name) || 'the Legendary');
    } else {
      map.setBanner(next === 'DONE' ? 'You hold this Land’s Sigil.' : 'Beat this Land’s SiegeKnight to learn the way in.');
    }
  }

  // ---- Quest 2 and the end of Act 1 (docs/STORYBOARD.md 1.6-1.8): the Outer Knight, the four trials, the knighting ----

  var OUTER_TRIAL_KEY = 'sieglingsOuterTrial';
  function titleCase(t) { t = String(t || '').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); }
  function fillText(text, ctx) { return String(text || '').replace(/\{(\w+)\}/g, function (all, k) { return ctx[k] != null ? String(ctx[k]) : all; }); }

  /** Everything the Quest 2 scenes fill in ({outer}, {trialKnight}...) and the cast they draw from. */
  function outerScene(run) {
    var story = run.story || {}, S = window.CampaignStory, outer = story.outerKnight || {};
    var starter = ((state.options && state.options.starters) || []).filter(function (s) { return s.id === run.starterId; })[0] || {};
    var foil = S && S.rivalByName(story.foil), n = story.outerTrials || 0, list = story.outerTrialList || [];
    var trial = list[Math.min(n, Math.max(0, list.length - 1))] || {};
    // Another newly knighted rival heckles from the stands: the first rival who is not the foil.
    var rival = null;
    if (S) Object.keys(S.RIVALS).forEach(function (k) { if (!rival && (!foil || k !== foil.id)) rival = S.RIVALS[k]; });
    var ctx = {
      outer: outer.name || 'your Outer Knight', outerEl: titleCase(outer.element), knight: knightName(story.homeLandId),
      starter: starterName(run.starterId), starterEl: titleCase(starter.element || run.starterElement),
      foil: story.foil || 'your rival', rival: rival ? rival.name : 'a rival',
      caves: story.trainingCaves || 0, need: story.trainingCavesNeeded || 2,
      trialN: Math.min(n + 1, 4), trialKnight: trial.knight || 'An Outer Knight', trialEl: titleCase(trial.element)
    };
    var still = function (k) { return '/img/sprites/' + k + '/stage.webp'; };
    var cast = {
      bob: { name: 'Squire Bob', img: still('squire-bob') },
      // No art yet: a blank silhouette with the name (CampaignCutscene), never a second Bob.
      outer: { name: ctx.outer, img: outer.artUrl || '', card: !!outer.artUrl },
      trial: { name: ctx.trialKnight, img: trial.artUrl || '', card: !!trial.artUrl }
    };
    if (foil) cast.foil = { name: foil.name, actions: '/img/sprites/' + foil.id + '/actions.webp' };
    if (rival) cast.rival = { name: rival.name, actions: '/img/sprites/' + rival.id + '/actions.webp', late: true };
    return { ctx: ctx, cast: cast, trial: trial, story: story };
  }

  /** Bob's Outer Knight in Sanctuary City: the oath (1.6) the first time, then training, the trials and the knighting. */
  function talkToOuterKnight(actor) {
    var run = state.run, S = window.CampaignStory, Q = S && S.QUEST2, story = run.story || {}, next = story.outerNext;
    if (!Q) return;
    if (next === 'DONE') { talkToAct2(actor); return; }
    if (next === 'MEET') { playOuterMeet(); return; }
    var sc = outerScene(run), c = sc.ctx;
    // The first talk after training praises the caves; later ones call the next trial.
    var line = next === 'TRAINING' ? Q.training : next === 'CEREMONY' ? Q.ready
      : !story.outerTrials ? Q.trainingDone : Q.trialReady;
    talkTo('outer-knight', actor, next === 'CEREMONY' ? playFinale : function () { startOuterTrial(next); }, {
      who: 'outer-knight',       speaker: c.outer, role: 'Outer Knight · ' + c.outerEl, line: fillText(line, c),
      caves: String(c.caves), need: String(c.need),
      training: next === 'TRAINING', trialReady: next === 'SIEGE' || next === 'ARENA', ceremony: next === 'CEREMONY'
    });
  }

  /** Plays a Quest 2 scene with the shared cast; `server` (the new run, a Promise of one, or null) settles before the map wakes. */
  function playOuterScene(opts, server, after) {
    setOverworldActive(false);
    var done = window.CampaignCutscene ? window.CampaignCutscene.play(opts) : Promise.resolve();
    return done.then(function () { return server; }).then(function (fresh) {
      if (after) { after(fresh); return; }
      if (fresh) state.run = fresh;
      var ow = state.overworld;
      if (ow && ow.setBanner && fresh && fresh.lastMessage) ow.setBanner(fresh.lastMessage);
      setOverworldActive(!menuOpen());
    });
  }

  /**
   * The oath and the finale are saved before they play: a scene that plays and then turns out unsaved (the request
   * failed) would show the player a story beat they do not have. A failed save shows its error and the map wakes.
   */
  function saveThenPlay(path, play, body) {
    setOverworldActive(false);
    busy(function () {
      return api(path, { method: 'POST', body: body || {} }).then(play, function (e) {
        setOverworldActive(!menuOpen());
        throw e;
      });
    });
  }

  /** 1.6 By the fountain: Bob kneels and becomes the Outer Knight's personal squire. Then the map shows the training. */
  function playOuterMeet() {
    var Q = window.CampaignStory.QUEST2, sc = outerScene(state.run);
    saveThenPlay('/api/campaign/outer/swear', function (fresh) {
      playOuterScene({ backdrop: '/img/lands/locations/light-shelter.webp', ctx: sc.ctx, cast: sc.cast, left: ['bob'], right: ['outer'],
        mood: 'dawn', lines: Q.meet, label: 'Quest 2: The Outer Knight' }, fresh, applyRun);
    });
  }

  /** The next Outer trial: its Knight steps up (a short scene), then a Siege (trials 1 and 3) or an Arena duel (2 and 4). */
  function startOuterTrial(kind) {
    var Q = window.CampaignStory.QUEST2, run = state.run, sc = outerScene(run), map = state.overworld;
    try { sessionStorage.setItem(OUTER_TRIAL_KEY, JSON.stringify({ token: run.token, n: (run.story || {}).outerTrials || 0 })); } catch (e) {}
    var opts = { backdrop: '/img/lands/locations/' + (sc.trial.landId || 'light') + '-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['trial'], mood: 'dusk', lines: Q.trialIntro, label: 'Outer trial ' + sc.ctx.trialN };
    playOuterScene(opts, null, function () {
      if (kind === 'ARENA') { openPreBattle({ kind: 'outer' }, sc.ctx.trialKnight); return; }
      map.setBanner(sc.ctx.trialKnight + ' looses their pack!');
      busy(function () {
        coverBattle('wild', sc.ctx.trialKnight + '’s pack');
        return api('/api/campaign/outer/siege', { method: 'POST', body: {} }).then(function (fresh) {
          rememberBattleLocation();
          applyRun(fresh);
          leaveFor('/siege?campaign=1');
        }).catch(function (error) {
          uncoverBattle();
          map.setBanner(error.message || 'The trial is not ready.');
          if (!menuOpen()) setOverworldActive(true);
          throw error;
        });
      });
    });
  }

  /**
   * Back on the map after an Outer trial: if it was passed, its Knight salutes and the Outer Knight says what is left
   * (a stinger). The trial in hand is remembered for the page load that follows the battle.
   */
  function outerTrialStinger(run) {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(OUTER_TRIAL_KEY)); } catch (e) {}
    if (!saved || saved.token !== run.token || run.area !== 'sanctuary' || run.interior) return false;
    sessionStorage.removeItem(OUTER_TRIAL_KEY);
    var story = run.story || {}, n = story.outerTrials || 0;
    if (n <= saved.n || !window.CampaignCutscene) return false;
    var Q = window.CampaignStory.QUEST2, sc = outerScene(run), trial = (story.outerTrialList || [])[saved.n] || {};
    sc.cast.trial = { name: trial.knight || 'Outer Knight', img: trial.artUrl || '', card: !!trial.artUrl };
    sc.ctx.left = Q.trialLeft[Math.min(n, Q.trialLeft.length) - 1];
    playOuterScene({ backdrop: '/img/lands/locations/' + (trial.landId || 'light') + '-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['trial'], mood: n >= 4 ? 'festival' : 'dusk', cinema: true, lines: Q.trialPassed,
      label: 'Outer trial passed' }, null);
    return true;
  }

  /** Walking in Sanctuary City while the Outer Knight waits to meet Bob: they call him over, once per page. */
  function outerCallout(run) {
    var story = run.story || {}, ow = state.overworld;
    if (story.outerNext !== 'MEET' || run.area !== 'sanctuary' || run.interior || state.outerCalled || !ow || !ow.setBanner) return;
    state.outerCalled = true;
    ow.setBanner(((story.outerKnight || {}).name || 'Your Outer Knight') + ': “Squire. The fountain. Now.”');
  }

  /**
   * 1.8 The knighting at the Sanctuary Arena, broken by Cosmosis: the end of Act 1. The server records it first;
   * the scene plays the whole way, then the end card, then Bob is back in a Sanctuary with no ceremony in it.
   */
  function playFinale() {
    var run = state.run, story = run.story || {}, Q = window.CampaignStory.QUEST2, sc = outerScene(run), cos = story.cosmosis || {};
    var cast = sc.cast;
    cast.outer.late = false;
    cast.foil = cast.foil || { name: sc.ctx.foil, img: '' };
    ['pyla', 'tweeg', 'glacia', 'ser-airek'].forEach(function (k) {
      cast[k] = { name: ({ pyla: 'Lady Pyla', tweeg: 'Tweeg', glacia: 'Glacia', 'ser-airek': 'Ser Airek' })[k], img: '/img/sprites/' + k + '/stage.webp', late: true };
    });
    // Cosmosis is the live catalog card's art (cosmicoracle), framed as a card unless it is an overlay cutout.
    cast.cosmosis = { name: 'Cosmosis', img: cos.artUrl || '', card: !!cos.artUrl && String(cos.artMode || '').toUpperCase() !== 'OVERLAY', sky: true, late: true };
    saveThenPlay('/api/campaign/outer/knighting', function (fresh) {
      playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: cast,
        left: ['bob', 'outer', 'pyla', 'tweeg'], right: ['foil', 'rival', 'glacia', 'ser-airek'], center: ['cosmosis'],
        mood: 'festival', lines: Q.knighting, end: Q.end, label: 'Act 1 finale: The Knighting' }, fresh, applyRun);
    });
  }

  // ---- Act 2: Cosmosis (docs/STORYBOARD.md 2.1-2.6): the notice, the bonding, the friends, the trials, Cosmosis ----

  var ELDER_TRIAL_KEY = 'sieglingsElderTrial';
  var LORD_TRIAL_KEY = 'sieglingsLordTrial';
  var COSMOSIS_FIGHT_KEY = 'sieglingsCosmosisFight';

  var ITERNITY_ART = '/img/siegelings/iternity.webp';

  /**
   * Everything the Act 2 scenes fill in and the cast they draw from. Bob's friends are a PLACEHOLDER (open question 6):
   * for now the two rival squires who are not the foil (CampaignStory.ACT2.friends).
   */
  function act2Scene(run, step) {
    var S = window.CampaignStory, A = S.ACT2, story = run.story || {}, act2 = story.act2 || {}, base = outerScene(run);
    var foil = S.rivalByName(story.foil), friends = [];
    Object.keys(S.RIVALS).forEach(function (k) { if (friends.length < 2 && (!foil || k !== foil.id)) friends.push(S.RIVALS[k]); });
    var list = act2.elderList || [], n = step != null ? step : (act2.elderTrials || 0);
    var trial = list[Math.min(Math.floor(n / 2), Math.max(0, list.length - 1))] || {};
    var ctx = base.ctx;
    ctx.iternity = act2.iternity || A.iternity;
    ctx.friendA = friends[0] ? friends[0].name : 'a friend';
    ctx.friendB = friends[1] ? friends[1].name : 'another friend';
    ctx.elderN = Math.min(Math.floor(n / 2) + 1, 4);
    ctx.elderEl = titleCase(trial.element);
    ctx.elderKnight = trial.knight || 'The Elder Knight';
    ctx.elderLegend = trial.legendary || 'their Legendary';
    var cast = base.cast;
    friends.forEach(function (f, i) { cast[i ? 'friendB' : 'friendA'] = { name: f.name, actions: '/img/sprites/' + f.id + '/actions.webp' }; });
    if (!cast.foil) cast.foil = { name: ctx.foil, img: '' };
    cast.herald = { name: 'Herald of the old orders', img: '', late: true };
    // Iternity is a card in the game; its art (a cut-out, no card frame) stands in the sky.
    cast.iternity = { name: ctx.iternity, img: ITERNITY_ART, sky: true, late: true };
    cast.elder = { name: ctx.elderKnight, img: trial.artUrl || '', card: !!trial.artUrl };
    cast.legend = { name: ctx.elderLegend, img: trial.legendaryArt || '', card: !!trial.legendaryArt, sky: true, late: true };
    // 2.5 The Trial of Lords: the Siegelord Bob faces next (or the one just beaten, when a stinger passes lordStep).
    var lords = act2.lordList || [], ln = Math.min(act2.lordTrials || 0, Math.max(0, lords.length - 1));
    var lord = lords[ln] || {}, rounds = act2.lordRoundNames || ['The first round', 'The second round', 'The third round'];
    ctx.lordN = ln + 1;
    ctx.lord = lord.lord || 'The Siegelord';
    ctx.lordEl = titleCase(lord.element);
    ctx.lordRound = rounds[lord.round || 0] || '';
    ctx.roundA = rounds[0]; ctx.roundB = rounds[1]; ctx.roundC = rounds[2];
    ctx.lordLine = (A.lordLines || [''])[ln % (act2.lordRoundSize || 4)] || '';
    ctx.lordsBeaten = act2.lordTrials || 0;
    ctx.iternalLord = act2.iternalLord || 'Iternal Lord';
    cast.lord = { name: ctx.lord, img: lord.artUrl || '', card: !!lord.artUrl };
    // 2.6: Cosmosis is the live catalog card's art (cosmicoracle), framed as a card unless it is an overlay cut-out.
    var cos = story.cosmosis || {};
    ctx.cosmosis = act2.cosmosis || 'Cosmosis';
    cast.cosmosis = { name: ctx.cosmosis, img: cos.artUrl || '', card: !!cos.artUrl && String(cos.artMode || '').toUpperCase() !== 'OVERLAY', sky: true, late: true };
    return { ctx: ctx, cast: cast, trial: trial, act2: act2, lord: lord };
  }

  /** Saves an Act 2 beat (NOTICE, WATCH, FRIENDS) server-side, then plays its scene. */
  function playAct2Beat(beat, opts) {
    saveThenPlay('/api/campaign/act2/advance', function (fresh) { playOuterScene(opts, fresh, applyRun); }, { beat: beat });
  }

  /** Bob's Outer Knight after Act 1: the notice (2.1), the friends (2.3), then guidance through the Elder Trials. */
  function talkToAct2(actor) {
    var run = state.run, A = window.CampaignStory.ACT2, act2 = (run.story || {}).act2 || {}, next = act2.next, sc = act2Scene(run);
    if (next === 'NOTICE') {
      playAct2Beat('NOTICE', { backdrop: '/img/lands/locations/light-shelter.webp', ctx: sc.ctx, cast: sc.cast,
        left: ['bob', 'outer'], right: ['herald'], mood: 'scarred', lines: A.notice, label: 'Act 2: Cosmosis' });
      return;
    }
    if (next === 'FRIENDS') {
      playAct2Beat('FRIENDS', { backdrop: '/img/lands/locations/light-shelter.webp', ctx: sc.ctx, cast: sc.cast,
        left: ['bob', 'outer'], right: ['friendA', 'friendB'], mood: 'dusk', lines: A.friendsTalk, label: 'Act 2: Squire Bob' });
      return;
    }
    if (next === 'HUNT') {
      playAct2Beat('HUNT', { backdrop: '/img/lands/locations/light-shelter.webp', ctx: sc.ctx, cast: sc.cast,
        left: ['bob', 'outer'], right: [], center: ['iternity'], mood: 'night', lines: A.hunt, end: A.huntEnd, label: 'Act 2: The Hunt' });
      return;
    }
    var line = A.guide[next] || A.guide.DONE;
    talkTo('act2-guide', actor, function () { act2Arena(); }, {
      who: 'outer-knight',       speaker: sc.ctx.outer, role: 'Outer Knight · ' + sc.ctx.outerEl, line: fillText(line, sc.ctx),
      iternity: sc.ctx.iternity, cosmosis: sc.ctx.cosmosis, trialReady: next === 'KNIGHT' || next === 'LEGENDARY', watch: next === 'WATCH',
      lordReady: next === 'LORD', iternityReady: next === 'ITERNITY', cosmosisReady: next === 'COSMOSIS',
      lords: next === 'LORD' || next === 'ITERNITY' || next === 'COSMOSIS' || next === 'DONE',
      bonded: next === 'COSMOSIS' || next === 'DONE'
    });
  }

  /** The Sanctuary Arena after Act 1: the failed bonding the first time (2.2), then the Elder Trials (2.4). */
  function act2Arena() {
    var run = state.run, A = window.CampaignStory.ACT2, act2 = (run.story || {}).act2 || {}, next = act2.next, sc = act2Scene(run);
    if (next === 'WATCH') {
      playAct2Beat('WATCH', { backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: sc.cast,
        left: ['bob', 'outer', 'friendA'], right: ['foil'], center: ['iternity'], mood: 'storm', lines: A.watch, label: 'Act 2: The Bonding' });
      return;
    }
    if (next === 'KNIGHT' || next === 'LEGENDARY') { startElderTrial(next); return; }
    if (next === 'LORD' || next === 'ITERNITY') { startLordTrial(next); return; }
    if (next === 'COSMOSIS') { startCosmosisFight(); return; }
    var ow = state.overworld;
    if (ow && ow.setBanner) ow.setBanner(next === 'DONE' ? 'The Arena is quiet now.' : 'Talk to your Outer Knight first.');
  }

  /**
   * 2.6 Cosmosis and the rival: at the Arena at night the foil is revealed (they bonded with Cosmosis in secret), then the
   * final fight, the foil with Cosmosis and their own element. The ending plays back on the map (cosmosisStinger).
   */
  function startCosmosisFight() {
    var A = window.CampaignStory.ACT2, run = state.run, sc = act2Scene(run);
    try { sessionStorage.setItem(COSMOSIS_FIGHT_KEY, JSON.stringify({ token: run.token })); } catch (e) {}
    // The foil walks out of the dark when the reveal names them, not before.
    var foilFig = {};
    Object.keys(sc.cast.foil || {}).forEach(function (k) { foilFig[k] = sc.cast.foil[k]; });
    foilFig.name = foilFig.name || sc.ctx.foil;
    foilFig.late = true;
    sc.cast.foil = foilFig;
    playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['foil'], center: ['cosmosis', 'iternity'], mood: 'night',
      lines: A.reveal, label: 'Act 2: Cosmosis and the Rival' }, null, function () {
      openPreBattle({ kind: 'cosmosis' }, sc.ctx.foil + ' and ' + sc.ctx.cosmosis);
    });
  }

  /** Back on the map after the final fight: a win plays the ending (Iternity and Cosmosis both gone) and Act 2's end card. */
  function cosmosisStinger(run) {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(COSMOSIS_FIGHT_KEY)); } catch (e) {}
    if (!saved || saved.token !== run.token || run.area !== 'sanctuary' || run.interior) return false;
    sessionStorage.removeItem(COSMOSIS_FIGHT_KEY);
    var act2 = (run.story || {}).act2 || {};
    if (!act2.cosmosisDefeated || !window.CampaignCutscene) return false;
    var A = window.CampaignStory.ACT2, sc = act2Scene(run);
    playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['foil'], center: ['cosmosis', 'iternity'], mood: 'void',
      lines: A.finale, end: A.act2End, label: 'Act 2 finale: Cosmosis' }, null);
    return true;
  }

  /**
   * The next duel of the Trial of Lords (docs/STORYBOARD.md 2.5): the twelve gather the first time, the Siegelord
   * steps up in a short scene, then an Arena duel. After the twelfth, Iternity comes down instead.
   */
  function startLordTrial(next) {
    var A = window.CampaignStory.ACT2, run = state.run, sc = act2Scene(run), act2 = sc.act2, n = act2.lordTrials || 0;
    try { sessionStorage.setItem(LORD_TRIAL_KEY, JSON.stringify({ token: run.token, n: n })); } catch (e) {}
    if (next === 'ITERNITY') {
      playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: sc.cast,
        left: ['bob', 'outer'], right: ['friendA', 'friendB'], center: ['iternity'], mood: 'storm',
        lines: A.iternityIntro, label: 'Trial of Lords: ' + sc.ctx.iternity }, null, function () {
        openPreBattle({ kind: 'lord' }, sc.ctx.iternity);
      });
      return;
    }
    var lines = (n === 0 ? A.lordsGather : []).concat(A.lordStep);
    playOuterScene({ backdrop: '/img/lands/locations/' + (sc.lord.landId || 'light') + '-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['lord'], center: n === 0 ? ['iternity'] : [], mood: 'scarred',
      lines: lines, label: 'Trial of Lords ' + sc.ctx.lordN + '/12' }, null, function () {
      openPreBattle({ kind: 'lord' }, sc.ctx.lord);
    });
  }

  /**
   * Back on the map after a Trial of Lords duel: a round passed gets a short stinger, the twelfth Lord's fall leads
   * straight into Iternity's scene next time, and beating Iternity plays the bonding and the end card. A single Lord
   * beaten mid-round, or a loss, only gets the server's banner.
   */
  function lordTrialStinger(run) {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(LORD_TRIAL_KEY)); } catch (e) {}
    if (!saved || saved.token !== run.token || run.area !== 'sanctuary' || run.interior) return false;
    sessionStorage.removeItem(LORD_TRIAL_KEY);
    var act2 = (run.story || {}).act2 || {}, n = act2.lordTrials || 0, A = window.CampaignStory.ACT2;
    if (!window.CampaignCutscene) return false;
    if (act2.iternityBonded && saved.n >= (act2.lordSteps || 12)) {
      var sb = act2Scene(run);
      playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sb.ctx, cast: sb.cast,
        left: ['bob', 'outer', 'friendA'], right: ['friendB'], center: ['iternity'], mood: 'dawn',
        lines: A.iternityBond, end: A.lordsEnd, label: 'Act 2: The ' + sb.ctx.iternalLord }, null);
      return true;
    }
    var size = act2.lordRoundSize || 4;
    if (n <= saved.n || n % size !== 0) return false;
    var sc = act2Scene(run), rounds = act2.lordRoundNames || [];
    sc.ctx.lordRoundDone = rounds[n / size - 1] || 'The Lords';
    sc.ctx.roundLeft = n >= (act2.lordSteps || 12)
      ? 'Twelve. Every Siegelord. Rest tonight, Sir Bob. Tomorrow ' + sc.ctx.iternity + ' comes down.'
      : (A.roundLeft || [])[n / size - 1] || '';
    playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: [], mood: 'dusk', cinema: true, lines: A.lordRoundPassed, label: 'Trial of Lords' }, null);
    return true;
  }

  /** The next Elder Trial: the Elder Knight (or their Legendary) steps up in a short scene, then an Arena duel. */
  function startElderTrial(next) {
    var A = window.CampaignStory.ACT2, run = state.run, sc = act2Scene(run), legend = next === 'LEGENDARY';
    try { sessionStorage.setItem(ELDER_TRIAL_KEY, JSON.stringify({ token: run.token, n: sc.act2.elderTrials || 0 })); } catch (e) {}
    var opts = { backdrop: '/img/lands/locations/' + (sc.trial.landId || 'light') + '-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['elder'], center: legend ? ['legend'] : [], mood: legend ? 'void' : 'scarred',
      lines: legend ? A.elderLegend : A.elderKnight, label: 'Elder Trial ' + sc.ctx.elderN };
    playOuterScene(opts, null, function () {
      openPreBattle({ kind: 'elder' }, legend ? sc.ctx.elderLegend : sc.ctx.elderKnight);
    });
  }

  /**
   * Back on the map after an Elder Trial: once a realm's Legendary falls, its Knight stands with Bob (a stinger); after
   * the fourth, the knighting that counts and the end card. A beaten Elder Knight only gets the server's banner.
   */
  function elderTrialStinger(run) {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(ELDER_TRIAL_KEY)); } catch (e) {}
    if (!saved || saved.token !== run.token || run.area !== 'sanctuary' || run.interior) return false;
    sessionStorage.removeItem(ELDER_TRIAL_KEY);
    var act2 = (run.story || {}).act2 || {}, n = act2.elderTrials || 0;
    if (n <= saved.n || n % 2 !== 0 || !window.CampaignCutscene) return false;
    var A = window.CampaignStory.ACT2, sc = act2Scene(run, n - 1), done = n >= (act2.elderSteps || 8);
    if (done) {
      playOuterScene({ backdrop: '/img/lands/locations/light-boss.webp', ctx: sc.ctx, cast: sc.cast,
        left: ['bob', 'outer'], right: ['elder'], center: ['iternity'], mood: 'dawn', lines: A.trueKnighting, end: A.end,
        label: 'Act 2: The Knighting That Counts' }, null);
      return true;
    }
    sc.ctx.left = A.elderLeft[Math.min(n / 2, A.elderLeft.length) - 1];
    playOuterScene({ backdrop: '/img/lands/locations/' + (sc.trial.landId || 'light') + '-boss.webp', ctx: sc.ctx, cast: sc.cast,
      left: ['bob', 'outer'], right: ['elder'], mood: 'dusk', cinema: true, lines: A.elderPassed, label: 'Elder Trial passed' }, null);
    return true;
  }

  /** The Knight of each element, as sprite ids (the Knights who walk into Sanctuary City with Bob). */
  var KNIGHT_OF_ELEMENT = { FIRE: 'pyla', EARTH: 'tweeg', ICE: 'glacia', WIND: 'ser-airek' };

  /** Name of the freed Siegeling that went with this Knight ('' for the Knight who shares the starter's affinity). */
  function knightPartner(knightId) {
    var run = state.run || {}, name = '';
    ((state.options && state.options.starters) || []).forEach(function (s) {
      if (s.id !== run.starterId && KNIGHT_OF_ELEMENT[String(s.element || '').toUpperCase()] === knightId) name = s.name;
    });
    return name;
  }

  /**
   * A Knight in Sanctuary City after the opening: a short chat at their errand, then (however the talk ends) the
   * server lets them go and they walk out through the south gate for their realm.
   */
  function talkToCityKnight(actor) {
    var id = actor.person;
    talkTo('city-' + id, actor, null, { partner: knightPartner(id), starter: starterName(state.run && state.run.starterId) }, function (act, session) {
      if (act === 'leave' && session && session.history.length < 2) return;   // he turned away before asking anything: they are still here
      var ow = state.overworld, spot = window.CampaignAdventureMap.cityKnightSpots && window.CampaignAdventureMap.cityKnightSpots[id];
      // Out of reach at once: no second prompt while they walk away.
      if (ow && ow.area) ow.area.actors = ow.area.actors.filter(function (a) { return a !== actor; });
      if (ow && ow.near === actor) { ow.near = null; syncActButton(null); }
      var w3 = ow && ow.world3d;
      // Inside a shop they walk out through its door; on the street, along the road to the south gate.
      var rooms = window.CampaignRooms, path = state.run && state.run.interior && rooms && rooms.knightExit ? rooms.knightExit : spot && spot[3];
      if (w3 && w3.knightLeave && path) w3.knightLeave(id, path);
      api('/api/campaign/city-knight', { method: 'POST', body: { knightId: id } }).then(function (run) {
        // Keep the scene as it is (the Knight is already walking away); the next load leaves them out.
        state.run = run;
        if (ow && ow.root) renderHudGoal(ow.root, run);
        if (ow && ow.setBanner && run.lastMessage) ow.setBanner(run.lastMessage);
      }).catch(function (e) { toast(e.message); });
    });
  }

  /** Opens a dialogue tree; the 'battle' choice runs `fight`, 'shop' opens the keeper's menu. `after` runs when it closes. */
  function talkTo(treeId, actor, fight, extra, after) {
    var D = window.CampaignDialogue, ow = state.overworld;
    if (!D || !window.CampaignDialogueBox) { fight && fight(); return; }
    if (!D.trees[treeId]) treeId = 'town-talk';
    if (!state.talk) state.talk = new window.CampaignDialogueBox(ow.root, function (act, session) {
      var cb = state.talkAct;
      state.talkAct = null;
      setOverworldActive(!menuOpen());
      if (act === 'battle' && cb && cb.fight) cb.fight();
      else if (act === 'shop' && cb && cb.shop) cb.shop();
      saveBook();
      if (cb && cb.after) cb.after(act, session);
    });
    state.talkAct = { fight: fight, after: after, shop: function () { openMenu('room:' + actor.roomId); } };
    setOverworldActive(false);
    var ctx = { gold: state.run.gold, rallied: (state.run.ralliedLandIds || []).indexOf(actor.landId || (actor.person && ({ pyla: 'fire', 'ser-airek': 'wind', glacia: 'ice', tweeg: 'earth' })[actor.person])) >= 0 };
    talkFacts(state.run, ctx);
    Object.keys(extra || {}).forEach(function (k) { ctx[k] = extra[k]; });
    state.talk.open(treeId, ctx, talkBook());
    saveBook();
  }

  /** What the people Bob meets can know about his campaign, as flags for campaign-dialogue-voices.js. */
  function talkFacts(run, ctx) {
    var caves = run.ambushCleared || [], roads = run.clearedRivalLandIds || [], rallied = run.ralliedLandIds || [], story = run.story || {};
    (run.visitedAreas || []).forEach(function (id) { ctx['been-' + id] = true; });
    caves.forEach(function (id) { ctx['beat-' + id] = true; });
    roads.forEach(function (id) { ctx['road-' + id] = true; });
    rallied.forEach(function (id) { ctx['rallied-' + id] = true; });
    ctx.caves = caves.length > 0; ctx.roads = roads.length > 0; ctx.wells = (run.wells || []).length > 0;
    ctx.knights1 = rallied.length > 0; ctx.knights4 = rallied.length >= 4;
    ctx.sworn = !!story.squireSworn; ctx.act1 = !!story.actOneComplete;
    ctx.won = !!(run.lastBattleEncounter && run.lastBattleWon); ctx.lost = !!(run.lastBattleEncounter && !run.lastBattleWon);
    return ctx;
  }

  /*
   * What everybody remembers of Bob (campaign-dialogue.js): one book a campaign, kept on this device like the ground he has
   * walked (campaign-walked.js). It only changes what people say, so losing it costs a second hello and nothing more.
   */
  var BOOK = 'sieglingsCampaignTalks';
  function talkBook() {
    var token = state.run && state.run.token;
    if (state.book && state.book.token === token) return state.book.who;
    var kept = null;
    try { kept = JSON.parse(localStorage.getItem(BOOK) || 'null'); } catch (e) { /* blocked or damaged: everyone is new */ }
    var mine = kept && (kept.runs || []).filter(function (r) { return r && r.token === token && r.who && typeof r.who === 'object'; })[0], who = {};
    Object.keys(mine ? mine.who : {}).forEach(function (k) { var m = mine.who[k]; if (m && m.n >= 0 && m.told && m.met) who[k] = m; });
    state.book = { token: token, who: who };
    return who;
  }
  function saveBook() {
    if (!state.book || !state.book.token) return;
    try {
      var kept = null;
      try { kept = JSON.parse(localStorage.getItem(BOOK) || 'null'); } catch (e) { /* start over */ }
      var others = ((kept && kept.runs) || []).filter(function (r) { return r && r.token !== state.book.token; });
      localStorage.setItem(BOOK, JSON.stringify({ v: 1, runs: [state.book].concat(others).slice(0, 3) }));
    } catch (e) { /* full or blocked: remembered until the page closes */ }
  }

  // The action flank names what is in reach with a matching glyph; idle, it reads as a
  // quiet "Look around" rather than a bare A.
  var ACT_ICONS = {
    'wild-foe': '\u2694', 'wild-ambush': '\u2694', 'raider-ambush': '\u2694', rival: '\u2694', 'road-rival': '\u2694', knight: '\u265B',
    'challenger': '\u2694', 'spar-rival': '\u275D', knighted: '\u275D',
    legendary: '\u2726', temple: '\u2726', 'temple-shut': '\u2726', travel: '\u21E2', exit: '\u21E2', woods: '\u21E2', realms: '\u25CE',
    talk: '\u275D', villager: '\u275D', 'city-knight': '\u275D', 'cave-chest': '\u2726', preset: '\u25A6', 'enter-room': '\u21E2', 'home-note': '\u2756', 'leave-room': '\u21E2',
    'room-keeper': '\u275D', 'quest-find': '\u2726', 'outer-knight': '\u275D', ceremony: '\u2726', 'act2-arena': '\u2726',
    'village-rest': '\u2668', 'village-save': '\u25C7',
    well: '\u2726', look: '\u25CE'
  };
  function syncActButton(near, text) {
    state.actNear = near || null;
    state.actText = near ? String(text || '') : '';
    if (!menuOpen()) syncDock();
  }

  function setFlank(btn, icon, label, opts) {
    if (!btn) return;
    opts = opts || {};
    var ico = btn.querySelector('.cm-flank-ico');
    var lab = btn.querySelector('[data-act-label], [data-dock-left-label]');
    if (ico) ico.textContent = icon;
    if (lab) lab.textContent = label;
    btn.classList.toggle('is-gold', !!opts.gold);
    btn.classList.toggle('is-live', !!opts.live);
    btn.classList.toggle('is-idle', !!opts.idle);
    if (opts.off) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
    btn.setAttribute('aria-label', opts.aria || label);
  }

  /** One place decides both walking flanks: walking, the SiegelinQ fan, an open tray, or the world map. */
  function syncDock() {
    var open = menuOpen();
    var panel = state.menuPanel || 'home';
    // The intro's left flank (title, welcome, prologue) reads Close Recap while the Recap tray is open.
    var recapOpen = open && panel === 'recap';
    document.querySelectorAll('.cm-intro-recap, #cmRecapBtn').forEach(function (btn) {
      btn.textContent = recapOpen ? 'Close Recap' : 'Recap';
      btn.setAttribute('aria-label', recapOpen ? 'Close the Recap' : 'Recap: everything said so far');
      btn.setAttribute('aria-expanded', String(recapOpen));
    });
    var map = mapOpen() ? PaperMap.flanks() : null;
    if (!map && state.nav && state.nav.fab.getAttribute('aria-label') === 'Close map') state.nav.setFabFace({});
    document.querySelectorAll('.cm-walk-dock').forEach(function (dock) {
      var left = dock.querySelector('[data-dock-left]');
      var right = dock.querySelector('[data-act-btn]');
      if (map) {
        setFlank(left, map.left.icon, map.left.label, map.left);
        setFlank(right, map.right.icon, map.right.label, map.right);
        return;
      }
      if (!open) {
        setFlank(left, '\u2756', 'Quests', { aria: 'Open quests' });
        var near = state.actNear;
        if (near) {
          var label = state.actText || 'Interact';
          if (near.kind && near.act === 'leave-room') label = 'Go outside';
          if (near.kind && near.act === 'enter-room') label = { shop: 'Enter shop', trader: 'Visit trader',
            broker: 'Visit broker', home: 'Enter home', house: 'Enter home', temple: 'Enter temple' }[near.kind] || label;
          // The name stands over the door; the button is two short lines on a phone and would only show half of it.
          var hole = near.act === 'enter-room' && CampaignRooms.doors[near.roomId];
          if (near.act === 'temple') label = !near.altar ? 'Enter temple' : near.done ? 'Look at altar' : 'Begin trial';
          else if (near.act === 'temple-shut') label = 'Try the doors';
          else if (hole && hole.cave) label = 'Enter cave';
          else if (hole && hole.hovel) label = 'Enter hovel';
          setFlank(right, ACT_ICONS[near.act] || '\u25C8', label,
            { gold: !near.disabled, live: true, aria: state.actText });
        } else {
          setFlank(right, '\u25C8', 'Look around', { idle: true, aria: 'Nothing in reach' });
        }
        return;
      }
      setFlank(left, panel === 'home' ? '\u2715' : '\u2039', panel === 'home' ? 'Close' : 'Back');
      var action = trayAction(panel);
      setFlank(right, action.icon, action.label, { gold: !!action.gold });
    });
  }

  /** The right flank's job while a tray is open. */
  function trayAction(panel) {
    if (panel === 'home') return { icon: '\u2302', label: 'Main Menu' };
    if (panel === 'squad') return { icon: '\u2713', label: 'Save Squad', gold: true };
    if (panel === 'music' && window.SiegelingsHubMusic && window.SiegelingsHubMusic.state) {
      var on = !!(window.SiegelingsHubMusic.state() || {}).playing;
      return { icon: on ? '\u275A\u275A' : '\u25B6', label: on ? 'Pause' : 'Play', gold: true };
    }
    if (panel.indexOf('mon:') === 0) return { icon: '\u25A6', label: 'ArenaTeam' };
    return { icon: '\u2715', label: 'Close' };
  }

  function dockLeft() {
    if (mapOpen()) { PaperMap.back(); return; }
    if (!menuOpen()) { openMenu('journal'); return; }
    if ((state.menuPanel || 'home') === 'home') closeMenu();
    else menuBack();
  }

  function dockRight() {
    if (mapOpen()) { PaperMap.act(); return; }
    if (!menuOpen()) { pressAct(); return; }
    var panel = state.menuPanel || 'home';
    if (panel === 'home') { closeMenu(); if (state.nav) state.nav.openShield(); return; }
    if (panel === 'squad') { saveSquad(); return; }
    if (panel === 'music' && window.SiegelingsHubMusic && window.SiegelingsHubMusic.toggle) {
      window.SiegelingsHubMusic.toggle();
      setTimeout(syncDock, 60);
      return;
    }
    if (panel.indexOf('mon:') === 0) { openPresetFrom(); return; }
    closeMenu();
  }

  function pressAct() {
    var ow = state.overworld;
    if (!ow) return;
    if (ow.near) ow.tryInteract();
    else ow.setBanner('Walk up to a door, sign, or character, then tap the action button.');
  }

  function renderWalking(run, options) {
    var city = run.area && run.area !== 'wildlands' && run.area !== 'sanctuary';
    show(city ? 'land' : 'world');
    releaseTitleSong();
    if (!state.overworld) {
      state.overworld = new window.CampaignAdventureMap(handleOverworldAct, syncActButton);
      if (PaperMap) {   // the corner map is the same map: one goal for both, and a tap opens the page it was cut from
        state.overworld.goalIn = function (id) { return PaperMap.goalIn(state.overworld.run, id); };
        state.overworld.onMap = function (corner) { PaperMap.open(false, corner); };
      }
    }
    var host = $(city ? 'cmStage' : 'cmSanctuaryStage'), here = state.overworld.area;
    // Nobody keeps talking to a Bob who has gone somewhere else. A squire who has stopped him holds on while he stays put.
    if (state.talk && state.talk.session && !(state.talk.session.ctx.must && here && here.id === (run.interior || run.area))) { state.talk.drop(); state.talkAct = null; saveBook(); }
    state.overworld.load(host, run, starterFollower(run), state.arrival || battleArrival(run), options);
    state.arrival = null;
    renderHudParty(run);
    setOverworldActive(!menuOpen());
    if (state.gateExit) { state.gateExit = false; greetFoilAtGate(); }
    if (sparReturn(run)) return;
    if (!outerTrialStinger(run) && !elderTrialStinger(run) && !lordTrialStinger(run) && !cosmosisStinger(run)) outerCallout(run);
  }

  // The website's now-playing pill, carried into the game: waveform + song, tinted by the song's element; tap for Music.
  function renderHudMusic(root) {
    var M = window.SiegelingsHubMusic;
    var pill = root.querySelector('.cm-hud-music');
    if (!pill) {
      var bars = '';
      for (var i = 0; i < 10; i++) bars += '<i style="--b:' + i + '"></i>';
      pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'cm-hud-music';
      pill.setAttribute('aria-label', 'Music');
      pill.innerHTML = '<span class="cm-hud-wave" aria-hidden="true">' + bars + '</span><span class="cm-hud-song"></span>';
      pill.addEventListener('click', function () { if (!state.busy) openMenu('music'); });
      root.appendChild(pill);
    }
    var st = M && M.state ? M.state() : null;
    pill.hidden = !st;
    if (!st) return;
    var track = (M.tracks ? M.tracks() : []).filter(function (t) { return t.id === st.track; })[0];
    pill.querySelector('.cm-hud-song').textContent = st.title || 'Soundtrack';
    pill.classList.toggle('is-playing', !!st.playing);
    pill.classList.toggle('is-muted', !st.on);
    pill.setAttribute('data-el', (track && track.el) || 'NEUTRAL');
  }

  /** The side goal, one line under the location pill while it is open; a tap opens the Quests tray. */
  function renderHudGoal(root, run) {
    var goal = knightsToFind(run), el = root.querySelector('.cm-hud-goal');
    if (!goal) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('button');
      el.type = 'button'; el.className = 'cm-hud-goal';
      el.addEventListener('click', function () { if (!state.busy) openMenu('journal'); });
      var top = root.querySelector('.cm-hud-top') || root; top.insertBefore(el, top.querySelector('.cm-hud-party'));
    }
    el.innerHTML = '<i>Optional</i> Find the Knights <b>' + goal.met + '/' + goal.of + '</b>';
  }

  /** Party cards under the location pill: the three SiegeSquad Siegelings with element colour and HP. */
  function renderHudParty(run) {
    var ow = state.overworld, root = ow && ow.root;
    if (!root) return;
    var box = root.querySelector('.cm-hud-party');
    // Party cards sit in the HUD column under the location bar, so a long message pushes them down instead of overlapping.
    if (!box) { box = document.createElement('div'); box.className = 'cm-hud-party'; (root.querySelector('.cm-hud-top') || root).appendChild(box); }
    renderHudGoal(root, run);
    renderHudMusic(root);
    var ids = (run.siegeSquad || []).filter(Boolean).slice(0, 3);
    box.hidden = !ids.length || !!run.interior;
    box.innerHTML = ids.map(function (id) {
      var c = rosterCard(id);
      if (!c) return '';
      return '<div class="cm-hud-card" style="--cm-el-c:' + elColor(c.element) + '"><span class="cm-fig">' + figureHtml(c, 120, true) + '</span>' +
        '<b>' + esc(c.name) + '</b><small>HP ' + esc(c.health != null ? c.health : '?') + '</small></div>';
    }).join('');
  }

  window.advanceTime = function (ms) {
    var map = state.overworld;
    if (!map || !map.active) return;
    for (var left = ms; left > 0 && map.active; left -= 1000 / 60) {
      map.step(Math.min(left / 1000, 1 / 60));
      if (map.hd) map.walkThroughDoors();
    }
    if (map.active) map.paint();
  };

  window.render_game_to_text = function () {
    var screen = document.body.dataset.screen;
    return JSON.stringify({
      screen: screen,
      prologue: screen === 'start' ? state.prologue : null,
      starter: state.selectedStarter,
      gold: state.run && state.run.gold,
      interior: state.run && state.run.interior,
      menu: menuOpen() ? state.menuPanel : null,
      dialogue: state.talk && state.talk.session ? window.CampaignDialogue.view(state.talk.session) : null,
      map: state.overworld ? state.overworld.snapshot() : null
    });
  };

  // ---- Formation (Arena preset on a 3x3 board half) -------------------------

  function elementIcon(el) {
    var k = String(el || 'neutral').toLowerCase();
    return '/img/notches/notch-' + k + '.webp';
  }

  function rosterCard(id) {
    var list = (state.run && state.run.rosterCards) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function itemDef(id) {
    var defs = (state.run && state.run.itemDefs) || [];
    for (var i = 0; i < defs.length; i++) if (defs[i].id === id) return defs[i];
    return null;
  }

  // Notch dots on a placed card's edges, so links between neighbours read at a glance.
  var NOTCH_SIDES = { TOP: 'top', BOTTOM: 'bottom', LEFT: 'left', RIGHT: 'right' };
  function notchesHtml(c) {
    var list = (c && c.card && c.card.notches) || [];
    return list.map(function (n) {
      var side = NOTCH_SIDES[String(n.direction || '').toUpperCase()];
      if (!side) return '';
      return '<i class="cm-notch is-' + side + '" style="background-image:url(/img/notches/notch-' +
        esc(String(n.element || 'neutral').toLowerCase()) + '.webp)"></i>';
    }).join('');
  }

  /** The real card face (frame, notches, art) from the shared renderer, or '' without it. */
  function cardFace(c) {
    var v = window.SieglingsCardBinderVisual;
    if (!v || !v.renderBinderCardTile || !c || !c.card) return '';
    try { return v.renderBinderCardTile(c.card, { summaryMode: 'description', descriptionText: '' }) || ''; }
    catch (e) { return ''; }
  }

  function renderPreset(run) {
    var max = run.arenaPartyMax || 5;
    state.formation = {};
    var act2 = (run.story && run.story.act2) || {};
    var cosmosis = state.preBattle && state.preBattle.kind === 'cosmosis' && act2.cosmosisBoard;
    if (cosmosis) {
      act2.cosmosisBoard.forEach(function (spot) {
        if (spot && spot.id != null && spot.cell != null) state.formation[spot.id] = spot.cell;
      });
    } else (run.arenaPreset || []).slice(0, max).forEach(function (id) {
      var cell = run.presetCells && run.presetCells[id];
      if (cell == null) return;
      state.formation[id] = cell;
    });
    state.formationPick = null;
    var el = String(run.starterElement || 'fire').toLowerCase();
    var wrap = $('cmBoardWrap');
    if (wrap) wrap.style.setProperty('--cm-board-art', 'url(/img/board-skins/board-' + el + '.webp)');
    drawFormation();
  }

  function formationIds() {
    return Object.keys(state.formation || {}).sort(function (a, b) {
      return state.formation[a] - state.formation[b];
    });
  }

  // ---- Formation rules (the Battle Table's own, via game.js when loaded) ----
  // Board row 2 is the front line and draws on top; TOP points toward row + 1.
  var VIS_ROWS = [2, 1, 0];
  var OPPOSITE = { TOP: 'BOTTOM', TOP_RIGHT: 'BOTTOM_LEFT', RIGHT: 'LEFT', BOTTOM_RIGHT: 'TOP_LEFT',
    BOTTOM: 'TOP', BOTTOM_LEFT: 'TOP_RIGHT', LEFT: 'RIGHT', TOP_LEFT: 'BOTTOM_RIGHT' };
  var DELTA = { TOP: [0, 1], TOP_RIGHT: [1, 1], RIGHT: [1, 0], BOTTOM_RIGHT: [1, -1],
    BOTTOM: [0, -1], BOTTOM_LEFT: [-1, -1], LEFT: [-1, 0], TOP_LEFT: [-1, 1] };
  // Notch position inside a card on EnergyService's half-cell point grid (x right, y up).
  var LOCAL = { TOP: [1, 2], TOP_RIGHT: [2, 2], RIGHT: [2, 1], BOTTOM_RIGHT: [2, 0],
    BOTTOM: [1, 0], BOTTOM_LEFT: [0, 0], LEFT: [0, 1], TOP_LEFT: [0, 2] };

  function notchesOf(id) {
    var c = rosterCard(id);
    return ((c && c.card && c.card.notches) || []).map(function (n) {
      return { direction: String(n.direction || '').toUpperCase(), element: String(n.element || 'NEUTRAL').toUpperCase() };
    });
  }

  /** The formation as a 3x3 board of {id, notches}, optionally leaving one unit out. */
  function formationBoard(excludeId) {
    var b = [[null, null, null], [null, null, null], [null, null, null]];
    formationIds().forEach(function (id) {
      if (id === excludeId) return;
      var cell = state.formation[id];
      b[Math.floor(cell / 3)][cell % 3] = { id: id, notches: notchesOf(id) };
    });
    return b;
  }

  function hasOpposite(notches, dir) {
    var want = OPPOSITE[dir];
    return (notches || []).some(function (n) { return n.direction === want; });
  }

  /** Reciprocal links on a board: one per card pair (as EnergyService counts them). */
  function formationLinks(board) {
    var links = [], pairs = {};
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var a = board[r][c];
      if (!a) continue;
      a.notches.forEach(function (n) {
        var d = DELTA[n.direction];
        if (!d) return;
        var nr = r + d[1], nc = c + d[0];
        if (nr < 0 || nr > 2 || nc < 0 || nc > 2) return;
        var b = board[nr][nc];
        if (!b || !hasOpposite(b.notches, n.direction)) return;
        var key = Math.min(r * 3 + c, nr * 3 + nc) + '|' + Math.max(r * 3 + c, nr * 3 + nc);
        if (pairs[key]) return;
        pairs[key] = 1;
        var back = b.notches.filter(function (m) { return m.direction === OPPOSITE[n.direction]; })[0];
        var lp = LOCAL[n.direction];
        links.push({ r: r, c: c, nr: nr, nc: nc, dir: n.direction, ea: n.element, eb: back ? back.element : n.element,
          px: c * 2 + lp[0], py: r * 2 + lp[1] });
      });
    }
    return links;
  }

  /** Combo points: interior points where linked notches of two or more distinct elements meet. */
  function formationCombos(links) {
    var at = {};
    links.forEach(function (l) {
      if (l.px <= 0 || l.px >= 6 || l.py <= 0 || l.py >= 6) return;
      var k = l.px + ':' + l.py;
      (at[k] = at[k] || { links: [], elements: [] }).links.push(l);
      [l.ea, l.eb].forEach(function (e) { if (at[k].elements.indexOf(e) < 0) at[k].elements.push(e); });
    });
    return Object.keys(at).map(function (k) { return at[k]; }).filter(function (p) { return p.elements.length >= 2; });
  }

  // ---- Board-edge sockets: the Arena's call wells (PlacementService.resolveExternalSocketKey) ----
  // LEFT off column 0, RIGHT off column 2, BOTTOM off the back row (row 0). Diagonals reach none.
  function wellKey(r, c, dir) {
    if (dir === 'LEFT' && c === 0) return 'left-' + r;
    if (dir === 'RIGHT' && c === 2) return 'right-' + r;
    if (dir === 'BOTTOM' && r === 0) return 'outer-' + c;
    return null;
  }

  /** Notches that reach a board-edge socket, one per socket, as the Arena lights them. */
  function formationWells(board) {
    var wells = [], seen = {};
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var a = board[r][c];
      if (!a) continue;
      a.notches.forEach(function (n) {
        var d = DELTA[n.direction];
        if (!d) return;
        var nr = r + d[1], nc = c + d[0];
        if (nr >= 0 && nr <= 2 && nc >= 0 && nc <= 2) return;
        var key = wellKey(r, c, n.direction);
        if (!key || seen[key]) return;
        seen[key] = 1;
        wells.push({ key: key, r: r, c: c, dir: n.direction, element: n.element });
      });
    }
    return wells;
  }

  /**
   * The formation's energy as the Arena's EnergyService counts it: 1 for each link whose two notches
   * share an element, 1 for each board-edge socket an elemental notch claims (neutral makes none),
   * and a combo where linked notches of two or more elements meet inside the board.
   * A combo counts as 1 energy of each of its elements, and as 1 toward the total.
   * Passive energy_boost abilities add theirs in battle and are not counted here.
   */
  function formationEnergy() {
    var board = formationBoard(null);
    var links = formationLinks(board), wells = formationWells(board);
    var by = {}, total = 0;
    function add(e, kind) {
      if (!e || e === 'NEUTRAL') return;
      var x = by[e] = by[e] || { links: 0, wells: 0, combos: 0 };
      x[kind] += 1;
      if (kind !== 'combos') total += 1;
    }
    links.forEach(function (l) { if (l.ea === l.eb) add(l.ea, 'links'); });
    wells.forEach(function (w) { add(w.element, 'wells'); });
    var combos = formationCombos(links);
    combos.forEach(function (p) {
      total += 1;
      p.elements.forEach(function (e) { add(e, 'combos'); });
    });
    return { links: links, wells: wells, by: by, total: total, combos: combos };
  }

  /** Energy and combo energy counts under the board. */
  function drawEnergy() {
    var host = $('cmPreEnergy');
    if (!host) return;
    var en = formationEnergy();
    var els = Object.keys(en.by).sort().map(function (e) {
      var x = en.by[e], n = x.links + x.wells + (x.combos || 0), k = e.toLowerCase();
      var why = [x.links ? x.links + ' link' + (x.links > 1 ? 's' : '') : '', x.wells ? x.wells + ' edge socket' + (x.wells > 1 ? 's' : '') : '', x.combos ? x.combos + ' combo' + (x.combos > 1 ? 's' : '') : '']
        .filter(Boolean).join(' + ');
      return '<span class="cm-en-el" style="--c:' + elColor(k) + '" title="' + esc(titleCase(e) + ': ' + why) + '">' +
        '<img src="/img/notches/notch-' + esc(k) + '.webp" alt="">' + '<b>' + n + '</b>' +
        '<span class="cm-sr">' + esc(titleCase(e)) + ' energy</span></span>';
    }).join('');
    var combos = en.combos.map(function (p) {
      var names = p.elements.map(titleCase).join(' + ');
      return '<span class="cm-en-mix" title="' + esc(names) + '">' + p.elements.map(function (e) {
        return '<i style="--c:' + elColor(e.toLowerCase()) + '"></i>';
      }).join('') + '<span class="cm-sr">' + esc(names) + '</span></span>';
    }).join('');
    host.innerHTML =
      '<span class="cm-en-stat' + (en.total ? ' is-on' : '') + '"><i aria-hidden="true">⚡</i><b>' + en.total + '</b>Energy</span>' +
      (els ? '<span class="cm-en-els">' + els + '</span>' : '') +
      '<span class="cm-en-stat is-combo' + (en.combos.length ? ' is-on' : '') + '"><i aria-hidden="true">✦</i><b>' + en.combos.length + '</b>Combo energy</span>' +
      (combos ? '<span class="cm-en-els">' + combos + '</span>' : '');
  }

  /** Would `id` be legal on (r, c)? First unit anywhere; later ones must link or anchor a socket. */
  function placementGuide(id, r, c) {
    var board = formationBoard(id);
    var others = 0, b, x, y;
    for (y = 0; y < 3; y++) for (x = 0; x < 3; x++) if (board[y][x]) others++;
    var card = { notches: notchesOf(id) };
    var links = 0;
    card.notches.forEach(function (n) {
      var d = DELTA[n.direction];
      if (!d) return;
      var nr = r + d[1], nc = c + d[0];
      if (nr < 0 || nr > 2 || nc < 0 || nc > 2) return;
      b = board[nr][nc];
      if (b && hasOpposite(b.notches, n.direction)) links++;
    });
    var socket = typeof window.canCardAnchorToSocket === 'function'
      ? window.canCardAnchorToSocket(card, r, c)
      : card.notches.some(function (n) { return (c === 0 && n.direction === 'LEFT') || (c === 2 && n.direction === 'RIGHT') || (r === 0 && n.direction === 'BOTTOM'); });
    var linked = typeof window.canCardLinkAt === 'function' ? window.canCardLinkAt(card, r, c, board) : links > 0;
    return { links: links, socket: socket, legal: others === 0 || linked || socket };
  }

  function drawFormation() {
    var run = state.run || {};
    var max = run.arenaPartyMax || 5;
    var at = {};
    formationIds().forEach(function (id) { at[state.formation[id]] = id; });
    var pick = state.formationPick;
    var board = $('cmBoard');
    var cells = [];
    var ROW_NAMES = { 2: 'Front', 1: 'Middle', 0: 'Back' };
    VIS_ROWS.forEach(function (r) {
      cells.push('<span class="cm-row-label" aria-hidden="true">' + ROW_NAMES[r] + '</span>');
      for (var col = 0; col < 3; col++) {
        var cell = r * 3 + col;
        var id = at[cell];
        var c = id ? rosterCard(id) : null;
        var picked = pick && pick === id;
        var guide = pick && !id ? placementGuide(pick, r, col) : null;
        var face = c ? cardFace(c) : '';
        cells.push('<button type="button" class="cm-cell' + (c ? ' has-unit' : '') + (face ? ' has-face' : '') + (picked ? ' is-picked' : '') +
          (r === 2 ? ' is-front' : '') + (guide ? (guide.legal ? ' is-legal' : ' is-illegal') + (guide.links ? ' is-linking' : '') : '') +
          '" data-cell="' + cell + '" role="gridcell" aria-label="' + (c ? esc(c.name) : 'Empty square') + '">' +
          (c ? (face ? '<span class="cm-cell-face" data-drag="' + esc(id) + '">' + face + '</span>'
            : '<span class="cm-cell-unit" data-drag="' + esc(id) + '" style="--cm-el-c:' + elColor(c.element) + '">' + notchesHtml(c) +
              '<span class="cm-fig">' + figureHtml(c, 240, !picked) + '</span>' +
              '<b>' + esc(c.name) + '</b></span>') : '<span class="cm-cell-empty" aria-hidden="true">+</span>') +
          (guide ? '<span class="cm-guide">' + (guide.links ? '🔗 ' + guide.links + ' link' + (guide.links > 1 ? 's' : '')
            : guide.socket ? '⚓ socket' : guide.legal ? 'open' : 'no link') + '</span>' : '') +
          '</button>');
      }
    });
    board.innerHTML = cells.join('') + '<svg class="cm-links" aria-hidden="true"></svg>';
    fitCutouts(board);
    drawLinks();
    drawEnergy();
    var placed = formationIds().length;
    $('cmPreCount').textContent = placed + '/' + max;
    $('cmPresetSave').disabled = placed === 0;
    var bench = $('cmBench');
    bench.innerHTML = (run.rosterCards || []).map(function (c) {
      var on = state.formation[c.id] != null;
      var item = itemDef((run.equipped || {})[c.id]);
      var face = cardFace(c);
      return '<button type="button" class="cm-bench-card' + (face ? ' has-face' : '') + (on ? ' is-on' : '') +
        (pick === c.id ? ' is-picked' : '') + '" data-bench="' + esc(c.id) + '" data-drag="' + esc(c.id) + '" role="option" aria-selected="' + on + '"' +
        ' style="--cm-el-c:' + elColor(c.element) + '">' +
        (face ? '<span class="cm-bench-face">' + face + '</span>'
          : '<span class="cm-fig">' + figureHtml(c, 240, true) + '</span><b>' + esc(c.name) + '</b>' +
            '<small><img src="' + elementIcon(c.element) + '" alt="">' + esc(String(c.rarity || '').toLowerCase()) + '</small>') +
        (item ? '<i class="cm-bench-item" title="' + esc(item.name) + '">' + esc(item.icon) + '</i>' : '') +
        (on ? '<em>On board</em>' : '') + '</button>';
    }).join('');
    fitCutouts(bench);
    var hint = $('cmPreHint');
    if (pick) {
      var pc = rosterCard(pick);
      hint.innerHTML = 'Drop <b>' + esc(pc ? pc.name : '') + '</b> on a square: 🔗 squares link its notches' +
        (state.formation[pick] != null ? ', or <button type="button" class="cm-linkbtn" data-unplace>bench it</button>.' : '.');
    } else {
      hint.innerHTML = linkSummary() || (placed >= max ? 'Team full. Drag a card to move it, or onto the bench to remove it.'
        : 'Drag a card onto the board (or tap it, then a square). The front row faces the enemy.');
    }
  }

  function linkSummary() {
    var en = formationEnergy();
    if (!en.links.length && !en.wells.length) return '';
    var bits = [];
    if (en.links.length) bits.push('🔗 <b>' + en.links.length + '</b> link' + (en.links.length > 1 ? 's' : ''));
    if (en.wells.length) bits.push('⚓ <b>' + en.wells.length + '</b> edge socket' + (en.wells.length > 1 ? 's' : '') + ' lit');
    if (en.combos.length) bits.push('✦ ' + en.combos.map(function (p) { return p.elements.map(titleCase).join('+'); }).join(', '));
    return '<span class="cm-link-sum">' + bits.join(' · ') + '</span>';
  }

  /** Link and combo overlay: a glowing bridge across the gap for every reciprocal link. */
  function drawLinks() {
    var board = $('cmBoard');
    var svg = board && board.querySelector('.cm-links');
    if (!svg) return;
    var box = board.getBoundingClientRect();
    if (!box.width) return;
    svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
    var rects = {};
    Array.prototype.forEach.call(board.querySelectorAll('[data-cell]'), function (el) {
      var r = el.getBoundingClientRect();
      rects[el.getAttribute('data-cell')] = { l: r.left - box.left, t: r.top - box.top, r: r.right - box.left, b: r.bottom - box.top };
    });
    function anchor(cell, dir) {
      var q = rects[cell];
      if (!q) return null;
      var cx = (q.l + q.r) / 2, cy = (q.t + q.b) / 2;
      var x = dir.indexOf('LEFT') >= 0 ? q.l : dir.indexOf('RIGHT') >= 0 ? q.r : cx;
      var y = dir.indexOf('TOP') === 0 ? q.t : dir.indexOf('BOTTOM') === 0 ? q.b : cy;
      return { x: x, y: y };
    }
    var links = formationLinks(formationBoard(null));
    var combos = formationCombos(links);
    var comboKey = {};
    combos.forEach(function (p) { p.links.forEach(function (l) { comboKey[l.r + ',' + l.c + ',' + l.nr + ',' + l.nc] = p; }); });
    var defs = '', body = '';
    links.forEach(function (l, i) {
      var a = anchor(l.r * 3 + l.c, l.dir), b = anchor(l.nr * 3 + l.nc, OPPOSITE[l.dir]);
      if (!a || !b) return;
      // Reach 10px into both cards so the bridge reads across a narrow gap.
      var len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      var ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      a = { x: a.x - ux * 10, y: a.y - uy * 10 };
      b = { x: b.x + ux * 10, y: b.y + uy * 10 };
      var ca = elColor(l.ea.toLowerCase()), cb = elColor(l.eb.toLowerCase());
      var combo = !!comboKey[l.r + ',' + l.c + ',' + l.nr + ',' + l.nc];
      defs += '<linearGradient id="cmlg' + i + '" gradientUnits="userSpaceOnUse" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '">' +
        '<stop offset="0" style="stop-color:' + ca + '"/><stop offset="1" style="stop-color:' + cb + '"/></linearGradient>';
      body += '<g class="cm-link' + (combo ? ' is-combo' : l.ea === l.eb ? ' is-same' : '') + '">' +
        '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="url(#cmlg' + i + ')" class="cm-link-glow"/>' +
        '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="url(#cmlg' + i + ')" class="cm-link-core"/>' +
        '<circle cx="' + (a.x + b.x) / 2 + '" cy="' + (a.y + b.y) / 2 + '" r="5" fill="url(#cmlg' + i + ')" class="cm-link-node"/></g>';
    });
    combos.forEach(function (p) {
      var xs = 0, ys = 0, n = 0;
      p.links.forEach(function (l) {
        var a = anchor(l.r * 3 + l.c, l.dir), b = anchor(l.nr * 3 + l.nc, OPPOSITE[l.dir]);
        if (a && b) { xs += (a.x + b.x) / 2; ys += (a.y + b.y) / 2; n++; }
      });
      if (!n) return;
      var x = xs / n, y = ys / n;
      var stops = p.elements.map(function (e, i) {
        return '<stop offset="' + (i / Math.max(1, p.elements.length - 1)) + '" style="stop-color:' + elColor(e.toLowerCase()) + '"/>';
      }).join('');
      var gid = 'cmcg' + Math.round(x) + '_' + Math.round(y);
      defs += '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' + stops + '</linearGradient>';
      body += '<g class="cm-combo" transform="translate(' + x + ' ' + y + ')">' +
        '<circle r="13" fill="url(#' + gid + ')" class="cm-combo-orb"/><text y="4" text-anchor="middle">✦' + p.elements.length + '</text></g>';
    });
    // Board-edge sockets: a dim point beside every edge square; a notch that reaches one lights it
    // and bridges to it in its element's colour, as the Arena draws its call wells.
    var lit = {};
    formationWells(formationBoard(null)).forEach(function (w) { lit[w.key] = w; });
    var OFF = 9;
    var sockets = [];
    for (var sr = 0; sr < 3; sr++) {
      sockets.push({ key: 'left-' + sr, cell: sr * 3, dir: 'LEFT' });
      sockets.push({ key: 'right-' + sr, cell: sr * 3 + 2, dir: 'RIGHT' });
      sockets.push({ key: 'outer-' + sr, cell: sr, dir: 'BOTTOM' });
    }
    sockets.forEach(function (k) {
      var edge = anchor(k.cell, k.dir);
      if (!edge) return;
      var pt = { x: edge.x + (k.dir === 'LEFT' ? -OFF : k.dir === 'RIGHT' ? OFF : 0), y: edge.y + (k.dir === 'BOTTOM' ? OFF : 0) };
      var w = lit[k.key];
      if (!w) {
        body += '<circle class="cm-well" cx="' + pt.x + '" cy="' + pt.y + '" r="4.5"/>';
        return;
      }
      var col = elColor(String(w.element).toLowerCase());
      var from = { x: edge.x - (pt.x - edge.x) * 1.1, y: edge.y - (pt.y - edge.y) * 1.1 };
      body += '<g class="cm-well is-lit' + (w.element === 'NEUTRAL' ? ' is-neutral' : '') + '" style="--c:' + col + '">' +
        '<line x1="' + from.x + '" y1="' + from.y + '" x2="' + pt.x + '" y2="' + pt.y + '" class="cm-link-glow"/>' +
        '<line x1="' + from.x + '" y1="' + from.y + '" x2="' + pt.x + '" y2="' + pt.y + '" class="cm-link-core"/>' +
        '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="6.5" class="cm-well-dot"/></g>';
    });
    svg.innerHTML = '<defs>' + defs + '</defs>' + body;
  }

  function placeFormation(id, cell) {
    var max = (state.run && state.run.arenaPartyMax) || 5;
    var occupant = null;
    formationIds().forEach(function (x) { if (state.formation[x] === cell) occupant = x; });
    if (occupant === id) return;
    var wasPlaced = state.formation[id] != null;
    if (!wasPlaced && !occupant && formationIds().length >= max) {
      toast('Only ' + max + ' Siegelings take the field. Bench one first.');
      return;
    }
    if (occupant) {
      // Swap: the occupant takes the moved unit's old square (or goes to the bench).
      if (wasPlaced) state.formation[occupant] = state.formation[id];
      else delete state.formation[occupant];
    }
    state.formation[id] = cell;
  }

  function formationTap(target) {
    if (state.dragJustEnded) return true;
    var benchBtn = target.closest('[data-bench]');
    if (benchBtn) {
      var id = benchBtn.getAttribute('data-bench');
      state.formationPick = state.formationPick === id ? null : id;
      drawFormation();
      return true;
    }
    if (target.closest('[data-unplace]')) {
      if (state.formationPick) delete state.formation[state.formationPick];
      state.formationPick = null;
      drawFormation();
      return true;
    }
    var cellBtn = target.closest('[data-cell]');
    if (!cellBtn) return false;
    var cell = Number(cellBtn.getAttribute('data-cell'));
    var occupant = null;
    formationIds().forEach(function (x) { if (state.formation[x] === cell) occupant = x; });
    var pick = state.formationPick;
    if (!pick) {
      // Tapping a placed unit picks it up to move.
      state.formationPick = occupant;
      drawFormation();
      return true;
    }
    if (occupant === pick) { state.formationPick = null; drawFormation(); return true; }
    placeFormation(pick, cell);
    state.formationPick = null;
    drawFormation();
    return true;
  }

  // ---- Drag and drop: bench → board, board → board, board → bench ----
  // Bench cards start a drag on an upward pull (sideways swipes keep scrolling the
  // strip); placed cards drag in any direction. A tap still works as pick-then-place.
  function bindFormationDrag() {
    var screen = $('screenPreset');
    var drag = null;
    function cellAt(x, y) {
      var el = document.elementFromPoint(x, y);
      return el && el.closest ? el.closest('#cmBoard [data-cell]') : null;
    }
    screen.addEventListener('pointerdown', function (ev) {
      var src = ev.target.closest('[data-drag]');
      // Faces inside cells ignore the pointer, so a press on a placed card lands on its cell.
      if (!src) {
        var cellEl = ev.target.closest('#cmBoard .cm-cell.has-unit');
        src = cellEl && cellEl.querySelector('[data-drag]');
      }
      if (!src || ev.button > 0) return;
      drag = { id: src.getAttribute('data-drag'), fromBench: !!src.closest('#cmBench'), x: ev.clientX, y: ev.clientY,
        pointer: ev.pointerId, src: src, active: false, ghost: null, over: null };
    });
    screen.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.pointer) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.active) {
        if (Math.abs(dx) + Math.abs(dy) < 10) return;
        if (drag.fromBench && Math.abs(dx) > Math.abs(dy)) { drag = null; return; }
        drag.active = true;
        state.formationPick = drag.id;
        var face = drag.src.closest('.cm-bench-card, .cm-cell') || drag.src;
        var r = face.getBoundingClientRect();
        var ghost = face.cloneNode(true);
        ghost.classList.add('cm-drag-ghost');
        ghost.style.width = r.width + 'px';
        ghost.style.height = r.height + 'px';
        document.body.appendChild(ghost);
        drag.ghost = ghost;
        drag.offX = r.width / 2;
        drag.offY = r.height * 0.6;
        drawFormation();
        try { screen.setPointerCapture(ev.pointerId); } catch (e) { /* older Safari */ }
      }
      ev.preventDefault();
      drag.ghost.style.transform = 'translate(' + (ev.clientX - drag.offX) + 'px,' + (ev.clientY - drag.offY) + 'px) rotate(-3deg)';
      var over = cellAt(ev.clientX, ev.clientY);
      if (over !== drag.over) {
        if (drag.over) drag.over.classList.remove('is-drop');
        if (over) over.classList.add('is-drop');
        drag.over = over;
      }
    }, { passive: false });
    function end(ev) {
      if (!drag || (ev && ev.pointerId !== drag.pointer)) return;
      var d = drag;
      drag = null;
      if (!d.active) return;
      if (d.ghost) d.ghost.remove();
      var target = ev && ev.type === 'pointerup' ? cellAt(ev.clientX, ev.clientY) : null;
      var overBench = ev && ev.type === 'pointerup' && (function () {
        var el = document.elementFromPoint(ev.clientX, ev.clientY);
        return !!(el && el.closest && el.closest('#cmBench'));
      })();
      if (target) placeFormation(d.id, Number(target.getAttribute('data-cell')));
      else if (overBench && !d.fromBench) delete state.formation[d.id];
      state.formationPick = null;
      // The click that follows a drop must not act as a tap.
      state.dragJustEnded = true;
      setTimeout(function () { state.dragJustEnded = false; }, 60);
      drawFormation();
    }
    screen.addEventListener('pointerup', end);
    screen.addEventListener('pointercancel', end);
    window.addEventListener('resize', function () { if (document.body.dataset.screen === 'preset') drawLinks(); });
    // The board is laid out only once its screen shows (renderPreset runs while it is hidden and has no size), and
    // it settles as card art loads: redraw the notch links and sockets whenever it takes or changes size.
    var boardEl = $('cmBoard');
    if (boardEl && window.ResizeObserver) new ResizeObserver(function () { if (document.body.dataset.screen === 'preset') drawLinks(); }).observe(boardEl);
  }

  function openPresetFrom(battle, foeName) {
    state.preBattle = battle || null;
    closeMenu();
    setOverworldActive(false);
    renderPreset(state.run);
    $('cmPreEyebrow').textContent = battle ? 'Before the duel' : 'ArenaTeam formation';
    $('cmPreTitle').innerHTML = battle ? 'Your ArenaTeam vs <b>' + esc(foeName || 'the foe') + '</b>'
      : 'Place up to ' + (state.run.arenaPartyMax || 5) + ' Siegelings';
    if (battle && battle.kind === 'cosmosis') {
      $('cmPreTitle').innerHTML += '<small class="cm-pre-note">Iternity stands in the center. Bench it and the team fights weaker.</small>';
    }
    var intro = $('cmPreOpponent');
    if (intro) {
      intro.hidden = !(battle && battle.intro);
      if (intro.hidden) intro.removeAttribute('src');
      else intro.src = battle.intro;
    }
    $('cmPresetSave').textContent = battle ? 'Fight!' : 'Save ArenaTeam';
    $('cmPresetBack').style.visibility = battle && battle.kind === 'rival' && battle.roadLandId ? 'hidden' : '';   // a squire on the road is not walked away from
    show('preset');
    requestAnimationFrame(function () { requestAnimationFrame(drawLinks); });   // links need the shown board's size
  }

  /** Arena battles start from the formation: check the ArenaTeam, then Fight. */
  function openPreBattle(battle, foeName) {
    openPresetFrom(battle, foeName);
  }

  function returnFromPreset(run, options) {
    renderWalking(run || state.run, options);
  }

  // ---- Rally menu (opened from the shield FAB) ------------------------------

  // The SiegelinQ fan: one docked tray of buttons, each opening its own tray.
  // A folded map with a route on it: the ring it replaced also means gold in the HUD.
  var MAP_ICON = '<svg viewBox="0 0 24 24" width="1.2em" height="1em" preserveAspectRatio="xMidYMid slice" overflow="visible"><path d="M2.5 5.6 8.8 3l6.4 2.6L21.5 3v15.4L15.2 21l-6.4-2.6L2.5 21z" fill="#fff4d6" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<path d="M8.8 3v15.4M15.2 5.6V21" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 15.5q2-3.5 5.4-2.6t5.4-2.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 1.7"/><circle cx="18.2" cy="8.8" r="1.7" fill="currentColor"/></svg>';
  var FAN_ITEMS = [
    { id: 'map', title: 'World Map', icon: MAP_ICON },
    { id: 'siegelinq', title: 'SiegelinQ', icon: '\u25C8' },
    { id: 'formation', title: 'ArenaTeam', icon: '\u25A6' },
    { id: 'squad', title: 'SiegeSquad', icon: '\u2694\uFE0E' },
    { id: 'squire', title: 'Squire', icon: '\u265B' },
    { id: 'codex', title: 'CoDex', icon: '\u2766' },
    { id: 'journal', title: 'Journal', icon: '\u270E' },
    { id: 'music', title: 'Music', icon: '\u266A' },
    { id: 'settings', title: 'Settings', icon: '\u2699\uFE0E' }
  ];
  // \uFE0E above keeps iPhones from swapping the glyph for a grey emoji.

  // Before a run is loaded there is no walking dock, so the title's tray keeps its own way to the site's hub.
  var TITLE_ITEMS = FAN_ITEMS.filter(function (it) { return it.id === 'music' || it.id === 'settings'; })
    .concat({ id: 'site', title: 'Hub', icon: '\u2302' });

  function fanBadge(id, run) {
    if (id === 'formation') return (run.arenaPreset || []).length + '/' + (run.arenaPartyMax || 5);
    if (id === 'squad') return (run.siegeSquad || []).filter(Boolean).length + '/' + (run.siegeSquadMax || 3);
    if (id === 'siegelinq') return String((run.roster || []).length);
    if (id === 'journal') return (run.sigils || []).filter(function (x) { return x.earned; }).length + '/' + (run.sigils || []).length;
    return '';
  }

  function fanHtml(run) {
    var items = FAN_ITEMS.slice();
    if (run.akharUnlocked && run.phase !== 'VICTORY') items.splice(0, 0, { id: 'akhar', title: 'Akhar', icon: '\u2620' });
    return '<div class="cm-fan">' + items.map(function (it) {
      var badge = fanBadge(it.id, run);
      return '<button type="button" class="cm-fan-btn is-' + it.id + '" ' + (it.id === 'akhar' ? 'data-akhar' : 'data-panel="' + it.id + '"') + '>' +
        '<span class="cm-fan-ico" aria-hidden="true">' + it.icon + '</span><b>' + it.title + '</b>' +
        (badge ? '<em>' + esc(badge) + '</em>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function menuOpen() { var m = $('cmMenu'); return !!(m && !m.hidden); }

  function openMenu(panel) {
    if (!state.run && !introOn()) return false;
    if (!state.run) panel = panel && panel !== 'home' ? panel : 'title';
    var m = $('cmMenu');
    m.hidden = false;
    document.body.classList.add('cm-menu-open');
    if (state.overworld && state.overworld.hideSay) state.overworld.hideSay();
    toast(null);
    if (state.talk) state.talk.leave();
    setOverworldActive(false);
    menuPanel(panel || 'home');
    return true;
  }

  function closeMenu() {
    var m = $('cmMenu');
    if (!m || m.hidden) return;
    m.hidden = true;
    document.body.classList.remove('cm-menu-open');
    state.menuPanel = 'home';
    state.squadDraft = null;
    state.squadSlot = null;
    var screen = document.body.dataset.screen;
    if (screen === 'world' || screen === 'land') setOverworldActive(true);
    syncDock();
  }

  function menuPanel(id) {
    if (id === 'siegelings' || id === 'follower' || id === 'box') id = 'siegelinq';   // one tray now
    if (id === 'bag') id = 'items';
    state.menuPanel = id;
    var body = $('cmMenuBody');
    var title = $('cmMenuTitle'), eyebrow = $('cmMenuEyebrow');
    $('cmMenuBack').hidden = id === 'home' || id === 'title' || id === 'recap';
    var tray = document.querySelector('#cmMenu .cm-tray');
    if (tray) tray.dataset.trayPanel = id.split(':')[0]; // not data-panel: menuClick treats that as a tap target
    var run = state.run || {};
    var html = '';
    var tabs = '';
    if (id.indexOf('room:') === 0) {
      var room = (run.rooms || []).find(function (entry) { return entry.id === id.slice(5); });
      title.textContent = room ? room.keeper : 'Conversation';
      eyebrow.textContent = room ? room.name + ' · ' + run.gold + ' gold' : '';
      html = room ? roomPanel(run, room) : '';
    } else if (id === 'title') {
      // The title's options: what works before a run is loaded.
      title.textContent = 'Adventure'; eyebrow.textContent = 'Rally of the Realms';
      html = '<div class="cm-fan">' + TITLE_ITEMS.map(function (it) {
        return '<button type="button" class="cm-fan-btn is-' + it.id + '" data-panel="' + it.id + '">' +
          '<span class="cm-fan-ico" aria-hidden="true">' + it.icon + '</span><b>' + it.title + '</b></button>';
      }).join('') + '</div>';
    } else if (id === 'recap') {
      title.textContent = 'Recap';
      var said = (state.recap || []).length;
      eyebrow.textContent = said ? said + (said === 1 ? ' line' : ' lines') + ' so far' : 'Story so far';
      html = recapPanel();
    } else if (id === 'home') {
      title.textContent = squireName(run);
      eyebrow.textContent = 'Lv ' + (run.level || 1) + ' · ' + (run.gold || 0) + ' gold';
      html = fanHtml(run);
    } else if (id === 'siegelinq' || id === 'items') {
      title.textContent = 'SiegelinQ';
      eyebrow.textContent = id === 'items' ? plural((run.items || []).length, 'spare item') : plural((run.roster || []).length, 'Siegeling');
      tabs = tabsHtml([['siegelinq', 'Siegelings'], ['items', 'Items']], id);
      html = id === 'items' ? itemsPanel(run) : linqPanel(run);
    } else if (id.indexOf('give:') === 0) {
      var giving = itemDef(id.slice(5));
      title.textContent = 'Give ' + (giving ? giving.name : 'item'); eyebrow.textContent = 'SiegelinQ';
      html = givePanel(run, id.slice(5));
    } else if (id === 'music') {
      title.textContent = 'Music'; eyebrow.textContent = 'Soundtrack';
      html = '<div class="cm-music-host" id="cmMusicHost"></div>';
    } else if (id === 'squad') {
      title.textContent = 'SiegeSquad'; eyebrow.textContent = 'Siege battles';
      html = squadPanel(run);
    } else if (id.indexOf('mon:') === 0) {
      var c = rosterCard(id.slice(4));
      title.textContent = c ? c.name : 'Siegeling'; eyebrow.textContent = 'Siegeling';
      html = siegelingDetail(run, c);
    } else if (id.indexOf('evolve:') === 0) {
      title.textContent = 'Evolve'; eyebrow.textContent = 'For good';
      html = evolvePanel(run, rosterCard(id.slice(7)));
    } else if (id === 'codex') {
      title.textContent = 'CoDex'; eyebrow.textContent = 'Every Siegeling';
      html = '<p class="cm-muted cm-center-pad">Opening the CoDex…</p>';
      loadCodex();
    } else if (id.indexOf('dex:') === 0) {
      title.textContent = 'CoDex'; eyebrow.textContent = 'Entry';
      html = codexDetail(id.slice(4));
    } else if (id === 'squire') {
      title.textContent = 'Squire Bob'; eyebrow.textContent = 'SiegeKnight';
      html = squirePanel(run);
    } else if (id === 'journal' || id === 'sigils' || id === 'log') {
      title.textContent = 'Journal';
      eyebrow.textContent = id === 'log' ? 'Your story so far' : id === 'sigils' ? 'Council of Realms' : 'Quests';
      tabs = tabsHtml([['journal', 'Quests'], ['sigils', 'Sigils'], ['log', 'Log']], id);
      html = id === 'sigils' ? sigilsPanel(run) : journalPanel(run, id === 'log' ? 'log' : 'quests');
    } else if (id === 'settings') {
      title.textContent = 'Settings'; eyebrow.textContent = 'Look & feel';
      html = settingsPanel();
    }
    var tabHost = $('cmMenuTabs');
    tabHost.hidden = !tabs;
    tabHost.innerHTML = tabs;
    body.innerHTML = html;
    body.scrollTop = id === 'recap' ? body.scrollHeight : 0;   // the Recap opens on the newest line
    fitCutouts(body);
    if (id === 'music' && window.SiegelingsHubMusic && window.SiegelingsHubMusic.mountPanel) {
      try { window.SiegelingsHubMusic.mountPanel($('cmMusicHost')); } catch (e) { $('cmMusicHost').textContent = 'Music is unavailable.'; }
    }
    syncDock();
  }

  function tabsHtml(list, active) {
    return list.map(function (t) {
      return '<button type="button" class="cm-tab' + (t[0] === active ? ' is-on' : '') + '" data-panel="' + t[0] + '">' + t[1] + '</button>';
    }).join('');
  }

  // ---- SiegelinQ: follower, box and bag in one tray ----
  // Two tabs. Siegelings: tap one to open it, tap its star to have it follow Bob. Items: tap one, then tap who gets it.

  var LINQ_MARKS = { Arena: '\u25A6', Squad: '\u2694\uFE0E' };   // the fan's own glyphs

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function linqTile(run, c, tap, extra) {
    var held = itemDef((run.equipped || {})[c.id]), tags = [], level = c.leveling && c.leveling.level;
    if ((run.arenaPreset || []).indexOf(c.id) >= 0) tags.push('Arena');
    if ((run.siegeSquad || []).indexOf(c.id) >= 0) tags.push('Squad');
    return '<div class="cm-linq-mon" style="--cm-el-c:' + elColor(c.element) + '"><button type="button" class="cm-linq-open" ' + tap +
      ' aria-label="' + esc([c.name].concat(level ? 'level ' + level : [], tags, held ? 'holds ' + held.name : []).join(', ')) + '">' +
      '<span class="cm-fig">' + figureHtml(c, 240, true) + '</span><b>' + esc(c.name) + '</b>' +
      '<img class="cm-linq-el" src="' + elementIcon(c.element) + '" alt="">' +
      '<i>' + (level ? '<em>Lv ' + level + '</em> ' : '') + tags.map(function (t) { return LINQ_MARKS[t]; }).join(' ') + (held ? ' ' + esc(held.icon) : '') + '</i></button>' + (extra || '') + '</div>';
  }

  function linqPanel(run) {
    var follower = run.followerId || run.starterId;
    if (!(run.rosterCards || []).length) return '<p class="cm-muted">Catch wild Siegelings and they gather here.</p>';
    return '<p class="cm-linq-hint">Tap a \u2605 to choose who follows Bob.</p><div class="cm-linq-list">' + run.rosterCards.map(function (c) {
      var on = c.id === follower;
      return linqTile(run, c, 'data-panel="mon:' + esc(c.id) + '"', '<button type="button" class="cm-linq-star' + (on ? ' is-on' : '') +
        '" data-follow="' + esc(c.id) + '" aria-pressed="' + on + '" aria-label="' + esc(c.name) + ' follows Bob"><span aria-hidden="true">' +
        (on ? '\u2605' : '\u2606') + '</span></button>');
    }).join('') + '</div>';
  }

  function itemRow(id, open, note, action, count) {
    var d = itemDef(id) || { name: id, icon: '?', effect: '' };
    return '<button type="button" ' + open + ' class="cm-item rarity-' + esc(String(d.rarity || 'common').toLowerCase()) + '">' +
      '<span class="cm-item-ico" aria-hidden="true">' + esc(d.icon) + '</span><span><b>' + esc(d.name) + (count > 1 ? ' ×' + count : '') + '</b><small>' +
      esc(note || d.effect) + '</small></span><em>' + action + '</em></button>';
  }

  function itemsPanel(run) {
    var counts = {}, worn = run.equipped || {};
    (run.items || []).forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    var spare = Object.keys(counts), holders = Object.keys(worn).filter(function (id) { return worn[id]; });
    return (spare.length ? '<div class="cm-bag">' + spare.map(function (id) {
      return itemRow(id, 'data-panel="give:' + esc(id) + '"', '', 'Give', counts[id]);
    }).join('') + '</div>' : '<p class="cm-muted">No spare items. Wins can drop items to hold.</p>') +
      (holders.length ? '<h3 class="cm-menu-h">Held</h3><div class="cm-bag">' + holders.map(function (cid) {
        var c = rosterCard(cid);
        return itemRow(worn[cid], 'data-equip="" data-for="' + esc(cid) + '"', 'Held by ' + (c ? c.name : cid), 'Take back');
      }).join('') + '</div>' : '');
  }

  function givePanel(run, itemId) {
    var d = itemDef(itemId);
    return '<p class="cm-linq-hint">' + esc(d ? d.effect : '') + '<br>Tap who gets it. Their old item comes back.</p><div class="cm-linq-list">' +
      (run.rosterCards || []).map(function (c) {
        return linqTile(run, c, 'data-equip="' + esc(itemId) + '" data-for="' + esc(c.id) + '"');
      }).join('') + '</div>';
  }

  /** The stars change in place, so the list does not jump. */
  function followBob(cardId) {
    if (cardId === (state.run.followerId || state.run.starterId)) return;
    busy(function () {
      return api('/api/campaign/follower', { method: 'POST', body: { cardId: cardId } }).then(function (run) {
        state.run = run;
        if (state.overworld) {
          state.overworld.follower = starterFollower(run);
          state.overworld.invalidate();
        }
        document.querySelectorAll('.cm-linq-star').forEach(function (b) {
          var on = b.getAttribute('data-follow') === (run.followerId || run.starterId);
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
          b.firstElementChild.textContent = on ? '\u2605' : '\u2606';
        });
        toast(run.lastMessage || 'Follower set.');
      });
    });
  }

  // ---- Teams: ArenaTeam (Battle Table), SiegeSquad (Siege mode) ----

  var SQUAD_SLOTS = ['Left', 'Center', 'Right'];
  function squadPanel(run) {
    if (!state.squadDraft) state.squadDraft = (run.siegeSquad || [null, null, null]).slice(0, 3);
    while (state.squadDraft.length < 3) state.squadDraft.push(null);
    var draft = state.squadDraft;
    var sel = state.squadSlot == null ? null : state.squadSlot;
    var list = run.rosterCards || [];
    return '<p class="cm-muted">Your three for Siege battles in the wilds. Tap a slot, then a Siegeling. Order matters: enemies aim at positions.</p>' +
      '<div class="cm-squad">' + SQUAD_SLOTS.map(function (label, i) {
        var c = draft[i] ? rosterCard(draft[i]) : null;
        return '<button type="button" class="cm-squad-slot' + (sel === i ? ' is-picked' : '') + (c ? '' : ' is-empty') + '" data-squad-slot="' + i + '"' +
          (c ? ' style="--cm-el-c:' + elColor(c.element) + '"' : '') + '>' +
          '<span class="cm-squad-pos">' + label + '</span>' +
          '<span class="cm-fig">' + (c ? figureHtml(c, 240) : '') + '</span>' +
          '<b>' + (c ? esc(c.name) : 'Empty') + '</b>' +
          (c ? '<small>HP ' + esc(c.health != null ? c.health : '?') + ' · SPD ' + esc(c.speed != null ? c.speed : '?') + '</small>' : '<small>Tap, then pick</small>') +
          '</button>';
      }).join('') + '</div>' +
      (sel != null && draft[sel] ? '<button type="button" class="cm-linkbtn cm-squad-clear" data-squad-clear>Empty the ' + SQUAD_SLOTS[sel].toLowerCase() + ' slot</button>' : '') +
      '<h3 class="cm-menu-h">' + (sel != null ? 'Pick for ' + SQUAD_SLOTS[sel] : 'Your Siegelings') + '</h3>' +
      '<div class="cm-mon-grid">' + list.map(function (c) {
        var at = draft.indexOf(c.id);
        return monTile(c, run, at >= 0 ? ' is-party' : '').replace('data-panel="mon:' + esc(c.id) + '"', 'data-squad-pick="' + esc(c.id) + '"')
          .replace('</button>', (at >= 0 ? '<em class="cm-mon-badge">' + SQUAD_SLOTS[at] + '</em>' : '') + '</button>');
      }).join('') + '</div>';
  }

  function squadTap(t) {
    var slot = t.closest('[data-squad-slot]');
    if (slot) {
      var i = Number(slot.getAttribute('data-squad-slot'));
      state.squadSlot = state.squadSlot === i ? null : i;
      menuPanel('squad');
      return true;
    }
    if (t.closest('[data-squad-clear]')) {
      if (state.squadSlot != null) state.squadDraft[state.squadSlot] = null;
      menuPanel('squad');
      return true;
    }
    var pick = t.closest('[data-squad-pick]');
    if (pick) {
      var id = pick.getAttribute('data-squad-pick');
      var draft = state.squadDraft;
      var target = state.squadSlot;
      if (target == null) {
        // No slot picked: fill the first empty one, center first.
        [1, 0, 2].some(function (k) { if (!draft[k]) { target = k; return true; } return false; });
        if (target == null) { toast('Pick a slot to swap into first.'); return true; }
      }
      var from = draft.indexOf(id);
      if (from >= 0) draft[from] = draft[target];
      draft[target] = id;
      state.squadSlot = null;
      menuPanel('squad');
      return true;
    }
    return false;
  }

  function saveSquad() {
    var slots = (state.squadDraft || (state.run && state.run.siegeSquad) || []).slice(0, 3);
    busy(function () {
      return api('/api/campaign/squad', { method: 'POST', body: { slots: slots } }).then(function (run) {
        state.run = run;
        state.squadDraft = null;
        state.squadSlot = null;
        toast('SiegeSquad saved.');
        menuPanel('home');
      });
    });
  }

  function squireName(run) {
    var n = String((run && run.playerName) || '').trim();
    return !n || /^squire$/i.test(n) ? 'Squire Bob' : n;
  }

  function monTile(c, run, extra) {
    var item = itemDef((run.equipped || {})[c.id]);
    return '<button type="button" class="cm-mon' + (extra || '') + '" data-panel="mon:' + esc(c.id) + '" style="--cm-el-c:' + elColor(c.element) + '">' +
      '<span class="cm-fig">' + figureHtml(c, 240, true) + '</span>' +
      '<span class="cm-mon-txt"><b>' + esc(c.name) + '</b>' +
      '<small><img src="' + elementIcon(c.element) + '" alt="">' + esc(String(c.element || '').toLowerCase()) +
      ' · ' + esc(String(c.rarity || '').toLowerCase()) + '</small>' +
      '<small>HP ' + esc(c.health != null ? c.health : '?') + ' · SPD ' + esc(c.speed != null ? c.speed : '?') + '</small></span>' +
      (item ? '<span class="cm-mon-item" title="' + esc(item.name) + '">' + esc(item.icon) + '</span>' : '') + '</button>';
  }

  function bagHtml(bag, forCard) {
    if (!bag.length) return '<p class="cm-muted">No spare items. Wins can drop items to hold.</p>';
    var counts = {};
    bag.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    return '<div class="cm-bag">' + Object.keys(counts).map(function (id) {
      var d = itemDef(id) || { name: id, icon: '?', effect: '' };
      var tag = forCard ? 'button type="button" data-equip="' + esc(id) + '" data-for="' + esc(forCard) + '"' : 'div';
      return '<' + tag + ' class="cm-item rarity-' + esc(String(d.rarity || 'common').toLowerCase()) + '">' +
        '<span class="cm-item-ico">' + esc(d.icon) + '</span><span><b>' + esc(d.name) +
        (counts[id] > 1 ? ' ×' + counts[id] : '') + '</b><small>' + esc(d.effect) + '</small></span>' +
        (forCard ? '<em>Give</em>' : '') + '</' + (forCard ? 'button' : 'div') + '>';
    }).join('') + '</div>';
  }

  /** Bond hearts and, once Bob has bonded with it after a battle, its nature (CampaignBonds). */
  function bondHtml(c) {
    var b = c.bond;
    if (!b) return '';
    var hearts = '';
    for (var i = 0; i < b.maxHearts; i++) hearts += '<i' + (i < b.hearts ? ' class="is-on"' : '') + '>\u2665</i>';
    return '<h3 class="cm-menu-h">Bond</h3><div class="cm-bond"><span class="cm-bond-hearts" role="img" aria-label="' + b.hearts + ' of ' +
      b.maxHearts + ' hearts">' + hearts + '</span>' + (b.health ? '<span class="cm-chip is-gold">+' + b.health + ' Health</span>' : '') + '</div>' +
      '<p class="cm-muted">' + (c.nature ? '<b>' + esc(c.nature.label) + '.</b> ' + esc(c.nature.summary)
        : 'Nature unknown. Bond with it after a battle to find out.') +
      (b.nextHealthHeart ? ' Heart ' + b.nextHealthHeart + ' gives +1 Health.' : '') + '</p>';
  }

  function levelHtml(c) {
    var l = c.leveling, next = c.evolvesTo;
    if (!l) return '';
    var top = l.level >= l.max, pct = top ? 100 : Math.round(100 * l.xp / l.toNext);
    var html = '<h3 class="cm-menu-h">Level</h3><div class="cm-level"><b>Lv ' + l.level + '</b><span class="cm-xpbar"><i style="width:' + pct +
      '%"></i></span><small>' + (top ? 'Max level' : l.xp + ' / ' + l.toNext + ' XP') + '</small></div>' +
      '<p class="cm-muted">' + esc(l.build) + (l.bonuses.length ? ' So far: ' + esc(l.bonuses.join(', ')) + '.' : ' It earns XP from every battle it helps win.') +
      (l.next.length ? ' Next level: ' + esc(l.next.join(', ')) + '.' : '') + ' Foes match your team\u2019s average level.</p>';
    if (!next) return html + (c.evolvesFromId ? '<p class="cm-muted">This is its final form.</p>' : '');
    if (!top) return html + '<p class="cm-muted">At level ' + l.max + ' it can trade its levels to become ' + esc(next.name) + ' for good.</p>';
    return html + '<button type="button" class="cm-menu-cta" data-panel="evolve:' + esc(c.id) + '">Evolve into ' + esc(next.name) + '</button>';
  }

  /** The trade, side by side, before it is made: it cannot be undone. */
  function evolvePanel(run, c) {
    var next = c && c.evolvesTo;
    if (!next) return '<p class="cm-muted">That Siegeling has no next form.</p>';
    var other = next.owned && rosterCard(next.id);
    var column = function (m, level) {
      return '<div><span class="cm-fig">' + figureHtml(m, 320, true) + '</span><b>' + esc(m.name) + '</b><small>Level ' + level +
        '</small><span>' + esc(m.health) + ' Health</span><span>' + esc(m.speed) + ' Speed</span></div>';
    };
    return '<div class="cm-evolve" style="--cm-el-c:' + elColor(c.element) + '">' + column(c, c.leveling.level) +
      '<i aria-label="becomes">\u2192</i>' + column(next, 1) + '</div>' +
      '<p><b>' + esc(c.name) + ' becomes ' + esc(next.name) + ' for good.</b> It goes back to level 1 and loses these level bonuses: ' +
      esc(c.leveling.bonuses.join(', ')) + '.</p>' +
      (other ? '<p class="cm-evolve-warn"><b>You already have a ' + esc(next.name) + ' (level ' + other.leveling.level + ').</b> You can only keep one, so that one goes back to the wild. Anything it holds returns to your bag.</p>' : '') +
      '<p class="cm-muted">It keeps its bond, its held item and its place in your teams. This cannot be undone.</p>' +
      '<button type="button" class="cm-menu-cta" data-evolve="' + esc(c.id) + '">Evolve into ' + esc(next.name) + '</button>' +
      '<button type="button" class="cm-menu-danger" data-panel="mon:' + esc(c.id) + '">Not now</button>';
  }

  /** The old form dissolves into light and the new one steps out of it. A tap ends it early. */
  function playEvolution(before, after) {
    var box = document.createElement('div');
    box.className = 'cm-evolving';
    box.setAttribute('role', 'status');
    box.style.setProperty('--cm-el-c', elColor(after.element));
    box.innerHTML = '<span class="cm-fig is-old">' + figureHtml(before, 480, true) + '</span><span class="cm-fig is-new">' +
      figureHtml(after, 480, true) + '</span><p>' + esc(before.name) + ' evolved into <b>' + esc(after.name) + '</b>!</p>';
    document.body.appendChild(box);
    fitCutouts(box);
    var end = function () { box.remove(); };
    box.addEventListener('click', end);
    setTimeout(end, 4200);
  }

  function siegelingDetail(run, c) {
    if (!c) return '<p class="cm-muted">That Siegeling is not in your roster.</p>';
    var card = c.card || {};
    var held = itemDef((run.equipped || {})[c.id]);
    var inParty = (run.arenaPreset || []).indexOf(c.id) >= 0;
    var moves = (card.moves || []).slice(0, 4).map(function (m) {
      return '<li><b>' + esc(m.name || m.id || 'Move') + '</b>' + (m.description ? '<small>' + esc(m.description) + '</small>' : '') + '</li>';
    }).join('');
    return '<div class="cm-detail" style="--cm-el-c:' + elColor(c.element) + '">' +
      '<div class="cm-detail-art"><span class="cm-fig is-hero">' + figureHtml(c, 480) + '</span></div>' +
      '<div class="cm-detail-meta"><span class="cm-el" style="color:' + elColor(c.element) + '">' + esc(c.element) + '</span>' +
      '<span class="cm-chip">' + esc(String(c.rarity || '').toLowerCase()) + '</span>' +
      (inParty ? '<span class="cm-chip is-gold">In party</span>' : '') + '</div>' +
      '<div class="cm-stats-row"><span><b>' + esc(c.health != null ? c.health : '?') + '</b>Health</span>' +
      '<span><b>' + esc(c.speed != null ? c.speed : '?') + '</b>Speed</span>' +
      '<span><b>' + ((card.notches || []).length) + '</b>Notches</span></div>' +
      levelHtml(c) + bondHtml(c) +
      (moves ? '<h3 class="cm-menu-h">Moves</h3><ul class="cm-moves">' + moves + '</ul>' : '') +
      '<h3 class="cm-menu-h">Held item</h3>' +
      (held ? '<div class="cm-item rarity-' + esc(String(held.rarity || 'common').toLowerCase()) + '"><span class="cm-item-ico">' + esc(held.icon) +
        '</span><span><b>' + esc(held.name) + '</b><small>' + esc(held.effect) + '</small></span>' +
        '<button type="button" class="cm-linkbtn" data-equip="" data-for="' + esc(c.id) + '">Take back</button></div>'
        : '<p class="cm-muted">Holding nothing.</p>') +
      '<h3 class="cm-menu-h">Give an item</h3>' + bagHtml(run.items || [], c.id) +
      '<button type="button" class="cm-menu-cta" data-panel="formation">' + (inParty ? 'Move in Formation' : 'Add to party in Formation') + '</button>' +
      '</div>';
  }

  function loadCodex() {
    var done = function (dex) {
      state.codex = dex;
      if (state.menuPanel === 'codex') $('cmMenuBody').innerHTML = codexPanel(dex);
      fitCutouts($('cmMenuBody'));
    };
    api('/api/campaign/codex').then(done).catch(function (e) {
      if (state.menuPanel === 'codex') $('cmMenuBody').innerHTML = '<p class="cm-muted">' + esc(e.message || 'The CoDex is unavailable.') + '</p>';
    });
  }

  function codexEntry(id) {
    var list = (state.codex && state.codex.entries) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // Unknown Siegelings are silhouettes: same figure, blacked out, element still shown.
  function dexFigure(e, width) {
    return '<span class="cm-fig' + (e.status === 'unknown' ? ' is-silhouette' : '') + '">' + figureHtml(e, width || 240, true) + '</span>';
  }

  function codexPanel(dex) {
    // Open on the starter's element (a short page) rather than all ~130 entries.
    var filter = state.codexFilter || String((state.run && state.run.starterElement) || 'all').toLowerCase();
    var entries = (dex.entries || []).slice();
    var elements = [];
    entries.forEach(function (e) { var k = String(e.element || '').toLowerCase(); if (k && elements.indexOf(k) < 0) elements.push(k); });
    if (filter !== 'all') entries = entries.filter(function (e) { return String(e.element || '').toLowerCase() === filter; });
    return '<div class="cm-dex-top"><span><b>' + dex.caught + '</b> caught</span><span><b>' + dex.seen + '</b> seen</span><span><b>' + dex.total + '</b> total</span></div>' +
      '<div class="cm-dex-filters">' + ['all'].concat(elements).map(function (k) {
        return '<button type="button" class="cm-dex-f' + (k === filter ? ' is-on' : '') + '" data-dexf="' + k + '">' +
          (k === 'all' ? 'All' : '<img src="' + elementIcon(k) + '" alt="' + k + '">') + '</button>';
      }).join('') + '</div>' +
      '<div class="cm-dex-grid">' + entries.map(function (e, i) {
        var known = e.status !== 'unknown';
        return '<button type="button" class="cm-dex is-' + e.status + '" data-panel="dex:' + esc(e.id) + '" style="--cm-el-c:' + elColor(e.element) + '">' +
          '<span class="cm-dex-no">#' + String(i + 1).padStart(3, '0') + '</span>' + dexFigure(e) +
          '<b>' + (known ? esc(e.name) : '???') + '</b>' +
          '<small><img src="' + elementIcon(e.element) + '" alt="">' + (e.status === 'caught' ? '● caught' : known ? '○ seen' : '') + '</small></button>';
      }).join('') + '</div>';
  }

  function codexDetail(id) {
    var e = codexEntry(id);
    if (!e) return '<p class="cm-muted">Unknown entry.</p>';
    var known = e.status !== 'unknown';
    var chain = [];
    var from = e.evolvesFromId ? codexEntry(e.evolvesFromId) : null;
    var prev = from && from.evolvesFromId ? codexEntry(from.evolvesFromId) : null;
    if (prev) chain.push(prev);
    if (from) chain.push(from);
    chain.push(e);
    (e.evolvesTo || []).forEach(function (n) {
      var x = codexEntry(n);
      if (x) { chain.push(x); (x.evolvesTo || []).forEach(function (m) { var y = codexEntry(m); if (y) chain.push(y); }); }
    });
    return '<div class="cm-detail" style="--cm-el-c:' + elColor(e.element) + '">' +
      '<div class="cm-detail-art">' + dexFigure(e, 480).replace('cm-fig', 'cm-fig is-hero') + '</div>' +
      '<h3 class="cm-dex-name">' + (known ? esc(e.name) : '???') + '</h3>' +
      '<div class="cm-detail-meta"><span class="cm-el" style="color:' + elColor(e.element) + '">' + esc(e.element) + '</span>' +
      '<span class="cm-chip">' + esc(String(e.rarity || '').toLowerCase()) + '</span>' +
      '<span class="cm-chip' + (e.status === 'caught' ? ' is-gold' : '') + '">' + (e.status === 'caught' ? 'Caught' : known ? 'Seen' : 'Not found yet') + '</span></div>' +
      (known ? '<div class="cm-stats-row"><span><b>' + esc(e.health) + '</b>Health</span><span><b>' + esc(e.speed) + '</b>Speed</span></div>' : '') +
      (chain.length > 1 ? '<h3 class="cm-menu-h">Evolution line</h3><div class="cm-evo">' + chain.map(function (x, i) {
        return (i ? '<span class="cm-evo-arrow" aria-hidden="true">›</span>' : '') +
          '<button type="button" class="cm-evo-step' + (x.id === e.id ? ' is-here' : '') + '" data-panel="dex:' + esc(x.id) + '">' +
          dexFigure(x) + '<small>' + (x.status !== 'unknown' ? esc(x.name) : '???') + '</small></button>';
      }).join('') + '</div>' : '') +
      '<p class="cm-muted">' + (e.status === 'caught' ? 'Part of your roster.' : known ? 'Seen in battle. Catch it in the wilds of its Land.'
        : 'Not met yet. Look for it where ' + esc(String(e.element || '').toLowerCase()) + ' Siegelings roam.') + '</p></div>';
  }

  function squirePanel(run) {
    var sq = run.squire || {};
    var xpNeed = run.xpToNext || 0;
    var pct = xpNeed ? Math.min(100, Math.round(100 * (run.xp || 0) / xpNeed)) : 100;
    var passive = sq.passive || null, active = sq.active || null;
    var caught = (run.roster || []).length;
    var sig = (run.sigils || []).filter(function (x) { return x.earned; }).length;
    return '<div class="cm-squire">' +
      '<div class="cm-squire-card"><img src="/img/sprites/squire-bob/down-idle.webp" alt="Squire Bob" width="160" height="200">' +
      '<div><span class="cm-eyebrow">SiegeKnight</span><h3>' + esc(squireName(run)) + '</h3>' +
      '<div class="cm-level"><b>Lv ' + (run.level || 1) + '</b><span class="cm-xpbar"><i style="width:' + pct + '%"></i></span>' +
      '<small>' + (xpNeed ? (run.xp || 0) + ' / ' + xpNeed + ' XP' : 'Max level') + '</small></div>' +
      '<p class="cm-muted">Each level adds +1 to Bob’s passive and active ability in Arena battles.</p></div></div>' +
      (passive ? '<div class="cm-ability"><span class="cm-chip">Passive</span><b>' + esc(passive.name) + '</b><p>' + esc(passive.description) + '</p></div>' : '') +
      (active ? '<div class="cm-ability"><span class="cm-chip is-gold">Active</span><b>' + esc(active.name) + '</b><p>' + esc(active.description || '') + '</p></div>' : '') +
      '<div class="cm-stats-row is-4"><span><b>' + caught + '</b>Caught</span><span><b>' + (run.seenCount || 0) + '</b>Seen</span>' +
      '<span><b>' + (run.ralliedLandIds || []).length + '</b>Realms</span><span><b>' + sig + '</b>Sigils</span></div>' +
      strategiesList(run) + '</div>';
  }

  // Strategy / Deception rows: name, kind and cost chip, rules text.
  function supportRow(c, action) {
    var cost = c.cost > 0 ? c.cost + ' ' + String(c.costElement || 'any').toLowerCase() : 'free';
    return '<div class="cm-room-action cm-support"><div><b>' + esc(c.name) + ' <span class="cm-chip' + (c.kind === 'Deception' ? '' : ' is-gold') + '">' +
      esc(c.kind) + ' · ' + esc(cost) + '</span></b><small>' + esc(c.description || '') + '</small></div>' + (action || '') + '</div>';
  }

  function strategiesList(run) {
    var list = run.strategies || [];
    if (!list.length) return '';
    return '<h3 class="cm-menu-h">Strategies & Deceptions (' + list.length + ')</h3><div class="cm-room-actions">' +
      list.map(function (c) { return supportRow(c); }).join('') + '</div>';
  }

  function recruitPanel(run) {
    var offers = run.roomOffers || [];
    if (!offers.length) return '<p class="cm-muted cm-center-pad">No new companions here today. Try another city.</p>';
    var rows = offers.map(function (card) {
      var item = card.itemId && (run.itemDefs || []).find(function (d) { return d.id === card.itemId; });
      var have = item ? run.items.filter(function (id) { return id === item.id; }).length : run.gold;
      var price = item ? card.cost + ' × ' + item.name : card.cost + ' gold';
      return '<div class="cm-room-action cm-offer"><span class="cm-fig">' + figureHtml(card, 160, true) +
        '</span><div><b>' + esc(card.name) + '</b><small>' + esc(card.element) + ' · ' + esc(card.rarity) +
        '</small><small>' + esc(card.health) + ' HP · ' + esc(card.speed) + ' Speed</small></div>' +
        '<button type="button" class="siege-btn cm-menu-cta" data-recruit="' + esc(card.id) + '"' +
        (have < card.cost ? ' disabled' : '') + '>' + (item ? 'Trade' : 'Recruit') + ' · ' + esc(price) +
        (item ? '<small>In bag · ' + have + '</small>' : '') + '</button></div>';
    });
    return '<div class="cm-room-actions">' + rows.join('') + '</div>';
  }

  function roomPanel(run, room) {
    if (room.kind === 'broker' || room.kind === 'trader') return recruitPanel(run);
    if (room.id === run.strategyRoom) {
      var offers = (run.strategyOffers || []).map(function (c) {
        return supportRow(c, '<button class="siege-btn cm-menu-cta" type="button" data-learn="' + esc(c.id) + '"' +
          (run.gold < c.price ? ' disabled' : '') + '>Learn · ' + c.price + ' gold</button>');
      });
      var lodge = '<h3 class="cm-menu-h">Learn from Scout Iona</h3><div class="cm-room-actions">' +
        (offers.length ? offers.join('') : '<p class="cm-muted">You know every card Iona can teach your Siegelings for now.</p>') + '</div>' +
        strategiesList(run);
      room = Object.assign({}, room, { stock: room.stock || [] });
      return roomPanelBase(run, room) + lodge;
    }
    return roomPanelBase(run, room);
  }

  /** A greyed button alone does not say why: short of gold, it says so. */
  function priceWord(run, price) { return run.gold < price ? 'Need ' + price + ' gold' : 'Buy · ' + price + ' gold'; }

  function roomPanelBase(run, room) {
    var rows = room.stock.map(function (stock) {
      var def = (run.itemDefs || []).find(function (item) { return item.id === stock.itemId; });
      if (!def) return '';
      return '<div class="cm-room-action"><div><b>' + esc(def.name) + '</b><small>' + esc(def.effect) +
        '</small></div><button class="siege-btn cm-menu-cta" type="button" data-room-buy="' + esc(def.id) + '"' +
        (run.gold < stock.price ? ' disabled' : '') + '>' + priceWord(run, stock.price) + '</button></div>';
    });
    // Maps are not items: the server lists only the ones this counter may sell now, and the ones already bought.
    (run.mapStock || []).forEach(function (map) {
      var shows = map.areaId === 'wildlands' ? 'Every road, hamlet and meadow' : (CampaignRooms.doors[map.areaId] || {}).cave ? 'Every chamber and chest' : 'Every street and door';
      rows.push('<div class="cm-room-action cm-room-map"><span class="cm-room-map-ico" aria-hidden="true">' + MAP_ICON + '</span><div><b>Map of ' + esc(map.name.replace(/^The /, 'the ')) + '</b><small>' + shows + '</small></div>' +
        (map.owned ? '<strong class="cm-room-owned">Owned</strong>' : '<button class="siege-btn cm-menu-cta" type="button" data-room-map="' + esc(map.areaId) + '"' +
          (run.gold < map.price ? ' disabled' : '') + '>' + priceWord(run, map.price) + '</button>') + '</div>');
    });
    (run.placeQuests || []).filter(function (quest) { return quest.room === room.id; }).forEach(function (quest) {
      var action = quest.stage === 'AVAILABLE' ? 'accept' : quest.stage === 'FOUND' ? 'claim' : '';
      var text = quest.stage === 'COMPLETE' ? 'Completed' : quest.stage === 'FOUND' ? quest.found : quest.brief;
      rows.push('<div class="cm-room-action"><div><b>' + esc(quest.title) + '</b><small>' + esc(text) + '</small></div>' +
        (action ? '<button class="siege-btn cm-menu-cta" type="button" data-place-quest="' + esc(quest.id) +
          '" data-quest-action="' + action + '">' + (action === 'accept' ? 'Accept' : 'Claim · ' + quest.reward + ' gold') + '</button>' : '') +
        '</div>');
    });
    return '<div class="cm-room-actions">' + rows.join('') + '</div>';
  }

  function journalPanel(run, tab) {
    var lands = run.lands || [];
    var quests = [];
    var rallies = (run.ralliedLandIds || []).length, need = run.ralliesToUnlockAkhar || 4;
    // Elder Sigils are not the four core Legendaries this quest counts, so a later jump does not read "8/4".
    var sigilsHeld = (run.sigils || []).filter(function (x) { return x.earned && KNIGHT_NAMES[x.landId]; }).length, sigNeed = run.sigilsToUnlockAkhar || 4;
    // The opening quest: the Knight who shared the starter's affinity invited you to
    // their Land. Rally more of that element, beat the Land's rival, then the Knight.
    var op = run.opening;
    if (op) {
      var opLand = lands.filter(function (l) { return l.id === op.landId; })[0] || {};
      var target = op.rallyTarget || 2;
      var have = Math.min(openingRallied(run, op), target);
      var opText = openingText(run, op, opLand);
      quests.push({ main: true, done: !!opLand.rallied, title: op.knight + '’s invitation', text: opText, el: op.element,
        pct: opLand.rallied ? 1 : (have / target + (opLand.rivalCleared ? 1 : 0)) / 3 });
    }
    var knights = knightsToFind(run);
    if (knights) quests.push({ title: 'Find the Knights (optional)', text: knights.text, pct: knights.met / knights.of });
    quests.push({ main: true, done: run.phase === 'VICTORY', title: 'Rally of the Realms',
      text: run.phase === 'VICTORY' ? 'Raidlord Akhar has fallen.' : run.akharUnlocked ? 'Challenge Raidlord Akhar from the Sanctuary.'
        : 'Beat Glacia, Tweeg, Pyla and Airek, then defeat the Legendary in each of their temples (' + sigilsHeld + '/' + sigNeed + ' Legendaries).',
      pct: Math.min(1, (rallies + sigilsHeld) / (need + sigNeed)) });
    // Quest 1 is the four core realms; an Outer realm's road may open early, but it joins the list only once Quest 2
    // starts (or Bob has rallied it anyway).
    var outerOpen = !!(run.story && run.story.questOneComplete);
    lands.filter(function (l) { return l.rallied || (l.unlocked && (KNIGHT_NAMES[l.id] || outerOpen)); }).forEach(function (l) {
      var sig = (run.sigils || []).filter(function (x) { return x.landId === l.id; })[0];
      var trials = (sig && sig.templeSteps) || 4, cleared = (sig && sig.templeStep) || 0, total = 2 + trials + 1;
      var step = (l.rivalCleared ? 1 : 0) + (l.rallied ? 1 : 0) + (l.rallied ? cleared : 0) + (sig && sig.earned ? 1 : 0);
      var temple = (sig && sig.templeName) || 'the Legendary Temple';
      var next = !l.rivalCleared ? 'Beat the rival at the Rival Arena.' : !l.rallied ? 'Challenge the realm’s SiegeKnight.'
        : (sig && sig.earned) ? 'Realm complete.'
        : cleared < trials ? 'Clear ' + temple + '’s trials (' + cleared + '/' + trials + ').'
        : 'Defeat ' + ((sig && sig.legendary && sig.legendary.name) || 'the Legendary') + ' in ' + temple + '.';
      quests.push({ done: !!(sig && sig.earned), title: l.name, text: next, pct: Math.min(1, step / total), el: (l.elements || [])[0] });
    });
    (run.placeQuests || []).filter(function (quest) { return quest.stage !== 'AVAILABLE'; }).forEach(function (quest) {
      quests.push({ title: quest.title, done: quest.stage === 'COMPLETE',
        text: quest.stage === 'COMPLETE' ? 'Completed' : quest.stage === 'FOUND' ? quest.found : quest.brief,
        pct: quest.stage === 'COMPLETE' ? 1 : quest.stage === 'FOUND' ? .75 : .25 });
    });
    var log = (run.journal || []).slice().reverse();
    if (tab === 'log') {
      var intro = window.CampaignIntro;
      var pages = chapterPages(run).map(function (sigil) {
        var page = intro.chapter(sigil.element);
        return '<button type="button" class="cm-btn" data-chapter-page="' + esc(page.id) + '">' + esc(page.name) + '</button>';
      });
      var gallery = pages.length ? '<section class="cm-chapter-gallery"><b>Legendary paper pages</b><div>' + pages.join('') + '</div></section>' : '';
      var entries = (run.journal || []).slice().reverse();
      return gallery + (entries.length ? '<ol class="cm-log">' + entries.map(function (e) {
        var d = new Date(e.at || 0);
        return '<li class="is-' + esc(e.kind || 'story') + '"><time>' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + '</time>' + esc(e.text) + '</li>';
      }).join('') + '</ol>' : '<p class="cm-muted">Your story starts here.</p>');
    }
    return '<div class="cm-quests">' + quests.map(function (q) {
      return '<div class="cm-quest' + (q.main ? ' is-main' : '') + (q.done ? ' is-done' : '') + '"' + (q.el ? ' style="--cm-el-c:' + elColor(q.el) + '"' : '') + '>' +
        '<b>' + (q.done ? '✓ ' : '') + esc(q.title) + '</b><p>' + esc(q.text) + '</p>' +
        '<span class="cm-qbar"><i style="width:' + Math.round((q.pct || 0) * 100) + '%"></i></span></div>';
    }).join('') + '</div>';
  }

  function sigilsPanel(run) {
    var list = run.sigils || [];
    var earned = list.filter(function (x) { return x.earned; }).length;
    return '<div class="cm-sigil-top"><span>Beat each Land’s SiegeKnight, clear its Legendary Temple and defeat the Legendary to earn its Sigil.</span><b>' + earned + ' / ' + list.length + '</b></div>' +
      '<div class="cm-sigils">' + list.map(function (sg) {
        var lg = sg.legendary || { id: '', name: 'Legendary', element: sg.element };
        var status = sg.earned ? 'Earned'
          : !sg.shrineOpen ? 'Beat ' + sg.landName + '’s SiegeKnight'
          : sg.templeNext === 'LEGENDARY' ? 'Defeat ' + lg.name
          : 'Temple trials ' + (sg.templeStep || 0) + '/' + (sg.templeSteps || 4);
        return '<div class="cm-sigil' + (sg.earned ? ' is-earned' : '') + '" style="--cm-el-c:' + elColor(sg.element) + '">' +
          '<img class="cm-sigil-el" src="' + elementIcon(sg.element) + '" alt="">' +
          (sg.earned ? '' : '<span class="cm-sigil-lock" aria-hidden="true">🔒</span>') +
          '<span class="cm-fig' + (sg.earned ? '' : ' is-silhouette') + '">' + figureHtml(lg, 240, true) + '</span>' +
          '<b>' + esc(sg.element.charAt(0).toUpperCase() + sg.element.slice(1)) + ' Sigil</b>' +
          '<small>' + esc(lg.name) + ' · ' + esc(sg.landName) + '</small>' +
          '<em>' + esc(status) + '</em></div>';
      }).join('') + '</div>';
  }

  // ---- Settings: accent colour + world filter (per device) ---------------------

  var ACCENTS = { gold: 'Gold', ember: 'Ember', frost: 'Frost', verdant: 'Verdant', violet: 'Violet', rose: 'Rose' };
  var FILTERS = { none: 'None', warm: 'Warm', cool: 'Cool', vivid: 'Vivid', dusk: 'Dusk', sepia: 'Sepia', noir: 'Noir' };

  function loadSettings() {
    try { return JSON.parse(localStorage.getItem('cmSettings') || '{}') || {}; } catch (e) { return {}; }
  }

  function applySettings(cfg) {
    cfg = cfg || loadSettings();
    var root = document.documentElement;
    root.setAttribute('data-cm-accent', ACCENTS[cfg.accent] ? cfg.accent : 'gold');
    root.setAttribute('data-cm-filter', FILTERS[cfg.filter] ? cfg.filter : 'none');
    root.classList.toggle('cm-no-minimap', cfg.minimap === false);
  }

  function saveSetting(key, value) {
    var cfg = loadSettings();
    cfg[key] = value;
    try { localStorage.setItem('cmSettings', JSON.stringify(cfg)); } catch (e) { /* private mode: applies this visit only */ }
    applySettings(cfg);
  }

  function settingsPanel() {
    var cfg = loadSettings();
    var accent = ACCENTS[cfg.accent] ? cfg.accent : 'gold';
    var filter = FILTERS[cfg.filter] ? cfg.filter : 'none';
    return '<h3 class="cm-menu-h">UI colour</h3><div class="cm-swatches">' + Object.keys(ACCENTS).map(function (k) {
      return '<button type="button" class="cm-swatch is-' + k + (k === accent ? ' is-on' : '') + '" data-accent="' + k + '"><i></i>' + ACCENTS[k] + '</button>';
    }).join('') + '</div>' +
      '<h3 class="cm-menu-h">World filter</h3><div class="cm-filters">' + Object.keys(FILTERS).map(function (k) {
        return '<button type="button" class="cm-filter is-' + k + (k === filter ? ' is-on' : '') + '" data-filter="' + k + '"><i></i>' + FILTERS[k] + '</button>';
      }).join('') + '</div>' +
      '<h3 class="cm-menu-h">Map</h3><label class="cm-toggle"><input type="checkbox" data-minimap' + (cfg.minimap === false ? '' : ' checked') + '> Show minimap</label>' +
      (state.run ? '<h3 class="cm-menu-h">Campaign</h3><button type="button" class="cm-menu-danger" data-end-campaign>End this campaign</button>' : '') +
      '<p class="cm-muted">Colour and filter are saved on this device.</p>';
  }

  function menuClick(ev) {
    var t = ev.target;
    var page = t.closest('[data-chapter-page]');
    if (page && state.run) {
      var element = page.getAttribute('data-chapter-page');
      if (chapterPages(state.run).some(function (sigil) { return sigil.element === element; })) showChapter(element);
      return;
    }
    var recruit = t.closest('[data-recruit]');
    if (recruit) {
      var offer = state.run.roomOffers.find(function (card) { return card.id === recruit.dataset.recruit; });
      if (offer) updatePlace('/api/campaign/room/recruit', { roomId: state.run.interior, cardId: offer.id,
        itemId: offer.itemId, cost: offer.cost }, state.menuPanel);
      return;
    }
    var buy = t.closest('[data-room-buy]'), quest = t.closest('[data-place-quest]');
    var learn = t.closest('[data-learn]');
    if (learn) {
      updatePlace('/api/campaign/strategy/learn', { cardId: learn.getAttribute('data-learn') }, state.menuPanel);
      return;
    }
    if (buy) {
      updatePlace('/api/campaign/room/buy', { itemId: buy.getAttribute('data-room-buy') }, state.menuPanel);
      return;
    }
    var map = t.closest('[data-room-map]');
    if (map) {
      updatePlace('/api/campaign/room/buy-map', { areaId: map.getAttribute('data-room-map') }, state.menuPanel);
      return;
    }
    if (quest) {
      updatePlace('/api/campaign/quest', { id: quest.getAttribute('data-place-quest'),
        action: quest.getAttribute('data-quest-action') }, state.menuPanel);
      return;
    }
    if (t.closest('[data-menu-close]')) { closeMenu(); return; }
    if (state.menuPanel === 'squad' && squadTap(t)) return;
    var star = t.closest('[data-follow]');
    if (star) { followBob(star.getAttribute('data-follow')); return; }
    if (t.closest('[data-akhar]')) {
      openPreBattle({ kind: 'akhar' }, 'Raidlord Akhar');
      return;
    }
    var p = t.closest('[data-panel]');
    if (p) {
      var id = p.getAttribute('data-panel');
      if (id === 'formation') {
        openPresetFrom();
        return;
      }
      if (id === 'map') {
        closeMenu();
        if (PaperMap) PaperMap.open(true);
        return;
      }
      if (id === 'site') {
        closeMenu();
        if (state.nav) state.nav.openShield();
        return;
      }
      menuPanel(id);
      return;
    }
    var eq = t.closest('[data-equip]');
    if (eq) {
      var forId = eq.getAttribute('data-for'), from = state.menuPanel;
      busy(function () {
        return api('/api/campaign/equip', { method: 'POST', body: { cardId: forId, itemId: eq.getAttribute('data-equip') || null } })
          .then(function (run) { state.run = run; menuPanel(from.indexOf('mon:') === 0 ? from : 'items'); toast(run.lastMessage || 'Done.'); });
      });
      return;
    }
    var ev = t.closest('[data-evolve]');
    if (ev) {
      var before = rosterCard(ev.getAttribute('data-evolve'));
      busy(function () {
        return api('/api/campaign/evolve', { method: 'POST', body: { cardId: before.id, release: !!before.evolvesTo.owned } }).then(function (run) {
          state.run = run;
          if (state.overworld) {
            state.overworld.follower = starterFollower(run);
            state.overworld.invalidate();
          }
          renderHudParty(run);
          menuPanel('mon:' + before.evolvesTo.id);
          playEvolution(before, rosterCard(before.evolvesTo.id));
        });
      });
      return;
    }
    var f = t.closest('[data-dexf]');
    if (f) { state.codexFilter = f.getAttribute('data-dexf'); $('cmMenuBody').innerHTML = codexPanel(state.codex); fitCutouts($('cmMenuBody')); return; }
    var a = t.closest('[data-accent]');
    if (a) { saveSetting('accent', a.getAttribute('data-accent')); menuPanel('settings'); return; }
    var fl = t.closest('[data-filter]');
    if (fl) { saveSetting('filter', fl.getAttribute('data-filter')); menuPanel('settings'); return; }
    if (t.closest('[data-end-campaign]')) {
      if (!confirm('End this campaign? Your Squire’s progress will be lost.')) return;
      busy(function () {
        return api('/api/campaign/abandon', { method: 'POST' }).then(function () {
          store(RUN_TOKEN_KEY, null);
          location.reload();
        });
      });
    }
  }

  function menuBack() {
    var id = state.menuPanel || 'home';
    state.squadDraft = null;
    state.squadSlot = null;
    if (id.indexOf('room:') === 0) closeMenu();
    else if (id.indexOf('mon:') === 0) menuPanel('siegelinq');
    else if (id.indexOf('give:') === 0) menuPanel('items');
    else if (id.indexOf('evolve:') === 0) menuPanel('mon:' + id.slice(7));
    else if (id.indexOf('dex:') === 0) { menuPanel('codex'); }
    else menuPanel(state.run ? 'home' : 'title');
  }

  var RESUME_ELEMENTS = {
    fire: 1, earth: 1, wind: 1, water: 1, ice: 1, shadow: 1,
    electric: 1, metal: 1, undead: 1, psychic: 1, poison: 1, light: 1
  };
  var RESUME_SPRITES = {
    pyla: '/img/sprites/pyla/stage.webp',
    tweeg: '/img/sprites/tweeg/stage.webp',
    glacia: '/img/sprites/glacia/stage.webp',
    'ser-airek': '/img/sprites/ser-airek/stage.webp',
    tessa: '/img/sprites/tessa/stage.webp',
    kellan: '/img/sprites/kellan/stage.webp',
    milo: '/img/sprites/milo/stage.webp',
    nia: '/img/sprites/nia/stage.webp'
  };

  function resumeShortFoe(label, ab) {
    if (ab && ab.enemyTrainer && ab.enemyTrainer.name) return ab.enemyTrainer.name;
    var s = String(label || 'Opponent');
    var ofIdx = s.indexOf(' of ');
    return ofIdx > 0 && s.length > 22 ? s.slice(0, ofIdx) : s;
  }

  function resumeFoeAvatar(ab, enemyUnits, kind, landId) {
    var tid = ab && ab.enemyTrainer && ab.enemyTrainer.id ? String(ab.enemyTrainer.id).toLowerCase() : '';
    if (tid && RESUME_SPRITES[tid]) return '<img class="cm-res-sprite" src="' + RESUME_SPRITES[tid] + '" alt="">';
    if (ab && ab.enemyTrainer && ab.enemyTrainer.artUrl) {
      return '<img class="cm-res-sprite is-card" src="' + esc(ab.enemyTrainer.artUrl) + '" alt="">';
    }
    if (kind === 'KNIGHT' && landId) {
      var byLand = { fire: 'pyla', earth: 'tweeg', ice: 'glacia', wind: 'ser-airek' }[landId];
      if (byLand && RESUME_SPRITES[byLand]) return '<img class="cm-res-sprite" src="' + RESUME_SPRITES[byLand] + '" alt="">';
    }
    var lead = enemyUnits && enemyUnits[0];
    if (lead) return '<span class="cm-fig">' + figureHtml(lead, 180, true) + '</span>';
    return '<span class="cm-res-crest" aria-hidden="true">&#x2694;&#xFE0E;</span>';
  }

  function resumeUnitStrip(units, side) {
    if (!units || !units.length) return '';
    return '<div class="cm-res-units is-' + side + '">' + units.slice(0, 5).map(function (u) {
      var hp = u.hp != null ? u.hp : u.health;
      var max = u.maxHp != null ? u.maxHp : (u.health || hp || 1);
      var pct = max > 0 && hp != null ? Math.max(0, Math.min(100, Math.round(hp * 100 / max))) : 100;
      return '<div class="cm-res-unit" style="--cm-el-c:' + elColor(u.element) + '" title="' + esc(u.name || u.id) +
        (hp != null ? ' (' + hp + '/' + max + ' HP)' : '') + '">' +
        '<span class="cm-fig">' + figureHtml(u, 110, true) + '</span>' +
        (hp != null ? '<span class="cm-res-uhp"><i style="width:' + pct + '%"></i></span>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function resumeHpBar(hp, maxHp, energy, isEnemy) {
    if (hp == null || maxHp == null) return '';
    var safeMax = Math.max(1, maxHp);
    var pct = Math.max(0, Math.min(100, Math.round(hp * 100 / safeMax)));
    var tone = isEnemy ? 'is-foe' : (pct <= 30 ? 'is-low' : pct <= 60 ? 'is-mid' : 'is-high');
    return '<div class="cm-res-vitals">' +
      '<div class="cm-res-hp-meta"><b>' + hp + ' / ' + safeMax + ' HP</b>' +
        (energy != null ? '<span class="cm-res-en" title="Board energy">&#x26A1;&#xFE0E; ' + energy + '</span>' : '') +
      '</div>' +
      '<span class="cm-res-hpbar ' + tone + '"><i style="width:' + pct + '%"></i></span>' +
    '</div>';
  }

  function resumeProgressBlock(run, kind, sigil, el) {
    var inTemple = (kind === 'TEMPLE' || kind === 'TEMPLE_SIEGE' || kind === 'LEGENDARY') && sigil;
    if (inTemple) {
      var steps = sigil.templeSteps || 4;
      var cleared = Math.min(steps, sigil.templeStep || 0);
      var lg = sigil.legendary || { id: '', name: 'Legendary', element: el };
      var nodes = [];
      for (var i = 0; i < steps; i++) {
        var done = i < cleared;
        var active = kind !== 'LEGENDARY' && i === cleared;
        nodes.push('<span class="cm-res-step' + (done ? ' is-done' : active ? ' is-now' : '') + '">' +
          '<b>' + (done ? '&#x2713;' : (i + 1)) + '</b><small>' + (active ? 'Now' : 'Trial ' + (i + 1)) + '</small></span>');
      }
      var bossActive = kind === 'LEGENDARY';
      nodes.push('<span class="cm-res-step is-boss' + (sigil.earned ? ' is-done' : bossActive ? ' is-now' : '') +
        '" title="' + esc((lg.name || 'Legendary') + ' · ' + titleCase(el) + ' Sigil') + '">' +
        '<b><img src="' + elementIcon(el) + '" alt=""></b><small>' + esc(titleCase(el) + ' Sigil') + '</small></span>');
      return '<div class="cm-res-ladder" style="--cm-el-c:' + elColor(el) + '">' + nodes.join('') + '</div>';
    }
    var core = ['fire', 'earth', 'ice', 'wind'];
    var byLand = {};
    (run.sigils || []).forEach(function (s) { byLand[s.landId] = s; });
    var rallied = run.ralliedLandIds || [];
    var medals = core.map(function (id) {
      var s = byLand[id] || { element: id, landName: titleCase(id), earned: false };
      var isRallied = rallied.indexOf(id) >= 0;
      return '<span class="cm-res-medal' + (s.earned ? ' is-earned' : isRallied ? ' is-rallied' : '') +
        '" style="--cm-el-c:' + elColor(id) + '" title="' + esc(s.landName + (s.earned ? ' · Sigil earned' : isRallied ? ' · Rallied' : '')) + '">' +
        '<img src="' + elementIcon(id) + '" alt=""><small>' + esc(titleCase(id)) + '</small></span>';
    }).join('');
    var lvl = run.level || 1;
    var xp = run.xp || 0;
    var need = run.xpToNext || 0;
    var xpPct = need > 0 ? Math.min(100, Math.round(xp * 100 / need)) : 100;
    return '<div class="cm-res-medals">' + medals + '</div>' +
      '<div class="cm-res-xp"><span>Squire Lv. ' + lvl + '</span><span class="cm-res-xpbar"><i style="width:' + xpPct + '%"></i></span>' +
      '<small>' + (need > 0 ? xp + ' / ' + need + ' XP' : 'MAX') + '</small></div>';
  }

  function renderEncounterResume(run) {
    state.run = run;
    var wild = run.phase === 'WILD_BATTLE';
    var ab = run.activeBattle || {};
    var kind = String(ab.kind || run.pendingArenaKind || (wild ? 'WILD' : 'DUEL')).toUpperCase();
    var label = ab.encounter || run.lastBattleEncounter || (wild ? (run.pendingCaptureName || 'Wild Pack') : 'Arena Opponent');
    var landId = ab.landId || run.currentLandId || (run.area && run.area !== 'sanctuary' && run.area !== 'wildlands' ? run.area : null);
    var land = (run.lands || []).filter(function (l) { return l.id === landId; })[0] || null;
    var sigil = (run.sigils || []).filter(function (s) { return s.landId === landId; })[0] || null;
    var el = String(ab.element || (land && land.elements && land.elements[0]) || run.starterElement || 'ice').toLowerCase();
    if (!RESUME_ELEMENTS[el]) el = 'ice';
    var elLabel = titleCase(el);
    var landName = (land && land.name) || (ab.area === 'sanctuary' ? 'Sanctuary City' : ab.area === 'wildlands' ? 'The Wildlands' : titleCase(ab.area || run.area || 'the Realms'));
    var templeName = (sigil && sigil.templeName) || (elLabel + ' Temple');
    var legendName = (sigil && sigil.legendary && sigil.legendary.name) || ('the ' + elLabel + ' Legendary');
    var story = run.story || {};
    var chapter = (story.actOneComplete && story.act2 && story.act2.next && story.act2.next !== 'DONE')
      ? 'Act 2 · The Seam'
      : story.questOneComplete ? 'Quest 2 · The Outer Knight' : 'Act 1 · Rally of the Realms';

    var kicker = wild ? 'Siege in progress' : 'Arena duel in progress';
    var stakes = wild
      ? (run.lastMessage || 'Your Siege encounter is still underway. Jump back in to finish the round.')
      : 'Your Arena fight with ' + label + ' is still open on the table.';
    var reward = 'Gold & XP';
    var isBossScene = false;

    if (kind === 'TEMPLE' || kind === 'TEMPLE_SIEGE') {
      var tSteps = (sigil && sigil.templeSteps) || 4;
      var tNow = Math.min(tSteps, ((sigil && sigil.templeStep) || 0) + 1);
      kicker = templeName + ' · Trial ' + tNow + ' of ' + tSteps;
      stakes = 'Break the Warden’s line to push deeper into ' + templeName + ' toward ' + legendName + '’s ' + elLabel + ' Sigil.';
      reward = tNow >= tSteps ? 'Opens ' + legendName + '’s Sanctum' : 'Unlocks Trial ' + (tNow + 1);
      isBossScene = true;
    } else if (kind === 'LEGENDARY') {
      kicker = templeName + ' · Sigil Boss Duel';
      stakes = 'Bring down ' + legendName + ' to claim the ' + elLabel + ' Sigil and seal ' + landName + '’s oath.';
      reward = elLabel + ' Sigil';
      isBossScene = true;
    } else if (kind === 'KNIGHT') {
      kicker = landName + ' · Realm SiegeKnight';
      stakes = 'Defeat ' + label + ' to rally ' + landName + ' and unlock ' + templeName + '.';
      reward = 'Rally ' + landName;
      isBossScene = true;
    } else if (kind === 'RIVAL') {
      kicker = landName + ' · Rival Duel';
      stakes = 'Win this duel to clear the path toward ' + (land ? knightName(land.id) : 'the realm’s SiegeKnight') + '.';
      reward = 'Path to SiegeKnight';
    } else if (kind === 'AMBUSH' || kind === 'RAIDER') {
      kicker = landName + ' · Raider Ambush';
      stakes = 'Drive the raiders back before they scatter your warband and claim the road.';
      reward = 'Road Cleared';
    } else if (kind === 'OUTER' || kind === 'OUTER_SIEGE') {
      var oNow = Math.min(4, (story.outerTrials || 0) + 1);
      kicker = 'Outer Trial ' + oNow + ' of 4';
      stakes = 'Prove yourself before the Outer Knights to earn Bob’s knighting ceremony in Sanctuary.';
      reward = 'Outer Trial ' + oNow + '/4';
      isBossScene = true;
    } else if (kind === 'ELDER') {
      kicker = landName + ' · Elder Trial';
      stakes = 'Stand against the ancient order to earn an Elder Sigil before the seam tears wider.';
      reward = 'Elder Sigil';
      isBossScene = true;
    } else if (kind === 'LORD') {
      kicker = 'Act 2 · Siegelord Trial';
      stakes = 'Every Siegelord you best draws Bob closer to bonding with Iternity.';
      reward = 'Siegelord Trial';
      isBossScene = true;
    } else if (kind === 'COSMOSIS') {
      kicker = 'Final Clash · The Seam';
      stakes = 'Hold the line against Cosmosis and decide the fate of every realm.';
      reward = 'Save the Realms';
      isBossScene = true;
    } else if (kind === 'AKHAR') {
      kicker = 'Final Duel · Raidlord Akhar';
      stakes = 'Your rallied realms fortify the line. End Akhar’s raid on Sanctuary once and for all.';
      reward = 'Campaign Victory';
      isBossScene = true;
    } else if (kind === 'SPAR') {
      kicker = 'Sanctuary Gate · Friendly Siege';
      stakes = 'Trade blows with ' + (story.foil || 'your rival') + ' to sharpen your SiegeSquad before hitting the road.';
      reward = 'Gate Opened';
    } else if (kind === 'WILD') {
      kicker = landName + ' · Wild Encounter';
      stakes = 'Subdue ' + label + ' to bond with it and add a new ally to your warband.';
      reward = 'Recruit Ally';
    }

    var turnText = ab.turn
      ? (wild ? 'Round ' + ab.turn : 'Turn ' + ab.turn + (ab.battlePhase ? ' · ' + titleCase(ab.battlePhase) : ''))
      : (wild ? 'Siege open' : 'Table open');

    var playerUnits = (ab.playerUnits && ab.playerUnits.length)
      ? ab.playerUnits
      : (run.arenaPreset || []).map(rosterCard).filter(Boolean);
    var enemyUnits = ab.enemyUnits || [];

    var bgUrl = isBossScene ? '/img/lands/locations/' + el + '-boss.webp' : '/img/lands/' + el + '.webp';
    var obj = mapObjective(run);
    var objText = (obj && obj.text) || ('Continue your journey through ' + landName + '.');
    var recent = (run.journal || []).slice(-3).reverse();
    var recapHtml = recent.length
      ? '<ol class="cm-res-log">' + recent.map(function (entry) {
          var d = entry.at ? new Date(entry.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
          return '<li class="is-' + esc(entry.kind || 'story') + '"><span>' + esc(entry.text) + '</span>' +
            (d ? '<time>' + esc(d) + '</time>' : '') + '</li>';
        }).join('') + '</ol>'
      : '<p class="cm-res-empty">You and <b>' + esc(starterName(run.starterId)) + '</b> are forging your legend across the realms.</p>';

    var placeLabel = land ? land.name : landName;
    var screenEl = $('screenArenaResume');
    if (screenEl) screenEl.style.setProperty('--cm-el-c', elColor(el));
    document.body.style.setProperty('--cm-res-el', elColor(el));
    var host = $('cmArenaResumeBody');
    if (host) {
      host.innerHTML =
        '<div class="cm-res-wrap" style="--cm-el-c:' + elColor(el) + ';--cm-hero-el:' + elColor(run.starterElement || el) + '">' +
          '<article class="cm-res-hero">' +
            '<div class="cm-res-banner" style="background-image:url(' + esc(bgUrl) + ')">' +
              '<div class="cm-res-hero-top">' +
                '<span class="cm-res-live"><i aria-hidden="true"></i>' + esc(wild ? 'Siege live' : 'Duel live') + ' · ' + esc(turnText) + '</span>' +
                '<span class="cm-res-place"><img src="' + elementIcon(el) + '" alt="">' + esc(placeLabel) + '</span>' +
              '</div>' +
              '<div class="cm-res-hero-head">' +
                '<span class="cm-res-kicker">' + esc(kicker) + '</span>' +
                '<h2 class="cm-res-title">' + esc(label) + '</h2>' +
              '</div>' +
            '</div>' +
            '<div class="cm-res-hero-body">' +
              '<p class="cm-res-stakes" id="cmArenaResumeMsg">' + esc(stakes) + '</p>' +
              '<div class="cm-res-vs">' +
                '<div class="cm-res-side is-player">' +
                  '<div class="cm-res-fighter">' +
                    '<div class="cm-res-avatar"><img class="cm-res-sprite" src="/img/sprites/squire-bob/stage.webp" alt=""></div>' +
                    '<div class="cm-res-who"><b>' + esc(run.playerName || 'Squire Bob') + '</b><small>Lv. ' + (run.level || 1) + ' · ' + playerUnits.length + ' alive</small></div>' +
                  '</div>' +
                  resumeHpBar(ab.playerHp, ab.playerMaxHp, ab.playerEnergy, false) +
                  resumeUnitStrip(playerUnits, 'player') +
                '</div>' +
                '<div class="cm-res-mid" aria-hidden="true"><span class="cm-res-badge">VS</span></div>' +
                '<div class="cm-res-side is-foe">' +
                  '<div class="cm-res-fighter">' +
                    '<div class="cm-res-avatar">' + resumeFoeAvatar(ab, enemyUnits, kind, landId) + '</div>' +
                    '<div class="cm-res-who"><b>' + esc(resumeShortFoe(label, ab)) + '</b><small>' +
                      (enemyUnits.length ? enemyUnits.length + ' alive' : esc(elLabel + ' team')) + '</small></div>' +
                  '</div>' +
                  resumeHpBar(ab.enemyHp, ab.enemyMaxHp, ab.enemyEnergy, true) +
                  resumeUnitStrip(enemyUnits, 'foe') +
                '</div>' +
              '</div>' +
            '</div>' +
          '</article>' +
          '<div class="cm-res-grid">' +
            '<section class="cm-res-card is-story">' +
              '<div class="cm-res-card-head">' +
                '<span class="cm-res-tag">' + esc(chapter) + '</span>' +
                '<span class="cm-res-reward">' + esc(reward) + '</span>' +
              '</div>' +
              '<p class="cm-res-obj"><b>Next</b><span>' + esc(objText) + '</span></p>' +
              resumeProgressBlock(run, kind, sigil, el) +
            '</section>' +
            '<section class="cm-res-card is-recap">' +
              '<div class="cm-res-card-head">' +
                '<span class="cm-res-tag is-recap">Story so far</span>' +
                '<span class="cm-res-roster">' + (run.roster || []).length + ' Siegelings</span>' +
              '</div>' +
              recapHtml +
            '</section>' +
          '</div>' +
          '<p class="cm-res-note">' + (wild
            ? 'Jump straight back into your active Siege round.'
            : 'Return to duel drops you back on the table. Withdraw steps back to ' + esc(placeLabel) + ' so you can tune your ArenaTeam.') +
          '</p>' +
        '</div>';
      fitCutouts(host);
    }

    $('cmArenaRetreat').hidden = wild;
    $('cmArenaResume').textContent = wild ? 'Return to Battle' : 'Return to duel';
  }

  function goToArena(soloToken) {
    store(SOLO_TOKEN_KEY, soloToken);
    leaveFor('/play?campaign=1');
  }

  function busy(fn) {
    if (state.busy) return;
    state.busy = true;
    Promise.resolve().then(fn).catch(function (e) { toast(e.message || String(e)); })
      .finally(function () { state.busy = false; });
  }

  // The resume line read the raw id ("sundile"); show the partner's card name.
  /** The partner's name now: a starter that evolved for good goes by its new form's. */
  function starterName(id) {
    var form = state.run && id === state.run.starterId && rosterCard(state.run.starterFormId);
    if (form) return form.name;
    var hit = null;
    ((state.options && state.options.starters) || []).forEach(function (s) { if (s.id === id) hit = s; });
    return hit && hit.name ? hit.name : (id || 'your partner');
  }

  function mountShieldNavigation() {
    if (!window.SiegelingsShieldNavigation) return;
    // While walking, the FAB opens the SiegelinQ fan (and closes it again); its Hub
    // button, or the fan's Main Menu flank, opens the site shield.
    var nav = state.nav = window.SiegelingsShieldNavigation.mountLinks();
    nav.setPrimaryClickHandler(function (info) {
      if (info && info.shieldOpen) return false;
      if (menuOpen()) { closeMenu(); return true; }
      // The map is one of the shield's trays, so the shield puts it away too (or hurries a journey under way).
      if (mapOpen()) { if (PaperMap.travelling()) PaperMap.act(); PaperMap.close(); return true; }
      if (!state.run && introOn()) return openMenu('title');
      var screen = document.body.dataset.screen;
      if (state.run && (screen === 'world' || screen === 'land')) return openMenu('home');
      return false;
    });
    document.addEventListener('sg-hub-music-change', function () {
      if (menuOpen() && state.menuPanel === 'music') syncDock();
      if (state.overworld && state.overworld.root) renderHudMusic(state.overworld.root);
    });
  }

  function loadingError() {
    $('screenLoading').classList.add('is-error');
    $('cmLoadStatus').textContent = 'Couldn’t load your adventure.';
    $('cmLoadRetry').hidden = false;
  }

  function boot() {
    $('cmLoadRetry').addEventListener('click', function () { location.reload(); });
    applySettings();
    bindFormationDrag();
    mountShieldNavigation();
    mountWorldMap();
    $('cmMenu').addEventListener('click', menuClick);
    $('cmMenu').addEventListener('change', function (ev) {
      if (ev.target.matches('[data-minimap]')) saveSetting('minimap', ev.target.checked);
    });
    $('cmMenuBack').addEventListener('click', menuBack);
    document.addEventListener('keydown', function (ev) {
      // stopImmediatePropagation: the intro's own Escape (skip) must not also run.
      if (ev.key === 'Escape' && menuOpen()) { ev.stopImmediatePropagation(); closeMenu(); }
    });
    show('loading');
    api('/api/campaign/options').then(function (options) {
      state.options = options;
      var existing = load(RUN_TOKEN_KEY) || options.accountRunToken;
      function prepPrologue() {
        renderStarters(options);
        show('start');
      }
      if (!existing) { prepPrologue(); playIntro('new'); return; }
      store(RUN_TOKEN_KEY, existing);
      // Return to Adventure from a battle this tab started: straight back to the map, no title.
      $('cmLoadStatus').textContent = 'Restoring your adventure…';
      if (returningFromBattle(existing)) {
        api('/api/campaign/settle', { method: 'POST' }).then(applyRun).catch(function (e) {
          try { sessionStorage.removeItem(BATTLE_LOCATION_KEY); } catch (err) {}
          if (e.message !== 'Campaign run not found.') {
            loadingError();
            return;
          }
          store(RUN_TOKEN_KEY, null);
          prepPrologue();
          playIntro('new');
        });
        return;
      }
      // A saved run opens on the title too, with Continue; the run settles while the title plays.
      var pressed = false, settled = null;
      function resume() {
        if (pressed && settled) applyRun(settled);
      }
      var intro = playIntro('continue', function () { pressed = true; resume(); });
      api('/api/campaign/settle', { method: 'POST' }).then(function (run) { settled = run; resume(); }).catch(function (e) {
        if (e.message !== 'Campaign run not found.') { loadingError(); return; }
        store(RUN_TOKEN_KEY, null);
        prepPrologue();
        if (intro && intro.setMode && state.titleOn) intro.setMode('new');   // still on the title: it becomes a new game
        else playIntro('new');
      });
    }).catch(function (e) {
      loadingError();
    });

    document.body.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-starter]');
      if (t) {
        selectStarter(t.getAttribute('data-starter'));
        return;
      }
      t = ev.target.closest('[data-act]');
      if (t) {
        var act = t.getAttribute('data-act');
        var landId = t.getAttribute('data-land');
        handleOverworldAct(act, landId ? { landId: landId, label: t.textContent } : null);
        return;
      }
      if (document.body.dataset.screen === 'preset' && ev.target.closest('#screenPreset')) {
        formationTap(ev.target);
      }
    });

    $('cmRecapBtn').addEventListener('click', toggleRecap);
    $('cmStartBtn').addEventListener('click', function () {
      var step = state.prologue;
      if (step !== PROLOGUE_ORDER[PROLOGUE_ORDER.length - 1]) {
        if (step === 'choose' && !state.selectedStarter) return;
        state.prologue = PROLOGUE_ORDER[PROLOGUE_ORDER.indexOf(step) + 1] || 'choose';
        paintPrologue();
        return;
      }
      busy(function () {
        return api('/api/campaign/start', {
          method: 'POST',
          body: { starterId: state.selectedStarter, playerName: 'Squire' }
        }).then(function (run) {
          var paper = enterCityFromPaper();
          applyRun(run);
          if (paper) paper();
        });
      });
    });
    $('cmPresetBack').addEventListener('click', function () { state.preBattle = null; returnFromPreset(); });
    $('cmPresetSave').addEventListener('click', function () {
      var ids = formationIds();
      var cells = {};
      ids.forEach(function (id) { cells[id] = state.formation[id]; });
      busy(function () {
        return api('/api/campaign/preset', { method: 'POST', body: { cardIds: ids, cells: cells,
          cosmosisFight: !!(state.preBattle && state.preBattle.kind === 'cosmosis') } })
          .then(function (run) {
            state.run = run;
            // The battle's placement rules may move a unit to the nearest linked square.
            var moved = ids.filter(function (id) { return run.presetCells && run.presetCells[id] !== cells[id]; });
            var receipt = moved.length ? 'Saved. ' + moved.map(function (id) { var c = rosterCard(id); return c ? c.name : id; }).join(', ') +
              ' moved to a square it can link from.' : (state.preBattle ? 'To battle!' : 'ArenaTeam saved.');
            if (state.preBattle) { toast(receipt); return startArena(state.preBattle); }
            returnFromPreset(run, { showBanner: false });
            toast(receipt);
          });
      });
    });
    // Walking dock: SiegelinQ menu on the left, A on the right (the FAB is the site shield).
    document.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-dock-left]')) { dockLeft(); return; }
      if (ev.target.closest('[data-act-btn]')) dockRight();
    });
    $('cmArenaResume').addEventListener('click', function () {
      if (state.run && state.run.phase === 'WILD_BATTLE') {
        coverBattle('wild');
        leaveFor('/siege?campaign=1');
        return;
      }
      var tok = (state.run && state.run.soloToken) || load(SOLO_TOKEN_KEY);
      if (!tok) {
        toast('No open duel to return to.');
        return;
      }
      goToArena(tok);
    });
    $('cmArenaRetreat').addEventListener('click', function () {
      busy(function () {
        return api('/api/campaign/arena/retreat', { method: 'POST' }).then(applyRun);
      });
    });
    $('cmEndBtn').addEventListener('click', function () {
      if (!confirm('End this campaign?')) return;
      busy(function () {
        return api('/api/campaign/abandon', { method: 'POST' }).then(function () {
          store(RUN_TOKEN_KEY, null);
          location.reload();
        });
      });
    });
    $('cmNewBtn').addEventListener('click', function () {
      state.prologue = 'approach';
      state.selectedStarter = null;
      applyRun(null);
      renderStarters(state.options);
      playIntro('new');
    });

  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
