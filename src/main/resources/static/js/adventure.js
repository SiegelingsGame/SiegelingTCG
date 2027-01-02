/* Siege — Siegelings Adventure roguelike client.
 * Talks to /api/siege/**. All rules run server-side; this file renders state
 * and submits actions. Signed-in runs resolve through the account checkpoint;
 * localStorage retains only a device fallback token for guest/legacy runs.
 *
 * Screens: setup (paged: mode -> knight -> warband) -> branching map (SVG DAG) ->
 * battle stage / interactive rest camp / cache dig minigame → rewards → result.
 *
 * Battles are round-based (team Speed decides who acts first — shown as a
 * race track). The server streams presentation events that this client plays
 * back as projectiles and action moments. Enemy attacks telegraph the notch
 * they target: red markers on threatened spaces. */
(function () {
  'use strict';

  var TOKEN_KEY = 'siegeToken';
  var campaignBattle = new URLSearchParams(window.location.search).get('campaign') === '1';
  var CAMPAIGN_PATH = '/campaign';
  // Where every exit out of a run lands: the redesigned hub, on its Play screen.
  // NOT '/play' - that path still serves the battle table's old welcome/mode
  // overlay, so leaving Siege used to drop the player into the layout the
  // redesign replaced. The hub addresses its Play screen by query rather than by
  // path (SCREEN_PATH maps it to '/home'), and ?screen= survives a reload, which
  // a pushed '/home' would not. The same href is on .siege-back and the resume dock's Play in adventure.html.
  var SIEGE_EXIT_PATH = '/home?screen=play';
  var state = {
    roster: null,
    run: null,
    knightId: null,
    party: [],          // selected siegeling ids (max 3)
    // 'STANDARD' or 'ENDLESS' — which run the knight/warband steps are building.
    runMode: 'STANDARD',
    endlessVets: [],    // Endless only: picked veterans as "teamId|sourceCardId" keys
    elementFilter: 'ALL',
    // Ready-to-use first: the long tail of locked Siegelings (and their art)
    // only loads behind the grid's "View more" tile or the All chip.
    rosterFilter: 'READY',
    setupStep: 'mode',
    selectedCardId: null,
    knightSelectedItem: null,
    busy: false,
    warbandLoading: false,
    warbandLoadToken: 0,
    warbandArtShown: false,
    knightDetailId: null,
    interactionResult: null,
    pendingKnightUnlock: null,
    campMenu: null,
    deferBattleHandRender: false,
    runMenuReturnFocus: null,
    // Vitals held during event playback (id -> {hp,maxHp,shield,alive}), or null
    // when not playing back. See heldVitals().
    vitals: null
  };

  var EL_ICON = {
    FIRE: '🔥', WATER: '💧', EARTH: '🪨', WIND: '🌪️', ICE: '❄️', SHADOW: '🌑',
    ELECTRIC: '⚡', METAL: '⚙️', UNDEAD: '💀', PSYCHIC: '🔮', POISON: '☠️', LIGHT: '✨', NEUTRAL: '◇'
  };
  var EL_COLOR = {
    FIRE: '#ff501e', WATER: '#3296ff', EARTH: '#b48c50', WIND: '#96ffb4', ICE: '#76e6ff',
    SHADOW: '#9a63d6', ELECTRIC: '#ffe63c', METAL: '#a0aab4', UNDEAD: '#8c78a0',
    PSYCHIC: '#c896ff', POISON: '#78dc50', LIGHT: '#fff0b0', NEUTRAL: '#95a5a6'
  };
  // One effect per status, identical on your Siegelings and on foes, and each
  // owns a territory no other status touches — mirrored from SiegeCombatEngine.
  var STATUS_META = {
    BURN: { icon: '🔥', label: 'Burn', tip: '1 damage at end of each round' },
    SLOW: { icon: '❄️', label: 'Slow', timed: true, tip: '−2 Speed; reapply freezes' },
    STUN: { icon: '💫', label: 'Stun', tip: 'Skips its next action' },
    LEECH: { icon: '💚', label: 'Leech', tip: 'Heals the attacker for HP damage dealt' },
    SHOCK: { icon: '⚡', label: 'Shock', tip: 'Takes 2 damage when it next acts' },
    DISORIENT: { icon: '🌬️', label: 'Disorient', tip: 'Next single-target action hits a random target' },
    POISON: { icon: '☠️', label: 'Poison', tip: 'Next heal is absorbed (cures it)' },
    SOAK: { icon: '💧', label: 'Soak', timed: true, tip: 'Takes +1 from every hit' },
    RUST: { icon: '⚙️', label: 'Rust', timed: true, tip: 'Cannot gain Shield' },
    CURSE: { icon: '🌑', label: 'Curse', timed: true, tip: 'Its Advantage riders do not fire' },
    INSIGHT: { icon: '👁️', label: 'Insight', tip: 'Its next action applies no statuses' },
    BLIND: { icon: '✨', label: 'Blind', tip: 'Its ability values −1' },
    WITHER: { icon: '💀', label: 'Wither', timed: true, tip: '−2 max HP at its turn start' }
  };

  // Reference copy for a card's potential Advantage rider. The server remains
  // authoritative when a card is actually played; this table lets every
  // Siegeling detail sheet explain the rider before that unit holds the token.
  var ADVANTAGE_RIDERS = {
    FIRE: ['Kindle: target gains +1 Attack for this battle.', 'Sear: deal 2 additional damage.'],
    EARTH: ['Fortify: grant 4 Shield.', 'Stagger: apply Slow.'],
    WIND: ['Tailwind: recover 1 AP after this card.', 'Headwind: apply Shock.'],
    WATER: ['Mend: heal 3 additional HP.', 'Flow: heal the Advantage holder for 2.'],
    ICE: ['Frostguard: grant 3 Shield.', 'Deep Chill: Slow, or Stun an already-Slow target.'],
    ELECTRIC: ['Charge: gain 1 Knight Ultimate Charge.', 'Arc: deal 2 damage to another enemy.'],
    METAL: ['Plate: grant 5 Shield.', 'Expose: break 4 Shield, or deal 1 damage.'],
    SHADOW: ['Veil: heal 2 and grant 2 Shield.', 'Drain: deal 2 damage and heal the holder for 2.'],
    UNDEAD: ['Graveguard: heal 3 if the target is below half HP.', 'Reap: deal 3 damage if the target is below half HP.'],
    PSYCHIC: ['Insight: draw 1 card.', 'Confuse: apply Shock.']
  };
  // Status → the element that inflicts it, mirroring
  // ElementalAfflictionCatalog.java. Statuses arrive from auras and riders, not
  // from something flying across the arena, so they light this element around
  // the unit's border instead of firing a projectile.
  var STATUS_ELEMENT = {
    BURN: 'FIRE', SLOW: 'ICE', STUN: 'EARTH', LEECH: 'EARTH', SHOCK: 'ELECTRIC',
    DISORIENT: 'WIND', POISON: 'POISON', SOAK: 'WATER', RUST: 'METAL',
    CURSE: 'SHADOW', INSIGHT: 'PSYCHIC', BLIND: 'LIGHT', WITHER: 'UNDEAD'
  };
  var NODE_ICON = { BATTLE: '⚔️', ELITE: '🔺', REST: '🏕️', TREASURE: '💎', BROKER: '🐾', SMITH: '🔨', CARAVAN: '🐫', EVENT: '❔', RIFT: '🌀', TABLE: '🎴', BOSS: '👑' };
  // Pixel icon trial (js/pixel-icons.js): the sprite for this key when the set
  // has one, else the emoji it stands in for — so a dashboard-made item or a
  // node type without a sprite still renders exactly as before.
  function pxIcon(key, fallback) {
    var px = window.SgPixelIcons;
    return (px && key && px.img(key)) || esc(fallback == null ? '' : fallback);
  }
  // The run payload names an event by title only (no id), so sprites key off it.
  function eventIconKey(title) {
    return 'event:' + String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  // Stands a sprite character in a stop's NPC slot (the framed glyph is the
  // fallback). The frame goes with has-px so the figure stands in the scene.
  function dressNpc(npc, key) {
    var glyph = npc && npc.querySelector('[aria-hidden]');
    if (!glyph) return;
    if (!glyph.dataset.glyph) glyph.dataset.glyph = glyph.textContent;
    var html = window.SgPixelIcons && window.SgPixelIcons.img(key);
    npc.classList.toggle('has-px', !!html);
    glyph.innerHTML = html || esc(glyph.dataset.glyph);
  }
  var NODE_TINT = { BATTLE: '#8fa3bf', ELITE: '#ff6e6e', REST: '#7ee787', TREASURE: '#ffd066', BROKER: '#c896ff', SMITH: '#e0935a', CARAVAN: '#ff9d6b', EVENT: '#ffc95a', RIFT: '#5eead4', TABLE: '#ff7f9c', BOSS: '#ff9a3c' };
  // What the lantern's cards say before they turn over (js/siege-board.js draws the same signs).
  var SIGN_TINT = { BLADES: '#ff8f7a', HEARTH: '#ffb454', STRANGE: '#c896ff', UNKNOWN: '#8fa3bf' };
  // The ribbon under a stop's name, where the name alone already says "Skirmish" or "Rift".
  var NODE_KIND = { BATTLE: 'Battle', ELITE: 'Hard battle', REST: 'Heal or shop', TREASURE: 'Loot', EVENT: 'A choice', RIFT: 'Portal', BROKER: 'Recruits', SMITH: 'Upgrades', CARAVAN: 'Shop', TABLE: 'A wager', BOSS: 'Boss' };
  // One line per emblem, shown in the map key (🗝️ Key on the map HUD). Kept
  // beside NODE_ICON so a new node type is obvious when it has no entry here.
  var NODE_LEGEND = [
    ['BATTLE', 'Skirmish', 'A standard fight. Win for XP, gold and a reward pick.'],
    ['ELITE', 'Elite siege', 'A harder fight with a richer reward — and real risk.'],
    ['REST', 'Rest camp', 'Heal the warband, upgrade a card or shop the camp stock.'],
    ['TREASURE', 'Cache', 'Dig for loot. Digging deeper pays more and wakes trouble.'],
    ['EVENT', 'Event', 'An encounter with a choice; outcomes vary.'],
    ['RIFT', 'Rift', 'A rare portal. Step through for a random new Land, or travel past to stay.'],
    ['BROKER', 'Broker', 'Recruit or hire an extra Siegeling for the run.'],
    ['SMITH', 'Smith', 'Chisel a card into a stronger one, or scrap one.'],
    ['CARAVAN', 'Caravan', 'Trade goods and buy items with run gold.'],
    ['TABLE', 'Boss\'s table', 'Stake one of your best moves on a drawn token. Gold: it comes back stronger. Black: the boss holds it until you beat it. You can walk away.'],
    ['BOSS', 'Siegelord', 'The stage boss. Clearing it ends the stage.']
  ];
  // The other two things a card can be on the map table: face-down, or sealed.
  var SIGN_LEGEND = [
    ['BLADES', 'Blades', 'Face-down. A battle or an Elite.'],
    ['HEARTH', 'Hearth', 'Face-down. A rest camp, broker, smith or caravan.'],
    ['STRANGE', 'Strange', 'Face-down. An event, a cache or a rift.']
  ];
  var MAP_RULE_LEGEND = [
    ['pass', 'Shortcut', 'Skips a stop. You give up that stop\'s XP, gold and drops. It always leads to a card you can see.'],
    ['side', 'Side road', 'One stop more before you move up: another chance at XP, gold and drops. The boss cannot see it, so a step in the dark there gives no seal.'],
    ['lantern', 'Lantern', 'One oil turns over the cards on your paths in the next two steps. A fight it shows you starts with 4 shield on each Siegeling. Elites, caravans and camps have oil. Each new Land adds one.'],
    ['foot', 'Step in the dark', 'Walking onto a face-down card pays gold at once, more for each one in a row. A fight you walk into blind also offers an item.'],
    ['seal', 'Seal', 'Every step in the dark up the road gives the boss a seal. It makes the boss tougher, and it turns a stop ahead into an ambush. Win that ambush to break the seal and take the item inside.']
  ];
  var NODE_STATE_LEGEND = [
    ['current', 'Where you stand', 'Your warband is here now.'],
    ['reachable', 'Open path', 'Gold ring. Tap it to see the stop, then Travel.'],
    ['cleared', 'Cleared', 'Marked ✓ and dimmed; already resolved.'],
    ['locked', 'Not connected', 'Faded. No route there from here.']
  ];
  var CAMP_ICON = { REST: '🔥', TRIM_LAMP: '🪔', SHOP_OIL: '🪔', SHOP_CARD: '🃏', SHOP_HEAL: '🍲', SHOP_UPGRADE: '⚒️', SHOP_MENU: '🛒', BROKER: '🐾', BROKER_SWAP: '⇄', MERC: '⚔️', BROKER_MENU: '♞' };
  var PASSIVE_META = {
    SHIELD: { icon: '🛡', name: 'Bulwark' },
    ATTACK: { icon: '⚔', name: 'Warlord' },
    SPEED: { icon: '⚡', name: 'Vanguard' },
    HEALTH: { icon: '❤', name: 'Warden' },
    LOOT: { icon: '🪙', name: 'Quartermaster' },
    MARSHAL: { icon: '🚩', name: 'Marshal' }
  };

  // ---- API -----------------------------------------------------------
  var AUTH_TOKEN_KEY = 'sieglingsAuthToken';
  // Sentinel meaning "the credential lives in the httpOnly session cookie". It is
  // the whole value, not a prefix: an earlier prefix test never matched it, so every
  // cookie-mode player sent `Authorization: Bearer cookie`. That bogus header beat
  // the cookie bridge server-side (an explicit Authorization header always wins),
  // which is why an expedition never recognised the signed-in account.
  var COOKIE_SESSION_VALUE = 'cookie';
  function authHeaders(extra) {
    var headers = extra || {};
    try {
      var token = localStorage.getItem(AUTH_TOKEN_KEY) || '';
      if (token && token !== COOKIE_SESSION_VALUE && !headers.Authorization) {
        headers.Authorization = 'Bearer ' + token;
      }
    } catch (e) { /* ignore */ }
    return headers;
  }
  var API_TIMEOUT_MS = 30000;

  function api(path, opts) {
    opts = opts || {};
    // Tutorial mode is a simulated expedition: it answers every /api/siege call
    // from an in-memory run so the guided tour never touches the player's
    // account, saves or gold. Every screen below still runs unmodified.
    if (!campaignBattle && window.SiegeTutorial && window.SiegeTutorial.active()) {
      return window.SiegeTutorial.respond(path, opts.body || {});
    }
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, API_TIMEOUT_MS) : null;
    return fetch(path, {
      method: opts.method || 'GET',
      headers: authHeaders(Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {})),
      credentials: 'include',
      cache: 'no-store',
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: controller ? controller.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { throw new Error(data && data.error ? data.error : ('Request failed (' + r.status + ')')); }
        return data;
      });
    }).catch(function (e) {
      if (e && e.name === 'AbortError') {
        throw new Error('Request timed out. Check your connection and try again.');
      }
      throw e;
    }).then(function (data) {
      if (timer) clearTimeout(timer);
      return data;
    }, function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }

  function token() { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } }
  function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (e) {} }

  function campaignBattleApi(action, opts) {
    var campaignToken;
    try { campaignToken = localStorage.getItem('sieglingsCampaignToken'); } catch (e) {}
    if (!campaignToken) return Promise.resolve({});
    opts = opts || {};
    opts.headers = { 'X-Campaign-Token': campaignToken };
    return api('/api/campaign/wild/' + action, opts).then(function (run) {
      if (run.error) throw new Error(run.error);
      return run;
    });
  }

  function battleAction(action, body) {
    var opts = { method: 'POST', body: body };
    if (campaignBattle) return campaignBattleApi(action, opts);
    opts.body = Object.assign({ token: token() }, body);
    return api('/api/siege/battle/' + action, opts);
  }

  // ---- helpers -------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function rarityKey(r) { return String(r || 'COMMON').toLowerCase(); }
  function rarityLabel(r) {
    var k = String(r || 'COMMON').toLowerCase();
    return k.charAt(0).toUpperCase() + k.slice(1);
  }
  /* Art URLs may already be percent-encoded (Firebase Storage object paths use
   * %2F). encodeURI would double-encode the % and 404 the image, so only
   * HTML/CSS-escape them. */
  function artAttr(url) { return esc(url); }
  function artCss(url) { return esc(String(url == null ? '' : url).replace(/'/g, '%27').replace(/\)/g, '%29')); }

  /* Dashboard creature art is a 1024x1536 Firebase Storage PNG of ~2 MB, but no
   * Siege surface draws it wider than a few hundred device px. Every art file
   * has ready-made WebP cuts stored beside it under its download token
   * (functions/artThumbs.js); the art mirror builds a missing cut, and the
   * original is the last resort. Mirrors game.js sgArtThumbChain — keep the
   * prefix and widths in step. Anything not in Storage passes through as-is. */
  var STORAGE_ART_PREFIX = 'https://firebasestorage.googleapis.com/v0/b/siegelingstcgtesting.firebasestorage.app/o/';
  var ART_THUMB_WIDTHS = [160, 240, 320, 480, 640, 960];
  function artThumbChain(url, width) {
    var u = String(url == null ? '' : url);
    if (!u) return [];
    // Bundled art ships a .webp twin beside each PNG (see CLAUDE.md "Images").
    var local = u.match(/^(\/(?:img|assets)\/[^?#]+)\.png$/i);
    if (local) return [local[1] + '.webp', u];
    if (!width || u.indexOf(STORAGE_ART_PREFIX) !== 0) return [u];
    var mirror = '/api/cards/art-mirror?w=' + width + '&url=' + encodeURIComponent(u);
    var token = (u.match(/[?&]token=([0-9A-Za-z-]{8,64})(?:&|$)/) || [])[1];
    if (!token) return [mirror, u];
    var bucket = ART_THUMB_WIDTHS[ART_THUMB_WIDTHS.length - 1];
    for (var i = 0; i < ART_THUMB_WIDTHS.length; i++) {
      if (ART_THUMB_WIDTHS[i] >= width) { bucket = ART_THUMB_WIDTHS[i]; break; }
    }
    return [STORAGE_ART_PREFIX + encodeURIComponent('art-thumbs/' + token + '/w' + bucket + '.webp') +
      '?alt=media&token=' + token, mirror, u];
  }
  // Which link of the chain last worked (or is next to try) per url+width, so
  // re-renders and background layers skip a cut already known to be missing.
  var artChainPos = {};
  function artKey(url, width) { return width + '|' + url; }
  function artSrc(url, width) {
    var chain = artThumbChain(url, width);
    return chain[Math.min(artChainPos[artKey(url, width)] || 0, chain.length - 1)] || '';
  }
  /** `src` + fallback hooks for an <img>; onFail runs only once the chain is spent. */
  function artImgAttrs(url, width, onFail) {
    return 'src="' + artAttr(artSrc(url, width)) + '" data-art-url="' + artAttr(url) + '" data-art-w="' + (width || 0) + '"' +
      ' onerror="if(!window.siegeArtNext(this)){' + (onFail || 'this.onerror=null') + '}"';
  }
  window.siegeArtNext = function (img) {
    var url = img.getAttribute('data-art-url');
    var width = Number(img.getAttribute('data-art-w')) || 0;
    var chain = artThumbChain(url, width);
    var key = artKey(url, width);
    var pos = (artChainPos[key] || 0) + 1;
    var cur = chain.indexOf(img.getAttribute('src'));
    if (cur >= 0) pos = cur + 1;
    if (pos >= chain.length) return false;
    artChainPos[key] = pos;
    img.setAttribute('src', chain[pos]);
    return true;
  };
  /* CSS backgrounds have no onerror, so a probe walks the chain and repaints
   * every layer tagged with the same key once it settles on a working link. */
  var artProbes = {};
  function probeBgArt(url, width) {
    var key = artKey(url, width);
    if (artProbes[key] || typeof Image === 'undefined') return;
    artProbes[key] = true;
    var chain = artThumbChain(url, width);
    var tryAt = function (pos) {
      if (pos >= chain.length) return;
      var img = new Image();
      img.onload = function () {
        if ((artChainPos[key] || 0) === pos && pos === 0) return;
        artChainPos[key] = pos;
        Array.prototype.forEach.call(document.querySelectorAll('[data-bg-art]'), function (node) {
          if (node.getAttribute('data-bg-art') === key) node.style.backgroundImage = 'url("' + chain[pos].replace(/"/g, '%22') + '")';
        });
      };
      img.onerror = function () { tryAt(pos + 1); };
      img.src = chain[pos];
    };
    tryAt(artChainPos[key] || 0);
  }
  /** `style` + key for a background-image art layer. */
  function bgArtAttrs(url, width) {
    probeBgArt(url, width);
    return 'style="background-image:url(\'' + artCss(artSrc(url, width)) + '\')" data-bg-art="' + artAttr(artKey(url, width)) + '"';
  }
  /* Warm the cache (and decoder) for art about to be shown, so the next screen
   * paints with its art in place instead of popping in tile by tile. Resolves
   * when every image settled or `capMs` passed — never rejects. */
  var artWarmed = {};
  function warmArt(urls, width, capMs) {
    if (typeof Image === 'undefined') return Promise.resolve();
    var jobs = urls.filter(Boolean).map(function (url) {
      var key = artKey(url, width);
      if (artWarmed[key]) return artWarmed[key];
      artWarmed[key] = new Promise(function (resolve) {
        var chain = artThumbChain(url, width);
        var tryAt = function (pos) {
          if (pos >= chain.length) { resolve(); return; }
          var img = new Image();
          img.decoding = 'async';
          img.onload = function () {
            artChainPos[key] = pos;
            if (img.decode) img.decode().then(resolve, resolve); else resolve();
          };
          img.onerror = function () { tryAt(pos + 1); };
          img.src = chain[pos];
        };
        tryAt(artChainPos[key] || 0);
      });
      return artWarmed[key];
    });
    var all = Promise.all(jobs);
    if (!capMs) return all;
    return Promise.race([all, new Promise(function (resolve) { setTimeout(resolve, capMs); })]);
  }
  function elClass(element) { return 'el-' + (element || 'NEUTRAL'); }
  function icon(element) { return EL_ICON[element] || '◇'; }
  function elColor(element) { return EL_COLOR[element] || '#95a5a6'; }

  /* Leaving the loading screen, the expedition ripples in from the centre
     (page-transitions.js). The loader is an in-flow card, so a copy of it is
     pinned over the page at the same spot and dissolved, while the real screen
     switches straight away - callers can render and measure as before. */
  function splashLoadingScreen() {
    var T = window.SgTransition, node = $('loadingScreen');
    if (!T || !T.splashOut || !T.enabled() || !node || node.classList.contains('hidden')) return;
    var box = node.getBoundingClientRect();
    if (!box.width || !box.height) return;
    var cs = getComputedStyle(node);
    var ghost = node.cloneNode(true);
    ghost.removeAttribute('id');
    [].forEach.call(ghost.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
    ghost.setAttribute('aria-hidden', 'true');
    // #loadingScreen's own rules are keyed by its id, which the copy drops. The copy
    // also hangs off <html>, outside <body>, so it inherits nothing from the page:
    // without its own font it dissolved in the browser's default serif.
    ghost.style.cssText = 'position:fixed;margin:0;left:' + box.left + 'px;top:' + box.top + 'px;' +
      'width:' + box.width + 'px;height:' + box.height + 'px;min-height:0;overflow:hidden;' +
      'border-radius:' + cs.borderRadius + ';text-align:' + cs.textAlign + ';color:' + cs.color + ';' +
      'background-color:' + cs.backgroundColor + ';font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';' +
      'line-height:' + cs.lineHeight + ';-webkit-font-smoothing:antialiased;';
    document.documentElement.appendChild(ghost);
    if (!T.splashOut(ghost, function () { ghost.remove(); })) ghost.remove();
  }

  function showScreen(id) {
    if (id !== 'loadingScreen' && (document.body.dataset.screen || 'loadingScreen') === 'loadingScreen') {
      splashLoadingScreen();
    }
    // Leaving battle (or re-entering a fresh screen) must drop any in-flight
    // drag ghost — hand re-renders destroy the source card and otherwise leave
    // a stuck playcard floating over the arena.
    closeSiegeFabPanels();
    if (id !== 'mapScreen') closeNodePreview(true);
    if (id !== 'battleScreen') {
      cancelSiegeAim(true);
      abandonActiveCardDrag();
      toggleHandSheet(false);
      // A queued End Turn belongs to the battle it was tapped in — never let it
      // survive to fire on the first turn of the next one.
      state.pendingEndTurn = false;
    }
    ['loadingScreen', 'resumeScreen', 'setupScreen', 'mapScreen', 'campScreen', 'cacheScreen', 'brokerScreen', 'smithScreen', 'caravanScreen', 'eventScreen', 'riftScreen', 'tableScreen', 'minigameScreen', 'interactionResultScreen', 'battleScreen', 'recruitScreen', 'ampScreen', 'rewardScreen', 'resultScreen'].forEach(function (s) {
      var node = $(s); if (node) node.classList.toggle('hidden', s !== id);
    });
    // Battle and map are static, full-viewport screens (no page scroll —
    // only their own internal regions, like the map canvas, scroll).
    document.body.dataset.screen = id;
    // Before anything measures the map: which layout is on depends on the screen.
    syncSiegeFab();
    applyLandLocation(id);
    // The stops' lit centrepiece, light pool and Land particles (siege-stage.js).
    if (window.SiegeStage) window.SiegeStage.show(id, state.run);
    syncSiegeMusic(id);
    // Every screen opens at its top. Arriving from a scrolled screen used to
    // carry that offset over, which on the puzzle screen meant landing halfway
    // down the board with the title hidden under the top bar.
    resetViewportScroll();
  }

  /** Resolve a Land scene image. Runs served before location art shipped — and
      the tutorial's simulated Lands — carry only an id, so derive the path from
      the fixed naming convention rather than dropping back to the flat arenas. */
  function landLocationUrl(land, kind) {
    if (!land || !kind) return null;
    if (land.locations && land.locations[kind]) return land.locations[kind];
    return land.id ? '/img/lands/locations/' + land.id + '-' + kind + '.webp' : null;
  }

  /** Paint non-combat journey stops with the active Land's matching scene. */
  function applyLandLocation(screenId) {
    var kinds = {
      campScreen: 'shelter', brokerScreen: 'shelter', smithScreen: 'shelter', caravanScreen: 'shelter',
      cacheScreen: 'journey', eventScreen: 'journey'
    };
    var screen = $(screenId);
    var stage = screen && screen.querySelector('.location-stage');
    if (!stage) return;
    var land = state.run && state.run.land;
    var kind = kinds[screenId];
    var scene = state.run && state.run.broker && state.run.broker.encounter && state.run.broker.scene;
    if (scene && (screenId === 'brokerScreen' || (screenId === 'eventScreen' && !state.run.event))) {
      kind = ['journey', 'shelter', 'elite'].indexOf(scene.art) !== -1 ? scene.art : 'journey';
      if (scene.land && /^[a-z]+$/.test(scene.land) && (!land || land.id !== scene.land)) land = { id: scene.land };
    }
    var url = landLocationUrl(land, kind);
    if (!url) {
      stage.style.removeProperty('--location-land-art');
      delete stage.dataset.landLocation;
      return;
    }
    stage.style.setProperty('--location-land-art', 'url("' + artCss(url) + '?v=1")');
    stage.dataset.landLocation = (land.id || 'land') + '-' + kind;
  }

  function renderGameToText() {
    var run = state.run || {};
    var battle = run.battle || {};
    var screen = document.body.dataset.screen || 'loadingScreen';
    var visibleChoices = [];
    var choiceRoots = ['campGrid', 'campServices', 'cacheOptions', 'brokerGrid', 'smithGrid', 'caravanGrid', 'eventChoices', 'rewardGrid', 'tableGrid', 'tableBids'];
    choiceRoots.forEach(function (id) {
      var root = $(id);
      if (!root || root.closest('.hidden')) return;
      Array.prototype.forEach.call(root.querySelectorAll('button,.camp-card,.reward-card'), function (node) {
        var text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) visibleChoices.push(text.slice(0, 180));
      });
    });
    return JSON.stringify({
      coordinateSystem: 'DOM viewport; origin top-left; x increases right; y increases down',
      screen: screen,
      battleResults: window.AdventureBattleResults?.snapshot() || null,
      setup: screen === 'setupScreen' ? { step: state.setupStep, accountReady: state.roster && state.roster.accountReady,
        loggedIn: state.roster && state.roster.loggedIn, gold: state.roster && state.roster.gold,
        availabilityFilter: state.rosterFilter, elementFilter: state.elementFilter,
        visibleSiegelings: (state.setupStep === 'party' ? rosterSiegelings(state.roster).filter(visibleWarbandSiegling) : []).map(function (s) {
          return { id: s.id, name: s.name, owned: s.owned, ready: s.expeditionStarter !== false };
        }) } : null,
      busy: !!state.busy,
      music: hubMusic() ? hubMusic().state() : null,
      campMenu: state.campMenu,
      gold: Number(run.gold || 0),
      land: run.land || null,
      landBoons: run.landBoons || [],
      reachableNodes: (run.map || []).filter(function (n) { return n.reachable; }).map(function (n) { return { id: n.id, type: n.type, label: n.label }; }),
      buildForm: !$('unitModal').classList.contains('hidden') && $('unitModalBody').querySelector('.um-form[aria-pressed="true"]')
        ? $('unitModalBody').querySelector('.um-form[aria-pressed="true"]').textContent : null,
      party: menuParty(run).map(function (p) {
        return { id: p.id, name: p.name, element: p.element, hp: p.hp, maxHp: p.maxHp, alive: !!p.alive };
      }),
      advantage: battle.advantageHolderId ? {
        holderId: battle.advantageHolderId,
        cycle: battle.advantageCycle,
        activeForPlayer: !!battle.advantageActiveForPlayer,
        order: (battle.advantageOrder || []).map(function (u) {
          return { id: u.id, name: u.name, side: u.side, speed: u.effectiveSpeed, alive: !!u.alive };
        })
      } : null,
      choices: visibleChoices
    });
  }
  window.render_game_to_text = renderGameToText;
  window.advanceTime = function () { return renderGameToText(); };

  function resetViewportScroll() {
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.requestAnimationFrame(function () {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  }
  function toast(msg) {
    var t = $('siegeToast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._h); toast._h = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }

  function rosterSiegelings(roster) {
    if (!roster) return [];
    if (Array.isArray(roster.siegelings)) return roster.siegelings;
    // Back-compat with older /api/siege/roster payloads that used the typo key.
    if (Array.isArray(roster.sieglings)) return roster.sieglings;
    return [];
  }

  function hasWarbandData(roster) {
    return rosterSiegelings(roster).length > 0;
  }

  function createLoadProgress(fillEl, countEl) {
    var pct = 8;
    var timer = null;
    if (fillEl) fillEl.style.width = pct + '%';
    timer = setInterval(function () {
      pct = Math.min(92, pct + (pct < 40 ? 9 : pct < 70 ? 5 : 2));
      if (fillEl) fillEl.style.width = pct + '%';
    }, 220);
    return {
      tick: function (loaded, total) {
        if (!countEl) return;
        if (total > 0) countEl.textContent = loaded + ' / ' + total;
        else countEl.textContent = loaded > 0 ? String(loaded) : '0';
      },
      complete: function (loaded, total) {
        clearInterval(timer);
        if (fillEl) fillEl.style.width = '100%';
        if (countEl && total > 0) countEl.textContent = loaded + ' / ' + total;
      },
      fail: function () {
        clearInterval(timer);
        if (fillEl) fillEl.style.width = '0%';
      },
      stop: function () {
        clearInterval(timer);
      }
    };
  }

  function fetchRoster(attempt) {
    attempt = attempt || 0;
    return api('/api/siege/roster').then(function (data) {
      var list = rosterSiegelings(data);
      if (list.length === 0 && attempt < 1) {
        return new Promise(function (resolve) {
          setTimeout(function () { resolve(fetchRoster(attempt + 1)); }, 600);
        });
      }
      if (!Array.isArray(data.siegelings)) data.siegelings = list;
      return data;
    });
  }

  function applyRoster(data) {
    // Suppress locked card previews for guests; the server still checks
    // entitlement at start. Tutorial fixtures do not set loggedIn.
    if (data.loggedIn === false) {
      data = Object.assign({}, data, { knights: (data.knights || []).filter(function (k) {
        return k.id === 'squire-bob' && k.selectable;
      }) });
    }
    state.roster = data;
    renderSiegeAccount();
    // The roster lands on the mode step; fetching the knight cards and the
    // ready Siegelings' art now means both later steps open fully painted.
    warmKnightArt(data);
    warmWarbandArt(data);
    if (!state.knightId) {
      var starter = (data.knights || []).find(function (k) { return k.selectable && k.expeditionStarter; })
        || (data.knights || []).find(function (k) { return k.selectable; });
      if (starter) state.knightId = starter.id;
    }
  }

  function updateWarbandMeta() {
    renderSiegeAccount();
    var meta = $('warbandMeta');
    if (!meta) return;
    if (state.warbandLoading) {
      meta.textContent = 'Loading warband Siegelings...';
      return;
    }
    var list = rosterSiegelings(state.roster);
    if (!list.length) {
      meta.textContent = 'No Siegelings loaded yet.';
      return;
    }
    var starters = list.filter(function (s) { return s.expeditionStarter !== false; }).length;
    var locked = list.length - starters;
    var filtered = list.filter(visibleWarbandSiegling).length;
    meta.textContent = filtered + ' shown · ' + list.length + ' total · ' + starters + ' ready'
      + (locked > 0 ? (' · ' + locked + ' locked') : '');
    syncWarbandFilterBar(filtered);
  }

  function renderSiegeAccount() {
    var status = $('siegeAccountStatus');
    var roster = state.roster;
    if (!status || !roster) return;
    status.textContent = !roster.loggedIn ? 'Guest · Squire Bob only. Sign in for more SiegeKnights.'
      : roster.accountReady === false ? 'Account data could not load. Refresh to restore your unlocks.'
      : (roster.accountName || 'Signed in') + ' · ' + Number(roster.gold || 0).toLocaleString() + ' Siegecoins';
    if ($('wtrayAccount')) $('wtrayAccount').textContent = status.textContent;
  }

  function visibleWarbandSiegling(s) {
    return (state.elementFilter === 'ALL' || s.element === state.elementFilter)
      && (state.rosterFilter === 'ALL' || (state.rosterFilter === 'READY' ? s.expeditionStarter !== false : s.owned));
  }

  function setWarbandLoading(active, loaded, total) {
    state.warbandLoading = active;
    var panel = $('warbandLoadPanel');
    var grid = $('sieglingGrid');
    var retry = $('warbandRetryBtn');
    if (panel) panel.classList.toggle('hidden', !active);
    if (grid) grid.classList.toggle('is-loading', active);
    if (retry) retry.classList.toggle('hidden', active);
    if (active && $('warbandLoadCount')) {
      $('warbandLoadCount').textContent = (loaded || 0) + (total ? (' / ' + total) : '');
    }
    updateWarbandMeta();
  }

  function ensureWarbandLoaded(force) {
    if (!force && hasWarbandData(state.roster)) {
      return Promise.resolve(state.roster);
    }
    if (state.warbandLoading && !force) {
      return new Promise(function (resolve, reject) {
        var waits = 0;
        var iv = setInterval(function () {
          waits++;
          if (!state.warbandLoading) {
            clearInterval(iv);
            hasWarbandData(state.roster) ? resolve(state.roster) : reject(new Error('Warband Siegelings failed to load.'));
          } else if (waits > 80) {
            clearInterval(iv);
            reject(new Error('Warband Siegelings timed out.'));
          }
        }, 250);
      });
    }
    var token = ++state.warbandLoadToken;
    var prog = createLoadProgress($('warbandLoadFill'), $('warbandLoadCount'));
    setWarbandLoading(true, 0, 0);
    if ($('warbandLoadText')) $('warbandLoadText').textContent = 'Loading warband Siegelings...';
    prog.tick(0, 0);
    return fetchRoster().then(function (data) {
      if (token !== state.warbandLoadToken) return data;
      applyRoster(data);
      var count = rosterSiegelings(data).length;
      prog.complete(count, count);
      if ($('warbandLoadText')) {
        $('warbandLoadText').textContent = count
          ? ('Loaded ' + count + ' Siegelings')
          : 'No Siegelings returned — check your connection and retry.';
      }
      if (!count) throw new Error('Warband Siegelings are still empty. Try again in a moment.');
      return data;
    }).catch(function (e) {
      if (token !== state.warbandLoadToken) throw e;
      prog.fail();
      if ($('warbandLoadText')) $('warbandLoadText').textContent = e.message || 'Could not load warband Siegelings.';
      if ($('warbandRetryBtn')) $('warbandRetryBtn').classList.remove('hidden');
      throw e;
    }).then(function (data) {
      if (token !== state.warbandLoadToken) return data;
      setWarbandLoading(false);
      return data;
    }, function (e) {
      if (token === state.warbandLoadToken) state.warbandLoading = false;
      updateWarbandMeta();
      throw e;
    });
  }

  // ---- boot ----------------------------------------------------------
  // A rotation or resize strands the map's baked SVG geometry, so draw it again
  // (debounced: resize fires in bursts during an orientation change).
  var mapOrientTimer = null;
  function onMapOrientationFlip() {
    if (mapOrientTimer) clearTimeout(mapOrientTimer);
    mapOrientTimer = setTimeout(function () {
      if (document.body.dataset.screen !== 'mapScreen') return;
      // The table is laid out to fit its box, so any new size deals it again. Not
      // mid-step: the piece is walking and the next render is already on its way.
      if (state.busy || !state.run) { if (mapFocusScroll) mapFocusScroll(); return; }
      closeNodePreview(true);
      renderMap();
    }, 150);
  }

  /** iOS Safari ignores `touch-action` for double-tap zoom on the document, and
   *  a stray zoom on a fixed 100dvh battle layout strands the top of the screen
   *  off-viewport with no in-app way back. So on the single-viewport screens we
   *  swallow the second tap of a double-tap and Safari's pinch gestures, and if
   *  a zoom happens anyway we pull the page back to the origin so the knight
   *  plate and speed track are never left scrolled out of reach. */
  function isFixedScreen() {
    var screen = document.body.dataset.screen;
    return screen === 'battleScreen' || screen === 'mapScreen';
  }

  function guardViewportZoom() {
    var lastTap = 0, lastX = 0, lastY = 0;
    document.addEventListener('touchend', function (e) {
      if (!isFixedScreen() || e.touches.length) return;
      var t = e.changedTouches[0];
      if (!t) return;
      var now = Date.now();
      if (now - lastTap < 320 && Math.abs(t.clientX - lastX) < 32 && Math.abs(t.clientY - lastY) < 32) {
        // Cancelling the second tap is what stops the zoom; the first tap has
        // already done its work, so no interaction is lost.
        e.preventDefault();
        lastTap = 0;
        return;
      }
      lastTap = now; lastX = t.clientX; lastY = t.clientY;
    }, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (type) {
      document.addEventListener(type, function (e) {
        if (isFixedScreen()) e.preventDefault();
      }, { passive: false });
    });
    var vv = window.visualViewport;
    if (!vv) return;
    // Every fixed shell sizes off --siege-vh rather than raw 100dvh. dvh is the
    // *layout* viewport: it does not shrink when the page is zoomed, and on iOS
    // it lags a rotation, both of which push the bottom HUD off the glass and
    // strand the top row. The visual viewport is what the player can actually
    // see, so that is what the column is measured against.
    function syncViewportHeight() {
      var h = Math.round(vv.height);
      if (h > 240) document.documentElement.style.setProperty('--siege-vh', h + 'px');
    }
    syncViewportHeight();
    vv.addEventListener('resize', syncViewportHeight);
    window.addEventListener('orientationchange', function () {
      // iOS reports the post-rotation size a beat late; one settled re-read
      // beats trusting the value that arrives with the event.
      setTimeout(syncViewportHeight, 260);
    });
    var settle = null;
    function resetViewport() {
      if (!isFixedScreen()) return;
      if (settle) clearTimeout(settle);
      settle = setTimeout(function () {
        if (!isFixedScreen()) return;
        // Zoomed or merely panned, the layout viewport must sit at the origin
        // or the fixed column's top row is off-screen.
        if (vv.offsetTop > 1 || vv.offsetLeft > 1 || window.scrollY > 1 || window.scrollX > 1) {
          window.scrollTo(0, 0);
        }
      }, 120);
    }
    vv.addEventListener('resize', resetViewport);
    vv.addEventListener('scroll', resetViewport);
  }

  /** A rotation changes every baked pixel measurement on the battle screen —
   *  the hand fan's arc, the AP row, the stage — and iOS reports the new size a
   *  frame or two late, so re-render once the new axis has actually settled. */
  var battleOrientTimer = null;
  function onBattleOrientationFlip() {
    if (battleOrientTimer) clearTimeout(battleOrientTimer);
    battleOrientTimer = setTimeout(function () {
      if (document.body.dataset.screen !== 'battleScreen') return;
      if (!state.run || !state.run.battle || activeCardDrag) return;
      if (window.scrollY > 1 || window.scrollX > 1) window.scrollTo(0, 0);
      renderBattle();
    }, 220);
  }

  function boot() {
    window.addEventListener('resize', onMapOrientationFlip);
    window.addEventListener('orientationchange', onMapOrientationFlip);
    window.addEventListener('resize', onBattleOrientationFlip);
    window.addEventListener('orientationchange', onBattleOrientationFlip);
    guardViewportZoom();
    wireStaticButtons();
    bindSiegeFab();
    mountShieldNavigation();
    if (campaignBattle) {
      bootCampaignBattle();
      return;
    }
    // The landing tutorial is simulated and must never resume, replace or abandon a real run.
    if (new URLSearchParams(location.search).get('tutorial') === '1') {
      state.tutorialFromLanding = true;
      if (history.replaceState) history.replaceState(null, '', location.pathname);
      loadRoster();
      return;
    }
    // Prefer the account checkpoint over this device's old token so phone and
    // desktop always resume the same signed-in expedition. Guests retain the
    // local token fallback, and a transient account lookup failure does not
    // hide a run already open on this device.
    resumeOrRoster();
  }

  function bootCampaignBattle() {
    var back = document.querySelector('.siege-back');
    back.href = CAMPAIGN_PATH;
    back.title = 'Back to Adventure';
    back.lastChild.textContent = 'Adventure';
    document.querySelector('.siege-title span').textContent = 'Wild Encounter';
    document.querySelector('.siege-load-wordmark span').textContent = 'Wild Encounter';
    $('bootLoadStatus').textContent = 'Entering battle…';
    campaignBattleApi('battle').then(applyRun).catch(function (e) {
      $('bootLoadStatus').textContent = e.message;
    });
  }

  /*
   * The Campaign's first battle is a friendly Siege against the foil rival (CampaignService.startSpar): the server tags
   * the battle view with campaignSpar, and the rival coaches it from the corner with the tips in
   * js/campaign-story.js (SPAR_TIPS), picked by round. Closing the card hides it until the next tip.
   * Godot: a coach panel fed by the battle's round_started / card_played signals.
   */
  var sparCoach = { closed: null, collapsed: null, timer: 0 };
  // A tip covers the foes' plates, so it folds into the rival's face at the edge once read: after the reading
  // time, on a tap on its text, or as soon as a card is dragged. A tap on the face opens it again; × hides it.
  function collapseSparCoach() {
    var box = $('sparCoach');
    if (!box || !sparCoach.tip) return;
    clearTimeout(sparCoach.timer);
    sparCoach.collapsed = sparCoach.tip;
    box.classList.add('is-collapsed');
  }
  function expandSparCoach() {
    var box = $('sparCoach');
    if (!box || !sparCoach.tip) return;
    sparCoach.collapsed = null;
    box.classList.remove('is-collapsed');
    clearTimeout(sparCoach.timer);
    sparCoach.timer = setTimeout(collapseSparCoach, 5000 + 45 * (sparCoach.tip.text || '').length);
  }
  function renderSparCoach(b) {
    var spar = campaignBattle && state.run && state.run.campaignSpar, S = window.CampaignStory;
    var box = $('sparCoach');
    if (!spar || !S) { if (box) box.classList.add('hidden'); return; }
    var title = document.querySelector('.siege-title span');
    if (title) title.textContent = 'Friendly Siege';
    var round = b.roundNumber || 1;
    var played = round <= 1 && (b.actionPoints || 0) < (b.maxActionPoints || 5);
    var tip = S.sparTip({ round: round, played: played, won: b.phase === 'WON' });
    var rival = S.rivalByName(spar.foil);
    if (!tip || sparCoach.closed === tip) { if (box) box.classList.add('hidden'); clearTimeout(sparCoach.timer); return; }
    if (!box) {
      box = el('aside', 'spar-coach');
      box.id = 'sparCoach';
      box.setAttribute('aria-live', 'polite');
      box.addEventListener('click', function (e) {
        if (e.target.closest('.spar-coach-x')) {
          clearTimeout(sparCoach.timer);
          sparCoach.closed = sparCoach.tip;
          box.classList.add('hidden');
        } else if (box.classList.contains('is-collapsed')) expandSparCoach();
        else collapseSparCoach();
      });
      document.body.appendChild(box);
    }
    var fresh = sparCoach.tip !== tip;
    if (fresh || box.classList.contains('hidden')) {
      box.innerHTML = (rival ? '<img class="spar-coach-face" alt="" src="/img/sprites/' + rival.id + '/stage.webp">' : '') +
        '<div class="spar-coach-body"><b>' + esc(spar.foil) + '</b><span>' + esc(tip.text) + '</span></div>' +
        '<button type="button" class="spar-coach-x" aria-label="Hide tip">×</button>';
    }
    sparCoach.tip = tip;
    box.classList.remove('hidden');
    if (fresh) expandSparCoach();
    else box.classList.toggle('is-collapsed', sparCoach.collapsed === tip);
  }

  // The shield FAB belongs to the launch screens (loading, resume, setup), the
  // same as the Arena loadout; a run's map, stops and battles keep their own
  // bottom HUD, so it hides as soon as the run is under way.
  var LAUNCH_SCREENS = { loadingScreen: 1, resumeScreen: 1, setupScreen: 1 };
  function mountShieldNavigation() {
    if (!window.SiegelingsShieldNavigation) return;
    var nav = window.SiegelingsShieldNavigation.mountLinks();
    siegeNav = nav;
    if (nav.setPrimaryClickHandler) nav.setPrimaryClickHandler(onSiegeFabPrimary);
    // The shield can also close from its own × or scrim; the knight face comes
    // back once its closing animation has finished.
    if (nav.fab) new MutationObserver(function () {
      if (nav.fab.getAttribute('aria-expanded') === 'false') setTimeout(syncSiegeFabFace, 380);
    }).observe(nav.fab, { attributes: true, attributeFilter: ['aria-expanded'] });
    // On a portrait phone the map and battle dock on the FAB too (syncSiegeFab).
    function sync() {
      var screen = document.body.dataset.screen || 'loadingScreen';
      nav.setHidden(!LAUNCH_SCREENS[screen] && !(siegeFabActive() && siegeFabScreen()));
      syncSiegeFab();
    }
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
    sync();
  }

  /** Boot check, also re-run after abandoning one save: show what is still saved. */
  function resumeOrRoster() {
    api('/api/siege/run/active').then(function (active) {
      // One save per mode: the account can hold an expedition and a Battlegrounds
      // march at once, so take the whole list and let the player choose.
      var saves = (active && active.runs ? active.runs : (active && active.run ? [active.run] : []))
        .filter(function (r) { return r && r.status === 'ACTIVE'; });
      // Home's Resume opens /siege?resume=TOKEN: that save goes straight back
      // into play instead of through the prompt. The query is dropped so a
      // reload does not resume again.
      var query = new URLSearchParams(location.search);
      var wanted = query.get('resume');
      // Events' Weekly Challenge opens /siege?weekly=1: carry on this week's
      // run if there is one, otherwise start it with the week's set team.
      if (query.get('weekly') === '1') {
        if (history.replaceState) history.replaceState(null, '', location.pathname);
        var weekly = saves.filter(function (r) { return runSlotKind(r) === 'weekly'; })[0];
        if (weekly) wanted = weekly.token;
        else { startWeeklyRun(); return; }
      }
      if (wanted && history.replaceState) history.replaceState(null, '', location.pathname);
      var direct = wanted && saves.filter(function (r) { return r.token === wanted; })[0];
      if (direct) {
        state.run = direct;
        setToken(direct.token);
        renderRun();
        afterRunApplied(direct);
        return;
      }
      if (saves.length) {
        renderResumePrompt(saves);
        return;
      }
      bootFromLocalToken();
    }).catch(bootFromLocalToken);
  }

  function bootFromLocalToken() {
    var t = token();
    if (t) {
      showScreen('loadingScreen');
      if ($('bootLoadStatus')) $('bootLoadStatus').textContent = 'Checking saved expedition...';
      api('/api/siege/state?token=' + encodeURIComponent(t)).then(function (run) {
        if (run.status === 'ACTIVE') { renderResumePrompt([run]); }
        else { setToken(null); loadRoster(); }
      }).catch(function () { setToken(null); loadRoster(); });
    } else {
      loadRoster();
    }
  }

  /** Mode label shared by the map HUD and the resume prompt, so both name a run alike. */
  function runSlotBadgeText(run) {
    var kind = runSlotKind(run);
    var tier = ['I', 'II', 'III', 'IV', 'V'][(run.bgTier || 1) - 1] || run.bgTier;
    if (kind === 'bg') return '⚔️ Battlegrounds · Tier ' + tier;
    if (kind === 'endless') return '♾️ Endless';
    if (kind === 'weekly') return '🏆 Weekly Challenge · ' + (run.challengeWeek || '');
    return '🏳️ Adventure';
  }

  /** 'siege' | 'endless' | 'bg' — the class each mode's badge and resume plate wear. */
  function runSlotKind(run) {
    if (run.slot === 'BATTLEGROUNDS' || run.battlegrounds) return 'bg';
    if (run.slot === 'CHALLENGE' || run.challengeWeek) return 'weekly';
    return run.mode === 'ENDLESS' ? 'endless' : 'siege';
  }

  /** The badge a run wears wherever a save has to be told apart from the other mode. */
  function runSlotBadge(run) {
    return '<span class="run-slot-badge ' + runSlotKind(run) + '">' +
      runSlotBadgeText(run) + '</span>';
  }

  // The three save slots, in the order their cards stand. An empty slot's card
  // starts that mode; a saved one resumes or restarts it.
  var RUN_SLOTS = [
    { kind: 'siege', badge: '🏳️ Adventure', title: 'Adventure', icon: '🏳️', mode: 'STANDARD',
      blurb: 'Pick a SiegeKnight, assemble a Warband and push through the expedition.' },
    { kind: 'bg', badge: '⚔️ Battlegrounds', title: 'Battlegrounds', icon: '⚔️', mode: 'BATTLEGROUNDS',
      blurb: 'Take veterans banked from Siege into a higher-stakes run.' },
    { kind: 'endless', badge: '♾️ Endless', title: 'Endless', icon: '♾️', mode: 'ENDLESS',
      blurb: 'A road that never ends. Play until the warband falls and bank your score.' },
    // Started from Events, so its plate only appears while a run is saved.
    { kind: 'weekly', badge: '🏆 Weekly Challenge', title: 'Weekly Challenge', icon: '🏆', mode: 'WEEKLY', savedOnly: true,
      blurb: 'This week’s seeded Endless run with a set team.' }
  ];

  /** A plate's display title: the mode in big type, with an optional kicker line above it. */
  function resumeTitleHtml(kicker, name, sub) {
    return '<div class="rs-title">' +
      (kicker ? '<span class="rs-kicker">' + kicker + '</span>' : '') +
      '<span class="rs-name">' + esc(name) + '</span>' +
      (sub ? '<span class="rs-sub">' + esc(sub) + '</span>' : '') +
      '</div>';
  }

  /** The line under a saved run's title: what sets this save apart. */
  function resumeRunSub(run) {
    var kind = runSlotKind(run);
    if (kind === 'bg') return 'Tier ' + (['I', 'II', 'III', 'IV', 'V'][(run.bgTier || 1) - 1] || run.bgTier);
    if (kind === 'weekly') return run.challengeWeek || '';
    if (kind === 'endless') return '★ ' + fmtNum(run.score || 0) + ' score';
    return (run.land && run.land.name) || '';
  }

  /**
   * An empty slot gets a New run card only while its mode is open: a mode marked
   * Coming soon (COMING_SOON below) has no card until it reopens, so a lone
   * Adventure save takes the whole screen. A save already held in that mode
   * still shows, since it can still resume.
   */
  function showsEmptySlot(slot) {
    if (slot.savedOnly) return false;
    return !(COMING_SOON && COMING_SOON[slot.mode]);
  }

  /** How far a saved run has come, for the plate that has the screen to itself. */
  function resumeRunStats(run) {
    var stats = run.stats || {};
    var chips = [];
    function chip(cls, iconText, value, label) {
      chips.push('<span class="rs-stat ' + cls + '"><i aria-hidden="true">' + iconText + '</i><b>' +
        fmtNum(value) + '</b> ' + esc(label) + '</span>');
    }
    if (run.deckSize) chip('deck', '🃏', run.deckSize, run.deckSize === 1 ? 'card' : 'cards');
    chip('cleared', '⚑', stats.nodesCleared || 0, (stats.nodesCleared === 1 ? 'stop' : 'stops') + ' cleared');
    chip('foes', '⚔', stats.enemiesDefeated || 0, (stats.enemiesDefeated === 1 ? 'foe' : 'foes') + ' beaten');
    if (stats.bossKills) chip('bosses', '👑', stats.bossKills, stats.bossKills === 1 ? 'boss' : 'bosses');
    if (run.inventory && run.inventory.length) chip('items', '🎒', run.inventory.length, run.inventory.length === 1 ? 'item' : 'items');
    return chips.join('');
  }

  /** The boot check found saves: one card per slot, saved or not. */
  function renderResumePrompt(saves) {
    showScreen('resumeScreen');
    updateRunMenu(false);
    // The last save the player touched is the one they most likely want back, and
    // it is the token this device already holds.
    var here = token();
    saves = saves.slice().sort(function (a, b) {
      return (b.token === here ? 1 : 0) - (a.token === here ? 1 : 0);
    });

    // The page backdrop is the leading save's scene (siege-next.css).
    $('resumeScreen').setAttribute('data-lead', runSlotKind(saves[0]));
    var host = $('resumeSaves');
    host.innerHTML = '';
    // The dock's Continue (beside the FAB) takes the top save; with one save it
    // is the only Continue, so that plate keeps just Start Over.
    function resume(run) {
      state.run = run;
      setToken(run.token);
      renderRun();
      afterRunApplied(run);
    }
    $('resumeContinueBtn').onclick = function () { resume(saves[0]); };
    var order = 0;
    var plates = RUN_SLOTS.filter(function (slot) {
      return saves.some(function (r) { return runSlotKind(r) === slot.kind; }) || showsEmptySlot(slot);
    });
    // One saved run and nothing beside it: that plate gets the whole screen and
    // shows more of the run (siege-next.css "resume: lone run").
    var lone = plates.length === 1;
    host.classList.toggle('is-lone', lone);
    plates.forEach(function (slot) {
      var run = saves.filter(function (r) { return runSlotKind(r) === slot.kind; })[0];
      if (!run) {
        if (showsEmptySlot(slot)) {
          var empty = emptySlotCard(slot);
          empty.style.setProperty('--rs-i', order++);
          host.appendChild(empty);
        }
        return;
      }
      var node = (run.map || []).find(function (n) { return n.id === run.currentNodeId; });
      var floor = node ? (node.row + 1) : 1;
      var card = el('div', 'resume-summary resume-save ' + runSlotKind(run) + (lone ? ' is-lone' : ''));
      card.style.setProperty('--rs-i', order++);
      var strip = el('div', 'party-strip');
      var meta = el('div', 'resume-meta');
      meta.innerHTML = '<span class="gold-chip"><img class="gold-coin" src="/img/ui/home-stats/siegecoin.png" alt="" aria-hidden="true">' + (run.gold || 0) + '</span>' +
        '<span class="resume-floor-text">📍 Floor ' + floor + '</span>' +
        (run.mode === 'ENDLESS' ? '<span class="resume-score-chip">★ ' + fmtNum(run.score || 0) + '</span>' : '') +
        (run.battle
          ? '<span class="resume-battle-chip">⚔ Battle in progress · Round ' +
            (run.battle.roundNumber || 1) + '</span>'
          : '');
      // Big title over the art and the floor as a stamp (siege-next.css "resume
      // impact"). An Adventure save just reads Resume Siege; the other modes keep
      // their mode name under a live "in progress" kicker so saves stay apart.
      var siegeSave = slot.kind === 'siege';
      var head = el('div', 'resume-save-head',
        resumeTitleHtml(siegeSave ? '' : '<i class="rs-live" aria-hidden="true"></i>Run in progress',
          siegeSave ? 'Resume Siege' : slot.title, resumeRunSub(run)) +
        '<div class="rs-floor" aria-label="Floor ' + floor + '"><small>Floor</small><b>' + floor + '</b></div>');
      var runStats = el('div', 'resume-run-stats', resumeRunStats(run));
      var actions = el('div', 'resume-save-actions');
      if (saves.length > 1) {
        var go = el('button', 'siege-btn primary', 'Continue ▸');
        go.type = 'button';
        go.addEventListener('click', function () { resume(run); });
        actions.appendChild(go);
      } else {
        actions.classList.add('is-solo');
      }
      var drop = el('button', 'siege-btn rs-restart', '↺ Start Over');
      drop.type = 'button';
      drop.addEventListener('click', function () { restartRun(run.token); });
      actions.appendChild(drop);

      card.appendChild(head);
      card.appendChild(strip);
      card.appendChild(runStats);
      card.appendChild(meta);
      card.appendChild(actions);
      host.appendChild(card);
      renderPartyStrip(strip, displayParty(run), run.knight);
    });
  }

  /** A slot with no save: its mode, one line on it, and New run. */
  function emptySlotCard(slot) {
    var card = el('div', 'resume-summary resume-save resume-empty ' + slot.kind);
    card.appendChild(el('div', 'resume-save-head',
      resumeTitleHtml(slot.icon + ' New run', slot.title, '')));
    card.appendChild(el('p', 'resume-empty-blurb', slot.blurb));
    var actions = el('div', 'resume-save-actions is-solo');
    var start = el('button', 'siege-btn primary rs-go', '<span>Start</span><b aria-hidden="true">▶</b>');
    start.setAttribute('aria-label', 'Start a new ' + slot.title + ' run');
    start.type = 'button';
    start.addEventListener('click', function () { startFreshRun(slot.mode); });
    actions.appendChild(start);
    card.appendChild(actions);
    return card;
  }

  /** New run from a resume card: load the roster, then open that mode's setup. */
  /** This week's challenge: the server picks the team, seed and map. */
  function startWeeklyRun() {
    showScreen('loadingScreen');
    if ($('bootLoadStatus')) $('bootLoadStatus').textContent = 'Opening this week’s challenge...';
    api('/api/siege/weekly/new', { method: 'POST', body: {} }).then(function (run) {
      if (!run || run.error) throw new Error((run && run.error) || 'The Weekly Challenge could not start.');
      setToken(run.token);
      applyRun(run);
    }).catch(function (err) {
      if ($('bootLoadStatus')) $('bootLoadStatus').textContent = (err && err.message) || 'The Weekly Challenge could not start.';
      setTimeout(loadRoster, 1800);
    });
  }

  function startFreshRun(mode) {
    if (mode === 'WEEKLY') { startWeeklyRun(); return; }
    state.run = null; state.party = []; state.knightId = null; state.landView = null;
    setToken(null);
    state.pendingRunMode = mode;
    loadRoster();
  }

  function loadRoster() {
    showScreen('loadingScreen');
    var prog = createLoadProgress($('bootLoadFill'), $('bootLoadCount'));
    if ($('bootLoadStatus')) $('bootLoadStatus').textContent = 'Preparing the expedition...';
    prog.tick(0, 0);
    fetchRoster().then(function (data) {
      applyRoster(data);
      var count = rosterSiegelings(data).length;
      prog.complete(count, count);
      if ($('bootLoadStatus')) {
        $('bootLoadStatus').textContent = count
          ? ('Loaded ' + count + ' Siegelings for the warband')
          : 'Expedition roster is empty — retrying on the warband step.';
      }
      state.setupStep = 'mode';
      var pending = state.pendingRunMode;
      state.pendingRunMode = null;
      try {
        renderSetup();
        if (state.tutorialFromLanding) {
          pickMode('TUTORIAL');
          confirmModePick();
          return;
        }
        // A resume card's New run names its mode: skip the picker into it.
        if (pending && COMING_SOON[pending]) {
          comingSoon(pending);
        } else if (pending === 'BATTLEGROUNDS') {
          refreshBattlegroundsEntry();
          openBattlegroundsModal();
        } else if (pending) {
          chooseRunMode(pending);
        }
      } catch (e) {
        if ($('bootLoadStatus')) $('bootLoadStatus').textContent = e.message || 'Could not open expedition setup.';
        toast(e.message || 'Could not open expedition setup.');
      }
    }).catch(function (e) {
      prog.fail();
      if ($('bootLoadStatus')) $('bootLoadStatus').textContent = e.message || 'Could not load expedition roster.';
      toast(e.message || 'Could not load expedition roster.');
    });
  }

  function wireStaticButtons() {
    Object.keys(MODE_CARDS).forEach(function (mode) {
      var card = $(MODE_CARDS[mode]);
      if (card) card.addEventListener('click', function () { pickMode(mode); });
    });
    var modeNextBtn = $('modeNextBtn');
    if (modeNextBtn) modeNextBtn.addEventListener('click', confirmModePick);
    var chooseBattlegroundsMode = $('chooseBattlegroundsMode');
    if (chooseBattlegroundsMode) {
      chooseBattlegroundsMode.addEventListener('click', function () {
        if (comingSoon('BATTLEGROUNDS')) return;
        refreshBattlegroundsEntry();
        openBattlegroundsModal();
      });
    }
    var modeBackBtn = $('modeBackBtn');
    if (modeBackBtn) {
      modeBackBtn.addEventListener('click', function () {
        // With a knight's preview open on the phone, this wing closes it.
        if (wbTray.open && setupTrayStep() === 'knight') { setWarbandTray(false); return; }
        state.setupStep = 'mode';
        renderSetup();
      });
    }
    $('knightNextBtn').addEventListener('click', function () {
      state.setupStep = 'party';
      renderSetup();
    });
    $('partyBackBtn').addEventListener('click', function () { state.setupStep = 'knight'; renderSetup(); });
    var warbandRetryBtn = $('warbandRetryBtn');
    var accountRefresh = $('siegeAccountRefresh');
    if (accountRefresh) accountRefresh.addEventListener('click', function () {
      accountRefresh.disabled = true;
      fetchRoster().then(function (data) {
        applyRoster(data);
        renderKnightStep();
        renderPartyStepContent();
      }).catch(function (error) { toast(error.message); }).then(function () { accountRefresh.disabled = false; });
    });
    if (warbandRetryBtn) {
      warbandRetryBtn.addEventListener('click', function () {
        ensureWarbandLoaded(true).then(function () {
          renderPartyStepContent();
        }).catch(function (e) { toast(e.message); });
      });
    }
    $('startRunBtn').addEventListener('click', startRun);
    $('endTurnBtn').addEventListener('click', endTurn);
    $('knightUltBtn').addEventListener('click', useUltimate);
    $('fleeBtn').addEventListener('click', tryFlee);
    $('rewardSkipBtn').addEventListener('click', function () { chooseReward('skip'); });
    $('ampSkipBtn').addEventListener('click', function () { chooseAmp('skip'); });
    $('gachaClaimBtn').addEventListener('click', claimRecruit);
    $('interactionResultBtn').addEventListener('click', ackInteractionResult);
    $('inventoryBtn').addEventListener('click', function () { openInventory(); });
    var extractBtn = $('extractBtn');
    if (extractBtn) extractBtn.addEventListener('click', extractTeam);
    $('deckCounts').addEventListener('click', function () { toggleHandSheet(); });
    $('handSheetClose').addEventListener('click', function () { toggleHandSheet(false); });
    $('handSheetTabs').addEventListener('click', function (e) {
      var tab = e.target.closest('.hand-sheet-tab');
      if (tab) selectHandSheetPile(tab.dataset.pile);
    });
    $('handSheet').addEventListener('click', function (e) { if (e.target === $('handSheet')) toggleHandSheet(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('handSheet').classList.contains('hidden')) toggleHandSheet(false);
    });
    $('mapKeyBtn').addEventListener('click', function () { openLegend(); });
    $('legendClose').addEventListener('click', closeLegend);
    $('legendOverlay').addEventListener('click', function (e) { if (e.target === $('legendOverlay')) closeLegend(); });
    $('invClose').addEventListener('click', closeInventory);
    $('invCancel').addEventListener('click', function () {
      var fromSupply = Boolean(state.knightSelectedItem);
      var itemId = state.knightSelectedItem || invSelectedItem;
      state.knightSelectedItem = null;
      invSelectedItem = null;
      renderInventory();
      var tiles = $(fromSupply ? 'invKnightBag' : 'invBag').children;
      for (var i = 0; i < tiles.length; i++) {
        if (tiles[i].dataset.itemId === itemId) { tiles[i].focus(); break; }
      }
    });

    $('invOverlay').addEventListener('click', function (e) { if (e.target === $('invOverlay')) closeInventory(); });
    $('smithLeaveBtn').addEventListener('click', function () { simplePost('/api/siege/smith/leave'); });
    $('smithScrapBtn').addEventListener('click', function () { toggleSmithScrap(); });
    $('caravanLeaveBtn').addEventListener('click', function () { simplePost('/api/siege/caravan/leave'); });
    $('resultBtn').addEventListener('click', function () { setToken(null); location.href = SIEGE_EXIT_PATH; });
    $('campLeaveBtn').addEventListener('click', campPrimaryAction);
    $('warbandFilterBar').addEventListener('click', function () { setWarbandTray(!wbTray.open); });
    $('warbandTrayDone').addEventListener('click', function () { setWarbandTray(false); });
    $('wtrayRefresh').addEventListener('click', function () { var r = $('siegeAccountRefresh'); if (r) r.click(); });
    document.addEventListener('click', function (e) {
      if (!wbTray.open || wbTray.suppress) return;
      var t = e.target;
      if (!document.contains(t)) return;
      if (t.closest && (t.closest('#warbandTray') || t.closest('#knightTray') || t.closest('#knightLockModal')
          || t.closest('.sn-fab') || t.closest('#warbandFilterBar') || t.closest('#knightGrid'))) return;
      setWarbandTray(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && wbTray.open) setWarbandTray(false);
    });
    $('campCheckpoint').addEventListener('click', function () {
      if (!this.classList.contains('can-shop')) return;
      state.campMenu = 'SHOP';
      renderCamp();
    });
    $('cacheDigBtn').addEventListener('click', cacheDig);
    $('cacheTakeBtn').addEventListener('click', cacheTake);
    $('riftCrossBtn').addEventListener('click', riftCross);
    $('riftPassBtn').addEventListener('click', riftPass);
    $('brokerLeaveBtn').addEventListener('click', brokerLeave);
    $('battleLog').addEventListener('click', function () { toggleLedger(true); });
    $('ledgerClose').addEventListener('click', function () { toggleLedger(false); });
    $('unitModalClose').addEventListener('click', closeUnitModal);
    $('launchDetailCloseBtn').addEventListener('click', closeUnitModal);
    $('launchDetailFullBtn').addEventListener('click', function () {
      setLaunchDetailView($('unitModalCard').getAttribute('data-view') === 'full' ? 'simple' : 'full');
    });
    $('unitModal').addEventListener('click', function (e) { if (e.target === $('unitModal')) closeUnitModal(); });
    // Look picker in an ally's sheet: save the finish, repaint the chips and the
    // head art in place, and redraw the battle line so the sprite wears it now.
    $('unitModalBody').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-finish]') : null;
      if (!btn || btn.disabled) return;
      var host = btn.closest('[data-finish-card]');
      var cardId = host && host.getAttribute('data-finish-card');
      if (!cardId) return;
      var key = btn.getAttribute('data-finish');
      saveSpriteFinish(cardId, key);
      Array.prototype.forEach.call(host.querySelectorAll('[data-finish]'), function (chip) {
        chip.classList.toggle('on', chip === btn);
      });
      var head = $('unitModalBody').querySelector('.um-art');
      $('unitModalBody').className = key !== 'NONE' && key !== 'SP' ? 'finish-text-' + key.toLowerCase() : '';
      if (head) {
        head.classList.remove('fx-holo', 'fx-sp', 'fx-hsp', 'fx-gold', 'fx-carat');
        if (key !== 'NONE') head.classList.add('fx-' + key.toLowerCase());
      }
      // Repaint just the battle lines: a full renderBattle() goes through
      // showScreen, which closes every FAB tray, this sheet included.
      var rb = state.run && state.run.battle;
      if (rb && document.body.dataset.screen === 'battleScreen') {
        renderSpriteLine($('enemyRow'), rb.enemies, 'enemy', rb);
        renderSpriteLine($('allyRow'), rb.allies, 'ally', rb);
      }
    });
    loadOwnedFinishes();
    var knightLockClose = $('knightLockClose');
    var knightLockDismiss = $('knightLockDismiss');
    var knightLockModal = $('knightLockModal');
    var knightLockUnlockBtn = $('knightLockUnlockBtn');
    if (knightLockClose) knightLockClose.addEventListener('click', closeKnightLockModal);
    if (knightLockDismiss) knightLockDismiss.addEventListener('click', closeKnightLockModal);
    if (knightLockModal) {
      knightLockModal.addEventListener('click', function (e) {
        if (e.target === knightLockModal) closeKnightLockModal();
      });
    }
    if (knightLockUnlockBtn) {
      knightLockUnlockBtn.addEventListener('click', function () {
        var k = state.pendingKnightUnlock;
        if (!k || !k.canUnlock || (state.roster.gold || 0) < (k.unlockCost || 0)) return;
        unlockKnight(k);
        closeKnightLockModal();
      });
    }
    var bgEntry = $('battlegroundsEntry');
    if (bgEntry) {
      bgEntry.addEventListener('click', openBattlegroundsModal);
      bgEntry.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBattlegroundsModal(); }
      });
    }
    var bgModal = $('bgModal');
    var bgModalClose = $('bgModalClose');
    var bgModalDismiss = $('bgModalDismiss');
    if (bgModalClose) bgModalClose.addEventListener('click', closeBattlegroundsModal);
    if (bgModalDismiss) bgModalDismiss.addEventListener('click', closeBattlegroundsModal);
    if (bgModal) {
      bgModal.addEventListener('click', function (e) { if (e.target === bgModal) closeBattlegroundsModal(); });
    }
    var bgVetGrid = $('bgVeteranGrid');
    if (bgVetGrid) bgVetGrid.addEventListener('click', function (e) { onBgVeteranPick(e); });
    var endlessVetGrid = $('endlessVetGrid');
    if (endlessVetGrid) endlessVetGrid.addEventListener('click', function (e) { onEndlessVeteranPick(e); });
    var bgKnGrid = $('bgKnightGrid');
    if (bgKnGrid) bgKnGrid.addEventListener('click', function (e) { onBgKnightPick(e); });
    var bgTierRow = $('bgTierRow');
    if (bgTierRow) bgTierRow.addEventListener('click', function (e) { onBgTierPick(e); });
    var bgEnterBtn = $('bgEnterBtn');
    if (bgEnterBtn) bgEnterBtn.addEventListener('click', enterBattlegrounds);
    $('mapLand').addEventListener('click', openLandDetails);
    $('landClose').addEventListener('click', closeLandDetails);
    $('landModal').addEventListener('click', function (e) { if (e.target === this) closeLandDetails(); });
    document.addEventListener('keydown', function (e) {
      if ($('landModal').classList.contains('hidden')) return;
      // On the phone the land sheet is a FAB tray; the dock wings own dismiss.
      if (sfab && sfab.detail === 'land') return;
      if (e.key === 'Escape') { e.preventDefault(); closeLandDetails(); }
      if (e.key === 'Tab') { e.preventDefault(); $('landClose').focus(); }
    });
    // The interstitial is skippable everywhere it can be tapped: the button, the
    // backdrop, and Escape. A player who has seen the Land before should not have
    // to wait it out.
    var landTransition = $('landTransition');
    if (landTransition) {
      landTransition.addEventListener('click', endLandTransition);
      document.addEventListener('keydown', function (e) {
        if (landTransition.classList.contains('hidden')) return;
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          endLandTransition();
        }
      });
    }
    var boonChoices = $('boonChoices');
    if (boonChoices) boonChoices.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.boon-choice') : null;
      if (b) pickBoon(b.getAttribute('data-boon'));
    });
    var bgShopOpen = $('bgShopOpen');
    if (bgShopOpen) bgShopOpen.addEventListener('click', openBgShop);
    var bgShopClose = $('bgShopClose');
    if (bgShopClose) bgShopClose.addEventListener('click', function () { $('bgShopModal').classList.add('hidden'); });
    var bgShopDismiss = $('bgShopDismiss');
    if (bgShopDismiss) bgShopDismiss.addEventListener('click', function () { $('bgShopModal').classList.add('hidden'); });
    var bgShopList = $('bgShopList');
    if (bgShopList) bgShopList.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.bg-shop-buy') : null;
      if (b && !b.disabled) buyBgItem(b.getAttribute('data-item'));
    });
    $('runMenuBtn').addEventListener('click', openRunMenu);
    $('runMenuBackdrop').addEventListener('click', closeRunMenu);
    $('runMenuCancel').addEventListener('click', closeRunMenu);
    $('runMenuSave').addEventListener('click', saveRunFromMenu);
    $('runMenuRestart').addEventListener('click', restartRun);
    $('runMenuQuit').addEventListener('click', quitRun);
    $('runMenuMusic').addEventListener('click', function () { setSiegeMusicOn(!siegeMusicOn()); });
    paintSiegeMusicToggle();
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('runMenu').classList.contains('hidden')) closeRunMenu();
    });
  }

  /* Siege music, played through the hub's player (hub-music.js) so the
     soundtrack carries on through setup and the resume screen, the music
     button opens the same panel as on Home, and one on/off covers both.
     The map and the run's other stops play the current Land's biome theme
     (Emberfall gets the fire song, Frostveil the ice song, and so on); fights
     cut to a battle track, and elites and bosses to the gym theme of the
     Land's element (Shadow's is the cave gym; Psychic and the elementless
     Lands take the desert gym), or any gym where none exists yet. Leaving a
     scene hands the player back to the hub's shuffle where it paused. */
  var BIOME_TRACK = {
    FIRE: 'fire', ICE: 'ice', WIND: 'wind', EARTH: 'earth', WATER: 'water', ELECTRIC: 'electric',
    METAL: 'metal', SHADOW: 'cave', UNDEAD: 'undead', POISON: 'poison', LIGHT: 'light'
  };
  var BATTLE_TRACKS = {
    normal: ['/audio/sieglings-battle-theme.mp3?v=1', '/audio/battle/sieglings-battle-theme-2.mp3?v=1'],
    gym: {
      FIRE: '/audio/battle/fire-gym-battle.mp3?v=1', WATER: '/audio/battle/water-gym-battle.mp3?v=1',
      EARTH: '/audio/battle/earth-gym-battle.mp3?v=1', WIND: '/audio/battle/wind-gym-battle.mp3?v=1',
      ICE: '/audio/battle/ice-gym-battle.mp3?v=1', ELECTRIC: '/audio/battle/electric-gym-battle.mp3?v=1',
      SHADOW: '/audio/battle/cave-gym-battle.mp3?v=1', METAL: '/audio/battle/metal-gym-battle.mp3?v=1',
      POISON: '/audio/battle/poison-gym-battle.mp3?v=1', LIGHT: '/audio/battle/light-gym-battle.mp3?v=1',
      PSYCHIC: '/audio/battle/desert-gym-battle.mp3?v=1'
    },
    // The elementless Gilded Hollow and Badlands walk to the desert biome song,
    // so their elites and bosses fight to the desert gym too.
    desertGym: '/audio/battle/desert-gym-battle.mp3?v=1'
  };
  var LAND_MUSIC_SCREENS = {
    mapScreen: 1, campScreen: 1, cacheScreen: 1, brokerScreen: 1, smithScreen: 1, caravanScreen: 1,
    eventScreen: 1, riftScreen: 1, tableScreen: 1, minigameScreen: 1, interactionResultScreen: 1, recruitScreen: 1,
    ampScreen: 1, rewardScreen: 1
  };
  var siegeFight = 0;          // counts fights, so each one picks its track once
  var siegeInFight = false;
  var siegeBattleTrack = null;

  function hubMusic() { return window.SiegelingsHubMusic || null; }

  function landMusicTrack() {
    var land = state.run && state.run.land;
    if (!land) return null;
    var elements = land.elements || [];
    // A rare two-element Land (Obsidian Grove, Aurora Expanse) takes its first element's song.
    for (var i = 0; i < elements.length; i++) {
      if (BIOME_TRACK[elements[i]]) return '/audio/biomes/' + BIOME_TRACK[elements[i]] + '.mp3?v=1';
    }
    // No biome song of its own: Dreamfold (Psychic) gets the main theme; the
    // elementless Gilded Hollow and Badlands get the desert ruins.
    return elements.length ? '/audio/sieglings-theme.mp3?v=1' : '/audio/biomes/desert.mp3?v=1';
  }

  function pickBattleTrack() {
    var node = ((state.run && state.run.map) || []).find(function (n) { return n.id === state.run.currentNodeId; });
    var type = node && node.type;
    if (type === 'ELITE' || type === 'BOSS') {
      var elements = (state.run.land && state.run.land.elements) || [];
      if (!elements.length) return BATTLE_TRACKS.desertGym;
      for (var i = 0; i < elements.length; i++) {
        if (BATTLE_TRACKS.gym[elements[i]]) return BATTLE_TRACKS.gym[elements[i]];
      }
      // A Land with no gym theme of its own yet (Undead): any gym.
      var gyms = Object.keys(BATTLE_TRACKS.gym).map(function (k) { return BATTLE_TRACKS.gym[k]; });
      return gyms[Math.floor(Math.random() * gyms.length)];
    }
    return BATTLE_TRACKS.normal[Math.floor(Math.random() * BATTLE_TRACKS.normal.length)];
  }

  // showScreen calls this on every screen change, and a fight re-renders
  // through showScreen many times, so the battle track is only chosen when a
  // fight begins. The Land song is re-checked each time, which is what swaps
  // it when a boss or Rift moves the run to a new Land.
  function syncSiegeMusic(screen) {
    var music = hubMusic();
    if (!music) return;
    if (screen === 'battleScreen') {
      if (!siegeInFight) { siegeInFight = true; siegeFight += 1; siegeBattleTrack = pickBattleTrack(); }
      music.setContext('siege-battle:' + siegeFight, [siegeBattleTrack], 'Siege battle');
      return;
    }
    siegeInFight = false;
    var land = LAND_MUSIC_SCREENS[screen] ? landMusicTrack() : null;
    if (land) {
      music.setContext('siege-land:' + land, [land], (state.run.land && state.run.land.name) || 'Siege');
      return;
    }
    // Loading, setup, the resume screen and the summary keep the hub's song.
    music.clearContext();
  }

  function siegeMusicOn() {
    var music = hubMusic();
    return music ? music.state().on : false;
  }

  function setSiegeMusicOn(on) {
    var music = hubMusic();
    if (music) music.setOn(on);
    paintSiegeMusicToggle();
  }

  function paintSiegeMusicToggle() {
    var on = siegeMusicOn();
    $('runMenuMusic').setAttribute('aria-pressed', String(on));
    $('runMenuMusicLabel').textContent = 'Music: ' + (on ? 'On' : 'Off');
  }

  function updateRunMenu(show) {
    $('runMenuBtn').classList.toggle('hidden', !show);
    if (!show) closeRunMenu(false);
  }

  function setRunMenuBusy(busy, message) {
    ['runMenuSave', 'runMenuRestart', 'runMenuQuit'].forEach(function (id) { $(id).disabled = busy; });
    if (message) $('runMenuStatus').textContent = message;
  }

  function openRunMenu() {
    if (!state.run || state.run.status !== 'ACTIVE') return;
    state.runMenuReturnFocus = document.activeElement;
    $('runMenuStatus').textContent = 'Save now, restart this run, or return to Play.';
    // The music panel can mute too, so the label is read fresh each time.
    paintSiegeMusicToggle();
    $('runMenu').classList.remove('hidden');
    $('runMenuBtn').setAttribute('aria-expanded', 'true');
    $('runMenuSave').focus();
  }

  function closeRunMenu(restoreFocus) {
    $('runMenu').classList.add('hidden');
    $('runMenuBtn').setAttribute('aria-expanded', 'false');
    setRunMenuBusy(false);
    if (restoreFocus !== false && state.runMenuReturnFocus && document.contains(state.runMenuReturnFocus)) {
      state.runMenuReturnFocus.focus();
    }
    state.runMenuReturnFocus = null;
  }

  function saveRunFromMenu() {
    if (state.busy || !state.run || state.run.status !== 'ACTIVE') return;
    state.busy = true;
    setRunMenuBusy(true, 'Saving expedition...');
    api('/api/siege/run/save', { method: 'POST', body: { token: token() } })
      .then(function (run) {
        state.run = run;
        if (!run.checkpoint) throw new Error('Could not save right now. Please try again.');
        $('runMenuStatus').textContent = 'Saved. You can safely return later.';
        toast('Expedition saved.');
      })
      .catch(function (e) { $('runMenuStatus').textContent = e.message; toast(e.message); })
      .then(function () { state.busy = false; setRunMenuBusy(false); });
  }

  function restartRun(explicitToken) {
    if (state.busy || !confirm('Start over? Your current expedition, gold, and party will be lost.')) return;
    var t = typeof explicitToken === 'string' && explicitToken ? explicitToken : token();
    state.busy = true;
    setRunMenuBusy(true, 'Restarting expedition...');
    api('/api/siege/run/abandon', { method: 'POST', body: { token: t } })
      .then(function () {
        if (t === token()) setToken(null);
        state.run = null; state.party = []; state.knightId = null; state.landView = null;
        closeRunMenu(false);
        // The other mode's save survives an abandon, so go back through the boot
        // check rather than straight to the roster.
        resumeOrRoster();
      })
      .catch(function (e) { $('runMenuStatus').textContent = e.message; toast(e.message); })
      .then(function () { state.busy = false; setRunMenuBusy(false); });
  }

  function quitRun() {
    if (state.busy) return;
    if (campaignBattle) {
      if (confirm('Return to Adventure? You can resume this wild encounter there.')) {
        window.location.replace(CAMPAIGN_PATH);
      }
      return;
    }
    if (!confirm('Save this expedition and return to Play?')) return;
    state.busy = true;
    setRunMenuBusy(true, 'Saving before exit...');
    api('/api/siege/run/save', { method: 'POST', body: { token: token() } })
      .then(function (run) {
        state.run = run;
        if (!run.checkpoint) throw new Error('Could not save, so the expedition remains open. Please try again.');
        location.href = SIEGE_EXIT_PATH;
      })
      .catch(function (e) { $('runMenuStatus').textContent = e.message; toast(e.message); })
      .then(function () { state.busy = false; setRunMenuBusy(false); });
  }

  // ---- team select (paged: mode -> knight -> warband) -------------------
  function renderSetup() {
    showScreen('setupScreen');
    updateRunMenu(false);
    var order = { mode: 0, knight: 1, party: 2 };
    if (order[state.setupStep] == null) state.setupStep = 'mode';
    var onMode = state.setupStep === 'mode';
    var onKnight = state.setupStep === 'knight';
    var onParty = state.setupStep === 'party';
    $('setupStepMode').classList.toggle('hidden', !onMode);
    $('setupStepKnight').classList.toggle('hidden', !onKnight);
    $('setupStepParty').classList.toggle('hidden', !onParty);
    setSetupStepState('stepDotMode', 'mode', order);
    setSetupStepState('stepDotKnight', 'knight', order);
    setSetupStepState('stepDotParty', 'party', order);
    if (onMode) renderModeStep();
    else if (onKnight) renderKnightStep();
    else renderPartyStep();
    syncWarbandTray();
  }

  function setSetupStepState(id, step, order) {
    var node = $(id);
    if (!node) return;
    var cls = 'setup-step';
    if (state.setupStep === step) cls += ' active';
    else if (order[step] < order[state.setupStep]) cls += ' done';
    node.className = cls;
  }

  function renderModeStep() {
    refreshBattlegroundsEntry();
    refreshEndlessCard();
    syncModePick();
  }

  /* The mode step works like the Arena's Setup: tapping a plate selects it and the
     gold flank beside the shield FAB carries the pick forward, so every launch step
     has the same Back / FAB / forward dock. Battlegrounds stays a dialog (its
     requirements), not a pick. The pick's scene is the setup screen's backdrop. */
  var MODE_CARDS = { STANDARD: 'chooseSiegeMode', ENDLESS: 'chooseEndlessMode', TUTORIAL: 'chooseTutorialMode' };
  /* Temporary: modes closed to new runs while they are reworked. Their cards show
     "Coming soon" and cannot start a run; a run already saved still resumes.
     Set an entry to false to reopen it. */
  var COMING_SOON = { ENDLESS: true, BATTLEGROUNDS: true };
  var COMING_SOON_NAME = { ENDLESS: 'Endless', BATTLEGROUNDS: 'Battlegrounds' };
  function comingSoon(mode) {
    if (!COMING_SOON[mode]) return false;
    toast((COMING_SOON_NAME[mode] || 'This mode') + ' is coming soon.');
    return true;
  }
  /** Marks the closed modes' cards; called with every setup render. */
  function applyComingSoon() {
    [['ENDLESS', 'chooseEndlessMode', 'modeEndlessMeta'], ['BATTLEGROUNDS', 'chooseBattlegroundsMode', 'modeBgMeta']]
      .forEach(function (row) {
        var card = $(row[1]);
        if (!card) return;
        var soon = !!COMING_SOON[row[0]];
        card.classList.toggle('is-coming-soon', soon);
        if (soon) {
          card.setAttribute('aria-disabled', 'true');
          var meta = $(row[2]);
          if (meta) meta.textContent = 'Coming soon';
        } else {
          card.removeAttribute('aria-disabled');
        }
      });
    var bgStatus = $('modeBgStatus');
    if (bgStatus && COMING_SOON.BATTLEGROUNDS) { bgStatus.textContent = 'Soon'; bgStatus.classList.remove('ready'); }
    var bgLock = $('bgEntryLock');
    if (bgLock && COMING_SOON.BATTLEGROUNDS) { bgLock.textContent = 'Coming soon'; bgLock.classList.remove('ready'); }
    var bgEntry = $('battlegroundsEntry');
    if (bgEntry) bgEntry.classList.toggle('is-coming-soon', !!COMING_SOON.BATTLEGROUNDS);
  }
  var MODE_NEXT = { STANDARD: 'Choose Knight ▸', ENDLESS: 'Choose Knight ▸', TUTORIAL: 'Start Tutorial ▸' };
  var MODE_ART = { STANDARD: 'siege', ENDLESS: 'endless', TUTORIAL: 'tutorial' };
  function pickMode(mode) {
    if (comingSoon(mode)) return;
    state.modePick = mode;
    syncModePick();
  }
  function syncModePick() {
    if (!MODE_CARDS[state.modePick]) state.modePick = isEndlessSetup() ? 'ENDLESS' : 'STANDARD';
    if (COMING_SOON[state.modePick]) state.modePick = 'STANDARD';
    applyComingSoon();
    var pick = state.modePick;
    Object.keys(MODE_CARDS).forEach(function (mode) {
      var card = $(MODE_CARDS[mode]);
      if (!card) return;
      card.classList.toggle('is-selected', mode === pick);
      card.setAttribute('aria-pressed', mode === pick ? 'true' : 'false');
    });
    if ($('modeNextBtn')) $('modeNextBtn').textContent = MODE_NEXT[pick];
    if ($('setupScreen')) $('setupScreen').dataset.modeArt = MODE_ART[pick];
  }
  function confirmModePick() {
    if (state.modePick === 'TUTORIAL') {
      if (!window.SiegeTutorial) { toast('Tutorial is unavailable — try reloading.'); return; }
      state.run = null; state.party = []; state.knightId = null; state.landView = null;
      window.SiegeTutorial.start();
      return;
    }
    chooseRunMode(state.modePick);
  }

  /** Siege and Endless share the knight and warband steps; the mode decides their rules. */
  function chooseRunMode(mode) {
    if (comingSoon(mode)) mode = 'STANDARD';
    var endless = mode === 'ENDLESS';
    if (endless !== isEndlessSetup()) {
      // A standard warband is an exact muster and an Endless team is 1-3 with
      // veterans; carrying picks across would leave either one illegal.
      state.party = [];
      state.endlessVets = [];
    }
    state.runMode = endless ? 'ENDLESS' : 'STANDARD';
    state.setupStep = 'knight';
    renderSetup();
  }

  function isEndlessSetup() { return state.runMode === 'ENDLESS'; }

  function refreshEndlessCard() {
    var meta = $('modeEndlessMeta');
    if (!meta) return;
    var r = state.roster || {};
    var best = r.endlessBestScore || 0;
    meta.textContent = best > 0
      ? 'Best ★ ' + fmtNum(best) + ' · Floor ' + (r.endlessBestFloor || 0)
      : (r.loggedIn ? 'No record yet — set one' : 'Sign in to keep your record');
  }

  /**
   * " · 2 rounds" — how long the buff a card grants will hold. Printed on the
   * card itself because the duration is now the difference between a buff card
   * and a damage card, and a player cannot plan around a window they can't see.
   */
  function buffWindowText(spec) {
    var n = Number(spec && spec.durationRounds);
    return n > 0 ? ' · ' + n + ' round' + (n === 1 ? '' : 's') : '';
  }

  function specSummary(spec) {
    if (!spec) return '';
    switch (spec.effect) {
      case 'DAMAGE': return '⚔ ' + spec.value + ' dmg · ' + spec.actionCost + ' AP';
      case 'HEAL': return '➕ heal ' + spec.value + ' · ' + spec.actionCost + ' AP';
      case 'SHIELD': return '🛡 shield ' + spec.value + ' · ' + spec.actionCost + ' AP';
      case 'MAX_HP_BOOST': return '❤ +' + spec.value + ' max HP · ' + spec.actionCost + ' AP';
      case 'BUFF_ATK': return '↑ +' + spec.value + ' attack' + buffWindowText(spec) + ' · ' + spec.actionCost + ' AP';
      case 'BUFF_SPD': return '↑ +' + spec.value + ' speed' + buffWindowText(spec) + ' · ' + spec.actionCost + ' AP';
      case 'SLOW': return '❄ slow · ' + spec.actionCost + ' AP';
      case 'STUN': return '💫 stun · ' + spec.actionCost + ' AP';
      case 'DRAW': return '🃏 draw ' + spec.value + ' · ' + spec.actionCost + ' AP';
      case 'GAIN_AP': return '⚡ +' + apGain(spec) + ' AP · ' + spec.actionCost + ' AP';
      case 'EXECUTE': return '☠ destroy · ' + spec.actionCost + ' AP';
      case 'SWAP': return '⇄ swap notches · ' + spec.actionCost + ' AP';
      case 'EVOLVE': return '🌟 evolve · ' + spec.actionCost + ' AP';
      default: return spec.effect;
    }
  }

  function advantageRiderText(spec) {
    if (!spec) return '';
    if (spec.advantageText) return spec.advantageText;
    var pair = ADVANTAGE_RIDERS[spec.element];
    if (!pair) return '';
    var friendly = spec.target === 'ALLY_SINGLE' || spec.target === 'ALLY_ALL' || spec.target === 'SELF';
    return pair[friendly ? 0 : 1];
  }

  // Availability tier for the knight list: knights you can ride out with right
  // now sort above ones that still cost Siegecoins, which sort above knights
  // whose card you don't even own — so the usable ones are always at the top.
  var KNIGHT_TIERS = [
    { tier: 0, label: 'Ready to deploy' },
    { tier: 1, label: 'Unlock with Siegecoins' },
    { tier: 2, label: 'Locked' }
  ];

  function knightTier(k, gold) {
    if (k.selectable) return 0;
    if (k.canUnlock) return 1;
    return 2;
  }

  /** Collection level badge — the same rank the binder shows for this knight. */
  function knightLevelHtml(k) {
    var lvl = Number(k.level) || 1;
    var max = Number(k.maxLevel) || 5;
    return '<span class="klevel' + (lvl >= max ? ' klevel-max' : '') + '">Lv ' + lvl + '</span>';
  }

  /** XP toward the knight's next collection level; a maxed knight shows MAX. */
  function knightXpHtml(k) {
    var lvl = Number(k.level) || 1;
    var max = Number(k.maxLevel) || 5;
    var span = Number(k.xpForNext) || 0;
    var have = Math.max(0, Number(k.xp) || 0);
    if (lvl >= max || span <= 0) {
      return '<div class="kxp kxp-max"><div class="kxp-bar"><div class="kxp-fill" style="width:100%"></div></div>' +
        '<span class="kxp-text">MAX</span></div>';
    }
    var pct = Math.max(0, Math.min(100, Math.round(100 * have / span)));
    return '<div class="kxp"><div class="kxp-bar"><div class="kxp-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="kxp-text">' + have + '/' + span + ' XP</span></div>';
  }

  /* SiegeKnight cards: the knight's own dashboard card (same frame the Battle
   * Table shows). The description box prints name, level, class, and Ultimate
   * name + description; Active/Passive/Ultimate prose stays under Details. */
  var KNIGHT_ART_WIDTH = 480;
  var KNIGHT_TEMPLATE_URL = '/img/knights/siegeknight-card-template.webp';
  var KNIGHT_BACK_URL = '/img/knights/card-back-siegeknight.webp';
  var kartFitFrame = null;

  function knightArtMode(k) {
    var mode = String((k && k.artMode) || '').toUpperCase();
    return k && k.artUrl && (mode === 'FULL_CARD' || mode === 'OVERLAY') ? mode : '';
  }
  function knightHasCardArt(k) { return !!knightArtMode(k); }

  /** Dashboard crop for the art — mirrors card-binder-visual buildArtTransformStyle. */
  function knightArtTransform(k) {
    var num = function (v) { var n = Number(v); return isFinite(n) && v !== null && v !== '' ? n : null; };
    var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };
    var xPct = num(k.artOffsetXPct), yPct = num(k.artOffsetYPct);
    var usePct = xPct !== null || yPct !== null;
    var tx = usePct ? clamp(xPct || 0, -200, 200) + '%' : (num(k.artOffsetX) || 0) + 'px';
    var ty = usePct ? clamp(yPct || 0, -200, 200) + '%' : (num(k.artOffsetY) || 0) + 'px';
    var scale = num(k.artScale) === null ? 1 : clamp(num(k.artScale), 0.25, 3);
    var rot = num(k.artRotation) === null ? 0 : clamp(num(k.artRotation), -180, 180);
    if (!parseFloat(tx) && !parseFloat(ty) && scale === 1 && !rot) return '';
    return ' style="transform:translate(' + tx + ',' + ty + ') scale(' + scale + ') rotate(' + rot + 'deg);transform-origin:center center"';
  }

  /* One line of character for the card's spine, shown down the visible strip
   * when the knights stack on the landscape rail. A dashboard description wins;
   * otherwise a written line per knight, then one per passive. */
  var KNIGHT_FLAVOR = {
    'squire-bob': 'Brick-wall stubborn. Never leaves a friend behind.',
    'squirebobsp': 'Off duty. Never off guard.',
    'new-siegeknight-2': 'Grew up. Never grew out of it.',
    'pyla': 'Kindles courage where the cold creeps in.',
    'trainer10': 'The ember-crowned lady of the forge.',
    'ser-airek': 'Rides the high winds over the ramparts.',
    'aldera': 'The desert remembers every step.',
    'cera': 'The tide rises at her word.',
    'hera': 'Her name rides every gale.',
    'isaac-tesla': 'Every storm answers to the coil.',
    'lady-clarice': 'Frost-sworn and ever watchful.',
    'new-siegeknight': 'Light through stained glass, mercy in the storm.',
    'new-siegeknight-3': 'Her prayer is a siege of its own.'
  };
  var PASSIVE_FLAVOR = {
    SHIELD: 'The wall that walks.',
    ATTACK: 'First into the breach.',
    SPEED: 'Gone before the drums stop.',
    HEALTH: 'Keeps the warband standing.',
    LOOT: 'Every road pays its toll.',
    MARSHAL: 'Musters the line, holds the line.'
  };
  function knightFlavor(k) {
    return (k.flavor && String(k.flavor).trim()) || KNIGHT_FLAVOR[k.id] || PASSIVE_FLAVOR[k.passiveKind] || 'Sworn to the Siege.';
  }

  function knightCardArtHtml(k, passiveChip, lockNote) {
    var mode = knightArtMode(k);
    var layers;
    if (mode === 'FULL_CARD') {
      layers = '<img class="kart-img" ' + artImgAttrs(k.artUrl, KNIGHT_ART_WIDTH) + ' alt="" decoding="async"' + knightArtTransform(k) + '>';
    } else {
      // OVERLAY art (or no art: the shared card back) shows through the
      // template's transparent window, so frame and box match card to card.
      var src = mode === 'OVERLAY' ? k.artUrl : KNIGHT_BACK_URL;
      layers = '<div class="kart-window"><img class="kart-img" ' + artImgAttrs(src, KNIGHT_ART_WIDTH) + ' alt="" decoding="async"' +
        (mode === 'OVERLAY' ? knightArtTransform(k) : '') + '></div>' +
        '<div class="kart-template" aria-hidden="true"></div>' +
        (mode ? '' : '<div class="kart-sigil" aria-hidden="true">' + icon(k.element) + '</div>');
    }
    var tplClass = mode === 'OVERLAY' && String(k.cardTemplate || '').toUpperCase() === 'CORNER_CREST' ? ' knight-tpl-corner-crest' : '';
    // Class chip sits on the Ultimate name row so the box keeps a short
    // name → class+ult → desc stack and leaves more room for the description.
    var ultHead = '';
    if (passiveChip || k.ultimateName || k.ultimateDesc) {
      ultHead = '<div class="kart-ult-head">' +
        (passiveChip || '') +
        ((k.ultimateName || k.ultimateDesc)
          ? '<span class="kart-ult-name">⚡ ' + esc(k.ultimateName || 'Ultimate') + '</span>'
          : '') +
        '</div>';
    }
    var ultBlock = '';
    if (ultHead || k.ultimateDesc) {
      ultBlock = '<div class="kart-ult-block">' +
        ultHead +
        (k.ultimateDesc ? '<div class="kart-ult-desc">' + esc(k.ultimateDesc) + '</div>' : '') +
        '</div>';
    }
    return '<div class="kart kart-' + (mode ? mode.toLowerCase().replace('_', '-') : 'back') + tplClass + '">' + layers +
      '<div class="kspine" aria-hidden="true"><span class="kspine-icon">' + icon(k.element) + '</span>' +
        '<span class="kspine-name">' + esc(k.name) + '</span>' +
        '<span class="kspine-flavor">' + esc(knightFlavor(k)) + '</span></div>' +
      (lockNote ? '<div class="kart-unlock">' + lockNote + '</div>' : '') +
      '<div class="kart-box">' +
        '<div class="kart-name">' + esc(k.name) + knightLevelHtml(k) + '</div>' +
        ultBlock +
      '</div>' +
    '</div>';
  }

  /* Shrink Ultimate head+desc until both the Ultimate block and the kart-box
   * fit. Name/level stay at their printed size; class rides on the Ultimate
   * name row and scales with it. The Ultimate block is flex-shrunk with
   * overflow:hidden, so measuring only the box misses clipping inside the
   * block — check both scrollHeights (same idea as the binder description
   * fitter). */
  function fitKartBoxes() {
    var boxes = document.querySelectorAll('#knightGrid .kart-box');
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      var ult = box.querySelector('.kart-ult-block');
      if (!ult) continue;
      if (getComputedStyle(box).display === 'none') continue;
      if (!box.offsetParent && box.getClientRects().length === 0) continue;
      ult.style.fontSize = '';
      ult.style.lineHeight = '';
      var desc = ult.querySelector('.kart-ult-desc');
      var head = ult.querySelector('.kart-ult-head');
      var ultName = ult.querySelector('.kart-ult-name');
      var overflows = function () {
        return ult.scrollHeight > ult.clientHeight + 1
          || box.scrollHeight > box.clientHeight + 1
          || (desc && desc.scrollHeight > desc.clientHeight + 1)
          // Class + Ultimate name share one row; shrink before the name ellipsizes.
          || (head && head.scrollWidth > head.clientWidth + 1)
          || (ultName && ultName.scrollWidth > ultName.clientWidth + 1);
      };
      if (!overflows()) continue;
      var size = parseFloat(window.getComputedStyle(ult).fontSize) || 10;
      var floor = Math.max(4.2, size * 0.4);
      var guard = 40;
      ult.style.lineHeight = '1.08';
      while (overflows() && size > floor && guard-- > 0) {
        size = Math.max(floor, size * 0.9);
        ult.style.fontSize = size.toFixed(2) + 'px';
      }
    }
  }

  function scheduleFitKartBoxes(delayMs) {
    if (kartFitFrame) cancelAnimationFrame(kartFitFrame);
    var run = function () {
      kartFitFrame = null;
      fitKartBoxes();
    };
    if (delayMs) {
      setTimeout(function () {
        kartFitFrame = requestAnimationFrame(run);
      }, delayMs);
    } else {
      kartFitFrame = requestAnimationFrame(run);
    }
  }

  function renderKnightStep() {
    var r = state.roster;
    // Picking a knight re-renders the grid; on the landscape rail that would
    // throw the player back to the first card, so the scroll position rides over.
    var kg = $('knightGrid'); var keepX = kg.scrollLeft; kg.innerHTML = '';
    var gold = r.gold || 0;
    var lastTier = -1;
    r.knights.slice().sort(function (a, b) {
      var ta = knightTier(a, gold), tb = knightTier(b, gold);
      if (ta !== tb) return ta - tb;
      if (ta === 0 && a.expeditionStarter !== b.expeditionStarter) return a.expeditionStarter ? -1 : 1;
      if (ta === 1) {
        var aff = function (k) { return gold >= (k.unlockCost || 0); };
        if (aff(a) !== aff(b)) return aff(a) ? -1 : 1;
        if ((a.unlockCost || 0) !== (b.unlockCost || 0)) return (a.unlockCost || 0) - (b.unlockCost || 0);
      }
      return a.name.localeCompare(b.name);
    }).forEach(function (k) {
      var locked = !k.selectable;
      var tier = knightTier(k, gold);
      if (tier !== lastTier) {
        lastTier = tier;
        kg.appendChild(el('div', 'knight-group knight-group-' + tier, KNIGHT_TIERS[tier].label));
      }
      var canAffordUnlock = locked && k.canUnlock && gold >= (k.unlockCost || 0);
      var c = el('div', 'knight-card ' + elClass(k.element) + (k.id === state.knightId ? ' sel' : '') + (locked ? ' locked' : ''));
      var pm = PASSIVE_META[k.passiveKind];
      var passiveChip = pm
        ? '<span class="kpassive-chip pk-' + k.passiveKind + '">' + pm.icon + ' ' + esc(k.passiveName || pm.name) + '</span>'
        : '';
      var lockNote = '';
      if (locked) {
        if (k.canUnlock) {
          lockNote = '<div class="klock-note">Owned · unlock for raids</div>' +
            '<button class="kunlock-btn" type="button" data-knight="' + esc(k.id) + '"' +
            (canAffordUnlock ? '' : ' disabled') + '>Unlock · 🪙 ' + k.unlockCost + '</button>';
        } else if (!r.loggedIn) {
          lockNote = '<div class="klock-note">🔒 Sign in to unlock</div>';
        } else if (!k.owned) {
          lockNote = '<div class="klock-note">🔒 Own this SiegeKnight card first</div>';
        } else {
          lockNote = '<div class="klock-note">🔒 Locked for expeditions</div>';
        }
      }
      c.className += ' has-kart';
      c.innerHTML =
        (locked ? '<div class="knight-lock">🔒</div>' : '') +
        knightCardArtHtml(k, passiveChip, lockNote) +
        '<div class="knotes">' +
          knightXpHtml(k) +
          '<button class="kmore" type="button" aria-expanded="false">Details</button>' +
          (k.activeDesc ? '<div class="kdesc"><span class="kdesc-tag">Active</span>' + esc(k.activeDesc) + '</div>' : '') +
          (k.passive ? '<div class="kdesc"><span class="kdesc-tag">Passive</span>' + esc(k.passive) + '</div>' : '') +
          (k.ultimateDesc ? '<div class="kdesc"><span class="kdesc-tag kdesc-ult">Ultimate</span>' + esc(k.ultimateDesc) + '</div>' : '') +
        '</div>';
      c.setAttribute('data-kid', k.id);
      if (k.id === state.knightDetailId) c.classList.add('open');
      // Locked knights can't be picked, but their kit can still be read.
      c.querySelector('.kmore').addEventListener('click', function (e) {
        e.stopPropagation();
        setKnightDetail(state.knightDetailId === k.id ? null : k.id);
      });
      if (!locked) {
        c.addEventListener('click', function () {
          if (knightCardTapOnPhone(k)) return;
          // First tap picks the knight and opens its notes; tapping it again folds them.
          var reselect = state.knightId === k.id;
          state.knightId = k.id;
          trimPartyToNeed();
          setKnightDetail(reselect && state.knightDetailId === k.id ? null : k.id);
          // Restyle in place: rebuilding would re-fetch and re-decode every card's art.
          refreshKnightFooter();
        });
      } else {
        var unlockBtn = c.querySelector('.kunlock-btn');
        if (unlockBtn) {
          unlockBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (canAffordUnlock) unlockKnight(k);
            else showKnightLockModal(k);
          });
        }
        // First tap brings the card forward (its unlock sits on the art); a
        // second tap explains what the lock needs.
        c.addEventListener('click', function () {
          if (knightCardTapOnPhone(k)) return;
          if (state.knightDetailId !== k.id) setKnightDetail(k.id);
          else showKnightLockModal(k);
        });
      }
      kg.appendChild(c);
    });
    kg.scrollLeft = keepX;
    refreshKnightFooter();
    scheduleFitKartBoxes();
    if (wbTray.open && setupTrayStep() === 'knight') renderKnightTray();
  }

  function refreshKnightFooter() {
    var r = state.roster;
    var gold = r.gold || 0;
    var kn = r.knights.find(function (k) { return k.id === state.knightId; });
    if (kn && !kn.selectable) {
      state.knightId = (r.knights.find(function (k) { return k.selectable; }) || {}).id || null;
      kn = r.knights.find(function (k) { return k.id === state.knightId; });
    }
    $('knightNextBtn').disabled = !kn;
    var warbandNote = kn && kn.startingParty > 1 ? ' · warband of ' + kn.startingParty : '';
    $('knightSummary').textContent = kn
      ? (kn.name + ' — ' + kn.activeName + warbandNote + (r.loggedIn ? ' · 🪙 ' + gold : ''))
      : 'Select a SiegeKnight.';
    trimPartyToNeed();
    Array.prototype.forEach.call($('knightGrid').querySelectorAll('.knight-card[data-kid]'), function (n) {
      n.classList.toggle('sel', n.getAttribute('data-kid') === state.knightId);
    });
  }

  /* On the landscape rail a tapped card grows from a spine to its full width;
   * keep it on screen once the width transition has settled. */
  function railRevealKnight(id) {
    var kg = $('knightGrid');
    if (!id || !kg || getComputedStyle(kg).display !== 'flex') return;
    setTimeout(function () {
      var n = kg.querySelector('.knight-card[data-kid="' + id + '"]');
      if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }, 280);
  }

  /* One knight's notes open at a time: the cards are art-first and the
   * Active/Passive/Ultimate text only unfolds on the card being looked at. */
  /** Pick a knight without rebuilding the grid (phone tray path). */
  function pickKnight(id) {
    state.knightId = id;
    trimPartyToNeed();
    refreshKnightFooter();
  }

  function setKnightDetail(id) {
    state.knightDetailId = id;
    railRevealKnight(id);
    Array.prototype.forEach.call($('knightGrid').querySelectorAll('.knight-card[data-kid]'), function (n) {
      var open = n.getAttribute('data-kid') === id;
      n.classList.toggle('open', open);
      var btn = n.querySelector('.kmore');
      if (btn) btn.setAttribute('aria-expanded', String(open));
    });
    // Landscape rail resizes the card after the width transition; re-fit then.
    scheduleFitKartBoxes(300);
  }

  function closeKnightLockModal() {
    var modal = $('knightLockModal');
    if (!modal) return;
    modal.classList.add('hidden');
    state.pendingKnightUnlock = null;
  }

  // ---- Battlegrounds (secondary mode) ----------------------------------
  // Phase 3 core: with >=3 banked veterans the entry opens a squad-pick lobby
  // (3 veteran Siegelings + a veteran knight) that launches a real BATTLEGROUNDS
  // run; otherwise it shows the requirements checklist. Extracted veterans live on
  // state.roster.veterans (flat) and state.roster.veteranTeams (full snapshots).
  var BG_VETERANS_REQUIRED = 3;

  function battlegroundsVeterans() {
    var v = state.roster && state.roster.veterans;
    return Array.isArray(v) ? v : [];
  }

  function battlegroundsReady() {
    return battlegroundsVeterans().length >= BG_VETERANS_REQUIRED;
  }

  function refreshBattlegroundsEntry() {
    var lock = $('bgEntryLock');
    var ready = battlegroundsReady();
    var have = battlegroundsVeterans().length;
    if (lock && ready) {
      lock.textContent = '✓ Ready';
      lock.classList.add('ready');
    } else if (lock) {
      lock.textContent = '🔒 Locked';
      lock.classList.remove('ready');
    }
    var modeStatus = $('modeBgStatus');
    if (modeStatus) {
      modeStatus.textContent = ready ? 'Ready' : ('Locked ' + have + '/' + BG_VETERANS_REQUIRED);
      modeStatus.classList.toggle('ready', ready);
    }
    var modeMeta = $('modeBgMeta');
    if (modeMeta) {
      modeMeta.textContent = ready
        ? 'Veteran squad available'
        : 'Requires ' + BG_VETERANS_REQUIRED + ' banked veterans';
    }
  }

  function veteranTeams() {
    var t = state.roster && state.roster.veteranTeams;
    return Array.isArray(t) ? t : [];
  }

  function vetKey(v) { return String(v.teamId) + '|' + String(v.sourceCardId); }

  function openBattlegroundsModal() {
    if (comingSoon('BATTLEGROUNDS')) return;
    var modal = $('bgModal');
    if (!modal) return;
    var ready = battlegroundsReady();
    if (ready) renderBattlegroundsLobby();
    else renderBattlegroundsRequirements();
    modal.classList.remove('hidden');
  }

  // When the player can't field a squad yet: the original requirements checklist.
  function renderBattlegroundsRequirements() {
    var have = battlegroundsVeterans().length;
    setHidden('bgLobby', true);
    setHidden('bgReqList', false);
    setHidden('bgEnterBtn', true);
    var msg = $('bgModalMsg');
    if (msg) msg.textContent = 'A higher-stakes second mode: bring a team you leveled up and extracted from a Siege run to earn greater rewards.';
    var reqs = [
      { done: have >= 1, label: 'Complete a Siege expedition and extract a team (your Siegelings keep the level they reached).' },
      { done: have >= BG_VETERANS_REQUIRED, label: 'Bank at least ' + BG_VETERANS_REQUIRED + ' veteran Siegelings — you have ' + have + '.' },
      { done: false, label: 'Enter with 3 veterans + a veteran SiegeKnight at their extracted levels.' }
    ];
    var list = $('bgReqList');
    if (list) {
      list.innerHTML = reqs.map(function (r) {
        return '<div class="bg-req ' + (r.done ? 'met' : 'todo') + '">' +
          '<span class="bg-req-mark">' + (r.done ? '✓' : '○') + '</span>' +
          '<span class="bg-req-text">' + esc(r.label) + '</span></div>';
      }).join('');
    }
    var foot = $('bgModalFoot');
    if (foot) foot.textContent = 'Battlegrounds unlocks once you can bank at least 3 veteran Siegelings.';
  }

  // Ready: a squad-pick lobby (choose 3 veterans + a veteran knight, then launch).
  function renderBattlegroundsLobby() {
    if (!state.bgPicks) state.bgPicks = [];
    setHidden('bgReqList', true);
    setHidden('bgLobby', false);
    setHidden('bgEnterBtn', false);
    var msg = $('bgModalMsg');
    if (msg) msg.textContent = 'Field a squad of 3 extracted Siegelings and a veteran knight. Rewards: gold ×2.5, score ×3 — enemies scale to your veterans.';
    var foot = $('bgModalFoot');
    if (foot) foot.textContent = 'Your veterans keep leveling — a win re-banks them at their new levels.';

    // Warmarks balance + tier picker (tiers unlock as you clear them).
    var wm = $('bgWarmarks');
    if (wm) wm.textContent = '🎖️ ' + ((state.roster && state.roster.warmarks) || 0) + ' Warmarks';
    var unlocked = Math.max(1, (state.roster && state.roster.battlegroundsUnlockedTier) || 1);
    var maxTier = (state.roster && state.roster.battlegroundsMaxTier) || 5;
    if (!state.bgTier || state.bgTier > unlocked) state.bgTier = unlocked;
    var tr = $('bgTierRow');
    if (tr) {
      var roman = ['I', 'II', 'III', 'IV', 'V'];
      var html = '';
      for (var t = 1; t <= maxTier; t++) {
        var locked = t > unlocked;
        html += '<button type="button" class="bg-tier' + (state.bgTier === t ? ' picked' : '') +
          (locked ? ' locked' : '') + '" data-tier="' + t + '"' + (locked ? ' disabled' : '') + '>' +
          (locked ? '🔒 ' : '') + (roman[t - 1] || t) + '</button>';
      }
      tr.innerHTML = html;
    }

    var now = Date.now();
    var vets = battlegroundsVeterans();
    var vg = $('bgVeteranGrid');
    if (vg) {
      vg.innerHTML = vets.map(function (v) {
        var key = vetKey(v);
        var sel = state.bgPicks.indexOf(key) >= 0;
        var locked = (v.lockedUntil || 0) > now;
        var lockNote = locked ? '<span class="bg-vet-lock">😴 ' + bgLockText(v.lockedUntil, now) + '</span>' : '';
        return '<button type="button" class="bg-vet ' + elClass(v.element) + (sel ? ' picked' : '') +
          (locked ? ' locked' : '') + '" data-key="' + esc(key) + '"' + (locked ? ' disabled' : '') + '>' +
          '<span class="bg-vet-el">' + icon(v.element) + '</span>' +
          '<span class="bg-vet-name">' + esc(v.name) + '</span>' +
          '<span class="bg-vet-lv">Lv ' + (v.level || 1) + '</span>' + lockNote + '</button>';
      }).join('');
    }
    var kg = $('bgKnightGrid');
    if (kg) {
      kg.innerHTML = veteranTeams().map(function (t) {
        var k = t.knight || {};
        var sel = state.bgKnightTeamId === t.teamId;
        return '<button type="button" class="bg-knight ' + elClass(k.element) + (sel ? ' picked' : '') +
          '" data-team="' + esc(t.teamId) + '">' +
          '<span class="bg-vet-el">' + icon(k.element) + '</span>' +
          '<span class="bg-vet-name">' + esc(k.knightName || 'Knight') + '</span>' +
          '<span class="bg-vet-lv">Lv ' + (k.level || 1) + '</span></button>';
      }).join('');
    }
    updateBgEnter();
  }

  function bgLockText(until, now) {
    var ms = Math.max(0, (until || 0) - now);
    var h = Math.floor(ms / 3600000);
    var m = Math.floor((ms % 3600000) / 60000);
    return h > 0 ? (h + 'h ' + m + 'm') : (m + 'm');
  }

  function onBgTierPick(e) {
    var btn = e.target.closest ? e.target.closest('.bg-tier') : null;
    if (!btn || btn.disabled) return;
    state.bgTier = parseInt(btn.getAttribute('data-tier'), 10) || 1;
    renderBattlegroundsLobby();
  }

  function onBgVeteranPick(e) {
    var btn = e.target.closest ? e.target.closest('.bg-vet') : null;
    if (!btn || btn.disabled) return;
    if (!state.bgPicks) state.bgPicks = [];
    var key = btn.getAttribute('data-key');
    var at = state.bgPicks.indexOf(key);
    if (at >= 0) state.bgPicks.splice(at, 1);
    else if (state.bgPicks.length < BG_VETERANS_REQUIRED) state.bgPicks.push(key);
    else { toast('Pick exactly ' + BG_VETERANS_REQUIRED + ' veterans.'); return; }
    renderBattlegroundsLobby();
  }

  function onBgKnightPick(e) {
    var btn = e.target.closest ? e.target.closest('.bg-knight') : null;
    if (!btn) return;
    state.bgKnightTeamId = btn.getAttribute('data-team');
    renderBattlegroundsLobby();
  }

  function updateBgEnter() {
    var btn = $('bgEnterBtn');
    if (!btn) return;
    var picks = state.bgPicks || [];
    btn.disabled = !(picks.length === BG_VETERANS_REQUIRED && state.bgKnightTeamId);
  }

  function enterBattlegrounds() {
    if (state.busy) return;
    var picks = state.bgPicks || [];
    if (picks.length !== BG_VETERANS_REQUIRED || !state.bgKnightTeamId) return;
    var members = picks.map(function (k) {
      var parts = k.split('|');
      return { teamId: parts[0], sourceCardId: parts.slice(1).join('|') };
    });
    state.busy = true;
    api('/api/siege/battlegrounds/new', { method: 'POST', body: { members: members, knightTeamId: state.bgKnightTeamId, tier: state.bgTier || 1 } })
      .then(function (run) {
        closeBattlegroundsModal();
        state.bgPicks = []; state.bgKnightTeamId = null;
        setToken(run.token); applyRun(run);
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- Boon pick overlay (gates travel until chosen) -------------------
  function maybeShowBoonOffer(run) {
    var modal = $('boonModal');
    if (!modal) return false;
    var offer = run && run.boonOffer;
    if (!offer || !offer.length) { modal.classList.add('hidden'); return false; }
    if ($('boonSource')) $('boonSource').textContent = run.boonSource === 'BADLANDS' ? 'Badlands boon · lasts this run' : 'Battlegrounds boon';
    var host = $('boonChoices');
    if (host) {
      host.innerHTML = offer.map(function (b) {
        return '<button type="button" class="boon-choice" data-boon="' + esc(b.id) + '">' +
          '<span class="boon-icon">' + pxIcon('boon:' + b.id, b.icon || '✨') + '</span>' +
          '<span class="boon-name">' + esc(b.name) + '</span>' +
          '<span class="boon-desc">' + esc(b.desc || '') + '</span></button>';
      }).join('');
    }
    modal.classList.remove('hidden');
    return true;
  }

  function pickBoon(boonId) {
    if (state.busy || !boonId) return;
    state.busy = true;
    api('/api/siege/battlegrounds/boon', { method: 'POST', body: { token: token(), boonId: boonId } })
      .then(function (run) { var m = $('boonModal'); if (m) m.classList.add('hidden'); applyRun(run); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- Warmarks shop --------------------------------------------------
  function openBgShop() {
    var modal = $('bgShopModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    renderBgShop();
  }

  function renderBgShop() {
    api('/api/siege/battlegrounds/shop', { method: 'GET' })
      .then(function (data) {
        var bal = $('bgShopBalance');
        if (bal) bal.textContent = '🎖️ ' + (data.warmarks || 0) + ' Warmarks';
        var list = $('bgShopList');
        if (!list) return;
        list.innerHTML = (data.items || []).map(function (it) {
          var afford = (data.warmarks || 0) >= it.cost && !it.owned;
          return '<div class="bg-shop-item">' +
            '<span class="bg-shop-icon">' + esc(it.icon || '🎁') + '</span>' +
            '<span class="bg-shop-body"><span class="bg-shop-name">' + esc(it.name) + '</span>' +
            '<span class="bg-shop-desc">' + esc(it.desc || '') + '</span></span>' +
            (it.owned
              ? '<span class="bg-shop-owned">Owned</span>'
              : '<button type="button" class="siege-btn bg-shop-buy" data-item="' + esc(it.id) + '"' +
                (afford ? '' : ' disabled') + '>🎖️ ' + it.cost + '</button>') +
            '</div>';
        }).join('');
      })
      .catch(function (e) { toast(e.message); });
  }

  function buyBgItem(itemId) {
    if (state.busy || !itemId) return;
    state.busy = true;
    api('/api/siege/battlegrounds/shop/buy', { method: 'POST', body: { itemId: itemId } })
      .then(function (data) {
        toast('Purchased!');
        if (state.roster) state.roster.warmarks = data.warmarks;
        renderBgShop();
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function setHidden(id, hidden) {
    var el = $(id);
    if (el) el.classList.toggle('hidden', !!hidden);
  }

  function closeBattlegroundsModal() {
    var modal = $('bgModal');
    if (modal) modal.classList.add('hidden');
  }

  function showKnightLockModal(k) {
    if (!k) return;
    var modal = $('knightLockModal');
    if (!modal) {
      if (k.canUnlock) toast('You own ' + k.name + '. Unlock them for raids with ' + (k.unlockCost || 0) + ' Siegecoins.');
      else if (!state.roster || !state.roster.loggedIn) toast('Sign in to unlock SiegeKnights for expeditions.');
      else if (!k.owned) toast('Own ' + k.name + ' before unlocking them for expeditions.');
      else toast(k.name + ' is locked for expeditions.');
      return;
    }
    state.pendingKnightUnlock = k;
    var r = state.roster || {};
    var gold = r.gold || 0;
    var cost = k.unlockCost || 0;
    var canAfford = k.canUnlock && gold >= cost;
    var title = $('knightLockTitle');
    var kicker = $('knightLockKicker');
    var msg = $('knightLockMsg');
    var balance = $('knightLockBalance');
    var unlockBtn = $('knightLockUnlockBtn');
    if (title) title.textContent = k.name;
    if (k.canUnlock) {
      var shortfall = Math.max(0, cost - gold);
      if (kicker) kicker.textContent = 'Card owned';
      if (msg) {
        msg.textContent = shortfall > 0
          ? 'You own this SiegeKnight in your collection. Unlock them for Siege raids for ' + cost + ' Siegecoins — you need ' + shortfall + ' more.'
          : 'You own this SiegeKnight in your collection. Spend ' + cost + ' Siegecoins to unlock them for Siege raids.';
      }
      if (balance) {
        balance.innerHTML = 'Your balance: <strong>🪙 ' + gold + '</strong> · Raid unlock: <strong>🪙 ' + cost + '</strong>';
      }
    } else if (!r.loggedIn) {
      if (kicker) kicker.textContent = 'Sign in required';
      if (msg) msg.textContent = 'Sign in to unlock SiegeKnights for expeditions.';
      if (balance) balance.textContent = '';
    } else if (!k.owned) {
      if (kicker) kicker.textContent = 'Card not owned';
      if (msg) msg.textContent = 'Own the ' + k.name + ' SiegeKnight card in your collection before you can unlock them for Siege raids.';
      if (balance) balance.textContent = '';
    } else {
      if (kicker) kicker.textContent = 'Locked';
      if (msg) msg.textContent = k.name + ' is locked for expeditions.';
      if (balance) balance.textContent = '';
    }
    if (unlockBtn) {
      if (k.canUnlock) {
        unlockBtn.hidden = false;
        unlockBtn.disabled = !canAfford;
        unlockBtn.classList.toggle('is-disabled', !canAfford);
        unlockBtn.textContent = canAfford
          ? ('Unlock · 🪙 ' + cost)
          : ('Unlock · 🪙 ' + cost + ' (need more)');
      } else {
        unlockBtn.hidden = true;
        unlockBtn.disabled = true;
        unlockBtn.classList.remove('is-disabled');
      }
    }
    modal.classList.remove('hidden');
  }

  function unlockKnight(k) {
    if (state.busy || !k || !k.canUnlock) return;
    if ((state.roster.gold || 0) < k.unlockCost) {
      toast('Need ' + k.unlockCost + ' Siegecoins to unlock ' + k.name + '.');
      return;
    }
    state.busy = true;
    api('/api/siege/knight/unlock', { method: 'POST', body: { knightId: k.id } })
      .then(function (data) {
        if (data.knights) state.roster = data;
        else return api('/api/siege/roster').then(function (roster) { state.roster = roster; });
      })
      .then(function () {
        state.knightId = k.id;
        closeKnightLockModal();
        renderKnightStep();
        toast(k.name + ' unlocked for expeditions!');
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function renderPartyStep() {
    updateWarbandMeta();
    if (!hasWarbandData(state.roster)) {
      ensureWarbandLoaded().then(function () {
        return warbandArtGate();
      }).then(function () {
        if (state.setupStep === 'party') renderPartyStepContent();
      }).catch(function (e) { toast(e.message); });
      return;
    }
    if (state.warbandArtShown) { renderPartyStepContent(); return; }
    warbandArtGate().then(function () {
      if (state.setupStep === 'party') renderPartyStepContent();
    });
  }

  function readySiegelingArt(roster) {
    return rosterSiegelings(roster).filter(function (s) { return s.expeditionStarter !== false; })
      .map(function (s) { return s.artUrl; });
  }

  function warmWarbandArt(roster) {
    return warmArt(readySiegelingArt(roster), 240);
  }

  function warmKnightArt(roster) {
    var urls = ((roster && roster.knights) || []).filter(knightHasCardArt).map(function (k) { return k.artUrl; });
    warmArt(urls, KNIGHT_ART_WIDTH);
    if (urls.length) warmArt([KNIGHT_TEMPLATE_URL], 0);
  }

  /* First visit to the warband step waits (briefly) for the ready Siegelings'
   * art so the grid paints whole rather than tile by tile. Capped, so a slow
   * network still gets the grid — the art then streams in as before. */
  function warbandArtGate() {
    if (state.warbandArtShown) return Promise.resolve();
    var panel = $('warbandLoadPanel');
    var text = $('warbandLoadText');
    var showPanel = setTimeout(function () {
      if (panel) panel.classList.remove('hidden');
      if (text) text.textContent = 'Loading Siegeling art...';
    }, 150);
    return warmArt(readySiegelingArt(state.roster), 240, 3500).then(function () {
      clearTimeout(showPanel);
      if (panel && !state.warbandLoading) panel.classList.add('hidden');
      state.warbandArtShown = true;
    });
  }

  function renderPartyStepContent() {
    var siegelings = rosterSiegelings(state.roster);
    var availability = $('warbandStatusFilter');
    if (availability) {
      availability.innerHTML = '';
      [['READY', 'Ready to use'], ['OWNED', 'Owned cards'], ['ALL', 'All']].forEach(function (filter) {
        var button = el('button', 'filter-chip' + (state.rosterFilter === filter[0] ? ' active' : ''), filter[1]);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(state.rosterFilter === filter[0]));
        button.addEventListener('click', function () { state.rosterFilter = filter[0]; renderPartyStepContent(); });
        availability.appendChild(button);
      });
    }
    var ELEMENT_SORT_ORDER = ['FIRE', 'ICE', 'EARTH', 'WIND', 'WATER', 'ELECTRIC', 'METAL', 'POISON',
      'PSYCHIC', 'UNDEAD', 'LIGHT', 'SHADOW'];
    var elements = ['ALL'];
    siegelings.forEach(function (s) { if (elements.indexOf(s.element) < 0) elements.push(s.element); });
    elements = elements.sort(function (a, b) {
      if (a === 'ALL') return -1;
      if (b === 'ALL') return 1;
      var ai = ELEMENT_SORT_ORDER.indexOf(a);
      var bi = ELEMENT_SORT_ORDER.indexOf(b);
      if (ai < 0) ai = 999;
      if (bi < 0) bi = 999;
      return ai - bi || String(a).localeCompare(String(b));
    });
    var fr = $('elementFilter'); fr.innerHTML = '';
    elements.forEach(function (elm) {
      var chip = el('button', 'filter-chip' + (elm === state.elementFilter ? ' active' : ''), elm === 'ALL' ? 'All' : (icon(elm) + ' ' + elm));
      chip.addEventListener('click', function () {
        state.elementFilter = elm;
        renderSieglingGrid();
        updateWarbandMeta();
        Array.prototype.forEach.call(fr.children, function (n) { n.classList.remove('active'); });
        chip.classList.add('active');
      });
      fr.appendChild(chip);
    });
    renderSieglingGrid();
    renderEndlessVeterans();
    refreshSetupFooter();
    refreshBattlegroundsEntry();
    applyComingSoon();
    updateWarbandMeta();
  }

  /** Banked veterans an Endless team can field, newest team first. */
  function renderEndlessVeterans() {
    var box = $('endlessVets');
    var endless = isEndlessSetup();
    setHidden('endlessVets', !endless);
    // Battlegrounds is a separate mode with its own card; on the Endless team
    // step its banner would read as a second way to start this run.
    setHidden('battlegroundsEntry', endless);
    if (!box || !endless) return;
    var vets = battlegroundsVeterans();
    var grid = $('endlessVetGrid');
    var sub = $('endlessVetsSub');
    var now = Date.now();
    if (sub) {
      sub.textContent = vets.length
        ? 'Leveled Siegelings you have banked keep their level, item and upgraded cards.'
        : (state.roster && state.roster.loggedIn
          ? 'None banked yet — end an Endless run after a boss, or win a Siege expedition, to bank a leveled team.'
          : 'Sign in to bring the leveled teams you bank.');
    }
    if (!grid) return;
    grid.innerHTML = vets.map(function (v) {
      var key = vetKey(v);
      var sel = state.endlessVets.indexOf(key) >= 0;
      var locked = (v.lockedUntil || 0) > now;
      var lockNote = locked ? '<span class="bg-vet-lock">😴 ' + bgLockText(v.lockedUntil, now) + '</span>' : '';
      return '<button type="button" class="bg-vet endless-vet ' + elClass(v.element) + (sel ? ' picked' : '') +
        (locked ? ' locked' : '') + '" data-key="' + esc(key) + '"' + (locked ? ' disabled' : '') +
        ' aria-pressed="' + sel + '">' +
        '<span class="bg-vet-el">' + icon(v.element) + '</span>' +
        '<span class="bg-vet-name">' + esc(v.name) + '</span>' +
        '<span class="bg-vet-lv">Lv ' + (v.level || 1) + '</span>' + lockNote + '</button>';
    }).join('');
  }

  function onEndlessVeteranPick(e) {
    var btn = e.target.closest ? e.target.closest('.endless-vet') : null;
    if (!btn || btn.disabled) return;
    var key = btn.getAttribute('data-key');
    var at = state.endlessVets.indexOf(key);
    if (at >= 0) {
      state.endlessVets.splice(at, 1);
    } else {
      var sourceId = key.split('|').slice(1).join('|');
      if (state.party.indexOf(sourceId) >= 0 || state.endlessVets.some(function (k) {
        return k.split('|').slice(1).join('|') === sourceId;
      })) {
        toast('That Siegeling is already in the team.');
        return;
      }
      if (endlessTeamSize() >= partyCap()) { toast('An Endless team holds ' + partyCap() + ' Siegelings.'); return; }
      state.endlessVets.push(key);
    }
    renderEndlessVeterans();
    refreshSetupFooter();
  }

  function endlessTeamSize() { return state.party.length + state.endlessVets.length; }

  /** Most Siegelings this setup can take: the knight's muster, or Endless's full team. */
  function partyCap() {
    return isEndlessSetup() ? Math.max(1, (state.roster && state.roster.partyMax) || 3) : startingPartyNeed();
  }

  /* Built cards are kept per Siegeling and reused across picks and filter
   * changes. Rebuilding them threw away decoded <img>s, so every tap blanked
   * and re-painted the whole grid (the flicker on iOS). The cache only resets
   * when the roster object or the Siegecoin balance (which changes the unlock
   * buttons) does. */
  var sieglingCards = { roster: null, gold: null, nodes: {}, order: '' };

  function sieglingCardFor(s) {
    var gold = (state.roster && state.roster.gold) || 0;
    if (sieglingCards.roster !== state.roster || sieglingCards.gold !== gold) {
      sieglingCards = { roster: state.roster, gold: gold, nodes: {}, order: '' };
    }
    if (!sieglingCards.nodes[s.id]) sieglingCards.nodes[s.id] = buildSieglingCard(s, gold);
    return sieglingCards.nodes[s.id];
  }

  function buildSieglingCard(s, gold) {
    var locked = s.expeditionStarter === false;
    var canAffordUnlock = s.canUnlock && gold >= (s.unlockCost || 0);
    var c = el('div', 'sgl-card ' + elClass(s.element) + (locked ? ' locked' : ''));
    c.setAttribute('data-sid', s.id);
    // Ready cards were warmed before this step opened, so they load eagerly and
    // paint at once; locked ones only fetch when scrolled near.
    var art = s.artUrl
      ? '<div class="sart"><img ' + artImgAttrs(s.artUrl, 240,
          'var h=this.parentNode;h.classList.add(\'sart-fallback\');h.textContent=\'' + icon(s.element) + '\'') +
        ' alt="" decoding="async"' + (locked ? ' loading="lazy"' : '') + '></div>'
      : '<div class="sart sart-fallback">' + icon(s.element) + '</div>';
    c.innerHTML =
      (locked ? '<div class="sgl-lock" title="' + esc(sieglingLockMessage(s)) + '">🔒</div>' : '') +
      '<button class="info-btn" type="button" title="View cards">ⓘ</button>' +
      art +
      '<div class="sname">' + esc(s.name) + (s.evolves ? ' <span class="evo-tag" title="Its Evolution card joins your battle deck — play it for 2 AP to evolve">EVO ↑</span>' : '') + '</div>' +
      '<div class="schips">' +
        '<span class="schip">' + icon(s.element) + ' ' + esc(s.element) + '</span>' +
        '<span class="schip availability">' + (locked ? 'Siege locked' : 'Ready') + '</span>' +
        (s.owned ? '<span class="schip collection-owned">Card owned</span>' : '') +
        '<span class="rarity-tag rarity-' + rarityKey(s.rarity) + '">' + esc(rarityLabel(s.rarity)) + '</span>' +
      '</div>' +
      '<div class="sstats"><span>❤ ' + s.hp + '</span><span>⚡ ' + s.speed + '</span><span>🃏 ' + s.moveCount + '</span></div>' +
      sieglingLockNote(s, canAffordUnlock);
    if (!locked) {
      c.addEventListener('click', function () { toggleSiegling(s.id); });
    } else {
      c.addEventListener('click', function () { toast(sieglingLockMessage(s)); });
    }
    var unlockBtn = c.querySelector('.sunlock-btn');
    if (unlockBtn) {
      unlockBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        unlockSiegling(s);
      });
    }
    c.querySelector('.info-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      showUnitModal({
        name: s.name, element: s.element, artUrl: s.artUrl,
        subtitle: '❤ ' + s.hp + ' · ⚡ ' + s.speed + (s.evolves ? ' · Evolution card in battle deck (2 AP)' : '') + (locked ? ' · ' + sieglingLockMessage(s) : ''),
        brief: { sub: elementTitle(s.element), stats: [['Health', s.hp], ['Speed', s.speed]],
          note: locked ? sieglingLockMessage(s) : s.evolves ? 'Its Evolution card joins your battle deck.' : '' },
        cards: s.moves || []
      });
    });
    return c;
  }

  /** Pick order badges and highlight only — the cards themselves stay put. */
  function syncSieglingSelection() {
    var grid = $('sieglingGrid');
    if (!grid) return;
    Array.prototype.forEach.call(grid.querySelectorAll('.sgl-card[data-sid]'), function (c) {
      var picked = state.party.indexOf(c.getAttribute('data-sid'));
      c.classList.toggle('sel', picked >= 0);
      var badge = c.querySelector('.selorder');
      if (picked < 0) {
        if (badge) badge.parentNode.removeChild(badge);
        return;
      }
      if (!badge) {
        badge = el('div', 'selorder');
        c.insertBefore(badge, c.firstChild);
      }
      badge.textContent = String(picked + 1);
    });
  }

  /** Siegelings the status filter hides that the element filter would show. */
  function hiddenByStatusFilter() {
    if (state.rosterFilter === 'ALL') return [];
    return rosterSiegelings(state.roster).filter(function (s) {
      return (state.elementFilter === 'ALL' || s.element === state.elementFilter) && !visibleWarbandSiegling(s);
    });
  }

  function renderSieglingGrid() {
    var grid = $('sieglingGrid');
    if (!grid) return;
    if (!state.roster || !hasWarbandData(state.roster)) { grid.innerHTML = ''; sieglingCards.order = ''; return; }
    var list = rosterSiegelings(state.roster).filter(visibleWarbandSiegling).sort(function (a, b) {
      if (a.expeditionStarter !== b.expeditionStarter) return a.expeditionStarter ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    var hidden = hiddenByStatusFilter();
    var order = list.map(function (s) { return s.id; }).join(',') + '|' + hidden.length;
    // Same cards in the same order: leave the DOM alone, just restyle the picks.
    if (sieglingCards.roster === state.roster && sieglingCards.order === order && grid.children.length) {
      syncSieglingSelection();
      return;
    }
    // Same as the knight rail: a pick re-renders, the scroll position must not reset.
    var keepX = grid.scrollLeft;
    var frag = document.createDocumentFragment();
    list.forEach(function (s) { frag.appendChild(sieglingCardFor(s)); });
    sieglingCards.order = order;
    if (hidden.length) {
      // Locked Siegelings stay out of the first paint (and their art out of the
      // download) until the player asks for them.
      var more = el('button', 'sgl-card sgl-more',
        '<span class="sgl-more-icon">🔒</span>' +
        '<span class="sgl-more-title">View ' + hidden.length + ' more</span>' +
        '<span class="sgl-more-sub">Locked &amp; unowned Siegelings</span>');
      more.type = 'button';
      more.addEventListener('click', function () {
        state.rosterFilter = 'ALL';
        renderPartyStepContent();
      });
      frag.appendChild(more);
    }
    if (!list.length && !hidden.length) frag.appendChild(el('p', 'warband-help', 'No Siegelings match these filters. Try All or another element.'));
    grid.innerHTML = '';
    grid.appendChild(frag);
    syncSieglingSelection();
    grid.scrollLeft = keepX;
  }

  /**
   * Lock copy for a Siegeling the warband cannot take. Water/Electric are sold
   * rather than found, so their message names the actual blocker (sign in, own
   * the card, pay) instead of pointing at the expedition path.
   */
  function sieglingLockMessage(s) {
    if (!s || s.expeditionStarter !== false) return '';
    if (!s.purchaseOnly) return 'Find ' + s.name + ' on the expedition path to recruit them.';
    if (s.lockReason === 'SIGN_IN') return 'Sign in to buy ' + s.name + ' for expeditions.';
    if (s.lockReason === 'OWN_CARD') return 'Own the ' + s.name + ' card — from a premade deck, a pack or the shop — before unlocking it here.';
    return 'Unlock ' + s.name + ' for expeditions with ' + (s.unlockCost || 0) + ' Siegecoins.';
  }

  function sieglingLockNote(s, canAfford) {
    if (!s || s.expeditionStarter !== false || !s.purchaseOnly) return '';
    if (s.canUnlock) {
      return '<div class="slock-note">Card owned · unlock for Siege</div>' +
        '<button class="sunlock-btn" type="button"' + (canAfford ? '' : ' disabled') +
        '>Unlock · 🪙 ' + (s.unlockCost || 0) + '</button>' +
        (!canAfford ? '<div class="slock-note">Need ' + Math.max(0, (s.unlockCost || 0) - ((state.roster && state.roster.gold) || 0)) + ' more Siegecoins</div>' : '');
    }
    if (s.lockReason === 'SIGN_IN') return '<div class="slock-note">🔒 Sign in to buy · 🪙 ' + (s.unlockCost || 0) + '</div>';
    return '<div class="slock-note">🔒 Own this card first · 🪙 ' + (s.unlockCost || 0) + '</div>';
  }

  function unlockSiegling(s) {
    if (state.busy || !s || !s.canUnlock) return;
    if (((state.roster && state.roster.gold) || 0) < (s.unlockCost || 0)) {
      toast('Need ' + (s.unlockCost || 0) + ' Siegecoins to unlock ' + s.name + '.');
      return;
    }
    state.busy = true;
    api('/api/siege/siegling/unlock', { method: 'POST', body: { sieglingId: s.id } })
      .then(function (data) {
        if (data && data.siegelings) state.roster = data;
        else return api('/api/siege/roster').then(function (roster) { state.roster = roster; });
      })
      .then(function () {
        renderSieglingGrid();
        updateWarbandMeta();
        refreshSetupFooter();
        toast(s.name + ' unlocked for expeditions!');
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function selectedKnight() {
    if (!state.roster || !state.roster.knights) return null;
    return state.roster.knights.find(function (k) { return k.id === state.knightId; }) || null;
  }

  /** Starters to pick before the run — a Marshal knight musters an extra one. */
  function startingPartyNeed() {
    var kn = selectedKnight();
    if (kn && kn.startingParty) return Math.max(1, kn.startingParty);
    return Math.max(1, (state.roster && state.roster.partySize) || 1);
  }

  /** Swapping to a knight with a smaller muster drops the now-illegal picks. */
  function trimPartyToNeed() {
    if (isEndlessSetup()) return;
    var need = startingPartyNeed();
    if (state.party.length > need) state.party = state.party.slice(0, need);
  }

  function toggleSiegling(id) {
    var s = rosterSiegelings(state.roster).find(function (x) { return x.id === id; });
    if (s && s.expeditionStarter === false) {
      toast(sieglingLockMessage(s));
      return;
    }
    var i = state.party.indexOf(id);
    if (i >= 0) { state.party.splice(i, 1); }
    else {
      var need = partyCap();
      if (isEndlessSetup() && state.endlessVets.some(function (k) { return k.split('|').slice(1).join('|') === id; })) {
        toast('That Siegeling is already in the team as a veteran.');
        return;
      }
      if (endlessTeamSize() >= need) { toast('You already have ' + need + ' Siegeling' + (need === 1 ? '' : 's') + '.'); return; }
      state.party.push(id);
    }
    renderSieglingGrid();
    refreshSetupFooter();
  }

  function refreshSetupFooter() {
    if (!state.roster) return;
    if (isEndlessSetup()) { refreshEndlessFooter(); return; }
    var heading = $('setupStepParty') && $('setupStepParty').querySelector('h1');
    if (heading) heading.textContent = 'Assemble the warband';
    $('startRunBtn').textContent = 'Begin Expedition';
    var need = startingPartyNeed();
    var sub = $('warbandSub');
    if (sub) {
      var kn = selectedKnight();
      // Phones show only the short line (siege-fab.css); the rest is in the tray.
      sub.innerHTML = '<span class="ws-long">' + esc(need > 1
        ? 'Select ' + need + ' starter siegelings — ' + (kn ? kn.name : 'your knight')
          + ' musters an extra one. You will find more along the path.'
        : 'Select your starter siegeling. You will find more along the path.') + '</span>' +
        '<span class="ws-short">' + esc('Pick ' + need + (need > 1 && kn ? ' · ' + kn.name + ' musters +1' : '')) + '</span>';
    }
    var ready = state.knightId && state.party.length === need;
    $('startRunBtn').disabled = !ready;
    var names = state.party.map(function (id) {
      var s = rosterSiegelings(state.roster).find(function (x) { return x.id === id; });
      return s ? s.name : id;
    });
    $('setupSummary').textContent = 'Warband (' + state.party.length + '/' + need + '): ' + (names.join(', ') || '—');
  }

  function refreshEndlessFooter() {
    var cap = partyCap();
    var heading = $('setupStepParty') && $('setupStepParty').querySelector('h1');
    if (heading) heading.textContent = 'Pick your Endless team';
    var sub = $('warbandSub');
    if (sub) {
      sub.textContent = 'Take 1–' + cap + ' Siegelings — veterans at their banked level, or fresh picks from your roster. ' +
        'Every floor hits harder; the run lasts until the warband falls or you end it.';
    }
    var names = state.endlessVets.map(function (k) {
      var v = battlegroundsVeterans().find(function (x) { return vetKey(x) === k; });
      return v ? v.name + ' Lv ' + (v.level || 1) : null;
    }).concat(state.party.map(function (id) {
      var s = rosterSiegelings(state.roster).find(function (x) { return x.id === id; });
      return s ? s.name : id;
    })).filter(Boolean);
    var size = endlessTeamSize();
    $('startRunBtn').textContent = 'Begin Endless';
    $('startRunBtn').disabled = !(state.knightId && size >= 1 && size <= cap);
    $('setupSummary').textContent = 'Team (' + size + '/' + cap + '): ' + (names.join(', ') || '—');
  }

  function startRun() {
    if (state.busy) return; state.busy = true; state.landView = null;
    var endless = isEndlessSetup();
    var body = { knightId: state.knightId, sieglingIds: state.party, mode: endless ? 'ENDLESS' : 'STANDARD' };
    if (endless) {
      body.veterans = state.endlessVets.map(function (k) {
        var parts = k.split('|');
        return { teamId: parts[0], sourceCardId: parts.slice(1).join('|') };
      });
    }
    api('/api/siege/run/new', { method: 'POST', body: body })
      .then(function (run) { state.endlessVets = []; setToken(run.token); applyRun(run); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function moveUpgradeTag(spec) {
    if ((spec.mods || []).length || upgradeTier(spec)) return 'Upgraded';
    return /★\s*$/.test(spec.name || '') || spec.rider ? 'Amplified' : '';
  }

  /**
   * Identical copies of a move share one row with a count. A copy that was changed at
   * the Smith or by a reward differs somewhere, so it keeps a row of its own, right
   * after the plain ones. Returns [{spec, count, modified}].
   */
  function groupMoves(list) {
    var rows = [], families = [];
    (list || []).forEach(function (spec) {
      var key = JSON.stringify(spec, function (k, v) { return k === 'instanceId' || k === 'id' ? undefined : v; });
      var hit = rows.find(function (row) { return row.key === key; });
      if (hit) { hit.count++; return; }
      var family = String(spec.name || '').replace(/[\s★+]+$/, '');
      if (families.indexOf(family) < 0) families.push(family);
      rows.push({ spec: spec, key: key, count: 1, family: families.indexOf(family),
        modified: !spec.signature && spec.effect !== 'EVOLVE' && Boolean(moveUpgradeTag(spec)) });
    });
    return rows.sort(function (a, b) { return a.family - b.family || a.modified - b.modified; });
  }

  function moveCountBadge(count) {
    return count > 1 ? '<span class="um-count" role="img" aria-label="' + count + ' copies">×' + count + '</span>' : '';
  }

  function detailStatus(key, chance) {
    if (!key || !chance) return '';
    var status = STATUS_META[key] || { icon: '', label: key };
    return '<span class="um-status">' + status.icon + ' ' + esc(chance) + '% ' + esc(status.label) + '</span>';
  }

  function detailMoveUpgrades(spec) {
    var rules = (spec.mods || []).map(function (mod) {
      return '<div class="um-move-upgrade"><b>' + esc(mod.icon || '✦') + ' ' + esc(mod.name) + '</b>' +
        (mod.short ? '<span>' + esc(mod.short) + '</span>' : '') + '</div>';
    });
    if (spec.riderValue && (spec.rider === 'HEAL' || spec.rider === 'SHIELD')) {
      rules.push('<div class="um-move-upgrade"><b>On swap</b><span>Both allies ' +
        (spec.rider === 'HEAL' ? 'heal ' + esc(spec.riderValue) + ' HP' : 'gain ' + esc(spec.riderValue) + ' Shield') +
        '</span></div>');
    }
    return rules.join('');
  }

  function equippedItemChip(item, full) {
    if (!item) return '';
    return '<span class="siege-equipped"><span class="siege-equipped-icon" aria-hidden="true">' +
      pxIcon('item:' + item.id, item.icon) + '</span><span><small>Equipped</small> <strong>' + esc(item.name) +
      '</strong>' + (full && item.effect ? '<span class="siege-equipped-effect">' + esc(item.effect) + '</span>' : '') +
      '</span></span>';
  }

  function elementTitle(e) {
    e = String(e || 'NEUTRAL');
    return e.charAt(0) + e.slice(1).toLowerCase();
  }

  // ---- unit detail modal (cards + abilities) ---------------------------
  function showUnitModal(u) {
    var body = $('unitModalBody');
    var headFinish = u.finishCardId ? spriteFinishFor(u.finishCardId) : 'NONE';
    var art = u.artUrl
      ? '<div class="um-art' + (headFinish !== 'NONE' ? ' fx-' + headFinish.toLowerCase() : '') + '" ' + bgArtAttrs(u.artUrl, 480) + '></div>'
      : '<div class="um-art um-art-fallback">' + icon(u.element) + '</div>';
    var tabs = '';
    if (u.build && u.build.forms.length > 1) {
      tabs = '<div class="um-forms" role="group" aria-label="Evolution preview">' +
        u.build.forms.map(function (form, i) {
          var active = i === u.formIndex, sigil = i > 0 && i === sigilIndex(u.build);
          return '<button type="button" aria-pressed="' + active + '" class="um-form' +
            (sigil ? ' is-sigil-tab' : '') + '" aria-label="' + esc(form.name) + (sigil ? ' (sigil)' : '') +
            '">' + (sigil ? '✦ ' : '') + esc(form.name) + '</button>';
        }).join('') + '</div>';
    }
    var cards = groupMoves(u.cards).map(function (row) {
      var spec = row.spec;
      var status = detailStatus(spec.status, spec.statusChance) + detailStatus(spec.infuse, spec.infuseChance);
      var upgrade = spec.signature ? 'Ultimate' : spec.effect === 'EVOLVE' ? 'Evolve' : moveUpgradeTag(spec);
      var target = u.currentMoves && CARD_TARGET_META[spec.target];
      return '<div class="um-card ' + elClass(spec.element) + (row.modified ? ' is-modified' : '') + '">' +
        '<span class="um-cost">' + spec.actionCost + '</span>' +
        '<div class="um-card-main"><div class="um-move-heading"><div class="um-card-name">' + icon(spec.element) + ' ' + esc(spec.name) + '</div>' + moveCountBadge(row.count) +
        (upgrade ? '<span class="um-upgrade-tag">' + upgrade + '</span>' : '') + '</div>' +
        '<div class="um-card-eff">' + specSummary(spec) + (target ? ' · ' + esc(target.label) : '') + ' ' + status + '</div>' +
        detailMoveUpgrades(spec) +
        (advantageRiderText(spec) ? '<div class="um-card-advantage"><b>◆ Advantage</b> ' + esc(advantageRiderText(spec)) + '</div>' : '') +
        ((!u.currentMoves || spec.signature || spec.effect === 'EVOLVE') && spec.description ? '<div class="um-card-desc">' + esc(spec.description) + '</div>' : '') +
        '</div></div>';
    }).join('');
    var effects = (u.effects || []).map(function (effect) {
      return '<span class="um-effect ' + (effect.negative ? 'is-negative' : 'is-positive') + '">' +
        '<b>' + (effect.icon || '✦') + ' ' + esc(effect.label) + '</b>' +
        (effect.detail ? '<small>' + esc(effect.detail) + '</small>' : '') + '</span>';
    }).join('');
    // Optional stat readout (XP breakdown from the reward screen); each row is
    // {label, value, highlight}.
    var stats = (u.stats || []).map(function (row) {
      return '<div class="um-stat' + (row.highlight ? ' is-highlight' : '') + '">' +
        '<span class="um-stat-label">' + esc(row.label) + '</span>' +
        '<span class="um-stat-value">' + esc(row.value) + '</span></div>';
    }).join('');
    var bar = u.xpBar
      ? '<div class="um-xp-bar ' + elClass(u.element) + '"><div class="um-xp-fill" style="width:' + u.xpBar.pct + '%"></div></div>' +
        '<div class="um-xp-text">' + esc(u.xpBar.text) + '</div>'
      : '';
    body.className = headFinish !== 'NONE' && headFinish !== 'SP' ? 'finish-text-' + headFinish.toLowerCase() : '';
    // The launch tray opens on this short version; the rest waits for Full details.
    var brief = u.brief
      ? '<div class="um-brief"><div class="um-brief-stats">' + u.brief.stats.map(function (row) {
          return '<div><span>' + esc(row[0]) + '</span><b>' + esc(row[1] == null ? '—' : row[1]) + '</b></div>';
        }).join('') + '</div>' + (u.brief.note ? '<p>' + esc(u.brief.note) + '</p>' : '') + '</div>'
      : '';
    // Stepping along the evolution tabs redraws the sheet; it stays on the view it was on.
    if ($('unitModal').classList.contains('hidden') || !u.brief) setLaunchDetailView(u.brief ? 'simple' : 'full');
    $('launchDetailFullBtn').classList.toggle('hidden', !u.brief);
    body.innerHTML = tabs +
      '<div class="um-head ' + elClass(u.element) + sigilClass(u) + '">' + art +
      '<div><div class="um-name">' + icon(u.element) + ' ' + esc(u.name) + '</div>' +
      (u.brief ? '<div class="um-sub um-sub-brief">' + esc(u.brief.sub) + '</div>' : '') +
      (u.subtitle ? '<div class="um-sub um-sub-full">' + esc(u.subtitle) + '</div>' : '') + '</div></div>' + brief +
      (stats || bar
        ? '<div class="um-cards-title">' + esc(u.statsTitle || 'Details') + '</div>' +
          (stats ? '<div class="um-stats">' + stats + '</div>' : '') + bar
        : '') +
      (u.finishCardId ? spriteFinishPicker(u.finishCardId) : '') +
      (effects ? '<div class="um-cards-title">Active effects</div><div class="um-effects">' + effects + '</div>' : '') +
      (u.currentMoves ? (u.item ? equippedItemChip(u.item, true) : u.showGear ? '<p class="siege-gear-empty">No item equipped</p>' : '') : '') +
      '<div class="um-cards-title">' + (u.currentMoves ? 'Moves · ' + (u.cards || []).length :
        (u.cards && u.cards.length ? 'Cards & abilities' : 'No cards')) + '</div>' +
      '<div class="um-cards">' + cards + '</div>';
    Array.prototype.forEach.call(body.querySelectorAll('.um-form'), function (btn, i) {
      btn.addEventListener('click', function () {
        if (i === u.formIndex) return;
        showWarbandMember(buildMember(u.build, i), false);
        body.querySelectorAll('.um-form')[i].focus({ preventScroll: true });
      });
    });
    $('unitModalCard').scrollTop = 0;
    if (siegeDetailSurface()) {
      $('unitModalCard').style.setProperty('--sfab-el', EL_COLOR[u.element] || EL_COLOR.NEUTRAL);
    }
    $('unitModal').classList.remove('hidden');
    if (siegeDetailSurface()) presentSiegeDetail('unit');
  }
  /** Launch tray only: the short view, or everything (its left wing steps between them). */
  function setLaunchDetailView(view) {
    $('unitModalCard').setAttribute('data-view', view);
    $('unitModalCard').scrollTop = 0;
    var btn = $('launchDetailFullBtn'), full = view === 'full';
    btn.textContent = full ? '‹ Back' : 'Full details';
    btn.classList.toggle('is-gold', !full);
    btn.classList.toggle('sfab-back', full);
  }
  function closeUnitModal() {
    $('unitModal').classList.add('hidden');
    if (sfab && sfab.detail === 'unit') closeSiegeDetail(false);
  }

  // ---- run router ----------------------------------------------------
  function interactionClosed(run, source) {
    if (source === 'event') return !run.broker;
    if (source === 'rift') return !run.rift;
    if (source === 'camp') return !run.camp;
    if (source === 'cache') return !run.cache;
    if (source === 'broker') return !run.broker;
    if (source === 'smith') return !run.smith;
    if (source === 'caravan') return !run.caravan;
    return true;
  }

  function pendingWanderer(run) {
    var broker = run && run.broker;
    return broker && broker.encounter && (broker.offers || []).find(function (offer) {
      return !offer.used && offer.kind !== 'MERC' && !offer.merc;
    });
  }

  function shouldDeferInteractionResult(run) {
    return !!(run.battle || run.recruit || pendingWanderer(run) || (run.pendingRewards && run.pendingRewards.length));
  }

  /** After an interaction choice, show a popup for lastReward before map / next step. */
  function applyInteractionResponse(run, ctx) {
    state.run = run;
    if (shouldDeferInteractionResult(run)) {
      state.interactionResult = null;
      renderRun();
      return;
    }
    if (run.lastReward) {
      state.interactionResult = {
        message: run.lastReward,
        title: ctx.title || 'Outcome',
        icon: ctx.icon || '✨',
        iconKey: ctx.iconKey,
        returnToMap: interactionClosed(run, ctx.source)
      };
      renderInteractionResult();
      return;
    }
    state.interactionResult = null;
    renderRun();
  }

  function renderInteractionResult() {
    showScreen('interactionResultScreen');
    var ir = state.interactionResult || {};
    var run = state.run || {};
    $('interactionResultIcon').innerHTML = pxIcon(ir.iconKey, ir.icon || '✨');
    $('interactionResultTitle').textContent = ir.title || 'Outcome';
    $('interactionResultText').textContent = ir.message || '';
    $('interactionResultGold').textContent = '🪙 ' + (run.gold || 0);
  }

  function ackInteractionResult() {
    if (state.busy || !state.interactionResult) return;
    state.busy = true;
    var returnToMap = state.interactionResult.returnToMap;
    api('/api/siege/result/ack', { method: 'POST', body: { token: token() } })
      .then(function (run) {
        state.interactionResult = null;
        state.run = run;
        if (returnToMap && !pendingWanderer(run)) renderMap();
        else renderRun();
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function renderRun() {
    var run = state.run;
    if (campaignBattle) {
      if (run && run.battle) {
        renderBattle();
        var battle = run.battle;
        var results = run.campaignResults;
        var over = battle.phase === 'WON' || battle.phase === 'LOST';
        // An escape is neither a win nor a loss: no results card, straight back to the road (Bob says he slipped away).
        if (over && results && results.fled) {
          if (!state.fledOut) { state.fledOut = true; setTimeout(function () { window.location.replace(CAMPAIGN_PATH); }, 900); }
          return;
        }
        if (over && !state.busy && window.AdventureBattleResults) {
          window.AdventureBattleResults.show({
            mode: 'siege',
            theme: run.land && run.land.id,
            location: (results && results.location) || (run.land && run.land.name),
            encounter: results && results.encounter,
            outcome: battle.phase === 'WON' ? 'WIN' : 'LOSS',
            summary: results && results.summary,
            companion: results && results.companion,
            stats: [
              ['Rounds', battle.roundNumber],
              ['Foes defeated', (battle.enemies || []).filter(function (foe) { return !foe.alive; }).length],
              ['Gold earned', results && results.goldEarned]
            ],
            onContinue: continueRun
          });
        }
      } else window.location.replace(CAMPAIGN_PATH);
      return;
    }
    if (!run) { updateRunMenu(false); loadRoster(); return; }
    if (!run.camp) state.campMenu = null;
    // A tutorial run has nothing to save, restart or quit — the coach's own ✕
    // is the way out, so it never offers a Save that would not be one.
    updateRunMenu(run.status === 'ACTIVE' && !run.tutorial);
    if (run.battle) { renderBattle(); return; }
    // First out of a boss fight: a level-up, a recruit or the spoils would talk over it.
    if (moveBackKey(run)) { renderMoveBack(run); return; }
    // A freshly joined Siegeling gets its gacha reveal before anything else —
    // claim it, then the normal reward flow continues.
    if (run.recruit) { renderRecruitReveal(); return; }
    if (run.status === 'WON' || run.status === 'LOST') {
      renderResult();
      // Signed-in spoils that failed to bank stay retryable on the server. Refetch
      // state (auth-bearing) so a transient progression save does not strand coins.
      maybeRetryUnclaimedEndRewards(run);
      return;
    }
    // A level-up pick precedes the spoils pick: it is the consequence of the
    // fight just fought, and the amplified card can change which spoil is worth taking.
    if (run.ampChoice) { renderAmpChoice(); return; }
    if (run.pendingRewards && run.pendingRewards.length) { renderRewards(); return; }
    if (state.interactionResult) { renderInteractionResult(); return; }
    if (run.camp) { renderCamp(); return; }
    if (run.cache) { renderCache(); return; }
    if (run.broker) { renderBroker(); return; }
    if (run.smith) { renderSmith(); return; }
    if (run.caravan) { renderCaravan(); return; }
    if (run.event) { renderEvent(); return; }
    if (run.rift) { renderRift(); return; }
    if (run.table) { renderTable(); return; }
    if (run.minigame) { renderMinigame(); return; }
    renderMap();
  }

  /** Applies a fresh server state: plays pending battle events first, then renders. */
  function applyRun(run) {
    var events = run && run.battle && run.battle.events ? run.battle.events : [];
    var hadBattleDom = state.run && state.run.battle && !$('battleScreen').classList.contains('hidden');
    var enteringBattle = run && run.battle && !(state.run && state.run.battle);
    // Grabbed before state.run is replaced: these are the numbers the player is
    // currently looking at, and the ones the playback has to start from.
    var priorVitals = hadBattleDom ? captureVitals(state.run) : null;
    var priorRun = state.run;
    state.run = run;
    releaseFormsAndPlaces();
    if (events.length && (hadBattleDom || enteringBattle)) {
      state.busy = true;
      state.vitals = priorVitals;
      holdFormsAndPlaces(hadBattleDom ? priorRun : null, events);
      state.deferBattleHandRender = events.some(function (ev) {
        return ev && (ev.type === 'discardHand' || ev.type === 'draw');
      });
      renderRun();
      state.deferBattleHandRender = false;
      playEvents(withBossLine(events, run), function () {
        state.vitals = null;
        releaseFormsAndPlaces();
        renderRun();
        afterRunApplied(run);
      });
      return;
    }
    state.vitals = null;
    renderRun();
    afterRunApplied(run);
  }

  // Battlegrounds run-state prompts: a pending boon pick (gates travel) and the
  // one-shot stage-2+ boss reveal reward.
  function afterRunApplied(run) {
    if (!run) return;
    if (maybeShowBoonOffer(run)) return;
    if (run.bossReveal && run.bossReveal.name) {
      var r = run.bossReveal;
      toast('⭐ Boss reveal: a stage-' + (r.stage || 2) + ' ' + r.name + ' salutes your victory!');
    }
  }

  // ---- branching map (drawn by js/siege-board.js) ------------------------
  // Phone landscape is too short to stack the depth axis vertically, so there
  // the map is transposed to flow left→right (start left, boss right). This
  // guard mirrors the round-7 battle/map landscape breakpoint so map + battle
  // agree on when "landscape mode" is active.
  function isPhoneLandscape() {
    return matchMedia('(orientation: landscape) and (max-width: 979px) and (max-height: 600px)').matches;
  }
  // Desktop / large tablet gets the same left→right map for the opposite
  // reason: the screen is far wider than it is tall, so the depth axis belongs
  // on X where there is room to spread it. Mirrors the 980px CSS breakpoint
  // that drops the reading-column cap and makes the map canvas full-bleed.
  function isWideScreen() {
    return matchMedia('(min-width: 980px)').matches;
  }
  // True whenever the map is drawn along X (start left, boss right).
  function useHorizontalMap() { return isPhoneLandscape() || isWideScreen(); }
  // Remembers the axis the last renderMap() drew, so a rotation/resize can
  // detect the flip and re-render (SVG geometry is baked at render time, not
  // responsive).
  var mapLayoutLand = null;
  // Re-scrolls the map to the run's current node using the geometry the last
  // renderMap() baked. Set by renderMap; a no-op before the first map render.
  var mapFocusScroll = null;

  /** In portrait (the FAB layout) the land banner is the map's title: it moves
   *  into the top bar in place of "SIEGE", beside the mode badge and Menu.
   *  Every other layout keeps it as the card above the map. Moving the node
   *  keeps its click handler and the id renderLand fills. */
  function placeMapLand(fab) {
    var banner = $('mapLand'), bar = document.querySelector('.siege-topbar'), screen = $('mapScreen');
    if (!banner || !bar || !screen) return;
    if (fab) {
      var title = bar.querySelector('.siege-title');
      if (banner.parentNode !== bar) bar.insertBefore(banner, title ? title.nextSibling : bar.firstChild);
    } else if (banner.parentNode !== screen) {
      screen.insertBefore(banner, screen.firstChild);
    }
  }

  function renderLand(run) {
    var land = run.land;
    var banner = $('mapLand');
    var scroll = $('mapScroll');
    banner.classList.toggle('hidden', !land);
    scroll.classList.toggle('has-land', !!land);
    $('mapScreen').classList.toggle('has-land', !!land);
    document.body.classList.toggle('map-has-land', !!land);
    if (!land) {
      scroll.style.removeProperty('--land-art');
      document.body.style.removeProperty('--map-land-art');
      return;
    }
    var color = land.kind === 'BADLANDS' ? '#ff6e6e' : land.kind === 'RARE' ? '#ffd066' : elColor((land.elements || [])[0]);
    $('mapScreen').style.setProperty('--land-color', color);
    banner.style.setProperty('--land-color', color);   // it may sit in the top bar (placeMapLand)
    // Only server-owned project assets can be used as a map background.
    var art = /^\/img\/lands\/[a-z-]+\.webp$/.test(land.background || '') ? land.background : '';
    scroll.style.setProperty('--land-art', art ? 'url("' + art + '")' : 'none');
    // The portrait map paints the land on the page itself, edge to edge (siege-fab.css).
    document.body.style.setProperty('--map-land-art', art ? 'url("' + art + '")' : 'none');
    var icons = (land.elements || []).map(icon).join(' ');
    if (!icons) icons = land.kind === 'BADLANDS' ? '🌋' : '💎';
    banner.innerHTML = '<span class="land-emblem" aria-hidden="true">' + icons + '</span>' +
      '<span class="land-copy"><span class="land-eyebrow">LAND ' + ((run.landSegment || 0) + 1) + ' · ' + esc(land.kind) + '</span>' +
      '<strong>' + esc(land.name) + '</strong><span class="land-summary">' + esc(run.landRoads || land.feature) + ' · ' + esc(land.terrain) + '</span></span>' +
      '<span class="land-more">Details <span aria-hidden="true">↗</span></span>';
    banner.setAttribute('aria-label', land.name + ', ' + land.kind + ' land. View terrain and encounter effects.');
  }

  // ---- land transition --------------------------------------------------
  //
  // The run's Land changes in two places, both server-side: a won boss
  // (`landSegment` ticks up) and a Rift crossing (same segment, new Land). The
  // client used to just repaint the map banner, so the new Land arrived without
  // being announced. This plays an interstitial at the moment the map is about
  // to show the new Land — after the boss's spoils, not over them.

  /** ms the interstitial holds before it lifts on its own. */
  var LAND_TRANSITION_MS = 4200;
  var LAND_TRANSITION_REDUCED_MS = 2200;

  function reducedMotion() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Remembers the Land the player has actually been shown. Called instead of the
   * animation when there is nothing to announce — a fresh run, or a resumed save
   * that opens mid-Land — so neither one opens on a transition for a Land the
   * player never left.
   */
  function noteLandShown(run) {
    var land = run && run.land;
    state.landView = land ? { id: land.id, name: land.name, segment: run.landSegment || 0 } : null;
  }

  function maybeLandTransition(run) {
    var land = run && run.land;
    if (!land) { state.landView = null; return; }
    var prev = state.landView;
    if (!prev) { noteLandShown(run); return; }
    var segment = run.landSegment || 0;
    if (prev.id === land.id && prev.segment === segment) return;
    var wasBoss = segment > prev.segment;
    noteLandShown(run);
    playLandTransition(prev, run, wasBoss);
  }

  function playLandTransition(prev, run, wasBoss) {
    var host = $('landTransition');
    if (!host) return;
    var land = run.land;
    var color = land.kind === 'BADLANDS' ? '#ff6e6e' : land.kind === 'RARE' ? '#ffd066' : elColor((land.elements || [])[0]);
    var art = /^\/img\/lands\/[a-z-]+\.webp$/.test(land.background || '') ? land.background : '';
    host.style.setProperty('--lt-color', color);
    host.style.setProperty('--lt-art', art ? 'url("' + art + '")' : 'none');
    var icons = (land.elements || []).map(icon).join(' ');
    if (!icons) icons = land.kind === 'BADLANDS' ? '🌋' : '💎';
    $('ltEyebrow').textContent = wasBoss ? 'Boss felled' : 'The land shifts';
    $('ltLeaving').textContent = wasBoss
      ? 'The ' + prev.name + ' boss falls. The way onward opens\u2026'
      : 'The Rift tears you out of ' + prev.name + '\u2026';
    $('ltEmblem').textContent = icons;
    $('ltKind').textContent = 'Land ' + ((run.landSegment || 0) + 1) + ' · ' + land.kind;
    $('ltName').textContent = land.name;
    $('ltSummary').textContent = [run.landRoads, land.feature, land.terrain].filter(Boolean).join(' · ');
    $('ltRule').textContent = land.effect || '';
    $('ltRule').classList.toggle('hidden', !land.effect);
    // Restart the keyframes: a second crossing in one run reuses this node.
    host.classList.remove('leaving');
    $('ltLeaving').classList.remove('gone');
    host.classList.add('hidden');
    void host.offsetWidth;
    host.classList.remove('hidden');
    if (!reducedMotion()) {
      setTimeout(function () { $('ltLeaving').classList.add('gone'); }, 20);
    }
    // The coach holds its next tip while this is up: a tip pointing at the map
    // under the overlay would be unreachable. Its own flag, because the callers
    // that fetched this state reset state.busy as soon as their request settles.
    state.landTransition = true;
    clearTimeout(playLandTransition._h);
    playLandTransition._h = setTimeout(endLandTransition,
      reducedMotion() ? LAND_TRANSITION_REDUCED_MS : LAND_TRANSITION_MS);
  }

  function endLandTransition() {
    var host = $('landTransition');
    if (!host || host.classList.contains('hidden')) return;
    clearTimeout(playLandTransition._h);
    state.landTransition = false;
    if (document.body.dataset.screen === 'mapScreen') window.SiegeBoard.greet();
    if (reducedMotion()) { host.classList.add('hidden'); return; }
    host.classList.add('leaving');
    setTimeout(function () {
      host.classList.add('hidden');
      host.classList.remove('leaving');
    }, 420);
  }

  function openLandDetails() {
    var run = state.run || {}, land = run.land;
    if (!land) return;
    $('landModalTitle').textContent = land.name;
    var elements = (land.elements || []).map(function (e) { return icon(e) + ' ' + e; }).join(' · ');
    $('landDetails').innerHTML = '<p class="land-detail-kind">' + esc(land.kind) + (elements ? ' · ' + elements : '') + '</p>' +
      '<div class="land-rule"><b>Terrain · ' + esc(land.terrain) + '</b><p>' + esc(land.effect) + '</p></div>' +
      '<div class="land-rule"><b>Encounters &amp; discoveries</b><p>' + esc(land.encounters) + '</p></div>' +
      '<div class="land-rule"><b>' + esc(land.feature) + '</b><p>More ' + esc(String(land.featureType || '').toLowerCase()) + ' stops. Look for ' + esc(land.eventTitle) + ' at events.</p></div>' +
      ((run.landBoons || []).length ? '<div class="land-rule"><b>Badlands boons</b>' + run.landBoons.map(function (b) { return '<p><strong>' + esc(b.name) + '</strong> — ' + esc(b.desc) + '</p>'; }).join('') + '</div>' : '') +
      '<p class="land-footnote">Defeat this land’s boss to enter a different land. Rare <b>Rifts</b> on the map can also tear you into another Land mid-run. Rare lands and Badlands can appear after a boss; their chances rise as you progress.</p>';
    var el0 = (land.elements || [])[0];
    var card = $('landModal').querySelector('.land-modal-card');
    if (card) card.style.setProperty('--sfab-el', el0 ? (EL_COLOR[el0] || '#ffd066') : '#ffd066');
    $('landModal').classList.remove('hidden');
    if (siegeDetailSurface()) presentSiegeDetail('land');
    else $('landClose').focus();
  }
  function closeLandDetails() {
    var wasTray = sfab && sfab.detail === 'land';
    $('landModal').classList.add('hidden');
    if (wasTray) closeSiegeDetail(false);
    else if ($('mapLand')) $('mapLand').focus();
  }

  function renderMap() {
    showScreen('mapScreen');
    clearBattleMap();
    var run = state.run;
    renderLand(run);
    // After renderLand, so the map behind the interstitial is already the new Land.
    maybeLandTransition(run);
    renderPartyStrip($('partyStrip'), displayParty(run), run.knight);
    // The mode lives in its own badge — the same badge the resume prompt uses — so
    // Siege and Battlegrounds share one HUD shape instead of Battlegrounds smuggling
    // its tier and boon count into the gold chip.
    var modeChip = $('mapMode');
    var isBg = run.slot === 'BATTLEGROUNDS' || run.battlegrounds;
    modeChip.className = 'run-slot-badge ' + runSlotKind(run);
    modeChip.innerHTML = runSlotBadgeText(run);
    $('mapGold').textContent = '🪙 ' + (run.gold || 0) +
      (run.mode === 'ENDLESS' ? '  ·  ★ ' + fmtNum(run.score || 0) + '  ·  🏰 Floor ' + endlessFloor(run) : '') +
      (isBg ? '  ·  🎁 ' + (run.boons || []).length + ' boon' : '');
    $('mapReward').textContent = '';
    $('mapReward').classList.add('hidden');
    $('mapDeckCount').textContent = '🃏 ' + (run.deckSize || '—') + (run.checkpoint ? '  ·  💾 saved' : '');
    $('mapHint').textContent = run.currentNodeId < 0 ? 'Choose where to begin' : 'Choose your path';
    // Endless can be ended on the map at any time; the battle screen has no such exit.
    var extractBtn = $('extractBtn');
    if (extractBtn) {
      extractBtn.classList.toggle('hidden', run.mode !== 'ENDLESS' || run.status !== 'ACTIVE');
    }

    var nodes = run.map || [];
    // Present the active land as one readable chapter. Future lands are rolled after the boss.
    if (run.land) {
      var segmentRows = run.landSegmentRows || 8;
      var startRow = (run.landSegment || 0) * segmentRows;
      nodes = nodes.filter(function (n) { return n.row >= startRow && n.row < startRow + segmentRows; }).map(function (n) {
        return Object.assign({}, n, { row: n.row - startRow });
      });
    }
    var land = useHorizontalMap();
    mapLayoutLand = land;
    var svg = $('mapSvg'), scroll = $('mapScroll'), cs = getComputedStyle(scroll);
    var padL = parseFloat(cs.paddingLeft) || 0, padT = parseFloat(cs.paddingTop) || 0;
    var drawn = window.SiegeBoard.render(run, nodes, {
      svg: svg, wide: land, onPick: onMapNodeTap, sound: mapSound, watcherHost: $('mapWatcher'),
      hushed: function () { return Boolean(state.landTransition); },
      box: {
        w: scroll.clientWidth - padL - (parseFloat(cs.paddingRight) || 0),
        h: scroll.clientHeight - padT - (parseFloat(cs.paddingBottom) || 0)
      },
      heldArt: heldArt(run),
      landArt: run.land && /^\/img\/lands\/[a-z-]+\.webp$/.test(run.land.background || '') ? run.land.background : ''
    });
    maybeBoardNews(run);

    // Keep the action in view: scroll to the party's piece. Remembered as a closure
    // rather than run once, because a rotation that does not flip the axis still
    // changes the scroll extents and would leave the old offset stranded.
    mapFocusScroll = function () {
      var box = $('mapScroll');
      if (!box) return;
      if (mapLayoutLand) {
        box.scrollLeft = Math.max(0, padL + drawn.focus.x - box.clientWidth * 0.3);
        box.scrollTop = 0;
      } else {
        // The piece rides low: what matters is the road above it.
        box.scrollTop = Math.max(0, padT + drawn.focus.y - (box.clientHeight - (parseFloat(getComputedStyle(box).paddingBottom) || 0)) + 70);
        box.scrollLeft = 0;
      }
    };
    setTimeout(mapFocusScroll, 30);

    // Preload the next fight's map composition (orientation currently in effect)
    // so entering battle doesn't flash the fallback gradient.
    // The arena goes by the run's own rows, so this reads run.map and not the Land's copy.
    var nextFight = (run.map || []).find(function (n) {
      return n.reachable && (n.type === 'BATTLE' || n.type === 'ELITE' || n.type === 'BOSS');
    });
    if (nextFight) preloadBattleMap(nextFight);
    renderSiegeFabMap(run);
  }

  /**
   * Sends the party to a stop. The piece sets off at once and the server answers
   * while it walks, so the road never waits on the network. A step in the dark has
   * more to show (the card, the coin, the seal) before the stop opens.
   */
  function travelTo(nodeId) {
    if (state.busy) return; state.busy = true;
    var board = window.SiegeBoard;
    $('sfabMapHint').textContent = '';
    if (board.roadTo(nodeId) === 'pass') board.say('pass');
    var walked = board.walk(nodeId);
    api('/api/siege/node/enter', { method: 'POST', body: { token: token(), nodeId: nodeId } })
      .then(function (run) {
        return walked.then(function () {
          if (!run.mapEvent || run.mapEvent.kind !== 'DARK') return null;
          // The bounty lands in the dock's purse as the coin shows on the card.
          $('sfabGold').innerHTML = '<span aria-hidden="true">🪙</span>' + (run.gold || 0);
          return board.dark(run, run.mapEvent);
        }).then(function () {
          return board.dive((run.map || []).find(function (n) { return n.id === nodeId; }));
        }).then(function (lift) { applyRun(run); lift(); });
      })
      .catch(function (e) { board.comeBack(); toast(e.message); })
      .then(function () { state.busy = false; });
  }

  /** Burns an oil (or the Pathfinder's free look) and turns the cards over where they lie. */
  function lightLantern() {
    var lamp = state.run && state.run.lantern;
    if (state.busy || !lamp) return;
    if (!lamp.canLight) { toast(lamp.reach.length ? 'The lantern is dry.' : 'Nothing left to light from here.'); return; }
    state.busy = true;
    closeSiegeFabPanels();
    closeNodePreview(true);
    renderSiegeFabMap(state.run);
    api('/api/siege/lantern/light', { method: 'POST', body: { token: token() } })
      .then(function (run) {
        return window.SiegeBoard.light(run, run.mapEvent && run.mapEvent.nodeIds).then(function () {
          state.busy = false;
          applyRun(run);
        });
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  /** Sends the Siegeling that knows this card's sign ahead to turn it over: once a Land, and free. */
  function scoutCard(n) {
    var reader = readerOf(n, state.run);
    if (state.busy || !reader) return;
    state.busy = true;
    closeSiegeFabPanels();
    closeNodePreview(true);
    renderSiegeFabMap(state.run);
    var member = menuParty(state.run).find(function (p) { return p.id === reader.id; }) || {};
    api('/api/siege/lantern/scout', { method: 'POST', body: { token: token(), nodeId: n.id } })
      .then(function (run) {
        var face = el('div', 'board-scout ' + elClass(member.element),
          member.artUrl ? '<img ' + artImgAttrs(member.artUrl, 160) + ' alt="">' : '<b>' + icon(member.element) + '</b>');
        return window.SiegeBoard.scout(run, n.id, face, document.querySelector('.sn-fab')).then(function () {
          state.busy = false;
          applyRun(run);
          // The card is what the player asked about, so its tray opens again, now readable.
          // A beat later: the map lays itself out again first, and the tray slides the table to suit.
          setTimeout(function () {
            var seen = (run.map || []).find(function (m) { return m.id === n.id; });
            if (seen && state.run === run && !sfab.previewNodeId && document.body.dataset.screen === 'mapScreen') onMapNodeTap(seen);
          }, 120);
        });
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }
  function readerOf(n, run) {
    return ((run.lantern && run.lantern.readers) || []).find(function (r) { return r.nodeId === n.id; });
  }

  /** The art of the Siegeling whose move the boss holds, or null when it holds none. */
  function heldArt(run) {
    var w = run.watcher, owner = w && w.holds && menuParty(run).find(function (p) { return p.id === w.holdsOwner; });
    return w && w.holds ? (owner && owner.artUrl) || '/img/siegelings-icon-256.webp' : null;
  }

  /** A seal the party has just broken gets its scene once, on the way back to the map. */
  var boardNewsSeen = null;
  function maybeBoardNews(run) {
    var ev = run.mapEvent;
    if (!ev || ev.kind !== 'BROKEN') return;
    var key = run.token + ':' + ev.nodeId;
    if (boardNewsSeen === key) return;
    boardNewsSeen = key;
    window.SiegeBoard.broken(run, ev);
  }

  /** Map sounds follow the music switch, the only sound control Siege shows. */
  function mapSound(name) {
    if (siegeMusicOn() && window.SieglingsSounds) window.SieglingsSounds.play(name);
  }

  /** Compact party chips (tap to inspect cards & abilities). */
  /** Small "Lv3" badge for a unit chip; empty when the unit has no level yet. */
  function partyLevelBadge(u) {
    if (!u || !u.level) return '';
    return '<span class="plvl' + (u.leveledThisBattle ? ' up' : '') + '">Lv' + u.level + '</span> ';
  }
  /** Thin XP progress bar under a unit's HP bar. */
  function partyXpBar(u) {
    if (!u || !u.level) return '';
    var pct = u.xpSpan > 0 ? Math.max(0, Math.min(100, Math.round(100 * u.xpInLevel / u.xpSpan))) : 100;
    var title = u.level >= 10 ? 'Max level' : ('XP ' + (u.xpInLevel || 0) + '/' + (u.xpSpan || 0));
    return '<div class="pxpbar" title="' + title + '"><div class="pxpfill" style="width:' + pct + '%"></div></div>';
  }

  function sigilIndex(p) {
    if (!p.forms || p.forms.length < 2 || !p.item) return 0;
    return p.item.kind === 'EVOLUTION2' ? p.forms.length - 1 : p.item.kind === 'EVOLUTION' ? 1 : 0;
  }

  // Keep permanent HP and equipment eligibility for inventory actions. A tab
  // only changes the local preview, never the party or the saved deck.
  function buildMember(p, index) {
    if (!p.forms || !p.forms.length) return p;
    var start = sigilIndex(p);
    if (index == null) index = start;
    var form = p.forms[index], cards = (p.cards || []).slice();
    for (var i = 0; i < index; i++) cards = (p.forms[i].learnNext || []).concat(cards);
    if (form.special) cards.unshift(form.special);
    return Object.assign({}, p, {
      name: form.name, element: form.element, artUrl: form.artUrl, speed: form.speed,
      displayCardId: form.displayCardId, cards: cards, buildBase: p, formIndex: index,
      sigilForm: start > 0 && index === start
    });
  }

  function menuParty(run) {
    return (run && run.party || []).map(function (p) { return buildMember(p); });
  }

  function sigilClass(p) { return p.sigilForm ? ' is-sigil-form' : ''; }

  /**
   * The warband as it should be *seen*: the party plus any mercenary currently
   * under contract. A rental travels with the team and fights the next battle,
   * so it stands at the stops with everyone else until it departs. run.party
   * stays merc-free — it drives equip/evolve/scrap, which a merc can't use.
   */
  function displayParty(run) {
    var list = menuParty(run);
    if (run && run.mercenary) list.push(run.mercenary);
    return list;
  }

  /** Strips a rental's server-side "X (Merc)" suffix for display. */
  function partyDisplayName(p) {
    return String(p.name || '').replace(/\s\(Merc\)$/, '');
  }

  function renderPartyStrip(host, party, knight) {
    host.innerHTML = '';
    if (knight && knight.hp != null) {
      var kchip = el('div', 'party-chip knight-chip ' + elClass(knight.element));
      var kpct = Math.max(0, Math.round(100 * knight.hp / Math.max(1, knight.maxHp)));
      // The knight has card art like anyone else — the shield glyph is the fallback
      // for a trainer the catalog has no art for, not the default.
      var kthumb = knight.artUrl
        ? '<div class="pthumb" ' + bgArtAttrs(knight.artUrl, 160) + '></div>'
        : '<div class="pthumb pthumb-fallback">🛡️</div>';
      kchip.innerHTML = kthumb +
        '<div class="pbody">' +
        '<div class="pname">' + partyLevelBadge(knight) + esc(knight.name) + '</div>' +
        '<div class="phpbar"><div class="phpfill" style="width:' + kpct + '%"></div></div>' +
        partyXpBar(knight) +
        '<div class="phptext">' + knight.hp + '/' + knight.maxHp + '</div>' +
        '</div>';
      kchip.addEventListener('click', function () { showWarbandMember(knight, true); });
      host.appendChild(kchip);
    }
    party.forEach(function (p) {
      var chip = el('div', 'party-chip ' + elClass(p.element) + sigilClass(p) + (p.alive ? '' : ' dead') + (p.merc ? ' merc' : ''));
      var pct = Math.max(0, Math.round(100 * p.hp / Math.max(1, p.maxHp)));
      var thumb = p.artUrl
        ? '<div class="pthumb" ' + bgArtAttrs(p.artUrl, 160) + '></div>'
        : '<div class="pthumb pthumb-fallback">' + icon(p.element) + '</div>';
      // A merc's level/XP are the rental's, not the run's — badge the contract
      // instead so it never reads as a warband member the player is growing.
      var nameLine = p.merc
        ? '<span class="pmerc">Merc</span>' + esc(partyDisplayName(p))
        : partyLevelBadge(p) + esc(p.name);
      chip.innerHTML = thumb +
        '<div class="pbody">' +
        '<div class="pname">' + nameLine + ' <span class="pinfo">ⓘ</span></div>' +
        '<div class="phpbar"><div class="phpfill" style="width:' + pct + '%"></div></div>' +
        (p.merc ? '' : partyXpBar(p)) +
        '<div class="phptext">' + p.hp + '/' + p.maxHp + ' · ⚡' + p.speed + '</div>' +
        '</div>';
      chip.addEventListener('click', function () { showWarbandMember(p, false); });
      host.appendChild(chip);
    });
  }

  /**
   * Places the active warband directly into an illustrated stop. These are
   * live party members (not decorative stand-ins), so tapping one opens the
   * same detail card used by the map and battle surfaces.
   */
  function renderLocationParty(hostId, party) {
    var host = $(hostId);
    if (!host) return;
    host.innerHTML = '';
    (party || []).filter(function (p) { return p.alive; }).forEach(function (p, i) {
      var fig = el('button', 'location-siegling ' + elClass(p.element) + sigilClass(p) + (p.merc ? ' merc' : ''));
      fig.type = 'button';
      fig.style.setProperty('--fig-i', i);
      var label = partyDisplayName(p) || 'Siegeling';
      fig.setAttribute('aria-label', 'View ' + label + (p.merc ? ' (mercenary)' : ''));
      var caption = '<span>' + esc(label) + '</span>' +
        (p.merc ? '<em class="loc-merc">Merc</em>' : '');
      fig.innerHTML = (p.artUrl
        ? '<img ' + artImgAttrs(p.artUrl, 320) + ' alt="">'
        : '<b>' + icon(p.element) + '</b>') + caption;
      fig.addEventListener('click', function () { showWarbandMember(p, false); });
      host.appendChild(fig);
    });
  }

  // ---- rest camp (interactive stop) -------------------------------------
  function campOptionGroup(opt) {
    if (!opt) return 'CAMP';
    if (String(opt.kind || '').indexOf('SHOP_') === 0) return 'SHOP';
    if (opt.kind === 'BROKER' || opt.kind === 'BROKER_SWAP' || opt.kind === 'MERC') return 'BROKER';
    return 'CAMP';
  }

  function renderCampOption(grid, opt, resultTitle, resultIcon) {
    var canUse = !opt.used && opt.affordable;
    var c = el('div', 'camp-card ' + elClass(opt.element) + ' kind-' + opt.kind + (opt.used ? ' used' : '') + (canUse ? '' : ' locked'));
    var art = opt.artUrl
      ? '<div class="camp-art" ' + bgArtAttrs(opt.artUrl, 320) + '></div>'
      : '<div class="camp-glyph">' + (CAMP_ICON[opt.kind] || '🎁') + '</div>';
    var costChip = opt.cost > 0 ? '<span class="camp-cost' + (opt.affordable ? '' : ' broke') + '">🪙 ' + opt.cost + '</span>' : '<span class="camp-cost free">FREE</span>';
    c.innerHTML =
      '<div class="camp-card-head">' + costChip + (opt.used ? '<span class="camp-used">✓ used</span>' : '') + '</div>' +
      art +
      '<div class="camp-card-title">' + esc(opt.title) + '</div>' +
      '<div class="camp-card-desc">' + esc(opt.desc) + '</div>';
    if (opt.kind === 'SHOP_UPGRADE' && mountUpgradePreview(c, opt, '.camp-art, .camp-glyph')) fitAfterLayout(c);
    if (canUse && opt.chooseLearner) {
      attachLearnerPicker(c, opt, function (learnerId) { campChoose(opt.id, resultTitle, resultIcon, learnerId); });
    } else if (canUse && opt.chooseLeaver) {
      // The server reads learnerId as the member who leaves; fallen members can go too.
      attachLearnerPicker(c, opt, function (leaverId) { campChoose(opt.id, resultTitle, resultIcon, leaverId); },
        'Send away:', menuParty(state.run));
    } else if (canUse) {
      c.addEventListener('click', function () { campChoose(opt.id, resultTitle, resultIcon); });
    }
    grid.appendChild(c);
  }

  /**
   * A universal move is not bound to anyone until it is bought: tapping the
   * offer opens a "Teach to" row of the living warband, and the pick is what
   * actually pays. Mirrors the broker's Swap row, so a stray tap never spends gold.
   */
  function attachLearnerPicker(card, opt, onPick, prompt, members) {
    var row = el('div', 'learner-row hidden');
    row.appendChild(el('div', 'learner-prompt', prompt || ('Teach ' + esc(opt.title) + ' to:')));
    var choices = el('div', 'learner-choices');
    (members || menuParty(state.run).filter(function (p) { return p.alive; })).forEach(function (p) {
      var b = el('button', 'siege-btn learner-btn ' + elClass(p.element) + sigilClass(p),
        (p.artUrl ? '<img ' + artImgAttrs(p.artUrl, 160) + ' alt="">' : '<b>' + icon(p.element) + '</b>') +
        '<span>' + esc(partyDisplayName(p) || p.name) + '</span>');
      b.type = 'button';
      b.addEventListener('click', function (e) { e.stopPropagation(); onPick(p.id); });
      choices.appendChild(b);
    });
    row.appendChild(choices);
    card.appendChild(row);
    card.classList.add('clickable', 'chooses-learner');
    card.addEventListener('click', function () {
      row.classList.toggle('hidden');
      card.classList.toggle('picking', !row.classList.contains('hidden'));
    });
  }

  function renderCampService(grid, kind, offers) {
    var isShop = kind === 'SHOP';
    var available = offers.filter(function (opt) { return !opt.used; }).length;
    var c = el('button', 'camp-card camp-service-card ' + (isShop ? 'kind-SHOP_MENU' : 'kind-BROKER_MENU'));
    c.type = 'button';
    c.setAttribute('aria-label', (isShop ? 'Open Wandering Trader shop' : 'Open Siegeling Broker menu') + ', ' + available + ' offers available');
    c.innerHTML =
      '<div class="camp-card-head"><span class="camp-service-badge">' + (isShop ? 'SHOP' : 'RECRUIT') + '</span><span class="camp-service-count">' + available + '/' + offers.length + ' available</span></div>' +
      '<div class="camp-glyph">' + (isShop ? CAMP_ICON.SHOP_MENU : CAMP_ICON.BROKER_MENU) + '</div>' +
      '<div class="camp-card-title">' + (isShop ? 'Wandering Trader' : 'Siegeling Broker') + '</div>' +
      '<div class="camp-card-desc">' + (isShop ? 'Browse cards, lamp oil and field upgrades.' : 'Browse companions available to join the warband.') + '</div>' +
      '<div class="camp-service-open">Open menu ▸</div>';
    c.addEventListener('click', function () {
      state.campMenu = kind;
      renderCamp();
    });
    grid.appendChild(c);
  }

  function renderCamp() {
    showScreen('campScreen');
    var run = state.run;
    var options = run.camp.options || [];
    var shopOptions = options.filter(function (opt) { return campOptionGroup(opt) === 'SHOP'; });
    var brokerOptions = options.filter(function (opt) { return campOptionGroup(opt) === 'BROKER'; });
    if ((state.campMenu === 'SHOP' && !shopOptions.length) || (state.campMenu === 'BROKER' && !brokerOptions.length)) {
      state.campMenu = null;
    }
    var inShop = state.campMenu === 'SHOP';
    var inBroker = state.campMenu === 'BROKER';
    $('campKicker').textContent = inShop ? 'Camp shop' : inBroker ? 'Camp service' : 'Safe zone';
    $('campTitle').textContent = inShop ? 'Wandering Trader' : inBroker ? 'Siegeling Broker' : 'Rest Camp';
    $('campNote').textContent = inShop
      ? 'Browse every offer, then return to the fire. Shopping does not spend the Rest option.'
      : inBroker
        ? 'Review the visiting recruits, then return to the fire. Recruiting does not spend the Rest option.'
        : (run.camp.note || '');
    $('campGold').textContent = '🪙 ' + (run.gold || 0);
    $('campLeaveBtn').textContent = state.campMenu ? 'Back to Camp' : 'Break Camp';
    $('campScreen').classList.toggle('camp-menu-open', !!state.campMenu);

    renderLocationParty('campParty', displayParty(run));
    // the Checkpoint cart is the trader's stall: tapping it opens the shop
    var cart = $('campCheckpoint');
    if (cart) {
      cart.classList.toggle('can-shop', !!shopOptions.length && !state.campMenu);
      cart.setAttribute('aria-label', shopOptions.length ? 'Checkpoint healing cart: open the shop' : 'Checkpoint healing cart');
    }

    var grid = $('campGrid'), services = $('campServices');
    grid.innerHTML = ''; services.innerHTML = '';
    if (inShop || inBroker) {
      (inShop ? shopOptions : brokerOptions).forEach(function (opt) {
        renderCampOption(grid, opt, inShop ? 'Wandering Trader' : 'Siegeling Broker', inShop ? '🛒' : '🐾');
      });
      return;
    }
    options.filter(function (opt) { return campOptionGroup(opt) === 'CAMP'; }).forEach(function (opt) {
      renderCampOption(grid, opt, 'Rest Camp', '🏕️');
    });
    // The trader and broker stand apart from the fire's own choices, so a long row of those never hides them.
    if (shopOptions.length) renderCampService(services, 'SHOP', shopOptions);
    if (brokerOptions.length) renderCampService(services, 'BROKER', brokerOptions);
    // Side by side, the two groups share the width by how many cards each holds.
    [grid, services].forEach(function (host) { host.style.setProperty('--cards', host.children.length); });
  }

  function campChoose(optionId, resultTitle, resultIcon, learnerId) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/camp/choose', { method: 'POST', body: { token: token(), optionId: optionId, learnerId: learnerId || null } })
      .then(function (run) { applyInteractionResponse(run, { source: 'camp', title: resultTitle || 'Rest Camp', icon: resultIcon || '🏕️' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function campPrimaryAction() {
    if (state.campMenu) {
      state.campMenu = null;
      renderCamp();
      return;
    }
    campLeave();
  }

  function campLeave() {
    if (state.busy) return; state.busy = true;
    api('/api/siege/camp/leave', { method: 'POST', body: { token: token() } })
      .then(function (run) { state.campMenu = null; state.run = run; renderRun(); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- cache dig minigame -----------------------------------------------
  function renderCache() {
    showScreen('cacheScreen');
    var run = state.run;
    var c = run.cache;
    renderLocationParty('cacheParty', displayParty(run));
    var isDig = !c.game || c.game === 'DIG';
    $('cacheDigBtn').classList.toggle('hidden', !isDig);
    $('cacheTakeBtn').classList.toggle('hidden', !isDig);
    $('cacheRiskFill').parentNode.parentNode.classList.toggle('hidden', !isDig);
    var opts = $('cacheOptions'); opts.innerHTML = '';
    if (isDig) {
      $('cacheLoot').innerHTML = 'Unbanked loot: <strong>🪙 ' + c.loot + '</strong> · Wallet: 🪙 ' + (run.gold || 0);
      $('cacheChest').textContent = c.digs === 0 ? '🪙' : (c.digs >= 3 ? '💎' : '💰');
      $('cacheRiskFill').style.width = c.bustChance + '%';
      $('cacheRiskText').textContent = 'Collapse risk: ' + c.bustChance + '% · Dig ' + c.digs + '/' + c.maxDigs;
      return;
    }
    $('cacheChest').textContent = c.game === 'CHESTS' ? '🧰' : '🎡';
    $('cacheLoot').innerHTML = (c.game === 'CHESTS' ? 'Three chests — pick ONE.' : 'The Wheel of Spoils.') +
      ' · Wallet: 🪙 ' + (run.gold || 0);
    (c.options || []).forEach(function (o) {
      var card = el('div', 'camp-card' + (o.used ? ' used' : ''));
      card.innerHTML = '<div class="camp-glyph">' + (o.kind === 'CHEST' ? '🧰' : o.kind === 'WHEEL_SPIN' ? '🎡' : '🚶') + '</div>' +
        '<div class="camp-card-title">' + esc(o.title) + '</div>' +
        '<div class="camp-card-desc">' + esc(o.desc) + '</div>' +
        (o.cost > 0 ? '<div class="camp-card-cost">🪙 ' + o.cost + '</div>' : '');
      if (!o.used && o.affordable) {
        card.classList.add('clickable');
        card.addEventListener('click', function () { cacheChoose(o.id); });
      } else if (!o.affordable) {
        card.classList.add('unaffordable');
      }
      opts.appendChild(card);
    });
  }

  function cacheChoose(optionId) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/cache/choose', { method: 'POST', body: { token: token(), optionId: optionId } })
      .then(function (run) { applyInteractionResponse(run, { source: 'cache', title: 'Buried Cache', icon: '💎' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function cacheDig() {
    if (state.busy) return; state.busy = true;
    api('/api/siege/cache/dig', { method: 'POST', body: { token: token() } })
      .then(function (run) { applyInteractionResponse(run, { source: 'cache', title: 'Buried Cache', icon: '💎' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function cacheTake() {
    if (state.busy) return; state.busy = true;
    api('/api/siege/cache/take', { method: 'POST', body: { token: token() } })
      .then(function (run) { applyInteractionResponse(run, { source: 'cache', title: 'Buried Cache', icon: '💎' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- broker stall (recruit or swap Siegelings) --------------------------
  function renderBroker() {
    var run = state.run;
    var b = run.broker;
    if (b.encounter && b.scene && b.scene.source === 'event') {
      renderEventSwap(run, b.scene);
      return;
    }
    showScreen('brokerScreen');
    $('brokerGold').textContent = '🪙 ' + (run.gold || 0);
    renderLocationParty('brokerParty', displayParty(run));

    // A full warband can still deal: recruits swap in for a member, mercs fill
    // in for one battle. An encounter is a lone wanderer met on the road — free,
    // one take only, and walking on accepts its parting gift.
    var taken = (b.offers || []).some(function (o) { return o.used; });
    $('brokerNpc').textContent = b.encounter ? 'Wanderer' : 'Broker';
    // A roadside encounter is a wandering Siegeling, not a person: it keeps the glyph.
    dressNpc($('brokerNpc').parentNode, b.encounter ? '' : 'npc:broker');
    $('brokerKicker').textContent = b.encounter ? 'Roadside encounter' : 'Traveling service';
    $('brokerTitle').textContent = b.encounter ? 'A Wandering Siegeling' : 'Mercenary Broker';
    $('brokerNote').textContent = b.encounter
      ? 'Your warband is full. Swap it in for a member, bring it along for one battle, or move on with its parting gift.'
      : b.partyFull
        ? 'Your warband is full. Swap a member for a recruit, or rent a temporary ally for the next battle.'
        : 'Hire a companion for the next battle or reshape your warband.';
    $('brokerLeaveBtn').innerHTML = b.encounter && !taken ? '<span class="on-page">Take Gift &amp; Move On</span><span class="on-dock">Take the gift</span>' : 'Move On';

    var grid = $('brokerGrid'); grid.innerHTML = '';
    var wanderer = pendingWanderer(run);
    $('brokerScreen').classList.toggle('siege-wanderer', !!wanderer);
    $('brokerScreen').classList.toggle('siege-battle-recruit', !!(b.encounter && b.scene && b.scene.source === 'battle'));
    if (wanderer) {
      renderWandererSwap(grid, run, wanderer);
      return;
    }
    (b.offers || []).forEach(function (offer) {
      var c = el('div', 'camp-card broker-offer ' + elClass(offer.element) + (offer.used ? ' used' : ''));
      var art = offer.artUrl
        ? '<div class="camp-art" ' + bgArtAttrs(offer.artUrl, 320) + '></div>'
        : '<div class="camp-glyph">' + icon(offer.element) + '</div>';
      var stats = offer.hp != null ? '<div class="camp-card-desc">❤ ' + offer.hp + ' · ⚡ ' + offer.speed +
        (offer.evolves ? ' · <span class="evo-tag">EVO ↑</span>' : '') + '</div>' : '';
      // Prefer per-offer kind when present; fall back to stall-level merc for older payloads.
      var isMerc = offer.kind ? offer.kind === 'MERC' : (offer.merc === true || !!b.merc);
      var hireCost = isMerc
        ? (offer.cost != null ? offer.cost : b.hireCost)
        : (b.hireCost != null ? b.hireCost : offer.cost);
      var swapCost = b.swapCost != null ? b.swapCost : hireCost;
      c.innerHTML =
        '<div class="camp-card-head"><button class="info-btn broker-info" type="button">ⓘ</button>' +
        (offer.used ? '<span class="camp-used">' + (b.encounter ? '✓ settled' : '✓ hired') + '</span>' : '') + '</div>' +
        art +
        '<div class="camp-card-title">' + esc(offer.name) + '</div>' +
        stats +
        (offer.used ? '' : isMerc
          ? '<div class="broker-actions">' +
            '<button class="siege-btn broker-btn hire" type="button"' +
              ((run.gold >= hireCost && !b.mercUnderContract) ? '' : ' disabled') + '>' +
              (b.encounter ? 'Ally for 1 battle' : 'Rent 🪙' + hireCost) + '</button>' +
            '</div><div class="camp-card-desc">' + (b.mercUnderContract
              ? 'A mercenary is already under contract.'
              : 'Temporary ally: fights your NEXT battle with boon cards, then departs.') + '</div>'
          : '<div class="broker-actions">' +
            // Hire needs an open slot; a full warband only sees Swap.
            (b.partyFull ? '' : '<button class="siege-btn broker-btn hire" type="button"' +
              (run.gold >= hireCost ? '' : ' disabled') + '>Hire 🪙' + hireCost + '</button>') +
            '<button class="siege-btn broker-btn swap" type="button"' + (run.gold >= swapCost ? '' : ' disabled') + '>' +
              (b.encounter ? 'Swap in (free)' : 'Swap 🪙' + swapCost) + '</button>' +
            '</div>' + (b.partyFull ? '<div class="camp-card-desc">Joins for good, replacing a member you send away.</div>' : '') +
            '<div class="broker-swap-row hidden"></div>');
      c.querySelector('.broker-info').addEventListener('click', function (e) {
        e.stopPropagation();
        showUnitModal({
          name: offer.name, element: offer.element, artUrl: offer.artUrl,
          subtitle: (offer.hp != null ? '❤ ' + offer.hp + ' · ⚡ ' + offer.speed : 'Broker offer') +
            (offer.evolves ? ' · Evolution card in battle deck' : ''),
          cards: offer.moves || []
        });
      });
      if (!offer.used) {
        var hireBtn = c.querySelector('.broker-btn.hire');
        var swapBtn = c.querySelector('.broker-btn.swap');
        var swapRow = c.querySelector('.broker-swap-row');
        if (hireBtn) hireBtn.addEventListener('click', function () { brokerHire(offer.id, null); });
        if (swapBtn) swapBtn.addEventListener('click', function () {
          // Pick which party member is released in the trade.
          swapRow.classList.toggle('hidden');
          if (!swapRow.childNodes.length) {
            menuParty(run).forEach(function (p) {
              var pb = el('button', 'siege-btn broker-member ' + elClass(p.element), '⇄ ' + esc(p.name) + (heldWarning(p) ? '<small>' + esc(heldWarning(p)) + '</small>' : ''));
              pb.addEventListener('click', function () { brokerHire(offer.id, p.id); });
              swapRow.appendChild(pb);
            });
          }
          // Whoever a warning belongs to can be last, down behind the dock.
          if (!swapRow.classList.contains('hidden')) swapRow.scrollIntoView({ block: 'end' });
        });
      }
      grid.appendChild(c);
    });
  }

  /** Event recruitment starts on the visual chooser, not on a dead-end outcome card. */
  function renderWandererSwap(grid, run, offer) {
    var b = run.broker;
    if (grid.id === 'brokerGrid') {
      $('brokerTitle').textContent = b.scene && b.scene.source === 'battle' ? b.scene.title : 'Swap a Siegeling';
      $('brokerNote').textContent = 'Choose who leaves the warband, then confirm the swap.';
      $('brokerLeaveBtn').innerHTML = '<span class="on-page">Keep Warband &amp; Take Gift</span><span class="on-dock">Take the gift</span>';
    }
    var picture = function (unit) {
      return unit.artUrl ? '<img ' + artImgAttrs(unit.artUrl, 240) + ' alt="">' : '<span>' + icon(unit.element) + '</span>';
    };
    var panel = el('div', 'wanderer-panel');
    var incoming = el('div', 'wanderer-incoming ' + elClass(offer.element), picture(offer) +
      '<div><small>WANTS TO JOIN</small><strong>' + esc(offer.name) + '</strong><span>' +
      esc(offer.element || '') + (offer.hp != null ? ' · ' + offer.hp + ' HP' : '') + '</span></div>');
    var slots = el('div', 'wanderer-slots');
    slots.setAttribute('role', 'group');
    slots.setAttribute('aria-label', 'Current warband');
    var actions = el('div', 'wanderer-actions');
    var confirm = el('button', 'siege-btn primary', 'Confirm swap');
    confirm.type = 'button';
    confirm.disabled = true;
    var selected = null;
    var buttons = [];
    menuParty(run).forEach(function (member) {
      var name = partyDisplayName(member) || 'Siegeling';
      var button = el('button', 'wanderer-slot ' + elClass(member.element) + sigilClass(member), picture(member) +
        '<strong>' + esc(name) + '</strong><small>' + (member.alive === false ? 'Fallen' : esc(member.element || '')) + '</small>');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', 'Swap out ' + name);
      button.addEventListener('click', function () {
        selected = member.id;
        buttons.forEach(function (other) { other.setAttribute('aria-pressed', String(other === button)); });
        confirm.disabled = false;
        confirm.textContent = 'Swap out ' + name;
        note.textContent = heldWarning(member);
      });
      buttons.push(button);
      slots.appendChild(button);
    });
    confirm.addEventListener('click', function () {
      if (selected) brokerHire(offer.id, selected);
    });
    var note = el('p', 'wanderer-held');
    note.setAttribute('aria-live', 'polite');
    actions.append(note, confirm);
    var merc = (b.offers || []).find(function (o) { return !o.used && (o.kind === 'MERC' || o.merc); });
    if (merc && !b.mercUnderContract) {
      var temporary = el('button', 'siege-btn', 'Ally for 1 battle');
      temporary.type = 'button';
      temporary.addEventListener('click', function () { brokerHire(merc.id, null); });
      actions.appendChild(temporary);
    }
    panel.append(incoming, slots, actions);
    grid.appendChild(panel);
  }

  /** A move the boss holds leaves the run with the Siegeling it belongs to. */
  function heldWarning(member) {
    var w = state.run && state.run.watcher;
    return w && w.holds && w.holdsOwner === member.id ? w.name + ' holds ' + w.holds + '. It goes with ' + (partyDisplayName(member) || member.name) + '.' : '';
  }

  function brokerHire(optionId, replaceId) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/broker/hire', { method: 'POST', body: { token: token(), optionId: optionId, replaceId: replaceId } })
      .then(function (run) { applyInteractionResponse(run, { source: 'broker', title: 'Siegeling Broker', icon: '🐾' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function brokerLeave() {
    if (state.busy) return; state.busy = true;
    api('/api/siege/broker/leave', { method: 'POST', body: { token: token() } })
      .then(function (run) { state.run = run; renderRun(); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- generic post helper (token-only endpoints) -----------------------
  function simplePost(path, extra, resultCtx) {
    if (state.busy) return; state.busy = true;
    var body = { token: token() };
    if (extra) for (var k in extra) body[k] = extra[k];
    api(path, { method: 'POST', body: body })
      .then(function (run) {
        if (resultCtx) applyInteractionResponse(run, resultCtx);
        else { state.run = run; renderRun(); }
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- Smith ------------------------------------------------------------
  var smithScrapMode = false;
  function renderSmith() {
    showScreen('smithScreen');
    smithScrapMode = false;
    var run = state.run, sm = run.smith;
    $('smithGold').textContent = '🪙 ' + (run.gold || 0);
    dressNpc(document.querySelector('.smith-npc'), 'npc:smith');
    renderLocationParty('smithParty', displayParty(run));
    var grid = $('smithGrid'); grid.innerHTML = '';
    (sm.options || []).forEach(function (o, i) {
      var detail = smithUpgradeDetail(o);
      var card = el('button', 'camp-card upgrade-choice-card ' + elClass(o.element) + (o.used ? ' used' : ''));
      card.type = 'button';
      var costHtml = o.cost > 0 ? '<span class="upgrade-cost">Choose · 🪙 ' + o.cost + '</span>' : '<span class="upgrade-cost">Choose</span>';
      if (o.upgradeFrom && o.upgradeTo) {
        // The real card faces, now → upgraded, with the change spelled out under them.
        card.classList.add('has-upgrade-preview');
        card.innerHTML =
          '<span class="upgrade-choice-index">Epiphany ' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="upgrade-preview-host"></span>' +
          '<span class="upgrade-change">' + esc(detail.change) + '</span>' + costHtml;
        card.querySelector('.upgrade-preview-host').replaceWith(upgradePreviewNode(o.upgradeFrom, o.upgradeTo));
      } else card.innerHTML =
        '<span class="upgrade-choice-index">Epiphany ' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="upgrade-card-sigil">✦</span>' +
        '<span class="upgrade-original"><small>Original</small><b>' + esc(detail.before) + '</b></span>' +
        '<span class="upgrade-arrow">↓</span>' +
        '<span class="upgrade-awakened"><small>Awakened form</small><b>' + esc(detail.after) + '</b><em>' + esc(detail.change) + '</em></span>' +
        costHtml;
      if (!o.used && o.affordable) { card.classList.add('clickable'); card.addEventListener('click', function () { simplePost('/api/siege/smith/choose', { optionId: o.id }, { source: 'smith', title: 'Smith', icon: '🔨' }); }); }
      else if (!o.affordable) { card.classList.add('unaffordable'); card.disabled = true; }
      else if (o.used) card.disabled = true;
      grid.appendChild(card);
    });
    fitAfterLayout(grid);
  }

  function smithUpgradeDetail(option) {
    var raw = String(option.desc || '');
    var arrow = raw.indexOf('→');
    var before = String(option.title || '').replace(/^Chisel\s+/i, '') || 'Card';
    var after = before + '+';
    var change = raw;
    if (arrow >= 0) {
      before = raw.slice(0, arrow).trim() || before;
      var right = raw.slice(arrow + 1).trim();
      var changeAt = right.lastIndexOf('(');
      if (changeAt >= 0 && right.endsWith(')')) {
        after = right.slice(0, changeAt).trim() || after;
        change = right.slice(changeAt + 1, -1).trim();
      } else {
        after = right || after;
        change = 'Improved card effect';
      }
    }
    return { before: before, after: after, change: change || 'Improved card effect' };
  }
  function toggleSmithScrap() {
    smithScrapMode = !smithScrapMode;
    if (!smithScrapMode) { renderSmith(); return; }
    var grid = $('smithGrid'); grid.innerHTML = '<div class="smith-scrap-note">Pick a card to scrap (removed for good):</div>';
    // Scrap by deck index: show each deck card via party cards list is complex; use a compact prompt.
    var deck = collectDeck(), party = menuParty(state.run);
    deck.forEach(function (d) {
      var owner = party.find(function (p) { return p.id === d.ownerId; });
      var card = el('div', 'camp-card clickable', '<div class="camp-glyph">🗑</div><div class="camp-card-title">' + esc(d.name) + '</div><div class="camp-card-desc">Owner: ' + esc(owner ? owner.name : d.owner) + '</div>');
      card.addEventListener('click', function () { simplePost('/api/siege/smith/choose', { scrapIndex: d.index }, { source: 'smith', title: 'Smith', icon: '🔨' }); });
      grid.appendChild(card);
    });
  }
  // The server only exposes per-member card specs, not deck indices; approximate
  // scrap by asking the server which template — fall back to a name list with indices
  // derived from party card order is unreliable, so we simply disable fine control:
  function collectDeck() { return (state.run.deckList || []); }

  // ---- Caravan ----------------------------------------------------------
  function renderCaravan() {
    showScreen('caravanScreen');
    var run = state.run, cv = run.caravan;
    $('caravanGold').textContent = '🪙 ' + (run.gold || 0);
    dressNpc(document.querySelector('.caravan-npc'), 'npc:caravan');
    renderLocationParty('caravanParty', displayParty(run));
    var grid = $('caravanGrid'); grid.innerHTML = '';
    (cv.options || []).forEach(function (o) {
      var icon = o.kind === 'SHOP_ITEM' ? (o.item ? pxIcon('item:' + o.item.id, o.item.icon) : pxIcon('misc:crate', '📦'))
        : o.kind === 'SHOP_OIL' ? '🪔' : o.kind === 'SHOP_HEAL' ? pxIcon('misc:stew', '🍲') : pxIcon('misc:card', '🃏');
      var card = el('div', 'camp-card' + (o.used ? ' used' : ''));
      card.innerHTML = '<div class="camp-glyph">' + icon + '</div>' +
        '<div class="camp-card-title">' + esc(o.title) + '</div>' +
        '<div class="camp-card-desc">' + esc(o.desc) + '</div>' +
        '<div class="camp-card-cost">🪙 ' + o.cost + '</div>';
      var caravanCtx = { source: 'caravan', title: 'Merchant Caravan', icon: '🐫' };
      if (!o.used && o.affordable && o.chooseLearner) {
        attachLearnerPicker(card, o, function (learnerId) { simplePost('/api/siege/caravan/buy', { optionId: o.id, learnerId: learnerId }, caravanCtx); });
      } else if (!o.used && o.affordable) { card.classList.add('clickable'); card.addEventListener('click', function () { simplePost('/api/siege/caravan/buy', { optionId: o.id }, caravanCtx); }); }
      else if (!o.affordable) card.classList.add('unaffordable');
      grid.appendChild(card);
    });
  }

  // ---- Event ------------------------------------------------------------
  function renderEventSwap(run, scene) {
    showScreen('eventScreen');
    // The default event monolith would hide the originating encounter's emblem.
    if (window.SiegeStage) window.SiegeStage.hide();
    $('eventScreen').classList.add('event-recruiting');
    $('eventParty').innerHTML = '';
    $('eventIcon').innerHTML = pxIcon(eventIconKey(scene.title), scene.icon || '❔');
    $('eventTitle').textContent = scene.title || 'Roadside Encounter';
    $('eventGold').textContent = '🪙 ' + (run.gold || 0);
    var box = $('eventChoices');
    box.innerHTML = '';
    var offer = pendingWanderer(run);
    $('eventPrompt').textContent = offer
      ? 'Your warband is full. Pick who leaves, then confirm the swap.'
      : run.lastReward || 'The warband is ready to move on.';
    if (offer) renderWandererSwap(box, run, offer);
    var leave = el('button', 'siege-btn primary event-recruit-leave',
      offer ? 'Keep Warband & Take Gift' : 'Continue');
    leave.type = 'button';
    leave.addEventListener('click', brokerLeave);
    box.appendChild(leave);
  }

  function renderEvent() {
    $('eventScreen').classList.remove('event-recruiting');
    showScreen('eventScreen');
    var run = state.run, ev = run.event;
    renderLocationParty('eventParty', displayParty(run));
    $('eventIcon').innerHTML = pxIcon(eventIconKey(ev.title), ev.icon || '❔');
    $('eventTitle').textContent = ev.title || 'Event';
    $('eventPrompt').textContent = ev.prompt || '';
    $('eventGold').textContent = '🪙 ' + (run.gold || 0);
    var box = $('eventChoices'); box.innerHTML = '';
    (ev.options || []).forEach(function (o) {
      // An event choice shows the ACTION only. The flavour line spoiled what the
      // choice paid out, which turned a gamble into a menu; the server no longer
      // sends it, and the outcome popup is where the result is revealed.
      var b = el('button', 'siege-btn event-choice' + (o.affordable ? '' : ' unaffordable'),
        '<span class="ec-label">' + esc(o.title) + '</span>');
      if (o.affordable) b.addEventListener('click', function () {
        var ev = state.run.event || {};
        simplePost('/api/siege/event/choose', { optionId: o.id }, {
          source: 'event',
          title: ev.title || 'Event',
          icon: ev.icon || '❔',
          iconKey: eventIconKey(ev.title)
        });
      });
      box.appendChild(b);
    });
  }

  // ---- Rift (rare mid-run Land change) ---------------------------------
  function renderRift() {
    showScreen('riftScreen');
    var run = state.run;
    renderLocationParty('riftParty', displayParty(run));
    $('riftGold').textContent = '🪙 ' + (run.gold || 0);
  }

  function riftCross() {
    if (state.busy) return;
    state.busy = true;
    api('/api/siege/rift/cross', { method: 'POST', body: { token: token() } })
      .then(function (run) { applyInteractionResponse(run, { source: 'rift', title: 'Rift', icon: '🌀' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function riftPass() {
    if (state.busy) return;
    state.busy = true;
    api('/api/siege/rift/pass', { method: 'POST', body: { token: token() } })
      .then(function (run) { applyInteractionResponse(run, { source: 'rift', title: 'Rift', icon: '🌀' }); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- Puzzle mini-games (LINE / RPS / MATCH) --------------------------
  // The server holds every hidden board and validates all outcomes; the client
  // only draws and forwards moves. All three share the framed minigameScreen.
  var LINE_COLORS = ['#e34b5a', '#3d9bff', '#37c46b', '#f0b429'];
  var RPS_META = { ROCK: { icon: '✊', label: 'Rock' }, PAPER: { icon: '✋', label: 'Paper' }, SCISSORS: { icon: '✌️', label: 'Scissors' } };
  var mgLine = null;
  var mgRevealTimer = null;

  function renderMinigame() {
    showScreen('minigameScreen');
    var run = state.run, mg = run.minigame || {};
    $('mgIcon').textContent = mg.icon || '🧩';
    $('mgTitle').textContent = mg.title || 'Puzzle';
    $('mgPrompt').textContent = mg.prompt || '';
    $('mgGold').textContent = '🪙 ' + (run.gold || 0);
    $('mgStatus').textContent = '';
    var body = $('mgBody'); body.innerHTML = '';
    var actions = $('mgActions'); actions.innerHTML = '';
    if (mg.type === 'LINE') renderLine(mg, body, actions);
    else if (mg.type === 'RPS') renderRps(mg, body, actions);
    else if (mg.type === 'MATCH') renderMatch(mg, body, actions);
  }

  /** POSTs a puzzle move; re-renders if the game continues, else shows the outcome popup. */
  function minigameAction(path, extra) {
    if (state.busy) return; state.busy = true;
    var mg = (state.run && state.run.minigame) || {};
    var ctx = { source: 'cache', title: mg.title || 'Puzzle', icon: mg.icon || '🧩' };
    var body = { token: token() };
    if (extra) for (var k in extra) body[k] = extra[k];
    api(path, { method: 'POST', body: body })
      .then(function (run) {
        if (run.minigame) { state.run = run; renderRun(); }
        else applyInteractionResponse(run, ctx);
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- LINE (Flow-Free style connect) ----------------------------------
  function renderLine(mg, body, actions) {
    var n = mg.size || 5;
    mgLine = newLineState(mg, n);
    var grid = el('div', 'mg-line-grid');
    grid.style.setProperty('--n', n);
    grid.style.touchAction = 'none';
    mgLine.cellEls = [];
    for (var r = 0; r < n; r++) {
      var row = [];
      for (var c = 0; c < n; c++) {
        var cell = el('div', 'mg-cell');
        cell.dataset.r = r; cell.dataset.c = c;
        cell.appendChild(el('span', 'mg-dot'));
        grid.appendChild(cell);
        row.push(cell);
      }
      mgLine.cellEls.push(row);
    }
    grid.addEventListener('pointerdown', function (e) { lineDown(e, mgLine); });
    grid.addEventListener('pointermove', function (e) { lineMove(e, mgLine); });
    window.addEventListener('pointerup', lineUpHandler);
    body.appendChild(grid);
    body.appendChild(el('div', 'mg-note', 'Drag from a glowing rune to its twin. Paths can’t cross or reuse a tile.'));

    var solveBtn = el('button', 'siege-btn primary', 'Break the Seal ▸');
    solveBtn.addEventListener('click', function () { lineSubmit(mgLine); });
    var clearBtn = el('button', 'siege-btn', 'Clear');
    clearBtn.addEventListener('click', function () { renderMinigame(); });
    var giveBtn = el('button', 'siege-btn ghost', 'Give Up');
    giveBtn.addEventListener('click', function () { minigameAction('/api/siege/minigame/giveup'); });
    actions.appendChild(clearBtn);
    actions.appendChild(solveBtn);
    actions.appendChild(giveBtn);
    repaintLine(mgLine);
    updateLineStatus(mgLine);
  }

  function newLineState(mg, n) {
    var st = { n: n, colors: mg.colors, endpoints: mg.endpoints || [], paths: [], drawing: null, cellEls: [] };
    for (var i = 0; i < mg.colors; i++) st.paths.push([]);
    return st;
  }
  function lineUpHandler(e) { if (mgLine) lineUp(e, mgLine); }

  function lineCellFromEvent(e, st) {
    var node = document.elementFromPoint(e.clientX, e.clientY);
    while (node && !node.classList.contains('mg-cell')) node = node.parentNode;
    if (!node || node.dataset.r == null) return null;
    return [parseInt(node.dataset.r, 10), parseInt(node.dataset.c, 10)];
  }
  function lineEndpointAt(st, r, c) {
    for (var i = 0; i < st.endpoints.length; i++) {
      var ep = st.endpoints[i];
      if (ep.a[0] === r && ep.a[1] === c) return { color: ep.color, which: 'a' };
      if (ep.b[0] === r && ep.b[1] === c) return { color: ep.color, which: 'b' };
    }
    return null;
  }
  function lineIndexInPath(path, r, c) {
    for (var i = 0; i < path.length; i++) if (path[i][0] === r && path[i][1] === c) return i;
    return -1;
  }
  function linePathColorAt(st, r, c) {
    for (var col = 0; col < st.paths.length; col++) if (lineIndexInPath(st.paths[col], r, c) >= 0) return col;
    return -1;
  }
  function lineOccupant(st, r, c) {
    var ep = lineEndpointAt(st, r, c);
    if (ep) return { color: ep.color, endpoint: true };
    var pc = linePathColorAt(st, r, c);
    if (pc >= 0) return { color: pc, endpoint: false };
    return null;
  }

  function lineDown(e, st) {
    var cell = lineCellFromEvent(e, st); if (!cell) return;
    e.preventDefault();
    var r = cell[0], c = cell[1];
    var ep = lineEndpointAt(st, r, c);
    if (ep) {
      st.paths[ep.color] = [[r, c]];
      st.drawing = { color: ep.color };
    } else {
      var pc = linePathColorAt(st, r, c);
      if (pc < 0) return;
      var idx = lineIndexInPath(st.paths[pc], r, c);
      st.paths[pc] = st.paths[pc].slice(0, idx + 1);
      st.drawing = { color: pc };
    }
    repaintLine(st);
  }
  function lineMove(e, st) {
    if (!st.drawing) return;
    var cell = lineCellFromEvent(e, st); if (!cell) return;
    var r = cell[0], c = cell[1];
    var path = st.paths[st.drawing.color];
    var last = path[path.length - 1];
    if (last[0] === r && last[1] === c) return;
    e.preventDefault();
    if (path.length >= 2) {
      var prev = path[path.length - 2];
      if (prev[0] === r && prev[1] === c) { path.pop(); repaintLine(st); updateLineStatus(st); return; }
    }
    if (Math.abs(last[0] - r) + Math.abs(last[1] - c) !== 1) return;
    if (lineIndexInPath(path, r, c) >= 0) return;
    var occ = lineOccupant(st, r, c);
    if (occ) {
      if (occ.color !== st.drawing.color) return;         // another colour blocks
      if (occ.endpoint) {
        var start = path[0];
        if (start[0] === r && start[1] === c) return;     // can't loop to own start
        // Reaching the twin completes this colour immediately. Pointer drift
        // after the endpoint must not extend a valid path into another cell.
        path.push([r, c]);
        st.drawing = null;
        repaintLine(st); updateLineStatus(st); return;
      }
      return;
    }
    path.push([r, c]); repaintLine(st); updateLineStatus(st);
  }
  function lineUp(e, st) { st.drawing = null; repaintLine(st); updateLineStatus(st); }

  function repaintLine(st) {
    for (var r = 0; r < st.n; r++) {
      for (var c = 0; c < st.n; c++) {
        var cell = st.cellEls[r][c];
        var occ = lineOccupant(st, r, c);
        cell.className = 'mg-cell';
        var dot = cell.querySelector('.mg-dot');
        if (occ) {
          var color = LINE_COLORS[occ.color % LINE_COLORS.length];
          cell.style.background = occ.endpoint ? 'transparent' : hexAlpha(color, 0.4);
          if (occ.endpoint) { cell.classList.add('mg-ep'); dot.style.background = color; dot.style.opacity = '1'; }
          else { dot.style.opacity = '0'; }
        } else {
          cell.style.background = '';
          dot.style.opacity = '0';
        }
      }
    }
  }
  function lineConnected(st, color) {
    var path = st.paths[color];
    if (!path || path.length < 2) return false;
    var ep = null;
    for (var i = 0; i < st.endpoints.length; i++) if (st.endpoints[i].color === color) ep = st.endpoints[i];
    if (!ep) return false;
    var f = path[0], l = path[path.length - 1];
    var fa = f[0] === ep.a[0] && f[1] === ep.a[1], fb = f[0] === ep.b[0] && f[1] === ep.b[1];
    var la = l[0] === ep.a[0] && l[1] === ep.a[1], lb = l[0] === ep.b[0] && l[1] === ep.b[1];
    return (fa && lb) || (fb && la);
  }
  function updateLineStatus(st) {
    var done = 0;
    for (var col = 0; col < st.colors; col++) if (lineConnected(st, col)) done++;
    $('mgStatus').textContent = 'Runes linked: ' + done + ' / ' + st.colors;
  }
  function lineSubmit(st) {
    var payload = [];
    for (var col = 0; col < st.paths.length; col++) {
      if (st.paths[col] && st.paths[col].length) payload.push({ color: col, cells: st.paths[col] });
    }
    minigameAction('/api/siege/minigame/line', { paths: payload });
  }

  // ---- RPS (ro-sham-bo, best of three) ---------------------------------
  function renderRps(mg, body, actions) {
    $('mgStatus').textContent = 'You ' + (mg.playerWins || 0) + ' — ' + (mg.npcWins || 0) + ' NPC · Round ' +
      (Math.min((mg.round || 0) + 1, mg.bestOf || 3)) + ' of ' + (mg.bestOf || 3);
    if (mg.tell) {
      var meta = RPS_META[mg.tell] || { icon: '❔', label: mg.tell };
      var tell = el('div', 'mg-tell', 'Tell: their hand looks like <strong>' + meta.icon + ' ' + meta.label +
        '</strong> — but a tell lies about a third of the time.');
      body.appendChild(tell);
    }
    var row = el('div', 'mg-rps-row');
    (mg.throws || ['ROCK', 'PAPER', 'SCISSORS']).forEach(function (t) {
      var meta = RPS_META[t] || { icon: '❔', label: t };
      var btn = el('button', 'mg-rps-btn', '<span class="mg-rps-ic">' + meta.icon + '</span><span>' + meta.label + '</span>');
      btn.addEventListener('click', function () { minigameAction('/api/siege/minigame/rps', { choice: t }); });
      row.appendChild(btn);
    });
    body.appendChild(row);
    if (mg.log && mg.log.length) {
      var log = el('div', 'mg-log');
      mg.log.forEach(function (line) { log.appendChild(el('div', 'mg-log-line', esc(line))); });
      body.appendChild(log);
    }
  }

  // ---- MATCH (memory pairs) --------------------------------------------
  function renderMatch(mg, body, actions) {
    var flip = mg.flip;
    var resolving = flip && flip.b != null && !flip.matched;
    $('mgStatus').textContent = 'Pairs ' + (mg.pairsFound || 0) + '/' + (mg.totalPairs || 8) +
      ' · Misses ' + (mg.misses || 0) + '/' + (mg.maxMisses || 5);
    var grid = el('div', 'mg-match-grid');
    grid.style.setProperty('--n', mg.size || 4);
    (mg.cells || []).forEach(function (cell) {
      var tile = el('button', 'mg-tile');
      var sym = null;
      if (cell.matched) { tile.classList.add('matched', 'up'); sym = cell.symbol; }
      else if (flip && cell.index === flip.a) { tile.classList.add('up'); sym = flip.symbolA; }
      else if (flip && cell.index === flip.b) { tile.classList.add('up'); sym = flip.symbolB; }
      tile.textContent = sym || '';
      if (!cell.matched && !resolving && !(flip && cell.index === flip.a)) {
        tile.addEventListener('click', function () { matchTap(cell.index); });
      }
      grid.appendChild(tile);
    });
    body.appendChild(grid);
    body.appendChild(el('div', 'mg-note', 'Flip two tiles. A matching pair pays gold and stays up.'));
    if (resolving) {
      clearTimeout(mgRevealTimer);
      mgRevealTimer = setTimeout(function () {
        if (state.run && state.run.minigame && state.run.minigame.type === 'MATCH' && state.run.minigame.flip) {
          state.run.minigame.flip = null;
          renderMinigame();
        }
      }, 900);
    }
  }
  function matchTap(index) {
    if (state.busy) return;
    minigameAction('/api/siege/minigame/match', { a: index });
  }

  /** #rrggbb + alpha → rgba() string for translucent path fills. */
  function hexAlpha(hex, alpha) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  // ---- Inventory --------------------------------------------------------
  function openLegend() {
    var nodes = $('legendNodes');
    var emblems = NODE_LEGEND.map(function (row) {
      return '<div class="legend-row">' +
        '<span class="legend-mark" style="--node-tint:' + (NODE_TINT[row[0]] || '#8fa3bf') + '">' +
          pxIcon('node:' + row[0], NODE_ICON[row[0]] || '•') + '</span>' +
        '<span class="legend-copy"><b>' + esc(row[1]) + '</b><i>' + esc(row[2]) + '</i></span>' +
      '</div>';
    }).join('');
    // Most of the table is face-down, so its signs and rules come before the emblems.
    if (state.run && state.run.watcher) {
      emblems = SIGN_LEGEND.map(function (row) {
        return '<div class="legend-row"><span class="legend-mark is-sign" style="--node-tint:' + SIGN_TINT[row[0]] + '">' + window.SiegeBoard.signSvg(row[0]) + '</span>' +
          '<span class="legend-copy"><b>' + esc(row[1]) + '</b><i>' + esc(row[2]) + '</i></span></div>';
      }).join('') + MAP_RULE_LEGEND.map(function (row) {
        return '<div class="legend-row"><span class="legend-mark is-rule is-' + row[0] + '">' + (SFAB_ICON[row[0]] || '<i class="mw-seal"></i>') + '</span>' +
          '<span class="legend-copy"><b>' + esc(row[1]) + '</b><i>' + esc(row[2]) + '</i></span></div>';
      }).join('') + emblems;
    }
    nodes.innerHTML = emblems;
    $('legendStates').innerHTML = NODE_STATE_LEGEND.map(function (row) {
      return '<div class="legend-row">' +
        '<span class="legend-mark state-' + row[0] + '">' + (row[0] === 'cleared' ? '✓' : '●') + '</span>' +
        '<span class="legend-copy"><b>' + esc(row[1]) + '</b><i>' + esc(row[2]) + '</i></span>' +
      '</div>';
    }).join('');
    $('legendOverlay').classList.remove('hidden');
    if (siegeDetailSurface()) presentSiegeDetail('key');
  }

  function closeLegend() {
    $('legendOverlay').classList.add('hidden');
    if (sfab && sfab.detail === 'key') closeSiegeDetail(false);
  }

  function closeInventory() {
    $('invOverlay').classList.add('hidden');
    if (sfab && sfab.detail === 'bag') closeSiegeDetail(false);
  }

  function openInventory() {
    if (!state.run) return;
    state.knightSelectedItem = null;
    invSelectedItem = null;
    $('invOverlay').classList.remove('hidden');
    renderInventory();
    $('invOverlay').querySelector('.inv-body').scrollTop = 0;
    if (siegeDetailSurface()) presentSiegeDetail('bag');
  }
  function knightBagItems(run) { return run.knightBag || []; }
  function findKnightItem(run, itemId) {
    return knightBagItems(run).find(function (it) { return it.id === itemId; }) || null;
  }
  function inventoryItemTile(item, supply, selected) {
    var action = supply ? 'Use' : 'Equip';
    var b = el('button', 'inv-pack-item' + (selected ? ' sel' : ''),
      '<span class="inv-item-icon" aria-hidden="true">' + pxIcon('item:' + item.id, item.icon) + '</span>' +
      '<span class="inv-item-copy"><strong>' + esc(item.name) + '</strong><span>' + esc(item.effect || '') + '</span></span>' +
      '<span class="inv-item-action" aria-hidden="true">' + action + '</span>');
    b.type = 'button';
    b.setAttribute('aria-label', action + ' ' + item.name);
    if (item.effect) {
      b.querySelector('.inv-item-copy span').id = (supply ? 'invSupply-' : 'invGear-') + item.id;
      b.setAttribute('aria-describedby', b.querySelector('.inv-item-copy span').id);
    }
    b.setAttribute('aria-pressed', String(selected));
    b.dataset.itemId = item.id;
    b.addEventListener('click', function () {
      if (state.busy) return;
      state.knightSelectedItem = supply && !selected ? item.id : null;
      invSelectedItem = !supply && !selected ? item.id : null;
      renderInventory();
      if (!selected) {
        var target = $('invParty').querySelector('.inv-target-action');
        if (target) target.focus();
        else $('invCancel').focus();
      }
    });
    return b;
  }
  function inventoryMember(unit, isKnight, supply, gear) {
    var targetId = isKnight ? (unit.unitId || 'knight-unit') : unit.id;
    var canUse = knightTargetValid(supply, unit, isKnight);
    var canEquip = !isKnight && equipItemValid(gear, unit);
    var name = isKnight ? unit.name : partyDisplayName(unit);
    var action = canUse ? (supply.kind === 'REVIVE' ? 'Revive' : 'Heal') : canEquip ? 'Equip' : '';
    var hp = unit.hp == null || !unit.maxHp ? null : unit.hp + ' / ' + unit.maxHp + ' HP';
    var hpPercent = hp ? Math.max(0, Math.min(100, 100 * unit.hp / unit.maxHp)) : 0;
    var art = isKnight && /(?:^|\/)squire-bob(?:-full-card)?\.(?:png|webp)$/i.test(unit.artUrl || '')
      ? '/img/sprites/squire-bob/portrait.webp' : unit.artUrl;
    var portrait = art ? '<img ' + artImgAttrs(art, 160) + ' alt="">' : icon(unit.element);
    var row = el('div', 'inv-pack-member ' + elClass(unit.element) + sigilClass(unit) + (unit.alive === false ? ' is-fallen' : '') +
      (action ? ' is-ready' : (supply || gear ? ' is-unavailable' : '')),
      '<div class="inv-pack-unit"><span class="inv-pack-portrait" aria-hidden="true">' + portrait + '</span>' +
        '<span class="inv-pack-unit-copy"><strong>' + esc(name) + '</strong>' +
        '<span>' + (unit.alive === false ? 'Fallen' : hp ? esc(hp) : (isKnight ? 'SiegeKnight' : '')) + '</span>' +
        (hp ? '<span class="inv-pack-hp" aria-hidden="true"><i style="width:' + hpPercent + '%"></i></span>' : '') +
        '</span></div>');
    row.dataset.targetId = targetId;
    if (!isKnight) row.dataset.memberId = unit.id;
    if (action) {
      var target = el('button', 'inv-target-action', action);
      target.type = 'button';
      target.setAttribute('aria-label', action + ' ' + name);
      target.addEventListener('click', function () {
        if (canUse) useKnightItemFromMap(supply.id, targetId);
        else simplePostKeepInv('/api/siege/item/equip', { itemId: gear.id, memberId: targetId });
      });
      row.appendChild(target);
    } else if (!isKnight && unit.item) {
      var held = el('div', 'inv-pack-held',
        '<span class="inv-held-label" title="' + esc(unit.item.effect || '') + '">' +
        pxIcon('item:' + unit.item.id, unit.item.icon) + '<span>' + esc(unit.item.name) + '</span></span>');
      if (!supply && !gear) {
        var remove = el('button', 'inv-pack-remove', '×');
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Return ' + unit.item.name + ' from ' + name + ' to backpack');
        remove.title = 'Return to backpack';
        remove.addEventListener('click', function () { simplePostKeepInv('/api/siege/item/unequip', { memberId: unit.id }); });
        held.appendChild(remove);
      }
      row.appendChild(held);
    } else if (!supply && !gear) {
      row.appendChild(el('span', 'inv-pack-note', isKnight ? 'Expedition leader' : 'No gear equipped'));
    }
    return row;
  }
  function renderInventory() {
    var run = state.run;
    var supply = findKnightItem(run, state.knightSelectedItem);
    var gear = findInventoryItem(run, invSelectedItem);
    var selected = supply || gear;
    var knightBag = $('invKnightBag'), party = $('invParty'), backpack = $('invBag');
    knightBag.innerHTML = party.innerHTML = backpack.innerHTML = '';
    var supplies = knightBagItems(run), items = run.inventory || [];
    supplies.forEach(function (it) { knightBag.appendChild(inventoryItemTile(it, true, supply === it)); });
    items.forEach(function (it) { backpack.appendChild(inventoryItemTile(it, false, gear === it)); });
    if (!supplies.length) knightBag.appendChild(el('p', 'inv-pack-empty', 'No supplies left.'));
    if (!items.length) backpack.appendChild(el('p', 'inv-pack-empty', 'No gear packed. Look for loot at caches and caravans.'));
    $('invCount').textContent = items.length;
    if (run.knight && run.knight.hp != null) party.appendChild(inventoryMember(run.knight, true, supply, gear));
    menuParty(run).forEach(function (unit) { party.appendChild(inventoryMember(unit, false, supply, gear)); });
    $('invPrompt').classList.toggle('hidden', !selected);
    if (selected) {
      var hint = party.querySelector('.inv-target-action')
        ? (supply ? (supply.kind === 'REVIVE' ? 'Choose a fallen Siegeling.' : 'Choose an injured ally.') : 'Choose who should carry it.')
        : (supply ? (supply.kind === 'REVIVE' ? 'No Siegelings need reviving.' : 'No allies need healing.') : 'No Siegeling can use this gear right now.');
      $('invPromptIcon').innerHTML = pxIcon('item:' + selected.id, selected.icon);
      $('invPromptName').textContent = selected.name;
      $('invPromptHint').textContent = hint;
    }
  }
  function findInventoryItem(run, itemId) {
    return (run.inventory || []).find(function (it) { return it && it.id === itemId; }) || null;
  }
  function equipItemValid(item, member) {
    if (!item || !member || !member.alive) return false;
    if (item.kind === 'EVOLUTION') return !!member.hasEvolution;
    if (item.kind === 'EVOLUTION2') return !!member.hasStage3Evolution;
    return true;
  }
  function knightTargetValid(item, unit, isKnight) {
    if (!item || !unit) return false;
    if (item.kind === 'REVIVE') return !isKnight && !unit.alive;
    if (item.kind === 'HEAL') return unit.alive && unit.hp < unit.maxHp;
    return false;
  }
  function useKnightItemFromMap(itemId, targetId) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/knight/use', { method: 'POST', body: { token: token(), itemId: itemId, targetId: targetId } })
      .then(function (run) { state.knightSelectedItem = null; state.busy = false; state.run = run; renderInventory(); toast(run.lastReward || 'Item used.'); })
      .catch(function (e) { toast(e.message); state.busy = false; });
  }
  function useKnightItemInBattle(itemId, targetId) {
    if (state.busy) return;
    state.busy = true;
    syncBattleActionButtons();
    api('/api/siege/knight/use', { method: 'POST', body: { token: token(), itemId: itemId, targetId: targetId } })
      .then(function (run) { state.knightSelectedItem = null; state.busy = false; applyRun(run); if (run.lastReward) toast(run.lastReward); })
      .catch(function (e) { toast(e.message); state.busy = false; });
  }
  var invSelectedItem = null;
  function simplePostKeepInv(path, extra) {
    if (state.busy) return; state.busy = true;
    var body = { token: token() };
    if (extra) for (var k in extra) body[k] = extra[k];
    api(path, { method: 'POST', body: body })
      .then(function (run) {
        state.run = run;
        invSelectedItem = null;
        if (document.body.dataset.screen === 'mapScreen') {
          renderPartyStrip($('partyStrip'), displayParty(run), run.knight);
        }
        if (!$('invOverlay').classList.contains('hidden')) renderInventory();
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  /** Keep End Turn / Ultimate in sync with phase and in-flight work. Without
   *  this, taps during animations or API calls are silently ignored (busy) while
   *  the buttons still look active — which feels like a double-tap is required. */
  function syncBattleActionButtons() {
    var b = state.run && state.run.battle;
    if (!b) return;
    var over = b.phase === 'WON' || b.phase === 'LOST';
    var canAct = b.phase === 'PLAYER_INPUT' && !state.busy;
    var endBtn = $('endTurnBtn');
    if (endBtn) {
      endBtn.classList.toggle('hidden', over);
      // Deliberately NOT `disabled`: a disabled button swallows the tap
      // entirely, which is exactly what made ending a turn feel like it needed
      // two taps (the first landing during playback). The button stays live and
      // latches the intent instead — see endTurn().
      endBtn.disabled = false;
      endBtn.classList.toggle('is-waiting', !canAct && !over);
      endBtn.setAttribute('aria-disabled', canAct ? 'false' : 'true');
      if (canAct && state.pendingEndTurn) {
        state.pendingEndTurn = false;
        endBtn.classList.remove('is-queued');
        endTurn();
      }
    }
    var ult = $('knightUltBtn');
    if (ult) {
      ult.classList.toggle('hidden', over);
      ult.disabled = !(b.knight && b.knight.ultReady && canAct);
    }
    var flee = $('fleeBtn');
    if (flee) {
      // Only wild campaign fights can be run from; spars and trials are challenges taken on purpose.
      flee.classList.toggle('hidden', over || !campaignBattle || !state.run.canFlee);
      flee.disabled = !canAct;
    }
    var aimedCard = sfab && sfab.aimCardId && (b.hand || []).find(function (card) {
      return card.instanceId === sfab.aimCardId;
    });
    if (aimedCard) syncAimPlayButton(aimedCard, b);
  }

  // ---- battle stage ----------------------------------------------------
  var MAP_ASSET_V = '1';
  var LAND_LOCATION_ASSET_V = '1';
  var battleMapPreload = null;

  /** Deterministic index into a pool from a node id (stable across reloads). */
  function hashPick(id, n) {
    var x = (Number(id) || 0) * 2654435761;
    x = (x ^ (x >>> 16)) >>> 0;
    return n ? (x % n) : 0;
  }

  function mapUrl(id, orient) {
    return '/img/maps/' + id + '-' + orient + '.svg?v=' + MAP_ASSET_V;
  }

  function battleMapSpec(node) {
    var land = state.run && state.run.land;
    var kind = node && node.type === 'BOSS' ? 'boss' : node && node.type === 'ELITE' ? 'elite' : 'journey';
    var landUrl = landLocationUrl(land, kind);
    if (landUrl) {
      return { id: (land.id || 'land') + '-' + kind, landscape: landUrl + '?v=' + LAND_LOCATION_ASSET_V,
        portrait: landUrl + '?v=' + LAND_LOCATION_ASSET_V };
    }
    var id = battleMapId(node);
    return id ? { id: id, landscape: mapUrl(id, 'landscape'), portrait: mapUrl(id, 'portrait') } : null;
  }

  /** Resolve a node to one stable arena id, shared by paint and preload. */
  function battleMapId(node) {
    var catalogs = window.SIEGE_MAPS;
    if (!node || !catalogs) return null;
    var segment = Math.max(0, Math.min(2, Math.floor((node.row || 0) / 8)));
    if (node.type === 'BOSS') return (catalogs.boss || [])[segment] || null;
    var pool = (catalogs.bySegment || [])[segment] || [];
    return pool.length ? pool[hashPick(node.id, pool.length)] : null;
  }

  function clearBattleMap() {
    var stage = $('battleStage');
    if (stage) {
      stage.style.removeProperty('--map-landscape');
      stage.style.removeProperty('--map-portrait');
    }
    document.body.style.removeProperty('--map-landscape');
    delete document.body.dataset.battleMap;
    delete document.body.dataset.battleNode;
    if (battleMapPreload && battleMapPreload.parentNode) {
      battleMapPreload.parentNode.removeChild(battleMapPreload);
      battleMapPreload = null;
    }
  }

  /** Resolve and paint the illustrated battlefield for a map node. */
  function applyBattleMap(node) {
    var spec = battleMapSpec(node);
    if (!spec) { clearBattleMap(); return; }

    var stage = $('battleStage');
    if (!stage) return;
    stage.style.setProperty('--map-landscape', 'url("' + artCss(spec.landscape) + '")');
    stage.style.setProperty('--map-portrait', 'url("' + artCss(spec.portrait) + '")');
    // The portrait phone battle paints the landscape art on the page itself
    // (siege-fab.css), so it runs under the tracker, hand and dock too.
    document.body.style.setProperty('--map-landscape', 'url("' + artCss(spec.landscape) + '")');
    document.body.dataset.battleMap = spec.id;
    document.body.dataset.battleNode = node.type || '';
  }

  /** Preload the composition matching current orientation for an upcoming fight. */
  function preloadBattleMap(node) {
    if (typeof document === 'undefined') return;
    var spec = battleMapSpec(node);
    if (!spec) return;
    var land = matchMedia('(orientation: landscape)').matches;
    var href = land ? spec.landscape : spec.portrait;
    if (battleMapPreload && battleMapPreload.getAttribute('href') === href) return;
    if (battleMapPreload && battleMapPreload.parentNode) {
      battleMapPreload.parentNode.removeChild(battleMapPreload);
    }
    battleMapPreload = document.createElement('link');
    battleMapPreload.rel = 'preload';
    battleMapPreload.as = 'image';
    battleMapPreload.href = href;
    document.head.appendChild(battleMapPreload);
  }

  /**
   * The boss's one line as its fight opens, as a beat of the playback: after the round banner
   * and before the first blow, in the banner's own box, so the two can never share the screen.
   * Coming back to a fight already under way, it has been said.
   */
  var bossSpoke = '';
  function withBossLine(events, run) {
    var b = run.battle, foe = b && b.nodeType === 'BOSS' && b.roundNumber <= 1 && (b.enemies || []).find(function (u) { return u.leader; });
    var key = foe && run.token + ':' + run.currentNodeId;
    var line = foe && bossSpoke !== key && window.SiegeBoard.fightLine(foe.name);
    var at = events.findIndex(function (ev) { return ev && ev.type === 'round'; });
    if (!line || at < 0) return events;
    bossSpoke = key;
    return events.slice(0, at + 1).concat({ type: 'bossLine', name: foe.name, text: line }, events.slice(at + 1));
  }

  function showBossLine(ev) {
    var banner = $('actionBanner');
    showBanner('', 'is-boss');
    banner.innerHTML = '<b>' + esc(ev.name) + '</b>' + esc(ev.text);
    clearTimeout(showBanner._h);
    showBanner._h = setTimeout(hideBanner, BOSS_LINE_MS - 150);
    // It is taller than a move's banner, so it looks for the nearest height clear of every plate.
    var stage = $('battleStage').getBoundingClientRect(), w = banner.offsetWidth, h = banner.offsetHeight;
    var taken = Array.prototype.map.call(document.querySelectorAll('#battleStage .sp-plate, #battleStage .sp-mask, #handRow .hand-card'), function (n) { return n.getBoundingClientRect(); })
      .filter(function (r) { return r.right > stage.left + (stage.width - w) / 2 - 4 && r.left < stage.left + (stage.width + w) / 2 + 4; });
    var want = stage.height * 0.42;
    for (var off = 0; off < stage.height / 2; off += 4) {
      var y = [want - off, want + off].find(function (mid) {
        var top = stage.top + mid - h / 2 - 3, bottom = top + h + 6;
        return top >= stage.top && !taken.some(function (r) { return r.bottom > top && r.top < bottom; });
      });
      if (y != null) { banner.style.top = y.toFixed(0) + 'px'; return; }
    }
  }

  function renderBattle() {
    showScreen('battleScreen');
    var b = state.run.battle;
    if (!b) { renderMap(); return; }
    renderSparCoach(b);

    var node = (state.run.map || []).find(function (n) { return n.id === state.run.currentNodeId; });
    applyBattleMap(node);

    renderKnightPlate(b);
    renderSpeedTrack(b);
    renderSpriteLine($('enemyRow'), b.enemies, 'enemy', b);
    renderSpriteLine($('allyRow'), b.allies, 'ally', b);

    // log ticker (tap to expand the full turn ledger)
    var log = $('battleLog'); log.innerHTML = '';
    (b.log || []).slice(-2).reverse().forEach(function (line) { if (line) log.appendChild(el('div', 'lg', esc(line))); });
    log.appendChild(el('div', 'lg-more', '☰ ledger'));
    if (!$('ledgerPanel').classList.contains('hidden')) renderLedger(b);

    // hud
    var ap = $('apDisplay'); ap.innerHTML = '<span class="ap-label">AP</span>';
    // A GAIN_AP card can push the pool past its per-turn size, so the row grows
    // to whatever is actually held — otherwise the extra points are invisible.
    var apPipCount = Math.max(b.maxActionPoints || 5, b.actionPoints || 0);
    for (var i = 0; i < apPipCount; i++) {
      ap.appendChild(el('span', 'ap-pip' + (i < b.actionPoints ? ' full' : '') +
        (i >= (b.maxActionPoints || 5) ? ' bonus' : '')));
    }
    // Past 5 pips the row runs off a portrait phone, so the CSS swaps it for this
    // single orb + count. The pips stay in the DOM: the refill and gain
    // animations index into them, and wider layouts still show the full row.
    var apHeld = b.actionPoints || 0;
    ap.setAttribute('aria-label', apHeld + ' of ' + (b.maxActionPoints || 5) + ' AP');
    ap.appendChild(el('span', 'ap-count' + (apHeld > (b.maxActionPoints || 5) ? ' bonus' : ''),
      '<span class="ap-count-orb">⚡</span><b>' + apHeld + '</b>'));
    ap.classList.toggle('ap-many', apPipCount > 5);
    $('deckCounts').textContent = '🃏' + b.deckCount + ' · ✋' + b.hand.length + ' · 🗑' + b.discardCount;

    var over = b.phase === 'WON' || b.phase === 'LOST';
    syncBattleActionButtons();
    syncApFit();

    if (!state.deferBattleHandRender) renderHand(b, over);
    // The sheet mirrors the hand, so it has to follow every draw/play/end turn
    // — and it must not outlive the battle it belongs to.
    if (!$('handSheet').classList.contains('hidden')) toggleHandSheet(!over);
    updateHint(b, over);
    renderSiegeFabBattle(b, over);
    // After the dock is set up (it decides whether this is the phone layout).
    fitSiegeBattleHeight();
    layoutHandFan();
    fitPlayCards($('handRow'));
  }

  // ---- expandable turn ledger --------------------------------------------
  function toggleLedger(open) {
    if (open && siegeFabActive() && siegeFabScreen() === 'battleScreen' && state.run && state.run.battle) {
      openBattleTrayPage('ledger');
      return;
    }
    var panel = $('ledgerPanel');
    panel.classList.toggle('hidden', !open);
    if (open && state.run && state.run.battle) renderLedger(state.run.battle);
  }

  /** Every action of the battle, grouped by round, with the card behind it. */
  function renderLedger(b) {
    var body = $('ledgerBody'); body.innerHTML = '';
    var entries = b.turnLog || [];
    var over = b.phase === 'WON' || b.phase === 'LOST';
    var title = $('ledgerTitle');
    if (title) title.textContent = over ? 'Battle Recap' : 'Turn ledger';
    if (over) body.insertAdjacentHTML('beforeend', battleRecapSummaryHtml(b));
    if (!entries.length) { body.appendChild(el('div', 'ledger-empty', 'No actions yet.')); return; }
    var lastRound = null;
    entries.forEach(function (e) {
      if (e.round !== lastRound) {
        lastRound = e.round;
        body.appendChild(el('div', 'ledger-round', '— Round ' + e.round + ' —'));
      }
      var costChip = e.cost >= 0 ? '<span class="ledger-cost">' + e.cost + ' AP</span>' : '';
      // Actor and card are look-up handles, not just labels: a ledger row is
      // often the first place a player meets a card, so both open their detail.
      var actorUnit = e.actor ? ledgerUnit(b, e.actor) : null;
      var cardSpec = e.card ? ledgerSpec(b, e.card, e.actor) : null;
      var actorTag = actorUnit ? 'button' : 'span';
      var cardChip = e.card
        ? '<' + (cardSpec ? 'button' : 'span') + ' class="ledger-card' + (cardSpec ? ' tappable' : '') + '"'
          + (cardSpec ? ' type="button"' : '') + '>🃏 ' + esc(e.card) + '</' + (cardSpec ? 'button' : 'span') + '>'
        : '';
      var row = el('div', 'ledger-row ' + (e.side || 'sys'),
        '<' + actorTag + ' class="ledger-actor' + (actorUnit ? ' tappable' : '') + '"'
        + (actorUnit ? ' type="button"' : '') + '>' + esc(e.actor || '') + '</' + actorTag + '>'
        + cardChip + costChip +
        '<span class="ledger-text">' + esc(e.text || '') + '</span>' + ledgerTally(e));
      if (actorUnit) {
        row.querySelector('.ledger-actor').addEventListener('click', function () {
          if (actorUnit.knight) showKnightSheet(); else showBattleUnitDetails(actorUnit);
        });
      }
      if (cardSpec) {
        row.querySelector('.ledger-card').addEventListener('click', function () {
          showCardDetails(cardSpec, e.actor);
        });
      }
      body.appendChild(row);
    });
    // Mid-fight the newest action matters; the recap reads from its totals down.
    body.scrollTop = over ? 0 : body.scrollHeight;
  }

  /** The combatant a ledger row's actor name refers to, or null for a system step. */
  function ledgerUnit(b, name) {
    if (!name) return null;
    if (b.knight && b.knight.name === name) return { knight: true };
    var all = (b.allies || []).concat(b.enemies || []);
    return all.find(function (u) { return u.name === name; }) || null;
  }

  /**
   * The card behind a ledger row. The ledger only carries the printed name, so
   * it is matched against everything the client already holds a spec for —
   * the actor's own kit first, so a name two units share resolves to the one
   * that actually played it.
   */
  function ledgerSpec(b, cardName, actorName) {
    var pools = [];
    var unit = ledgerUnit(b, actorName);
    if (unit && unit.knight) pools.push(knightKit(b));
    else if (unit) {
      pools.push(unit.abilities || []);
      var member = ((state.run && state.run.party) || []).find(function (p) { return p.id === unit.id; });
      if (member) pools.push(member.cards || []);
    }
    pools.push(b.hand || [], b.deck || [], b.discard || []);
    (b.enemies || []).forEach(function (foe) { pools.push(foe.abilities || []); });
    ((state.run && state.run.party) || []).forEach(function (p) { pools.push(p.cards || []); });
    for (var i = 0; i < pools.length; i++) {
      var hit = (pools[i] || []).find(function (c) { return c && c.name === cardName; });
      if (hit) return hit;
    }
    return null;
  }

  /** One card, opened from wherever its name appears. */
  function showCardDetails(spec, ownerName, currentMoves) {
    var bits = [];
    if (spec.actionCost != null && spec.actionCost >= 0) bits.push(spec.actionCost + ' AP');
    if (ownerName) bits.push(ownerName);
    showUnitModal({
      name: spec.name, element: spec.element,
      subtitle: 'Card' + (bits.length ? ' · ' + bits.join(' · ') : ''),
      currentMoves: currentMoves,
      cards: [spec]
    });
  }

  /** What the action actually did — totalled server-side across all its targets. */
  function ledgerTally(e) {
    var out = '';
    if (e.dmg > 0) out += '<span class="ledger-amt dmg">\u2694 ' + e.dmg + '</span>';
    if (e.heal > 0) out += '<span class="ledger-amt heal">\u2764 +' + e.heal + '</span>';
    if (e.shield > 0) out += '<span class="ledger-amt shield">\u25C7 ' + e.shield + '</span>';
    if (e.ko > 0) out += '<span class="ledger-amt ko">\u2620 KO' + (e.ko > 1 ? ' \u00D7' + e.ko : '') + '</span>';
    return out;
  }

  /**
   * Once the fight is decided the speed race means nothing, so the top tray
   * turns into the result's message: the XP Claim Rewards will award (with
   * killing-blow bonuses and level-ups called out), or after a defeat what
   * happens next. It keeps the race's height, so the arena does not jump.
   */
  function renderResultTray(host, b) {
    if (!host.classList.contains('is-result')) {
      var h = host.offsetHeight;
      if (h && !siegeFabActive()) host.style.minHeight = h + 'px';
      host.classList.add('is-result');
    }
    host.innerHTML = '';
    host.appendChild(el('div', 'track-round', 'R' + (b.roundNumber || 1)));
    var msg = el('div', 'track-result');
    host.appendChild(msg);
    if (b.phase === 'LOST') {
      msg.classList.add('lose');
      msg.appendChild(el('div', 'track-result-head', '<span><b>Defeat</b> \u00B7 the expedition ends here</span>'));
      msg.appendChild(el('div', 'track-result-line', 'End Expedition to see what this run earned.'));
      return;
    }
    var preview = b.xpPreview;
    var units = preview && Array.isArray(preview.units) ? preview.units : [];
    if (campaignBattle || !units.length) {
      msg.appendChild(el('div', 'track-result-head', '<span><b>Victory</b> \u00B7 XP and spoils are waiting</span>'));
      return;
    }
    var leveled = units.filter(function (u) { return u.leveledUp; });
    var head = '<span><b>+' + (preview.baseXp || 0) + ' XP</b> each</span>';
    if (leveled.length === 1) {
      head += '<span class="track-result-alert">\u2B50 ' + esc(leveled[0].name) + ' reaches Lv ' + leveled[0].levelAfter + '</span>';
    } else if (leveled.length > 1) {
      head += '<span class="track-result-alert">\u2B50 ' + leveled.length + ' level-ups</span>';
    }
    msg.appendChild(el('div', 'track-result-head', head));
    var row = el('div', 'track-result-units');
    var all = (b.allies || []).concat(b.knight ? [b.knight] : []);
    units.forEach(function (u) {
      var unit = all.find(function (a) { return a && a.id === u.id; }) || (u.kind === 'KNIGHT' ? b.knight : null);
      var chip = el('span', 'track-xp-chip' + (u.leveledUp ? ' is-level' : '') + (u.killCount ? ' has-ko' : ''));
      chip.title = u.name + ': +' + u.xpGained + ' XP' + (u.killCount ? ' (' + u.killCount + ' killing blow' + (u.killCount === 1 ? '' : 's') + ')' : '') +
        (u.leveledUp ? ', Lv ' + u.levelBefore + ' \u2192 ' + u.levelAfter : '');
      var art = unit && unit.artUrl
        ? '<span class="track-xp-art" style="background-image:url(&quot;' + esc(String(unit.artUrl).replace(/"/g, '%22')) + '&quot;)"></span>'
        : '<span class="track-xp-art ' + elClass(unit && unit.element) + '">' + icon(unit && unit.element) + '</span>';
      chip.innerHTML = art + '<b>+' + u.xpGained + '</b>' +
        (u.killCount ? '<span class="track-xp-ko">KO</span>' : '') +
        (u.leveledUp ? '<span class="track-xp-lv">Lv ' + u.levelAfter + '</span>' : '');
      row.appendChild(chip);
    });
    msg.appendChild(row);
  }

  function renderKnightPlate(b) {
    var host = $('knightPlate');
    var k = heldVitals(b.knight);
    if (!k || k.hp == null) { host.classList.add('hidden'); return; }
    host.classList.remove('hidden');
    host.className = 'knight-plate ' + elClass(k.element) + (k.hp <= 0 ? ' dead' : '');
    var pct = Math.max(0, Math.round(100 * k.hp / Math.max(1, k.maxHp)));
    var chargePct = Math.min(100, Math.round(100 * k.charge / Math.max(1, k.ultCost)));
    var bagHtml = '';
    var bagItems = knightBagItems(state.run);
    if (bagItems.length && b.phase === 'PLAYER_INPUT') {
      bagHtml = '<div class="knight-bag-row">';
      bagItems.forEach(function (it) {
        bagHtml += '<button type="button" class="knight-bag-btn' + (state.knightSelectedItem === it.id ? ' sel' : '') +
          '" data-item-id="' + esc(it.id) + '" title="' + esc(it.effect) + '">' + pxIcon('item:' + it.id, it.icon) + ' ' + esc(it.name) + '</button>';
      });
      bagHtml += '</div>';
    }
    host.innerHTML =
      '<div class="kp-head"><span class="kp-name">🛡️ ' + esc(k.name) + '</span>' +
      '<span class="kp-hp">' + k.hp + '/' + k.maxHp + '</span></div>' +
      '<div class="kp-hpbar"><div class="kp-hpfill" style="width:' + pct + '%"></div></div>' +
      '<div class="kp-chargebar" title="Knight Ultimate Charge"><div class="kp-chargefill" style="width:' + chargePct + '%"></div>' +
      '<span class="kp-chargetext">⚡ ' + k.charge + '/' + k.ultCost + '</span></div>' +
      bagHtml;
    host.querySelectorAll('.knight-bag-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-item-id');
        state.knightSelectedItem = (state.knightSelectedItem === id ? null : id);
        renderBattle();
      });
    });
    // The plate is the only place the knight's passive and Ultimate are
    // written down, so tapping it (name, HP, charge bar — anywhere but the
    // item buttons, which stop the event) opens the full sheet.
    host.setAttribute('role', 'button');
    host.setAttribute('tabindex', '0');
    host.title = 'Tap for your SiegeKnight\'s passive and Ultimate';
    if (host.dataset.sheetBound !== '1') {
      host.dataset.sheetBound = '1';
      host.addEventListener('click', showKnightSheet);
      host.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showKnightSheet(); }
      });
    }
    var ult = $('knightUltBtn');
    ult.classList.toggle('hidden', b.phase === 'WON' || b.phase === 'LOST');
    ult.textContent = k.ultReady ? '⚡ ULT!' : '⚡' + k.charge + '/' + k.ultCost;
    // The Ultimate differs per leadership class, so the button has to say what
    // 20 Charge actually buys before the player spends it.
    ult.title = (k.ultimateName || 'Knight Ultimate') + (k.ultimateDesc ? ' — ' + k.ultimateDesc : '');
  }

  /** Every card the knight owns, wherever it currently sits — the sheet is a
   *  reference for the whole class kit, not just what is in hand right now. */
  function knightKit(b) {
    var seen = {}, out = [];
    ['hand', 'deck', 'discard'].forEach(function (pile) {
      (b[pile] || []).forEach(function (card) {
        // Knight-owned cards carry the knight's *owner* prefix, which is not
        // the combatant id the HUD knows him by.
        if (String(card.ownerId).indexOf('knight-') !== 0) return;
        if (seen[card.name]) return;
        seen[card.name] = 1;
        out.push(card);
      });
    });
    return out;
  }

  function showKnightSheet() {
    var b = state.run && state.run.battle;
    var k = b && heldVitals(b.knight);
    if (!k) return;
    var effects = [];
    if (k.passiveName || k.passive) {
      effects.push({
        icon: '🛡️', label: k.passiveName || 'Passive',
        detail: k.passive || '', negative: false
      });
    }
    if (k.ultimateName) {
      effects.push({
        icon: '⚡', label: k.ultimateName + ' — ' + k.charge + '/' + k.ultCost + ' Charge',
        detail: (k.ultimateDesc || '') + (k.ultReady ? ' · Ready now.' : ''), negative: false
      });
    }
    showUnitModal({
      name: k.name,
      element: k.element,
      artUrl: k.artUrl,
      subtitle: 'SiegeKnight' + (k.level ? ' · Lv' + k.level : '') +
        ' · ' + k.hp + '/' + k.maxHp + ' HP',
      effects: effects,
      cards: knightKit(b).map(function (card) {
        return {
          name: card.name, element: card.element, effect: card.effect, value: card.value,
          actionCost: card.actionCost, description: card.description,
          durationRounds: card.durationRounds,
          status: card.status, statusChance: card.statusChance
        };
      })
    });
  }

  /** Speed race track: both teams' units race along a line; leader acts first. */
  function renderSpeedTrack(b) {
    var host = $('speedTrack');
    if (b.phase === 'WON' || b.phase === 'LOST') { renderResultTray(host, b); return; }
    if (host.classList.contains('is-result')) {
      host.classList.remove('is-result');
      host.style.minHeight = '';
    }
    host.innerHTML = '';
    var max = Math.max(b.playerSpeed || 0, b.enemySpeed || 0, 1);
    host.appendChild(el('div', 'track-round', 'R' + b.roundNumber));

    var lanes = el('div', 'track-lanes');
    [{ side: 'you', label: 'YOU', total: b.playerSpeed, units: b.allies, first: b.playerActsFirst },
     { side: 'them', label: 'FOE', total: b.enemySpeed, units: b.enemies, first: !b.playerActsFirst }]
      .forEach(function (lane) {
        var row = el('div', 'track-lane ' + lane.side + (lane.first ? ' leads' : ''));
        var bar = el('div', 'lane-bar');
        // Positions are fractions of the bar's inner run (see .lane-bar's
        // --runner-r in adventure.css), so the leader's token ends flush with the
        // bar instead of hanging half past it into the Advantage queue.
        bar.appendChild(el('div', 'lane-fill', ''));
        bar.lastChild.style.setProperty('--f', Math.min(1, (lane.total || 0) / max).toFixed(4));
        // runners: each living unit at its cumulative speed position —
        // shown with its overlay art cutout (element icon as fallback).
        var cum = 0;
        (lane.units || []).forEach(function (u) {
          if (!u.alive) return;
          cum += (u.effectiveSpeed != null ? u.effectiveSpeed : u.speed) || 0;
          var runner, art = heldArtUrl(u);
          if (art) {
            runner = el('span', 'lane-runner img ' + elClass(u.element), '');
            runner.style.backgroundImage = 'url("' + String(art).replace(/"/g, '%22') + '")';
          } else {
            runner = el('span', 'lane-runner ' + elClass(u.element), icon(u.element));
          }
          runner.style.setProperty('--f', Math.min(1, cum / max).toFixed(4));
          runner.title = u.name + ' ⚡' + (u.effectiveSpeed != null ? u.effectiveSpeed : u.speed);
          bar.appendChild(runner);
        });
        if (lane.first) bar.appendChild(el('span', 'lane-flag', '🏁'));
        row.appendChild(el('span', 'lane-label', lane.label + ' <b>' + lane.total + '</b>'));
        row.appendChild(bar);
        lanes.appendChild(row);
      });
    host.appendChild(lanes);
    var advantage = el('div', 'advantage-lane');
    advantage.appendChild(el('span', 'advantage-label', 'ADV'));
    var queue = el('div', 'advantage-queue');
    (b.advantageOrder || []).forEach(function (u, index) {
      var holder = u.id === b.advantageHolderId;
      var chip = el('span', 'advantage-chip ' + elClass(u.element) +
        (holder ? ' holder' : '') + (u.alive ? '' : ' fallen') +
        (u.side === 'PLAYER' ? ' you' : ' them'));
      chip.setAttribute('aria-label', (holder ? 'Current Advantage holder: ' : '') +
        u.name + ', Speed ' + u.effectiveSpeed + ', ' + (u.side === 'PLAYER' ? 'your team' : 'enemy team'));
      chip.title = (index + 1) + '. ' + u.name + ' · Speed ' + u.effectiveSpeed;
      var art = heldArtUrl(u);
      if (art) chip.style.backgroundImage = 'url("' + String(art).replace(/"/g, '%22') + '")';
      else chip.textContent = icon(u.element);
      queue.appendChild(chip);
      if (index < b.advantageOrder.length - 1) queue.appendChild(el('span', 'advantage-arrow', '›'));
    });
    advantage.appendChild(queue);
    host.appendChild(advantage);
    host.appendChild(el('div', 'track-first ' + (b.playerActsFirst ? 'you' : 'them'),
      b.playerActsFirst ? 'You act first' : 'Enemy first'));
  }

  /** A foe that is stunned skips its action, so its telegraph is not a threat. */
  function isStunned(u) {
    return (u.statuses || []).indexOf('STUN') >= 0;
  }


  /**
   * The notches an enemy attack is actually aimed at. Recomputed from the foes
   * on screen rather than taken from the server's list alone, so the ring
   * matches the plates beside it — the same parity rule the placement preview
   * follows. Falls back to the server's list for a payload with no intents.
   */
  function threatenedNotches(b) {
    var foes = b.enemies || [];
    var live = foes.filter(function (f) { return f.alive && f.intent; });
    if (!live.length) return { positions: b.targetedPositions || [], sweep: !!b.sweepIncoming };
    var positions = [], sweep = false;
    live.forEach(function (f) {
      if (isStunned(f) || f.intent.effect !== 'DAMAGE') return;
      if (f.intent.sweep) sweep = true;
      else if (f.intent.position >= 0 && positions.indexOf(f.intent.position) < 0) positions.push(f.intent.position);
    });
    return { positions: positions, sweep: sweep };
  }

  // ---- animated battle sprites (test) ------------------------------------
  /*
   * Frame-strip sprites: each pose is one 4-frame horizontal .webp strip, every
   * strip sharing one cell size with the feet on the same baseline, so poses can
   * swap mid-animation without the unit jumping. adventure.css steps through the
   * strip and picks the pose from the classes the event playback already puts
   * on .sprite (hurt, dead, ...), so a static-art Siegeling is unaffected.
   */
  // Sheets and card mapping live in js/siege-sprites.js (shared with the hub).
  var ANIM_SPRITES = (window.SiegeSprites && window.SiegeSprites.sheets) || {};
  var ANIM_BODY = 0.9;
  var ANIM_POSES = ['idle', 'walk', 'attack', 'cheer', 'hurt', 'fainted'];
  var ANIM_SPRITE_CARDS = (window.SiegeSprites && window.SiegeSprites.cards) || {};
  /*
   * ?spriteTest=<sheet> (e.g. squirebud) dresses every ally in that sheet so it can be tried in a
   * real run before it is assigned to a card; ?spriteTest=off clears it. It is
   * remembered per tab because the page keeps no query string across a run.
   */
  var animSpriteTest = (function () {
    var key = 'siegeSpriteTest', v = null;
    try {
      var q = new URLSearchParams(location.search).get('spriteTest');
      if (q === 'off') sessionStorage.removeItem(key);
      else if (q && ANIM_SPRITES[q]) sessionStorage.setItem(key, q);
      v = sessionStorage.getItem(key);
    } catch (e) { /* storage blocked: the test switch just does not stick */ }
    return v && ANIM_SPRITES[v] ? v : null;
  })();
  // When each unit's faint began, so a re-render picks the fall up where it was
  // (or holds the last frame) instead of dropping the unit again.
  var animFainted = {}, FAINT_MS = 700;
  // A fresh battle walks the allies in; re-renders inside the window keep walking.
  var animWalkNode = null, animWalkUntil = 0;

  function animSpriteFor(u, side) {
    var key = (side === 'ally' && animSpriteTest) ||
      (u.displayCardId && ANIM_SPRITE_CARDS[u.displayCardId]);
    return key ? ANIM_SPRITES[key] : null;
  }

  /*
   * Poses are CSS backgrounds, which the browser only fetches once a rule uses
   * them: the first hit asked for the hurt strip at the moment of impact and the
   * unit was invisible until it arrived. So every strip is loaded and decoded up
   * front, and its --sa-<pose> is only set once it can be painted; until then
   * adventure.css shows idle. The images are kept so the decode is not dropped.
   */
  var animPoseLoads = {};
  function setAnimPose(node, sheet, pose) {
    node.style.setProperty('--sa-' + pose, 'url(' + sheet.dir + pose + '.webp)');
    node.style.setProperty('--sa-' + pose + '-n', sheet.frames[pose]);
  }
  function readyAnimPose(sheet, pose) {
    var src = sheet.dir + pose + '.webp';
    var load = animPoseLoads[src];
    if (load) return load.ready;
    load = animPoseLoads[src] = { ready: false, img: new Image() };
    function ready() {
      load.ready = true;
      // Units already on the field were drawn without this pose.
      Array.prototype.forEach.call(document.querySelectorAll('.sp-anim[data-sheet="' + sheet.dir + '"]'),
        function (node) { setAnimPose(node, sheet, pose); });
    }
    load.img.onload = function () {
      if (load.img.decode) load.img.decode().then(ready, ready); else ready();
    };
    // Forgotten on failure, so the next render tries again.
    load.img.onerror = function () { delete animPoseLoads[src]; };
    load.img.src = src;
    return false;
  }

  function animSpriteHtml(sheet) {
    var vars = ANIM_POSES.filter(function (pose) {
      return readyAnimPose(sheet, pose) || pose === 'idle';
    }).map(function (pose) {
      return '--sa-' + pose + ':url(' + sheet.dir + pose + '.webp);--sa-' + pose + '-n:' + sheet.frames[pose];
    }).join(';');
    // The body stands at ANIM_BODY of the art box, leaving headroom under the plate.
    // bodyScale evens out round and slim bodies within a size band (siege-sprites.js).
    var cellPct = 100 * ANIM_BODY * window.SiegeSprites.bodyScale(sheet) / sheet.fit;
    return '<div class="sp-art sp-anim-wrap"><div class="sp-anim" data-sheet="' + sheet.dir + '" style="' + vars +
      ';aspect-ratio:' + sheet.w + '/' + sheet.h + ';height:' + cellPct.toFixed(1) + '%' +
      ';bottom:' + (-cellPct * (sheet.base || 0)).toFixed(1) + '%"' +
      ' aria-hidden="true"><i class="sp-anim-strip"></i></div></div>';
  }

  function renderSpriteLine(host, units, side, b) {
    host.innerHTML = '';
    if (state.heldPlaces && side === 'ally') {
      units = units.slice().sort(function (x, y) { return heldPlace(x) - heldPlace(y); });
    }
    var threat = threatenedNotches(b);
    if (side === 'ally' && state.run.currentNodeId !== animWalkNode) {
      animWalkNode = state.run.currentNodeId;
      animWalkUntil = Date.now() + 1300;
    }
    var targeted = threat.positions;
    units.forEach(function (raw, idx) {
      // While events are playing, HP/shield read from the pre-turn snapshot;
      // each event steps its own targets forward as its effect lands.
      var u = heldVitals(heldForm(raw));
      // The foes' telegraphs are already the post-turn ones, so the ring follows
      // the live notch; only the number under the unit waits for the swap.
      var isThreatened = side === 'ally' && u.alive &&
        (targeted.indexOf(raw.position) >= 0 || threat.sweep);
      var place = heldPlace(raw);
      // Encounters are squads of 2–3; the boss/elite its minions escort is badged
      // so the headline foe reads apart from them. Height stays the authored size
      // band below — a leader is already drawn from a later evolution stage.
      var isMerc = /\s\(Merc\)$/.test(u.name || '');
      var sp = el('div', 'sprite ' + side + ' ' + elClass(u.element) +
        (u.alive ? '' : ' dead') + (u.id === b.leadId ? ' lead' : '') +
        (u.id === b.advantageHolderId ? ' advantage-holder' : '') +
        (side === 'enemy' && u.leader ? ' leader' : '') +
        (isMerc ? ' merc' : '') +
        (isThreatened ? ' threatened' : ''));
      sp.dataset.id = u.id; sp.dataset.side = u.side;
      // A skin also colours the name, matching the card's finish name colours.
      var skin = side === 'ally' && u.artUrl ? spriteFinishFor(u.displayCardId) : 'NONE';
      if (skin !== 'NONE' && skin !== 'SP') sp.classList.add('finish-text-' + skin.toLowerCase());
      sp.style.setProperty('--idle-delay', (idx * 0.45) + 's');
      // Physical size is the card's authored band (SiegeService#sizeBandOf), the same
      // field keep.js sizes residents by — adventure.css maps it to --sprite-scale.
      // Deriving it here from evolution depth is what made a stage-3 boss and a rented
      // stage-3 merc stand as short as a starter.
      if (u.size) sp.dataset.size = u.size;
      var pct = Math.max(0, Math.round(100 * u.hp / Math.max(1, u.maxHp)));
      var shield = u.shield > 0 ? '<span class="sp-shield">🛡' + u.shield + '</span>' : '';
      // Buffs from cards run a clock now, so the badge carries the rounds left.
      // The battle-long slice (knight passive, carried item) has no countdown and
      // prints bare, which is how the player tells the two apart at a glance.
      var buff = u.attackBuff > 0
        ? '<span class="sp-buff">⚔+' + u.attackBuff + buffClock(u.attackBuffRounds) + '</span>' : '';
      var spdBuff = Number(u.speedBuffTimed) > 0
        ? '<span class="sp-buff sp-buff-spd">⚡+' + u.speedBuffTimed + buffClock(u.speedBuffRounds) + '</span>' : '';
      var statusChips = (u.statuses || []).map(function (s) {
        var meta = STATUS_META[s];
        if (!meta) return '';
        var tip = meta.tip ? (meta.label + ' — ' + meta.tip) : meta.label;
        return '<span class="sp-status st-' + s + '" title="' + tip + '">' + meta.icon + '</span>';
      }).join('');
      var finish = side === 'ally' && u.artUrl ? spriteFinishFor(u.displayCardId) : 'NONE';
      var body;
      var animSheet = animSpriteFor(u, side);
      if (animSheet) {
        body = animSpriteHtml(animSheet);
        sp.classList.add('has-anim');
        if (!u.alive) {
          var fallen = Date.now() - (animFainted[u.id] || Date.now());
          if (fallen >= FAINT_MS) sp.classList.add('faint-held');
          else sp.style.setProperty('--faint-delay', -fallen + 'ms');
          animFainted[u.id] = animFainted[u.id] || Date.now();
        } else {
          delete animFainted[u.id];
          if (side === 'ally' && Date.now() < animWalkUntil) {
            sp.classList.add('walk-in');
            setTimeout(function () { sp.classList.remove('walk-in'); }, animWalkUntil - Date.now());
          }
        }
      } else if (finish !== 'NONE') {
        // Finishes work on the image's own pixels (filters) plus a twinkle or
        // aura layer: a CSS mask cut from the art would need CORS on an image
        // the page already cached without it, and then silently draws nothing.
        body = '<div class="sp-art fx-' + finish.toLowerCase() + '">' +
          (finish === 'HSP' || finish === 'GOLD' || finish === 'CARAT' ? '<i class="sp-finish-aura" aria-hidden="true"></i>' : '') +
          '<img ' + artImgAttrs(u.artUrl, 320,
          'var a=this.parentNode;a.className=\'sp-art sp-art-fallback\';a.innerHTML=\'<span>' + icon(u.element) + '</span>\'') +
          ' alt="" draggable="false"><i class="sp-twinkle" aria-hidden="true"></i></div>';
      } else {
        body = u.artUrl
          ? '<div class="sp-art"><img ' + artImgAttrs(u.artUrl, 320,
            'this.parentNode.className=\'sp-art sp-art-fallback\';this.outerHTML=\'<span>' + icon(u.element) + '</span>\'') +
            ' alt="" draggable="false"></div>'
          : '<div class="sp-art sp-art-fallback"><span>' + icon(u.element) + '</span></div>';
      }
      // The winning side cheers; a foe left standing on your victory does not.
      // Not before the last blow has played, though: the state is already won.
      if (u.alive && !state.vitals && b.phase === (side === 'ally' ? 'WON' : 'LOST')) sp.classList.add('cheering');
      else if (u.alive) resumeCheer(sp, u.id);
      // Intent lives inside the plate so it can never clip off-screen.
      var intentLine = '';
      if (side === 'enemy' && u.alive && isStunned(u)) {
        // A stunned foe loses its turn, so the plate says so instead of
        // telegraphing a swing it will not take.
        intentLine = '<div class="sp-intent-line is-stunned">' +
          STATUS_META.STUN.icon + ' Stunned</div>';
      } else if (side === 'enemy' && u.alive && u.intent) {
        // A shade holding Advantage telegraphs its rider under the intent. The text
        // is derived from the intent when the server did not spell it out, so the
        // plate and the card sheets always read the same rider.
        var holdsAdvantage = u.advantaged || u.id === b.advantageHolderId;
        var rider = holdsAdvantage
          ? (u.advantageText || advantageRiderText(u.intent)) : '';
        intentLine = '<div class="sp-intent-line">' + intentLabel(u.intent, b) + '</div>' +
          (rider
            ? '<div class="sp-advantage-intent" title="Advantage — ' + esc(rider) + '">◆ ' +
              esc(rider) + '</div>'
            : '');
      }
      var notch = side === 'ally' && place >= 0 ? '<div class="sp-notch">' + (place + 1) + '</div>' : '';
      // Level badge + XP bar for player Siegelings.
      var levelBadge = '';
      var xpLine = '';
      if (side === 'ally' && u.level) {
        levelBadge = '<span class="sp-lvl' + (u.leveledThisBattle ? ' up' : '') + '">Lv' + u.level + '</span>';
        var xpPct = u.xpSpan > 0 ? Math.max(0, Math.min(100, Math.round(100 * u.xpInLevel / u.xpSpan))) : 100;
        xpLine = '<div class="sp-xpbar" title="XP ' + (u.xpInLevel || 0) + '/' + (u.xpSpan || 0) + '">' +
          '<div class="sp-xpfill" style="width:' + xpPct + '%"></div></div>';
      }
      // Evolution gauge: fills as this Siegeling spends AP on its own moves.
      var gaugeLine = '';
      if (side === 'ally' && u.alive && u.hasSignature) {
        gaugeLine = u.evoReady
          ? '<div class="sp-gauge ready sig" title="Signature Ultimate ready!">✦ ULT READY</div>'
          : '<div class="sp-gauge sig" title="Signature gauge: spend ' + u.evoGaugeMax + ' AP of its moves">' +
            '<div class="sp-gaugefill" style="width:' + Math.round(100 * u.evoGauge / Math.max(1, u.evoGaugeMax)) + '%"></div>' +
            '<span class="sp-gaugetext">✦ ' + u.evoGauge + '/' + u.evoGaugeMax + '</span></div>';
      } else if (side === 'ally' && u.alive && u.hasEvolution) {
        gaugeLine = u.evoReady
          ? '<div class="sp-gauge ready" title="Evolution ready!">🌟 EVO READY</div>'
          : '<div class="sp-gauge" title="Evolution gauge: spend ' + u.evoGaugeMax + ' AP of its moves">' +
            '<div class="sp-gaugefill" style="width:' + Math.round(100 * u.evoGauge / Math.max(1, u.evoGaugeMax)) + '%"></div>' +
            '<span class="sp-gaugetext">🌟 ' + u.evoGauge + '/' + u.evoGaugeMax + '</span></div>';
      }
      // A foe's full name is "Shade of X". Spelling that out on the plate leaves
      // no room for X at phone sizes, so the prefix becomes a badge (like the
      // ally level badge) and the creature keeps the readable half of the line.
      // A rental's server name is "X (Merc)" (SiegeContentService#toMercCombatant),
      // and spelling that out leaves no room for X on a four-unit line. Same
      // treatment as the shade prefix: badge the role, keep the creature.
      var plateName = u.shadeOf
        ? '<span class="sp-shade">Shade</span>' + esc(u.shadeOf)
        : isMerc
          ? '<span class="sp-merc">Merc</span>' + esc(u.name.replace(/\s\(Merc\)$/, ''))
          : esc(u.name);
      // The name gets the plate's full width: the level badge and element icon
      // ride in the tag row with HP instead. Sharing the name line with them is
      // what pushed "Glaciemperor" and "Applehead Sprout" into an ellipsis at
      // phone widths — the name is the one thing on the plate that must read.
      var watcher = side === 'enemy' && u.leader && b.nodeType === 'BOSS' && state.run.watcher;
      var face = watcher && window.SiegeBoard.isBoss(u.name) ? '<span class="sp-mask">' + window.SiegeBoard.mask(u.name, watcher.tier) + '</span>' : '';
      sp.innerHTML = face +
        '<div class="sp-plate">' +
          '<div class="sp-name">' + plateName + '</div>' +
          '<div class="sp-hpbar"><div class="sp-hpfill" style="width:' + pct + '%"></div></div>' +
          xpLine +
          '<div class="sp-tags">' + levelBadge + '<span class="sp-el">' + icon(u.element) + '</span>' +
            '<span class="sp-hp">' + u.hp + '/' + u.maxHp + '</span>' + shield + buff + spdBuff + statusChips + '</div>' +
          gaugeLine +
          intentLine +
        '</div>' +
        body +
        (isThreatened ? '<div class="sp-target-ring"><span class="sp-target-x">▼</span></div>' : '') +
        '<div class="sp-shadow"></div>' +
        notch;
      sp.addEventListener('click', function () { onUnitClick(raw); });
      host.appendChild(sp);
    });
    // renderSpriteLine builds fresh nodes, which drops any class a still-running
    // event is holding (the swap spin) — put those back.
    reapplyHeldSpriteClasses();
  }

  function intentLabel(intent, b) {
    if (intent.effect === 'HEAL') return '💚 ' + esc(intent.name);
    if (intent.effect === 'SHIELD') return '🛡 ' + esc(intent.name);
    if (intent.effect !== 'DAMAGE') return esc(intent.name);
    if (intent.sweep) return '⚔' + intent.value + ' → ALL';
    var mark = null;
    (b.allies || []).forEach(function (a) { if (a.alive && a.position === intent.position) mark = a; });
    var who = mark ? esc(mark.name) : (intent.position >= 0 ? 'notch ' + (intent.position + 1) : 'the Knight');
    return '⚔' + intent.value + ' → ' + who;
  }

  // ---- held vitals during playback ---------------------------------------
  /*
   * The server resolves an entire turn before replying, so state.run already
   * carries post-turn HP while the events describing that turn are still
   * waiting to play. Rendering it directly snapped every bar to its end value
   * before the first projectile flew. During playback the sprites instead read
   * from state.vitals — the numbers as they stood *before* the turn — and each
   * event steps its own targets forward at the moment its effect lands.
   */

  /** Snapshot of every combatant's vitals in a run's live battle, or null. */
  function captureVitals(run) {
    var b = run && run.battle;
    if (!b) return null;
    var map = {};
    (b.allies || []).concat(b.enemies || [], b.knight ? [b.knight] : [])
      .forEach(function (u) {
        if (!u || !u.id) return;
        map[u.id] = {
          hp: u.hp, maxHp: u.maxHp,
          shield: u.shield || 0,
          alive: u.alive != null ? u.alive : u.hp > 0
        };
      });
    return map;
  }

  /**
   * The unit as it should read on screen right now: the live server unit, with
   * its vitals swapped for the held ones while playback is running.
   */
  function heldVitals(u) {
    var h = u && state.vitals ? state.vitals[u.id] : null;
    if (!h) return u;
    var out = {};
    for (var k in u) { if (Object.prototype.hasOwnProperty.call(u, k)) out[k] = u[k]; }
    out.hp = h.hp; out.maxHp = h.maxHp; out.shield = h.shield; out.alive = h.alive;
    return out;
  }

  /*
   * The same early arrival applies to who a unit is and where it stands: the
   * reply already holds the evolved form and the traded notches, so the first
   * render of a playback would show both before their events ran. Units about to
   * evolve keep their old look, and the line its old order, until the event that
   * changes them releases it.
   */
  function holdFormsAndPlaces(priorRun, events) {
    var allies = priorRun && priorRun.battle && priorRun.battle.allies;
    if (!allies) return;
    var forms = {}, places = {}, swaps = false;
    allies.forEach(function (u) { forms[u.id] = u; places[u.id] = u.position; });
    events.forEach(function (ev) {
      if (!ev) return;
      if (ev.type === 'swap') swaps = true;
      if (ev.type === 'evolve' && forms[ev.targetId]) {
        state.heldForms = state.heldForms || {};
        state.heldForms[ev.targetId] = forms[ev.targetId];
      }
    });
    if (swaps) state.heldPlaces = places;
  }
  function releaseFormsAndPlaces() { state.heldForms = null; state.heldPlaces = null; }
  function heldForm(u) { return (state.heldForms && state.heldForms[u.id]) || u; }
  function heldArtUrl(u) { return heldForm(u).artUrl; }
  function heldPlace(u) {
    var p = state.heldPlaces ? state.heldPlaces[u.id] : null;
    return p != null ? p : u.position;
  }

  /**
   * Repaints one unit's HP/shield in place. A full renderBattle() here would
   * rebuild the sprite DOM and orphan the projectile, aura and float that are
   * mid-flight — the very effects this number is supposed to be following.
   */
  function repaintVitals(id) {
    var v = state.vitals && state.vitals[id];
    if (!v) return;
    var pct = Math.max(0, Math.round(100 * v.hp / Math.max(1, v.maxHp)));
    var b = state.run && state.run.battle;
    if (b && b.knight && b.knight.id === id) {
      if (siegeFabActive()) {
        sfabSetVitals(v.hp, v.maxHp, b.knight.charge, b.knight.ultCost, b.knight.ultReady);
        return;
      }
      var plate = $('knightPlate');
      if (!plate || plate.classList.contains('hidden')) return;
      var kfill = plate.querySelector('.kp-hpfill');
      if (kfill) kfill.style.width = pct + '%';
      var ktext = plate.querySelector('.kp-hp');
      if (ktext) ktext.textContent = v.hp + '/' + v.maxHp;
      plate.classList.toggle('dead', v.hp <= 0);
      return;
    }
    var node = spriteOf(id);
    if (!node) return;
    var fill = node.querySelector('.sp-hpfill');
    if (fill) fill.style.width = pct + '%';
    var text = node.querySelector('.sp-hp');
    if (text) text.textContent = v.hp + '/' + v.maxHp;
    var chip = node.querySelector('.sp-shield');
    if (v.shield > 0) {
      if (chip) chip.textContent = '🛡' + v.shield;
      else {
        var tags = node.querySelector('.sp-tags');
        if (tags && text) tags.insertBefore(el('span', 'sp-shield', '🛡' + v.shield), text.nextSibling);
      }
    } else if (chip) {
      chip.remove();
    }
    // The KO pose trails the hurt flash so the unit is seen taking the blow
    // before it drops; impact() does the same for hits it animates itself.
    if (!v.alive) setTimeout(function () { markFainted(node, id); }, FAINT_DELAY_MS);
  }
  var FAINT_DELAY_MS = 460;
  function markFainted(node, id) {
    node.classList.add('dead');
    animFainted[id] = animFainted[id] || Date.now();
  }

  /** Steps the held vitals forward to this event's stamped values. */
  function commitVitals(ev) {
    if (!state.vitals || !ev || !ev.vitals) return;
    ev.vitals.forEach(function (v) {
      if (!v || !v.id) return;
      var was = state.vitals[v.id];
      // Every KO passes through here, whatever dealt it: blow, burn or rider.
      if (was && was.alive && !v.alive && isFoe(v.id)) setTimeout(cheerTeam, FAINT_DELAY_MS + 60);
      state.vitals[v.id] = { hp: v.hp, maxHp: v.maxHp, shield: v.shield, alive: v.alive };
      repaintVitals(v.id);
    });
  }

  /** commitVitals after a beat, so the effect that causes it reads first. */
  function commitVitalsAfter(ev, ms) {
    setTimeout(function () { commitVitals(ev); }, ms);
  }

  // ---- event playback (projectiles + action moments) --------------------
  function playEvents(events, done) {
    state.busy = true;
    syncBattleActionButtons();
    var stage = $('battleStage');
    // Compress long sequences so playback stays snappy, but never past half
    // speed — beyond that the compounding cut leaves nothing readable.
    var scale = events.length > 12 ? Math.max(0.5, 12 / events.length) : 1;
    var i = 0;

    function step() {
      if (i >= events.length) {
        hideBanner();
        // A held class outlives its own event by design; the end of playback is
        // where it can no longer belong to anything.
        clearHeldSpriteClasses();
        state.busy = false;
        syncBattleActionButtons();
        done();
        return;
      }
      var ev = events[i++];
      var wait = playEvent(ev, stage) * scale;
      setTimeout(step, Math.max(EVENT_MIN_MS[ev.type] || 60, wait));
    }
    step();
  }

  /*
   * Floor per event type: how long that event's own animation actually needs
   * before the next one may start. Compression used to cut a hit to under the
   * 340ms its projectile spends crossing the stage, so the following event —
   * and its HP change — landed while the orb was still in flight.
   */
  var BOSS_LINE_MS = 1900;
  var SWAP_MS = 980;
  var EVOLVE_MS = 2900;
  var EVENT_MIN_MS = {
    hit: 560, burn: 380, poison: 380, wither: 380,
    heal: 360, revive: 480, shield: 340, shieldExpired: 240, buffExpired: 240,
    status: 360, stunned: 360, knightHit: 360,
    round: 620, bossLine: BOSS_LINE_MS, card: 380, enemyAct: 440, ultimate: 560, whiff: 440, loot: 520,
    swapStart: 360, swap: SWAP_MS, evolve: EVOLVE_MS, cardUpdate: 560,
    reshuffle: 560, discardHand: 380, apCharge: 500, actionPoints: 380,
    buff: 380, gaugeReady: 380, signature: 620, cardTransform: 420, cursed: 380, rusted: 380, disoriented: 380, insightBlock: 340, shock: 380
  };

  function playEvent(ev, stage) {
    switch (ev.type) {
      case 'round':
        showBanner('Round ' + ev.round + ' — ⚡' + ev.playerSpeed + ' vs ' + ev.enemySpeed +
          ' — ' + (ev.playerFirst ? 'You act first' : 'Enemy acts first'), ev.playerFirst ? 'you' : 'them');
        return 950;
      case 'bossLine':
        showBossLine(ev);
        return BOSS_LINE_MS;
      case 'card':
        showBanner(nameOf(ev.sourceId) + ' uses ' + ev.name, 'you', ev.element);
        return 550;
      case 'enemyAct':
        showBanner(nameOf(ev.sourceId) + ' uses ' + ev.name, 'them', ev.element);
        flashSprite(ev.sourceId, 'acting');
        return 700;
      case 'advantage-pass':
        showBanner('◆ Advantage → ' + nameOf(ev.holderId), 'advantage');
        flashSprite(ev.holderId, 'advantage-flash');
        return 420;
      case 'advantage-trigger':
        // The rider text is derived when an event omits it, so the banner never
        // reads "◆ null" — friendly/hostile decides which half of the pair prints.
        var riderText = ev.text || advantageRiderText({
          element: ev.element, target: ev.friendly ? 'SELF' : 'ENEMY_SINGLE'
        }) || 'Advantage';
        showBanner('◆ ' + riderText, ev.friendly ? 'you' : 'advantage', ev.element);
        flashSprite(ev.sourceId, 'advantage-flash');
        return 520;
      case 'ultimate':
        showBanner('⚡ ' + ev.name + '!', 'you', ev.element);
        return 800;
      // The bar drops in the projectile's arrival callback, never before: the
      // orb has to be seen striking before the number it caused moves.
      case 'hit':
        // Advantage riders that add damage to the card the attack already struck
        // (Sear, Expose, Drain, Reap) never crossed the stage — the attacker's own
        // projectile landed a beat ago. A second orb flying the same path read as
        // a whole extra attack, so these burn the element around the target the
        // way affliction ticks do, and the HP follows the aura catching.
        if (ev.visual === 'burn') {
          elementBorder(ev.targetId, ev.element);
          impact(ev.targetId, ev.amount, ev.ko);
          commitVitalsAfter(ev, 200);
          return 460;
        }
        // Chain lightning: a hit stamped with originId leaps off the card that
        // was just struck instead of firing a second bolt from the attacker, so
        // the arc reads as one shock travelling between targets. The origin's
        // sprite can already be gone (the first hit KO'd it) — fall back to the
        // attacker rather than dropping the projectile entirely.
        var hitOrigin = (ev.originId && spriteOf(ev.originId)) ? ev.originId : ev.sourceId;
        if (hitOrigin !== ev.sourceId) elementBorder(hitOrigin, ev.element);
        else flashSprite(ev.sourceId, 'firing');
        fireProjectile(stage, hitOrigin, ev.targetId, ev.element, function () {
          impact(ev.targetId, ev.amount, ev.ko);
          commitVitals(ev);
        });
        // A knockout holds a beat longer so the fall and the cheer are seen.
        return ev.ko ? 1100 : 720;
      // Ticks have no projectile — the element burns around the unit instead,
      // so the HP follows the aura catching rather than leading it.
      case 'burn':
        elementBorder(ev.targetId, 'FIRE');
        flashSprite(ev.targetId, 'hurt');
        floatText(ev.targetId, '-' + ev.amount + ' 🔥', 'dmg');
        commitVitalsAfter(ev, 200);
        return 420;
      case 'poison':
        elementBorder(ev.targetId, 'POISON');
        flashSprite(ev.targetId, 'hurt');
        floatText(ev.targetId, '-' + ev.amount + ' ☠️', 'dmg');
        commitVitalsAfter(ev, 200);
        return 420;
      case 'wither':
        elementBorder(ev.targetId, 'UNDEAD');
        flashSprite(ev.targetId, 'hurt');
        floatText(ev.targetId, (ev.amount ? ('-' + ev.amount + ' max ') : '') + '💀', 'dmg');
        commitVitalsAfter(ev, 200);
        return 400;
      case 'heal':
        buffAura(ev.targetId, 'heal');
        flashSprite(ev.targetId, 'healed');
        floatText(ev.targetId, '+' + ev.amount, 'heal');
        commitVitalsAfter(ev, 180);
        return 420;
      case 'revive':
        buffAura(ev.targetId, 'heal');
        flashSprite(ev.targetId, 'healed');
        floatText(ev.targetId, '📜 Back!', 'heal');
        commitVitalsAfter(ev, 260);
        return 650;
      case 'shield':
        buffAura(ev.targetId, 'shield');
        flashSprite(ev.targetId, 'shielded');
        floatText(ev.targetId, '🛡+' + ev.amount, 'shield');
        commitVitalsAfter(ev, 180);
        return 400;
      // Shields only hold until the shielded side's next turn, so their going
      // away is a beat the player has to see rather than a silent stat drop.
      case 'shieldExpired':
        floatText(ev.targetId, '🛡 fades', 'status');
        commitVitalsAfter(ev, 160);
        return 260;
      // A buff running out changes what the next attack will do, so it gets the
      // same visible beat a lapsing shield does rather than a silent stat drop.
      case 'buffExpired':
        floatText(ev.targetId, (ev.kind === 'atk' ? '⚔' : '⚡') + ' fades', 'status');
        commitVitalsAfter(ev, 160);
        return 260;
      case 'buff': {
        var buffKind = ev.kind === 'atk' ? 'atk' : 'spd';
        var ids = ev.targetIds || (ev.targetId ? [ev.targetId] : []);
        for (var bi = 0; bi < ids.length; bi++) {
          buffAura(ids[bi], buffKind);
          floatText(ids[bi], (buffKind === 'atk' ? '⚔+' : '⚡+') + ev.amount, buffKind === 'atk' ? 'buff-atk' : 'buff-spd');
        }
        var buffWindow = Number(ev.rounds) > 0
          ? ' (' + ev.rounds + ' round' + (Number(ev.rounds) === 1 ? '' : 's') + ')' : '';
        showBanner((buffKind === 'atk' ? '+' + ev.amount + ' attack!' : '+' + ev.amount + ' speed!')
          + buffWindow, 'you');
        return 480;
      }
      case 'status': {
        var meta = STATUS_META[ev.status] || { icon: '', label: ev.status };
        elementBorder(ev.targetId, STATUS_ELEMENT[ev.status] || ev.element || 'NEUTRAL');
        flashSprite(ev.targetId, 'statused');
        floatText(ev.targetId, meta.icon + ' ' + meta.label + '!', 'status');
        commitVitalsAfter(ev, 200);
        return 480;
      }
      // The wind-up: both units turn to face each other and crouch, and hold it
      // until the swap itself lands, which is the next event.
      case 'swapStart':
        holdSprite(ev.aId, 'swap-ready');
        holdSprite(ev.bId, 'swap-ready');
        faceEachOther(ev.aId, ev.bId);
        showBanner(nameOf(ev.aId) + ' ⇄ ' + nameOf(ev.bId) + ' trade places!', 'you');
        return 380;
      case 'swap':
        commitVitals(ev);
        releaseSprite(ev.aId, 'swap-ready');
        releaseSprite(ev.bId, 'swap-ready');
        swapPlaces(ev.aId, ev.bId);
        return SWAP_MS + 40;
      case 'evolve':
        playEvolution(ev, stage);
        return reducedMotion() ? 1000 : EVOLVE_MS;
      case 'cardUpdate':
        refreshHandCards(ev.targetId, ev.previewMoves);
        return 950;
      case 'signature':
        showBanner('✦ ' + nameOf(ev.sourceId) + ' unleashes ' + ev.name + '!', 'you', ev.element);
        flashSprite(ev.sourceId, 'evolving');
        return 760;
      // A free evolution rewrites the spent Evolve card already in hand.
      case 'cardTransform':
        floatText(ev.targetId, '✦ ' + ev.to, 'status');
        return 520;
      case 'gaugeReady': {
        // A final form's gauge charges its Signature Ultimate instead.
        var charged = unitById(ev.targetId);
        flashSprite(ev.targetId, 'advantage-flash');
        cheerSprite(ev.targetId);
        floatText(ev.targetId, charged && charged.hasSignature ? '✦ Ultimate ready!' : '🌟 Ready to evolve!', 'status');
        return 620;
      }
      case 'discardHand':
        discardHandAnimation();
        return 520;
      case 'reshuffle':
        showBanner('♻ ' + ev.count + ' cards shuffle back into the deck', 'you');
        reshuffleAnimation(ev.count);
        return 900;
      case 'draw':
        state.dealAnimation = true;
        return 120;
      case 'actionPoints':
        showBanner('⚡ +' + ev.amount + ' AP this turn', 'you');
        apGainAnimation(ev.sourceId, ev.amount, ev.total);
        return 620;
      case 'apRefill':
        apRefillAnimation(ev.amount);
        return 260;
      case 'apCharge':
        showBanner('Unused AP → +' + ev.amount + ' Ultimate Charge', 'you');
        apChargeAnimation(ev.amount, ev.total);
        cheerKnightUltimate(ev);
        return 750;
      case 'loot':
        showBanner('📦 ' + ev.name, 'you');
        return 700;
      case 'whiff':
        showBanner(nameOf(ev.sourceId) + '\'s ' + ev.name + ' hits empty ground!', 'them');
        return 620;
      case 'cursed':
        flashSprite(ev.targetId, 'statused');
        floatText(ev.targetId, '🌑 Advantage cursed', 'status');
        return 480;
      case 'rusted':
        flashSprite(ev.targetId, 'statused');
        floatText(ev.targetId, '⚙️ Rusted — no Shield', 'status');
        return 420;
      case 'disoriented':
        floatText(ev.sourceId, '🌬️ Veers off!', 'status');
        return 420;
      case 'insightBlock':
        floatText(ev.sourceId, '👁️ Read — no status', 'status');
        return 380;
      case 'shock':
        elementBorder(ev.targetId, 'ELECTRIC');
        flashSprite(ev.targetId, 'hurt');
        floatText(ev.targetId, '-' + ev.amount + ' ⚡', 'dmg');
        commitVitalsAfter(ev, 200);
        return 420;
      case 'stunned':
        flashSprite(ev.sourceId, 'statused');
        floatText(ev.sourceId, '💫 Stunned!', 'status');
        return 480;
      case 'knightHit':
        floatKnight('-' + ev.amount);
        commitVitalsAfter(ev, 180);
        return 450;
      case 'charge':
        floatKnight('+' + ev.amount + ' ⚡');
        cheerKnightUltimate(ev);
        return 260;
      default:
        return 60;
    }
  }

  function unitById(id) {
    var b = state.run && state.run.battle;
    return b ? (b.allies || []).concat(b.enemies || []).find(function (u) { return u.id === id; }) : null;
  }
  function isFoe(id) {
    var b = state.run && state.run.battle;
    return !!b && (b.enemies || []).some(function (u) { return u.id === id; });
  }

  // ---- cheering -----------------------------------------------------------
  /*
   * Sprites with a cheer strip play it; static art hops. The end time is kept
   * per unit because the render that closes a playback rebuilds every node, and
   * the knockout worth cheering is usually the last thing in it.
   */
  var CHEER_MS = 1600, CHEER_REPEAT_MS = 6000;
  var cheerUntil = {};

  function resumeCheer(node, id) {
    var left = (cheerUntil[id] || 0) - Date.now();
    if (left <= 0) return;
    node.classList.add('cheer-now');
    setTimeout(function () {
      if ((cheerUntil[id] || 0) <= Date.now() + 20) node.classList.remove('cheer-now');
    }, left);
  }
  function cheerSprite(id) {
    var node = spriteOf(id), u = unitById(id);
    if (!node || !u || node.classList.contains('dead') || isStunned(u) || node.querySelector('.evo-fx')) return;
    cheerUntil[id] = Date.now() + CHEER_MS;
    resumeCheer(node, id);
  }
  /** Every ally still standing, a beat apart so they read as a crowd. */
  function cheerTeam() {
    var b = state.run && state.run.battle;
    if (!b || document.body.dataset.screen !== 'battleScreen') return;
    (b.allies || []).forEach(function (u, i) {
      if (heldVitals(u).alive) setTimeout(function () { cheerSprite(u.id); }, i * 90);
    });
  }
  /** The charge that fills the SiegeKnight's Ultimate gets a cheer from the whole team. */
  function cheerKnightUltimate(ev) {
    var k = state.run && state.run.battle && state.run.battle.knight;
    var cost = (k && k.ultCost) || 20;
    if (ev.total >= cost && ev.total - ev.amount < cost) cheerTeam();
  }
  // While an Ultimate sits unused on your turn, whoever it belongs to keeps
  // cheering now and then: the Siegeling for its own, the team for the knight's.
  setInterval(function () {
    var b = state.run && state.run.battle;
    if (!b || b.phase !== 'PLAYER_INPUT' || state.busy || document.hidden ||
        document.body.dataset.screen !== 'battleScreen' ||
        document.body.classList.contains('siege-drag-active')) return;
    if (b.knight && b.knight.ultReady) { cheerTeam(); return; }
    (b.allies || []).forEach(function (u) {
      if (u.alive && u.hasSignature && u.evoReady) cheerSprite(u.id);
    });
  }, CHEER_REPEAT_MS);

  // ---- trading places -----------------------------------------------------
  /** Art is drawn facing right, so whichever unit has to go left is mirrored. */
  function faceEachOther(aId, bId) {
    var a = spriteOf(aId), b = spriteOf(bId);
    if (!a || !b) return;
    var aFirst = a.getBoundingClientRect().left < b.getBoundingClientRect().left;
    (aFirst ? b : a).classList.add('face-left');
  }

  /**
   * The two units run past each other to their new notches. The nodes trade
   * places first and are then animated from where they stood, so the line's real
   * layout is right from the start and nothing jumps when the run ends.
   */
  function swapPlaces(aId, bId) {
    var a = spriteOf(aId), b = spriteOf(bId), places = state.heldPlaces;
    if (!a || !b || !places) return;
    var aFrom = a.getBoundingClientRect(), bFrom = b.getBoundingClientRect();
    var p = places[aId]; places[aId] = places[bId]; places[bId] = p;
    [[a, aId], [b, bId]].forEach(function (pair) {
      var notch = pair[0].querySelector('.sp-notch');
      if (notch) notch.textContent = places[pair[1]] + 1;
    });
    var mark = document.createComment('');
    a.parentNode.replaceChild(mark, a);
    b.parentNode.replaceChild(a, b);
    mark.parentNode.replaceChild(b, mark);
    if (reducedMotion()) {
      a.classList.remove('face-left'); b.classList.remove('face-left');
      return;
    }
    runToPlace(a, aFrom, true);
    runToPlace(b, bFrom, false);
  }

  /** One runner: the mover passes in front (lower, larger), its partner behind. */
  function runToPlace(node, from, front) {
    var to = node.getBoundingClientRect();
    var dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.bottom - to.bottom;
    var midY = dy / 2 + (front ? 12 : -12);
    node.classList.toggle('face-left', dx > 0);
    node.classList.add('swapping');
    node.style.zIndex = front ? 4 : 2;
    var ms = SWAP_MS - 200;
    var run = node.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)' },
      { transform: 'translate(' + dx / 2 + 'px,' + midY + 'px) scale(' + (front ? 1.08 : 0.92) + ')' },
      { transform: 'none' }
    ], { duration: ms, easing: 'ease-in-out' });
    for (var i = 1; i < 5; i++) setTimeout(function () { dustPuff(node); }, i * ms / 6);
    run.onfinish = run.oncancel = function () {
      node.classList.remove('swapping', 'face-left');
      node.classList.add('swap-land');
      node.style.zIndex = '';
      dustPuff(node);
      setTimeout(function () { node.classList.remove('swap-land'); }, 260);
    };
  }

  /** A puff of dust left on the ground where the unit's feet are right now. */
  function dustPuff(node) {
    var shadow = node.querySelector('.sp-shadow'), stage = $('battleStage');
    if (!shadow || !stage || !node.isConnected) return;
    var s = shadow.getBoundingClientRect(), g = stage.getBoundingClientRect();
    var puff = el('i', 'sp-dust');
    puff.style.left = (s.left + s.width / 2 - g.left) + 'px';
    puff.style.top = (s.top + s.height / 2 - g.top) + 'px';
    stage.appendChild(puff);
    setTimeout(function () { puff.remove(); }, 520);
  }

  // ---- evolution ----------------------------------------------------------
  /*
   * Four beats: the old form gathers energy and whites out; its silhouette
   * flickers into the new one's; a burst of light; the new form steps out and the
   * team cheers. Whiteouts are filtered copies of the art faded over it, so the
   * art itself never animates a filter (that is slow on iPhones).
   */
  var EVO_MORPH_AT = 1000, EVO_BURST_AT = 1750;

  function revealForm(ev) {
    var b = state.run && state.run.battle;
    if (state.heldForms) delete state.heldForms[ev.targetId];
    commitVitals(ev);
    if (!b) return;
    renderSpeedTrack(b);
    renderSpriteLine($('allyRow'), b.allies, 'ally', b);
  }

  /** A white cut-out of a sprite's art, standing in `node` with its feet on the same ground. */
  function evoSilhouette(from, node, cls) {
    var art = from.art, home = node.querySelector(':scope > .sp-art');
    var wrap = el('div', from.cls + ' evo-sil ' + cls);
    if (from.size) wrap.dataset.size = from.size;
    wrap.style.left = (home.offsetLeft + home.offsetWidth / 2 - from.w / 2) + 'px';
    wrap.style.top = (home.offsetTop + home.offsetHeight - from.h) + 'px';
    wrap.style.width = from.w + 'px';
    wrap.style.height = from.h + 'px';
    var copy = art.cloneNode(true);
    copy.style.height = from.h + 'px';
    wrap.appendChild(copy);
    node.appendChild(wrap);
    return wrap;
  }
  function evoArtOf(node) {
    var art = node.querySelector(':scope > .sp-art');
    return { art: art, w: art.offsetWidth, h: art.offsetHeight, size: node.dataset.size,
      cls: 'sprite ally' + (node.classList.contains('has-anim') ? ' has-anim' : '') };
  }

  /** The light around the unit: ground ring and beam, motes drawn in, then rays and sparks out. */
  function evoFx(node, element, phase) {
    var fx = el('div', 'evo-fx evo-' + phase), parts = '', i, n;
    fx.style.setProperty('--evo', elColor(element));
    var art = node.querySelector(':scope > .sp-art');
    fx.style.top = art.offsetTop + 'px';
    fx.style.height = art.offsetHeight + 'px';
    if (phase === 'charge') {
      parts = '<i class="evo-ring"></i><i class="evo-beam"></i>';
      for (i = 0, n = 14; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + Math.random() * 0.4, d = 62 + Math.random() * 34;
        parts += '<i class="evo-mote" style="--x:' + (Math.cos(a) * d).toFixed(0) + 'px;--y:' +
          (Math.sin(a) * d).toFixed(0) + 'px;animation-delay:' + (i * 65) + 'ms"></i>';
      }
    } else {
      parts = '<i class="evo-rays"></i><i class="evo-flash"></i><i class="evo-wave"></i><i class="evo-wave late"></i>';
      for (i = 0, n = 16; i < n; i++) {
        var b = (i / n) * Math.PI * 2, e = 70 + Math.random() * 50;
        parts += '<i class="evo-spark" style="--x:' + (Math.cos(b) * e).toFixed(0) + 'px;--y:' +
          (Math.sin(b) * e - 14).toFixed(0) + 'px"></i>';
      }
    }
    fx.innerHTML = parts;
    node.appendChild(fx);
    return fx;
  }

  function playEvolution(ev, stage) {
    var node = spriteOf(ev.targetId);
    var done = '🌟 ' + ev.from + ' evolved into ' + ev.to + '!';
    if (reducedMotion() || !node || !stage) {
      revealForm(ev);
      showBanner(done, 'you', ev.element);
      cheerTeam();
      return;
    }
    // Entering a battle mid-evolution there is no old form on screen to change from.
    showBanner('🌟 ' + ev.from + ' is evolving…', 'you', ev.element);
    stage.classList.add('evo-focus');
    node.classList.add('evo-star', 'evo-gather');
    evoFx(node, ev.element, 'charge');
    evoSilhouette(evoArtOf(node), node, 'evo-whiteout');
    var fresh = null;
    setTimeout(function () {
      var old = node.isConnected ? evoArtOf(node) : null;
      revealForm(ev);
      fresh = spriteOf(ev.targetId);
      if (!fresh) return;
      fresh.classList.add('evo-star', 'evo-hidden');
      evoFx(fresh, ev.element, 'charge').classList.add('evo-sustain');
      if (old) evoSilhouette(old, fresh, 'evo-flicker-old');
      evoSilhouette(evoArtOf(fresh), fresh, 'evo-flicker-new');
    }, EVO_MORPH_AT);
    setTimeout(function () {
      stage.classList.remove('evo-focus');
      if (!fresh || !fresh.isConnected) return;
      Array.prototype.forEach.call(fresh.querySelectorAll('.evo-fx, .evo-sil'), function (n) { n.remove(); });
      fresh.classList.remove('evo-hidden');
      fresh.classList.add('evo-reveal');
      evoSilhouette(evoArtOf(fresh), fresh, 'evo-fade');
      var fx = evoFx(fresh, ev.element, 'burst');
      showBanner(done, 'you', ev.element);
      setTimeout(function () {
        fresh.classList.remove('evo-star', 'evo-reveal');
        fx.remove();
        Array.prototype.forEach.call(fresh.querySelectorAll('.evo-sil'), function (n) { n.remove(); });
        cheerTeam();
      }, 850);
    }, EVO_BURST_AT);
  }

  function nameOf(id) {
    var b = state.run && state.run.battle;
    if (!b) return '';
    if (state.heldForms && state.heldForms[id]) return state.heldForms[id].name;
    var all = (b.allies || []).concat(b.enemies || []);
    for (var i = 0; i < all.length; i++) { if (all[i].id === id) return all[i].name; }
    if (b.knight && b.knight.id === id) return b.knight.name;
    return '';
  }

  function spriteOf(id) { return document.querySelector('.sprite[data-id="' + id + '"]'); }

  function showBanner(text, side, element) {
    var banner = $('actionBanner');
    banner.textContent = text;
    banner.style.top = '';
    banner.className = 'action-banner show ' + (side || '');
    banner.style.borderColor = element ? elColor(element) : '';
    clearTimeout(showBanner._h);
    showBanner._h = setTimeout(hideBanner, 1400);
  }
  function hideBanner() {
    var banner = $('actionBanner');
    if (banner) banner.className = 'action-banner';
  }

  function flashSprite(id, cls) {
    var node = spriteOf(id);
    if (!node) return;
    node.classList.add(cls);
    setTimeout(function () { node.classList.remove(cls); }, 700);
  }

  /*
   * Like flashSprite, but the class stays on until a later event lifts it —
   * for a state that lasts as long as the wind-up it belongs to (the swap spin)
   * rather than for one fixed beat. Held classes are tracked so a re-render
   * mid-hold can put them back, and so leaving the battle cannot strand one.
   */
  var heldSpriteClasses = [];
  function holdSprite(id, cls) {
    var node = spriteOf(id);
    if (!node) return;
    node.classList.add(cls);
    heldSpriteClasses.push({ id: id, cls: cls });
  }
  function releaseSprite(id, cls) {
    heldSpriteClasses = heldSpriteClasses.filter(function (h) { return !(h.id === id && h.cls === cls); });
    var node = spriteOf(id);
    if (node) node.classList.remove(cls);
  }
  function reapplyHeldSpriteClasses() {
    heldSpriteClasses.forEach(function (h) {
      var node = spriteOf(h.id);
      if (node) node.classList.add(h.cls);
    });
  }
  function clearHeldSpriteClasses() {
    heldSpriteClasses.forEach(function (h) {
      var node = spriteOf(h.id);
      if (node) node.classList.remove(h.cls);
    });
    heldSpriteClasses = [];
  }

  // Status ticks and status applications have no attacker to launch a projectile
  // from — projectiles are for attacks — so the element burns around the unit's
  // border instead.
  function elementBorder(id, element) {
    var node = spriteOf(id);
    if (!node) return;
    var aura = el('div', 'sp-aura');
    aura.style.setProperty('--aura', elColor(element));
    aura.innerHTML = '<span class="sp-aura-ring"></span><span class="sp-aura-ring sp-aura-ring-outer"></span>';
    node.appendChild(aura);
    setTimeout(function () { aura.remove(); }, 820);
  }

  /*
   * Gain auras. Deliberately NOT the status ring: a bordered ring reads as
   * something landing on the unit, and reusing it made a heal and a burn tick
   * look like the same event with a different hue. A gain instead envelops the
   * sprite in its own colour — a soft column of light rising off the unit with
   * motes carried up through it — so it is legible as the unit powering up.
   * Green heal, red attack, blue shield, yellow speed, whoever cast it.
   */
  var BUFF_AURA_COLOR = { heal: '#7ee787', atk: '#ff5f56', shield: '#3ea6ff', spd: '#ffd23f' };
  var BUFF_AURA_MOTES = 7;

  function buffAura(id, kind) {
    var node = spriteOf(id);
    if (!node) return;
    var aura = el('div', 'sp-gain sp-gain-' + kind);
    aura.style.setProperty('--gain', BUFF_AURA_COLOR[kind] || '#fff');
    var parts = '<span class="sp-gain-glow"></span><span class="sp-gain-column"></span>';
    // Motes are scattered by hand rather than by CSS alone so no two units
    // powering up in the same round animate in lockstep.
    for (var i = 0; i < BUFF_AURA_MOTES; i++) {
      parts += '<span class="sp-gain-mote" style="left:' + (8 + Math.random() * 84).toFixed(1) + '%;' +
        'animation-delay:' + (Math.random() * 260).toFixed(0) + 'ms;' +
        '--mote-drift:' + (Math.random() * 16 - 8).toFixed(1) + 'px"></span>';
    }
    aura.innerHTML = parts;
    node.appendChild(aura);
    setTimeout(function () { aura.remove(); }, 900);
  }

  function floatText(id, text, cls) {
    var node = spriteOf(id);
    if (!node) return;
    var f = el('div', 'sp-float ' + cls, esc(text));
    node.appendChild(f);
    setTimeout(function () { f.remove(); }, 900);
  }

  function floatKnight(text) {
    // On the phone dock the knight's HP is the FAB's left hemisphere chip.
    var plate = siegeFabActive() ? $('sfabHpChip') : $('knightPlate');
    if (!plate || plate.classList.contains('hidden')) return;
    plate.classList.add('kp-pulse');
    var f = el('div', 'sp-float dmg', esc(text));
    f.style.top = '-4px';
    plate.appendChild(f);
    setTimeout(function () { plate.classList.remove('kp-pulse'); f.remove(); }, 800);
  }

  function impact(targetId, amount, ko) {
    var node = spriteOf(targetId);
    if (node) {
      node.classList.add('hurt');
      setTimeout(function () { node.classList.remove('hurt'); if (ko) markFainted(node, targetId); }, 480);
      floatText(targetId, '-' + amount, 'dmg');
    } else if (state.run && state.run.battle && state.run.battle.knight && state.run.battle.knight.id === targetId) {
      floatKnight('-' + amount);
    }
  }

  /** The evolved Siegeling's cards flip and morph into random moves of the new form. */
  function transformHandCards(ownerId, previewMoves) {
    var nodes = document.querySelectorAll('.playcard[data-owner="' + ownerId + '"]');
    var ownerName = ownerNameOf(ownerId);
    Array.prototype.forEach.call(nodes, function (node, i) {
      var preview = previewMoves && previewMoves.length
        ? previewMoves[i % previewMoves.length] : null;
      setTimeout(function () {
        node.classList.add('card-transform');
        if (preview) {
          setTimeout(function () { applyPreviewToCardNode(node, preview, ownerId, ownerName); }, 380);
        }
      }, i * 90);
      setTimeout(function () { node.classList.remove('card-transform'); }, 900 + i * 90);
    });
    return nodes.length ? 900 + nodes.length * 90 : 0;
  }

  function ownerNameOf(ownerId) {
    var b = state.run && state.run.battle;
    if (!b) return '';
    if (b.knight && b.knight.id === ownerId) return b.knight.name || '';
    var all = (b.allies || []).concat(b.enemies || []);
    for (var i = 0; i < all.length; i++) { if (all[i].id === ownerId) return all[i].name; }
    return '';
  }

  /** Mid-flip card face swap during evolution — shows a random evolved move. */
  function applyPreviewToCardNode(node, preview, ownerId, ownerName) {
    if (!preview) return;
    node.className = 'playcard ' + elClass(preview.element) + ' card-transform';
    node.dataset.owner = ownerId;
    var face = {};
    for (var k in preview) { if (Object.prototype.hasOwnProperty.call(preview, k)) face[k] = preview[k]; }
    face.ownerId = ownerId;
    face.ownerName = ownerName;
    node.innerHTML = playCardMarkup(face);
    applyCardFrame(node);
    fitPlayCards(node.parentNode);
  }

  /** Re-render the hand after evolution, morphing cards into evolved-move previews first. */
  function refreshHandCards(ownerId, previewMoves) {
    var b = state.run && state.run.battle;
    if (!b) return;
    var over = b.phase === 'WON' || b.phase === 'LOST';
    if (previewMoves && previewMoves.length) {
      var wait = transformHandCards(ownerId, previewMoves);
      setTimeout(function () { renderHand(b, over); }, Math.max(wait, 850));
    } else {
      renderHand(b, over);
      transformHandCards(ownerId);
    }
  }

  /** The hand flies off to the discard pile at end of turn. */
  function discardHandAnimation() {
    Array.prototype.forEach.call(document.querySelectorAll('#handRow .playcard'), function (node, i) {
      setTimeout(function () { node.classList.add('card-discard'); }, i * 45);
    });
  }

  /** The discard pile riffles back into the deck. */
  function reshuffleAnimation(count) {
    var stage = $('battleStage');
    if (!stage) return;
    var n = Math.min(count || 5, 7);
    for (var i = 0; i < n; i++) {
      var cardBack = el('div', 'shuffle-card', '🂠');
      cardBack.style.setProperty('--shuffle-i', i);
      stage.appendChild(cardBack);
      (function (node) { setTimeout(function () { node.remove(); }, 950); })(cardBack);
    }
  }

  /** Writes a charge value onto the knight plate + ult button mid-animation. */
  function updateChargeDisplay(value) {
    var b = state.run && state.run.battle;
    var cost = (b && b.knight && b.knight.ultCost) || 20;
    var txt = document.querySelector('#knightPlate .kp-chargetext');
    if (txt) txt.textContent = '⚡ ' + value + '/' + cost;
    var fill = document.querySelector('#knightPlate .kp-chargefill');
    if (fill) fill.style.width = Math.min(100, Math.round(100 * value / Math.max(1, cost))) + '%';
    var ult = $('knightUltBtn');
    if (ult && !ult.classList.contains('hidden')) {
      ult.textContent = value >= cost ? '⚡ ULT!' : '⚡' + value + '/' + cost;
    }
    if (siegeFabActive() && b && b.knight) {
      var kv = heldVitals(b.knight);
      sfabSetVitals(kv.hp, kv.maxHp, value, cost, value >= cost);
    }
  }

  /**
   * Narrow phones can't even fit 5 pips beside the deck chip, charge and End
   * Turn — the centered HUD row then clips both ends — so the count readout
   * takes over there too. Measured with the pips shown, after the rest of the
   * HUD has its final text, and again on resize/rotation.
   */
  function syncApFit() {
    var ap = $('apDisplay'), hud = $('battleHud');
    if (!ap || !hud) return;
    ap.classList.remove('ap-tight');
    if (siegeFabActive()) return; // the AP wing has its own layout
    if (ap.classList.contains('ap-many') || !window.matchMedia ||
        !window.matchMedia('(orientation: portrait)').matches) return;
    var box = hud.getBoundingClientRect();
    var overflows = Array.prototype.some.call(hud.children, function (c) {
      var r = c.getBoundingClientRect();
      return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1);
    });
    if (overflows) ap.classList.add('ap-tight');
  }
  function onKnightPickScreen() {
    return document.body.dataset.screen === 'setupScreen' && state.setupStep === 'knight';
  }
  /** Portrait phone battle: every unit and plate must fit the battlefield.
   *  When the stage is shorter than its two formation lines need, the speed
   *  tracker drops to its one-row layout first; only if that is still short do
   *  the hand cards shrink, by just the remaining shortfall (owner's order). */
  var SFAB_MIN_CARD_H = 92;
  function fitSiegeBattleHeight() {
    var screen = $('battleScreen'), stage = $('battleStage');
    if (!screen || !stage) return;
    document.body.classList.remove('sfab-compact-track');
    screen.style.removeProperty('--playcard-h');
    screen.style.removeProperty('--playcard-w');
    if (!siegeFabActive() || document.body.dataset.screen !== 'battleScreen') return;
    function lineNeed(line) {
      if (!line) return 0;
      var h = parseFloat(getComputedStyle(line).minHeight) || 0;
      Array.prototype.forEach.call(line.children, function (u) { h = Math.max(h, u.offsetHeight); });
      return h;
    }
    var cs = getComputedStyle(stage);
    // 8px keeps the two lines' plates from touching.
    var need = lineNeed($('enemyRow')) + lineNeed($('allyRow')) + 8 +
      (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    if (stage.clientHeight >= need) return;
    document.body.classList.add('sfab-compact-track');
    var short = need - stage.clientHeight;
    if (short <= 0) return;
    var bs = getComputedStyle(screen);
    var cardH = parseFloat(bs.getPropertyValue('--playcard-h')) || 132;
    var cardW = parseFloat(bs.getPropertyValue('--playcard-w')) || 100;
    var h = Math.max(SFAB_MIN_CARD_H, Math.floor(cardH - short));
    if (h >= cardH) return;
    screen.style.setProperty('--playcard-h', h + 'px');
    screen.style.setProperty('--playcard-w', Math.round(cardW * h / cardH) + 'px');
  }

  window.addEventListener('resize', function () {
    if (document.body.dataset.screen === 'battleScreen') {
      fitSiegeBattleHeight();
      layoutHandFan();
      fitPlayCards($('handRow'));
      syncApFit();
    }
    if (onKnightPickScreen()) scheduleFitKartBoxes(80);
  });
  window.addEventListener('orientationchange', function () {
    if (onKnightPickScreen()) scheduleFitKartBoxes(200);
  });

  /** Leftover AP pips fly from the HUD into the Knight's charge bar — the
   *  charge number ticks up as each orb lands. */
  function apChargeAnimation(amount, total) {
    // Phone dock: the orbs fly into the FAB's charge hemisphere instead of the top plate.
    var apHost = $('apDisplay'), plate = siegeFabActive() ? $('sfabChargeChip') : $('knightPlate');
    if (!apHost || !plate || plate.classList.contains('hidden')) return;
    var from = apHost.getBoundingClientRect(), to = plate.getBoundingClientRect();
    var n = Math.min(amount || 1, 5);
    var start = total != null ? total - amount : null;
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () {
          var orb = el('div', 'ap-orb');
          orb.style.left = (from.left + from.width / 2) + 'px';
          orb.style.top = (from.top + from.height / 2) + 'px';
          document.body.appendChild(orb);
          var anim = orb.animate([
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
            { transform: 'translate(calc(-50% + ' + (to.left + to.width / 2 - from.left - from.width / 2) + 'px), calc(-50% + ' +
              (to.top + to.height - 8 - from.top - from.height / 2) + 'px)) scale(.55)', opacity: .9 }
          ], { duration: 480, easing: 'cubic-bezier(.3,.7,.4,1)' });
          anim.onfinish = function () {
            orb.remove();
            plate.classList.add('kp-charge-pop');
            setTimeout(function () { plate.classList.remove('kp-charge-pop'); }, 260);
            if (start != null) {
              // Each impact bumps the visible charge toward the new total.
              updateChargeDisplay(start + Math.round((i + 1) * amount / n));
            }
          };
        }, i * 110);
      })(i);
    }
  }

  /** The AP pips the HUD is currently showing, so a refill can light up only
   *  the pips that actually changed instead of re-flashing the whole row. */
  function apPips() {
    var host = $('apDisplay');
    return host ? Array.prototype.slice.call(host.querySelectorAll('.ap-pip')) : [];
  }

  /** Lights pips [from, to) one after another, so a refill reads as the bar
   *  filling rather than snapping. Used by both the refill and the AP orbs. */
  function fillApPips(from, to) {
    var pips = apPips();
    if (!pips.length) return;
    // A gain past the row's length still has to read as landing somewhere, so
    // it flashes the last pip rather than falling on the floor.
    from = Math.max(0, Math.min(from, pips.length - 1));
    to = Math.max(from + 1, Math.min(to, pips.length));
    for (var i = from; i < to; i++) {
      // Look the pip up by index when the step actually runs: a state render in
      // between rebuilds the row, and a node captured now would be detached —
      // the flash would then play on an element nobody can see.
      (function (index, order) {
        setTimeout(function () {
          var pip = apPips()[index];
          if (!pip) return;
          pip.classList.add('full', 'ap-pip-pop');
          setTimeout(function () { pip.classList.remove('ap-pip-pop'); }, 420);
        }, order * 70);
      })(i, i - from);
    }
  }

  /** Start of turn: the whole pool comes back, so the pips light up in sequence
   *  from empty. The state render that follows leaves them lit. */
  function apRefillAnimation(amount) {
    var pips = apPips();
    if (!pips.length) return;
    pips.forEach(function (p) { p.classList.remove('full'); });
    $('apDisplay').classList.add('ap-refilling');
    setTimeout(function () { $('apDisplay').classList.remove('ap-refilling'); }, 700);
    // Shock can drain the whole pool: an empty refill has nothing to light, and
    // fillApPips always lights at least one pip.
    var lit = amount == null ? pips.length : amount;
    if (lit > 0) fillApPips(0, lit);
  }

  /** A GAIN_AP card: an energy ball drops from the Siegeling that played it
   *  into the AP display, and the pip it paid for lights as it lands. */
  function apGainAnimation(sourceId, amount, total) {
    var host = $('apDisplay');
    if (!host) return;
    var n = Math.max(1, Math.min(amount || 1, 5));
    var before = total != null ? total - (amount || 0) : apPips().filter(function (p) {
      return p.classList.contains('full');
    }).length;
    var src = spriteOf(sourceId);
    var from = src ? src.getBoundingClientRect() : null;
    var to = host.getBoundingClientRect();
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () {
          var orb = el('div', 'ap-orb ap-orb-gain');
          var x0 = from ? from.left + from.width / 2 : to.left + to.width / 2;
          var y0 = from ? from.top + from.height * 0.5 : to.top - 120;
          orb.style.left = x0 + 'px';
          orb.style.top = y0 + 'px';
          document.body.appendChild(orb);
          var x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
          var anim = orb.animate([
            { transform: 'translate(-50%,-50%) scale(.7)', opacity: .9, offset: 0 },
            { transform: 'translate(calc(-50% + ' + ((x1 - x0) / 2) + 'px), calc(-50% + ' +
                ((y1 - y0) / 2 - 26) + 'px)) scale(1.25)', opacity: 1, offset: .55 },
            { transform: 'translate(calc(-50% + ' + (x1 - x0) + 'px), calc(-50% + ' +
                (y1 - y0) + 'px)) scale(.6)', opacity: .95, offset: 1 }
          ], { duration: 460, easing: 'cubic-bezier(.35,.75,.4,1)' });
          anim.onfinish = function () {
            orb.remove();
            host.classList.add('ap-hit');
            setTimeout(function () { host.classList.remove('ap-hit'); }, 300);
            fillApPips(before + i, before + i + 1);
          };
        }, i * 130);
      })(i);
    }
  }

  /** Element-colored orb that flies from the source sprite to the target. */
  function fireProjectile(stage, sourceId, targetId, element, onArrive) {
    var src = spriteOf(sourceId), dst = spriteOf(targetId);
    if (!src || !dst || !stage) { if (onArrive) onArrive(); return; }
    var sRect = src.getBoundingClientRect(), dRect = dst.getBoundingClientRect(), gRect = stage.getBoundingClientRect();
    var x0 = sRect.left + sRect.width / 2 - gRect.left, y0 = sRect.top + sRect.height * 0.55 - gRect.top;
    var x1 = dRect.left + dRect.width / 2 - gRect.left, y1 = dRect.top + dRect.height * 0.55 - gRect.top;
    var orb = el('div', 'projectile');
    var color = elColor(element);
    orb.style.background = 'radial-gradient(circle at 35% 30%, #fff, ' + color + ')';
    orb.style.boxShadow = '0 0 14px ' + color + ', 0 0 30px ' + color;
    orb.style.left = x0 + 'px'; orb.style.top = y0 + 'px';
    stage.appendChild(orb);
    var anim = orb.animate([
      { transform: 'translate(-50%,-50%) scale(.6)', offset: 0 },
      { transform: 'translate(calc(-50% + ' + ((x1 - x0) / 2) + 'px), calc(-50% + ' + ((y1 - y0) / 2 - 34) + 'px)) scale(1.15)', offset: 0.5 },
      { transform: 'translate(calc(-50% + ' + (x1 - x0) + 'px), calc(-50% + ' + (y1 - y0) + 'px)) scale(.9)', offset: 1 }
    ], { duration: 340, easing: 'ease-in' });
    anim.onfinish = function () {
      orb.remove();
      var burst = el('div', 'impact-burst');
      burst.style.left = x1 + 'px'; burst.style.top = y1 + 'px';
      burst.style.background = 'radial-gradient(circle, ' + color + ', transparent 65%)';
      stage.appendChild(burst);
      setTimeout(function () { burst.remove(); }, 420);
      if (onArrive) onArrive();
    };
  }

  // ---- hand ------------------------------------------------------------
  /** Card face shared by the fanned hand and the hand sheet, so the two can
   *  never drift apart — the sheet is meant to be the same card, read larger. */
  /** How many times a card was upgraded: SiegeContentService.upgradeSpec adds
   *  " +" to the name on each upgrade (Guardian → Guardian + → Guardian + +). */
  function upgradeTier(card) {
    var marks = String((card && card.name) || '').match(/\+/g);
    return marks ? marks.length : 0;
  }

  function playCardClass(card) {
    var tier = upgradeTier(card);
    return 'playcard ' + elClass(card.element) +
      (tier ? ' up-tier up-' + Math.min(3, tier) : '') +
      (card.effect === 'EVOLVE' ? ' evo-card' : '') +
      (card.signature ? ' sig-card' : '') +
      (card.advantaged ? ' advantaged' : '') +
      (card.playable ? '' : ' unplayable') +
      (card.instanceId === state.selectedCardId ? ' selected' : '');
  }

  // The hand draws each move on the Arena's painted Siegeling frame
  // (img/frames/frame-<family>-<rarity>.webp, the same files game.js maps in
  // ELEMENT_FRAME_CLASS): the caster's art in the window, "Siegeling · Move"
  // across the top, and the bottom info panel — where the Arena prints HP and
  // stats — given over entirely to what this one move does.
  var CARD_FRAME_FAMILY = {
    FIRE: 'fire-metal', METAL: 'metal', EARTH: 'earth', PSYCHIC: 'psychic',
    POISON: 'poison', ICE: 'ice-water', WATER: 'water', WIND: 'air-electric',
    AIR: 'air-electric', ELECTRIC: 'electric', LIGHT: 'light', SHADOW: 'shadow',
    UNDEAD: 'undead', NEUTRAL: 'neutral'
  };
  var CARD_FRAME_RARITIES = { COMMON: 1, UNCOMMON: 1, RARE: 1, EPIC: 1, LEGENDARY: 1 };

  function cardFrameUrl(element, rarity) {
    var family = CARD_FRAME_FAMILY[String(element || 'NEUTRAL').toUpperCase()] || 'neutral';
    var tier = String(rarity || 'COMMON').toUpperCase();
    if (!CARD_FRAME_RARITIES[tier]) tier = 'COMMON';
    return '/img/frames/frame-' + family + '-' + tier.toLowerCase() + '.webp';
  }

  /** Who plays the card: an ally on the field, or the Knight for kit cards. */
  function cardOwnerUnit(card) {
    var b = state.run && state.run.battle;
    if (!b || !card) return null;
    // Kit cards are owned by "knight-<knightId>" (SiegeCombatEngine.KNIGHT_OWNER_PREFIX),
    // not by the knight unit's own id.
    if (b.knight && (b.knight.id === card.ownerId || String(card.ownerId || '').indexOf('knight-') === 0)) return b.knight;
    var all = b.allies || [];
    for (var i = 0; i < all.length; i++) { if (all[i].id === card.ownerId) return all[i]; }
    return null;
  }

  var CARD_TARGET_META = {
    ENEMY_SINGLE: { icon: '🎯', label: 'Foe' },
    ALL_ENEMIES: { icon: '💥', label: 'All foes' },
    ALLY_SINGLE: { icon: '🤝', label: 'Ally' },
    ALLY_ALL: { icon: '🛡️', label: 'All allies' },
    SELF: { icon: '🔆', label: 'Self' }
  };
  /** The effect line without effectLabel's " (all)": the target chip says it. */
  function cardEffectText(card) {
    return effectLabel(card).replace(/ \(all\)$/, '');
  }

  function cardGaugeRow(card, verb) {
    var max = card.gaugeMax || 5;
    var have = card.gauge == null ? max : Math.min(card.gauge, max);
    var ready = have >= max;
    return '<div class="pcf-row pcf-gauge' + (ready ? ' is-ready' : '') + '">' +
      '<div class="pcf-gaugebar"><i style="width:' + Math.round(100 * have / Math.max(1, max)) + '%"></i>' +
      '<span>' + (ready ? '✓ ' + verb + ' ready' : '⏳ ' + have + '/' + max + ' AP') + '</span></div></div>';
  }

  /** Panel for an ordinary move (and a Signature): effect → target, status,
   *  Advantage rider, then the move's own rules text in whatever room is left. */
  function moveCardPanel(card) {
    var tgt = CARD_TARGET_META[card.target];
    var rows = '<div class="pcf-row pcf-main ' + effectClass(card.effect) + '">' +
      '<span class="pcf-eff">' + cardEffectText(card) + '</span></div>';
    if (tgt && card.effect !== 'DRAW' && card.effect !== 'GAIN_AP') {
      rows += '<div class="pcf-row pcf-tgt">' + tgt.icon + ' ' + esc(tgt.label) + '</div>';
    }
    if (card.status && card.statusChance) {
      var meta = STATUS_META[card.status] || { icon: '', label: card.status };
      rows += '<div class="pcf-row pcf-status" title="' + esc(meta.tip || '') + '">' + meta.icon + ' ' +
        card.statusChance + '% ' + esc(meta.label) + '</div>';
    }
    if (card.infuse && card.infuseChance) {
      var inf = STATUS_META[card.infuse] || { icon: '', label: card.infuse };
      rows += '<div class="pcf-row pcf-status pcf-infuse" title="Infuse: ' + esc(inf.tip || '') + '">' +
        inf.icon + ' ' + card.infuseChance + '% ' + esc(inf.label) + '</div>';
    }
    if (card.signature) {
      rows += card.gauge != null ? cardGaugeRow(card, 'Ultimate') : '';
      rows += '<div class="pcf-row pcf-req">✦ Once per battle</div>';
    }
    if (card.advantaged && card.advantageText) {
      rows += '<div class="pcf-row pcf-adv">◆ ' + esc(card.advantageText) + '</div>';
    }
    // Only an Ultimate keeps text on the face: it is written for Siege. An
    // ordinary move's description is the board game's printed text, whose
    // numbers Siege rescales (the aim tray hides it for the same reason), and
    // the rows above already say what the move does. The Signature's text
    // restates the gauge rule the rows draw, so it starts after that sentence.
    if (card.signature) {
      var desc = String(card.description || '').replace(/^ULTIMATE[^.]*\.\s*/, '');
      if (desc) rows += '<div class="pcf-desc">' + esc(desc) + '</div>';
    }
    return rows;
  }

  /** Panel for an Evolution card: only what it takes to play it. */
  function evolveCardPanel(card) {
    // The title names the form it becomes; the panel names who evolves into
    // it. The progress bar sits on the panel's top edge (evolveGaugeBadge).
    return '<div class="pcf-row pcf-main evo"><span class="pcf-eff">🌟 Evolve<br><b>' +
        esc(card.ownerName || '') + '</b></span></div>';
  }

  /** The evolution progress bar in the Arena's badge row — where the Arena
   *  card prints its HP/SPD pills, along the top edge of the info panel. */
  function evolveGaugeBadge(card) {
    return '<div class="pcf-evo-gauge">' + cardGaugeRow(card, 'Evolve') + '</div>';
  }

  /** Kit moves are named "<Knight>: <Move>"; the owner line already says who. */
  function moveTitle(card) {
    var name = String(card.name || ''), owner = String(card.ownerName || '');
    return owner && name.indexOf(owner + ': ') === 0 ? name.slice(owner.length + 2) : name;
  }

  /** The designer's placement for the art, as card-binder-visual.js
   *  buildArtTransformStyle writes it: % offsets win over legacy px ones. */
  function cardArtTransform(art) {
    function num(v) { var n = Number(v); return v != null && isFinite(n) ? n : null; }
    var xPct = num(art.offsetXPct), yPct = num(art.offsetYPct);
    var usePct = xPct !== null || yPct !== null;
    var tx = usePct ? Math.max(-200, Math.min(200, xPct || 0)) + '%' : (num(art.offsetX) || 0) + 'px';
    var ty = usePct ? Math.max(-200, Math.min(200, yPct || 0)) + '%' : (num(art.offsetY) || 0) + 'px';
    var scale = num(art.scale); scale = scale === null ? 1 : Math.max(0.25, Math.min(3, scale));
    var rot = num(art.rotation); rot = rot === null ? 0 : Math.max(-180, Math.min(180, rot));
    var still = usePct ? (!xPct && !yPct) : (!num(art.offsetX) && !num(art.offsetY));
    if (still && scale === 1 && !rot) return '';
    return 'transform:translate(' + tx + ',' + ty + ') scale(' + scale + ') rotate(' + rot + 'deg);transform-origin:center center;';
  }

  /** The Arena's art window: REPLACE art is the zoomed illustration crop the
   *  dashboard tunes against, OVERLAY (and anything else) fits inside it. */
  function cardArtWindow(art, element) {
    var glyph = '<span>' + icon(element) + '</span>';
    if (!art) return '<div class="pcf-art pcf-art-fallback">' + glyph + '</div>';
    var mode = String(art.mode || '').toUpperCase();
    var style = cardArtTransform(art);
    var onFail = 'this.parentNode.className=\'pcf-art pcf-art-fallback\';this.outerHTML=\'' + glyph + '\'';
    return '<div class="pcf-art' + (mode === 'REPLACE' ? ' pcf-art-replace' : '') + '"><img ' + artImgAttrs(art.url, 480, onFail) +
      ' alt="" decoding="async" draggable="false"' + (style ? ' style="' + style + '"' : '') + '></div>';
  }

  var NOTCH_DIRECTIONS = ['TOP_LEFT', 'TOP', 'TOP_RIGHT', 'LEFT', 'RIGHT', 'BOTTOM_LEFT', 'BOTTOM', 'BOTTOM_RIGHT'];

  /** The Siegeling's notches in the frame's perimeter sockets, as the Arena
   *  prints them (img/notches/notch-<element> over the element colour). */
  function cardNotchesMarkup(notches) {
    var html = '';
    (notches || []).forEach(function (n) {
      if (!n || NOTCH_DIRECTIONS.indexOf(n.direction) < 0) return;
      var el = String(n.element || 'NEUTRAL').toUpperCase();
      html += '<i class="pcf-notch pcf-n-' + n.direction + '" style="--notch:' + elColor(el) +
        ';--notch-icon:url(\'/img/notches/notch-' + el.toLowerCase() + '.webp\')"></i>';
    });
    return html;
  }

  /** Outside a battle (an upgrade preview) the owner comes from the run itself. */
  function previewOwnerUnit(card) {
    var run = state.run || {};
    if (card.knightCard) return run.knight || null;
    var party = menuParty(run);
    for (var i = 0; i < party.length; i++) { if (party[i].id === card.ownerId) return party[i]; }
    return null;
  }

  /**
   * A card's named upgrades (CardMods) as badges down the left edge of the art:
   * the icon alone in the hand, icon and name on a pick's face, where the one
   * this pick adds (card.newModId) pulses. Rarity colours the badge.
   */
  function cardModsMarkup(card, named) {
    var mods = (card.mods || []).filter(function (mod) { return mod.id !== card.previewOmitModId; });
    if (!mods.length) return '';
    return '<div class="pcf-mods' + (named ? ' is-named' : '') + '">' + mods.map(function (m) {
      var isNew = card.newModId && card.newModId === m.id;
      return '<span class="pcf-mod r-' + esc(String(m.rarity || 'COMMON').toLowerCase()) + (isNew ? ' is-new' : '') +
        '" title="' + esc((m.name || '') + ': ' + (m.short || '')) + '"><i>' + esc(m.icon || '✦') + '</i>' +
        (named ? '<b>' + esc(m.name || '') + '</b>' : '') + '</span>';
    }).join('') + '</div>';
  }

  /** The id of the named upgrade {@code to} carries and {@code from} does not. */
  function addedModId(from, to) {
    var had = {};
    ((from && from.mods) || []).forEach(function (m) { had[m.id] = true; });
    var added = ((to && to.mods) || []).filter(function (m) { return !had[m.id]; });
    return added.length ? added[0].id : null;
  }

  /** opts.preview: the card shown off the battlefield (upgrade offers), so no
   *  AP is "short" and a kit card finds the run's knight for its frame. */
  function playCardMarkup(card, opts) {
    var preview = !!(opts && opts.preview);
    var owner = preview ? previewOwnerUnit(card) : cardOwnerUnit(card);
    var evo = card.effect === 'EVOLVE';
    // Standard Arena card art (cardArtUrl + its dashboard placement), never the
    // Siege battle sprite the unit wears on the field. Kit cards have none: the
    // knight's own full-card art is their frame instead.
    var ownerArt = (owner && owner.artUrl) || '';
    var ownerCardArt = card.cardArt && card.cardArt.url ? card.cardArt : null;
    // The version of the card this account owns (Holo, SP, HSP, Gold, …) decides
    // the art and the finish, exactly as the Arena draws the player's own cards.
    var shown = evo ? card.evolveToCardArt : card.cardArt;
    var finish = ownedCardFinish(shown);
    var face = finishedCardArt(shown, finish);
    var cardArt = face.art;
    var frameEl = evo ? (card.evolveToElement || card.element) : ((owner && owner.element) || card.element);
    var frameRarity = evo ? card.evolveToRarity : (owner && owner.rarity);
    var cost = card.actionCost || 0;
    var held = preview ? cost : (state.run && state.run.battle ? (state.run.battle.actionPoints || 0) : 0);
    var short = cost > held;
    var costTitle = cost === 0 ? 'Free' : cost + ' AP' + (short ? ' — need ' + (cost - held) + ' more' : '');
    // A SiegeKnight's art is already a full card on this same template, so a
    // kit card wears it whole instead of framing it a second time. The plain
    // element frame stays underneath in case that art fails to load.
    var knightCard = preview
      ? !!(card.knightCard && owner && ownerArt)
      : !!(owner && state.run && state.run.battle && state.run.battle.knight === owner && ownerArt);
    var frameUrl = cardFrameUrl(frameEl, frameRarity);
    if (knightCard) { frameUrl = ownerArt; cardArt = null; finish = ''; }
    else if (face.fullCard) { frameUrl = face.fullCard; cardArt = null; }
    // Evolution cards carry the Arena's top-right "Evo" chip with the form
    // they evolve from.
    var evoChip = evo
      ? '<div class="pcf-evo" title="Evolves from ' + esc(card.ownerName || '') + '"><b>Evo</b>' +
          (ownerCardArt ? '<span class="pcf-evo-thumb"><img ' + artImgAttrs(ownerCardArt.url, 160) + ' alt="" decoding="async"></span>'
            : '<span class="pcf-evo-name">' + esc(card.ownerName || '') + '</span>') + '</div>'
      : '';
    return ((knightCard || face.fullCard) ? '<div class="pcf-art"></div>' : cardArtWindow(cardArt, frameEl)) +
      (knightCard ? '' : cardNotchesMarkup(evo ? card.evolveToNotches : card.notches)) +
      // A knight's full-card art puts its shield emblem where the Siegeling
      // frame prints the name, so kit moves head the info panel instead.
      (knightCard ? '' : '<div class="pcf-title"><span class="pcf-name card-title">' + esc(evo ? (card.evolveToName || card.name) : moveTitle(card)) + '</span></div>') +
      // A free move carries no cost tag at all; its rows take the whole panel.
      (cost === 0 ? '' : '<div class="pcf-cost' + (short ? ' short' : '') + '" title="' + esc(costTitle) + '">' +
        costPlateInner(cost, held) + '</div>') +
      evoChip +
      (upgradeTier(card) ? '<span class="pcf-up" title="Upgraded ' + upgradeTier(card) + '×">+' + upgradeTier(card) + '</span>' : '') +
      cardModsMarkup(card, preview) +
      (evo ? evolveGaugeBadge(card) : '') +
      '<div class="pcf-panel' + (evo ? ' pcf-panel-evo' : '') + (cost === 0 ? ' pcf-panel-wide' : '') + (card.infuse && card.infuseChance ? ' pcf-panel-infused' : '') + '">' + (knightCard ? '<div class="pcf-row pcf-ktitle"><span class="pcf-name card-title">' + esc(moveTitle(card)) + '</span></div>' : '') +
        (evo ? evolveCardPanel(card) : moveCardPanel(card)) + '</div>' +
      finishOverlay(finish) +
      '<span class="pcf-frame-src" hidden data-frame="' + esc(frameUrl) + '" data-base="' + esc(cardFrameUrl(frameEl, frameRarity)) +
        '" data-finish="' + esc(finishClass(finish)) + '"></span>';
  }

  /** The cost as the dock's AP wing draws AP: the number, the "AP" label and
   *  one pip per point, lit where the AP in hand already covers it. */
  function costPlateInner(cost, held) {
    var pips = '';
    if (cost <= 5) {
      for (var i = 0; i < cost; i++) pips += '<i' + (i < held ? ' class="lit"' : '') + '></i>';
    }
    return '<b>' + cost + '</b><em>AP</em>' + (pips ? '<span class="pcf-cost-pips">' + pips + '</span>' : '');
  }

  /** The finish this account owns for the card shown: '', HOLO, SP, HSP, GOLD,
   *  CARAT, GSP or GSPX — game.js GameController#finishFor's rule, including a
   *  catalog-holographic card reading at least HSP. */
  function ownedCardFinish(art) {
    if (!art || !art.id) return '';
    var tier = ownedFinishTiers[String(art.id).toLowerCase()] || '';
    if (tier === 'STANDARD') tier = '';
    if (art.holographic && (!tier || tier === 'HOLO' || tier === 'SP')) return 'HSP';
    return tier;
  }

  /** The art a finish shows (game.js getDashboardCardArtMeta): SP, HSP, GSP and
   *  GSPx swap in the SP art — through the template for REPLACE/OVERLAY, as the
   *  whole card face for FULL_CARD (a mode-less SP upload is FULL_CARD). Holo,
   *  Gold and Carat keep the standard art. */
  function finishedCardArt(art, finish) {
    if (!art) return { art: null, fullCard: null };
    var spTier = finish === 'SP' || finish === 'HSP' || finish === 'GSP' || finish === 'GSPX';
    if (spTier && art.holoUrl) {
      var mode = String(art.holoMode || '').toUpperCase();
      if (mode === 'REPLACE' || mode === 'OVERLAY') {
        return { art: { url: art.holoUrl, mode: mode, offsetXPct: art.holoOffsetXPct, offsetYPct: art.holoOffsetYPct,
          scale: art.holoScale, rotation: art.holoRotation }, fullCard: null };
      }
      return { art: null, fullCard: art.holoUrl };
    }
    return { art: art.url ? art : null, fullCard: null };
  }

  /** game.js holographicCardClass / holographicCardOverlay, styled by the
   *  shared holographic.css. */
  function finishClass(finish) {
    if (finish === 'CARAT' || finish === 'GSPX') return 'is-holographic is-holo-gold-finish';
    if (finish === 'GOLD' || finish === 'GSP') return 'is-holographic is-gold-finish';
    if (finish === 'HSP') return 'is-holographic';
    if (finish === 'HOLO') return 'is-holo-plain';
    return '';
  }

  function finishOverlay(finish) {
    if (finish === 'CARAT' || finish === 'GSPX') {
      return '<div class="card-holo-gold-finish" aria-hidden="true"><i class="card-holo-gold-tint"></i><i class="card-holo-gold-warm"></i><i class="card-gold-sheen"></i><i class="card-holo-gold-rim"></i></div>';
    }
    if (finish === 'GOLD' || finish === 'GSP') {
      return '<div class="card-gold-finish" aria-hidden="true"><i class="card-gold-frame"></i><i class="card-gold-sheen"></i></div>';
    }
    if (finish === 'HSP') return '<div class="card-holographic-overlay" aria-hidden="true"></div>';
    if (finish === 'HOLO') return '<div class="card-holo-plain-overlay" aria-hidden="true"></div>';
    return '';
  }

  /** The painted frame rides on the card element itself (it is the card's
   *  background), so callers stamp it after setting innerHTML. */
  function applyCardFrame(node) {
    var src = node.querySelector('.pcf-frame-src');
    if (!src) return;
    node.classList.add('pc-framed');
    (src.getAttribute('data-finish') || '').split(' ').forEach(function (c) { if (c) node.classList.add(c); });
    node.style.setProperty('--pcf-frame', 'url("' + src.getAttribute('data-frame') + '")');
    node.style.setProperty('--pcf-frame-base', 'url("' + src.getAttribute('data-base') + '")');
  }

  /** Shrinks a panel's type until its fixed rows fit; the rules text below
   *  them only ever takes the room that is left, so it never forces a shrink. */
  function fitPlayCards(root) {
    if (!root) return;
    // Long ability names step down until they fit the title band on one line.
    Array.prototype.forEach.call(root.querySelectorAll('.pcf-title'), function (t) {
      t.style.removeProperty('--pcf-title-fit');
      if (!t.clientWidth) return;
      var f = 1;
      while (t.scrollWidth > t.clientWidth + 1 && f > 0.6) {
        f -= 0.05;
        t.style.setProperty('--pcf-title-fit', f.toFixed(2));
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll('.pcf-panel'), function (panel) {
      panel.style.removeProperty('--pcf-fit');
      if (!panel.clientHeight) return;
      var fit = 1;
      function overflows() {
        if (panel.scrollHeight > panel.clientHeight) return true;
        return Array.prototype.some.call(panel.querySelectorAll('.pcf-row'), function (r) { return r.scrollWidth > r.clientWidth; });
      }
      // Evolve panels go further: the evolving Siegeling's name must show whole.
      var floor = panel.classList.contains('pcf-panel-evo') ? 0.5 : 0.7;
      while (overflows() && fit > floor) {
        fit -= 0.06;
        panel.style.setProperty('--pcf-fit', fit.toFixed(2));
      }
      // Rules text shows whole lines or none: a sliver of a cut-off line just
      // reads as a rendering bug on a fanned card.
      var desc = panel.querySelector('.pcf-desc');
      if (!desc) return;
      desc.style.display = '';
      desc.style.webkitLineClamp = '';
      var line = parseFloat(getComputedStyle(desc).lineHeight) || 10;
      var lines = Math.floor((desc.clientHeight + 1) / line);
      if (lines < 1) desc.style.display = 'none';
      else desc.style.webkitLineClamp = String(lines);
    });
  }

  // ---- hand sheet ---------------------------------------------------------
  /** The fan only ever shows a few cards, and on phones it hides descriptions
   *  outright. The sheet is the "read my whole hand" view: every card at full
   *  size, and tapping one brings it to the middle of the fan ready to drag. */
  function toggleHandSheet(open) {
    var sheet = $('handSheet');
    if (!sheet) return;
    if (open == null) open = sheet.classList.contains('hidden');
    if (open && siegeFabActive() && siegeFabScreen() === 'battleScreen' && state.run && state.run.battle) {
      sfab.cardsPile = handSheetPile;
      openBattleTrayPage('cards');
      return;
    }
    var b = state.run && state.run.battle;
    if (open && (!b || b.phase === 'WON' || b.phase === 'LOST')) open = false;
    sheet.classList.toggle('hidden', !open);
    var btn = $('deckCounts');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) renderHandSheet(b);
  }

  /** Which pile the sheet is showing. Kept across opens so a player who lives
   *  in the discard pile does not have to re-pick it every time. */
  var handSheetPile = 'hand';

  function selectHandSheetPile(pile) {
    if (!pile || pile === handSheetPile) return;
    handSheetPile = pile;
    renderHandSheet();
  }

  /** The three piles the sheet can show. Hand is the live, playable one; the
   *  other two are server-sent read-only views (draw pile deliberately sorted,
   *  not in draw order, so it never leaks what comes next). */
  function handSheetCards(b, pile) {
    if (pile === 'deck') return b.deck || [];
    if (pile === 'discard') return b.discard || [];
    return sortHandByOwner(b);
  }

  var HAND_SHEET_EMPTY = {
    hand: 'Your hand is empty — end the turn to draw.',
    deck: 'Your deck is empty — it reshuffles from the discard.',
    discard: 'Nothing discarded yet this battle.'
  };

  function renderHandSheet(b) {
    b = b || (state.run && state.run.battle);
    var grid = $('handSheetGrid');
    if (!grid || !b) return;
    $('handSheetCountHand').textContent = (b.hand || []).length;
    $('handSheetCountDeck').textContent = b.deck ? b.deck.length : (b.deckCount || 0);
    $('handSheetCountDiscard').textContent = b.discard ? b.discard.length : (b.discardCount || 0);
    var tabs = $('handSheetTabs').querySelectorAll('.hand-sheet-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.pile === handSheetPile;
      tabs[i].classList.toggle('is-on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var cards = handSheetCards(b, handSheetPile);
    var sub = $('handSheetSub');
    if (sub) {
      sub.textContent = cards.length + (cards.length === 1 ? ' card' : ' cards') +
        ' · ' + b.actionPoints + '/' + (b.maxActionPoints || 5) + ' AP';
    }
    grid.innerHTML = '';
    if (!cards.length) {
      grid.appendChild(el('div', 'hand-sheet-empty', HAND_SHEET_EMPTY[handSheetPile]));
      return;
    }
    var live = handSheetPile === 'hand';
    cards.forEach(function (card) {
      var c = el('div', playCardClass(card) + (live ? '' : ' pile-card'));
      c.dataset.owner = card.ownerId;
      c.innerHTML = playCardMarkup(card);
      applyCardFrame(c);
      if (live) {
        c.addEventListener('click', function () {
          toggleHandSheet(false);
          focusHandCard(card.instanceId);
        });
      }
      grid.appendChild(c);
    });
    fitPlayCards(grid);
  }

  /** Picking a card in the sheet hands it back to the fan focused — the same
   *  state tapping it in the fan gives it — and scrolls it to the middle so it
   *  is under the thumb, ready to drag out. (A hand that fits on screen does
   *  not scroll at all; then the focus highlight is the whole cue.) */
  function focusHandCard(instanceId) {
    var b = state.run && state.run.battle;
    if (!b || b.phase !== 'PLAYER_INPUT') return;
    var sorted = sortHandByOwner(b);
    var index = -1;
    sorted.forEach(function (card, i) { if (card.instanceId === instanceId) index = i; });
    if (index < 0) return;
    state.selectedCardId = instanceId;
    renderBattle();
    var hand = $('handRow');
    var node = hand ? hand.querySelectorAll('.playcard')[index] : null;
    if (!node) return;
    hand.scrollLeft = node.offsetLeft + (node.offsetWidth / 2) - (hand.clientWidth / 2);
    layoutHandFan(hand);
  }

  function battleEndLabel(b) {
    return campaignBattle ? 'Return to Adventure' : (b.phase === 'WON' ? 'Claim Rewards' : 'End Expedition');
  }

  /**
   * Battle Recap: on a portrait phone it is a page of the battle tray (so a
   * tapped name or card opens its sheet with Back to the recap); elsewhere the
   * turn ledger panel opens with the recap totals on top.
   */
  function openBattleRecap() {
    var b = state.run && state.run.battle;
    if (!b || (b.phase !== 'WON' && b.phase !== 'LOST')) return;
    if (!(siegeFabActive() && siegeFabScreen() === 'battleScreen')) {
      toggleLedger($('ledgerPanel').classList.contains('hidden'));
      return;
    }
    if (sfab.menu === 'knight' && sfab.page === 'recap' && !sfab.detail) { closeSiegeFabPanels(); return; }
    closeSiegeFabPanels();
    sfab.suppressClose = true;
    setTimeout(function () { sfab.suppressClose = false; }, 0);
    sfab.menu = 'knight';
    sfab.page = 'recap';
    renderBattleMenu();
    $('knightMenu').classList.remove('hidden');
    $('knightMenu').scrollTop = 0;
    document.body.classList.add('sfab-menu-open');
    fitBattleMenuTray();
    syncBattleMenuWings();
    syncSiegeFabFace();
  }

  /** Per-unit totals for the recap, added up from the turn ledger's tallies. */
  function battleRecapTotals(b) {
    var entries = b.turnLog || [];
    var byKey = {};
    var order = [];
    entries.forEach(function (e) {
      if (!e.actor || (e.side !== 'you' && e.side !== 'foe')) return;
      var key = e.side + '|' + e.actor;
      var row = byKey[key];
      if (!row) {
        row = byKey[key] = { name: e.actor, side: e.side, dmg: 0, heal: 0, shield: 0, ko: 0, moves: 0 };
        order.push(row);
      }
      row.moves += e.card ? 1 : 0;
      row.dmg += e.dmg || 0;
      row.heal += e.heal || 0;
      row.shield += e.shield || 0;
      row.ko += e.ko || 0;
    });
    var sum = function (side, field) {
      return order.reduce(function (n, r) { return n + (r.side === side ? r[field] : 0); }, 0);
    };
    return {
      you: order.filter(function (r) { return r.side === 'you'; }),
      foe: order.filter(function (r) { return r.side === 'foe'; }),
      dealt: sum('you', 'dmg'),
      taken: sum('foe', 'dmg'),
      healed: sum('you', 'heal'),
      kos: sum('you', 'ko'),
      // The server keeps the newest 120 ledger rows; a long fight loses its start.
      trimmed: entries.length > 0 && entries[0].round > 1
    };
  }

  /** The recap's headline numbers and one row per unit, shared by the tray and the panel. */
  function battleRecapSummaryHtml(b) {
    var t = battleRecapTotals(b);
    var rounds = b.roundNumber || 1;
    var head = (b.phase === 'WON' ? 'Won' : 'Lost') + ' in ' + rounds + ' round' + (rounds === 1 ? '' : 's');
    var stat = function (label, value, cls) {
      return '<span class="recap-stat ' + cls + '"><b>' + value + '</b><small>' + label + '</small></span>';
    };
    var unitRow = function (r) {
      var bits = '';
      if (r.dmg) bits += '<span class="ledger-amt dmg">\u2694 ' + r.dmg + '</span>';
      if (r.heal) bits += '<span class="ledger-amt heal">\u2764 +' + r.heal + '</span>';
      if (r.shield) bits += '<span class="ledger-amt shield">\u25C7 ' + r.shield + '</span>';
      if (r.ko) bits += '<span class="ledger-amt ko">\u2620 KO' + (r.ko > 1 ? ' \u00D7' + r.ko : '') + '</span>';
      return '<div class="recap-unit ' + r.side + '"><span class="recap-unit-name">' + esc(r.name) + '</span>' +
        '<span class="recap-unit-moves">' + r.moves + ' move' + (r.moves === 1 ? '' : 's') + '</span>' +
        '<span class="recap-unit-amts">' + (bits || '<span class="recap-quiet">\u2014</span>') + '</span></div>';
    };
    return '<div class="battle-recap">' +
      '<div class="recap-headline ' + (b.phase === 'WON' ? 'win' : 'lose') + '">' + head + '</div>' +
      '<div class="recap-stats">' + stat('dealt', t.dealt, 'dmg') + stat('taken', t.taken, 'taken') +
        stat('healed', t.healed, 'heal') + stat('KOs', t.kos, 'ko') + '</div>' +
      (t.you.length ? '<div class="recap-label">Your side</div>' + t.you.map(unitRow).join('') : '') +
      (t.foe.length ? '<div class="recap-label">Foes</div>' + t.foe.map(unitRow).join('') : '') +
      (t.trimmed ? '<p class="recap-note">The ledger keeps the most recent actions, so the first rounds are not counted.</p>' : '') +
    '</div>';
  }

  function renderHand(b, over) {
    // Replacing the hand DOM would orphan any in-flight drag ghost (pointer
    // listeners lived on the destroyed card). Drop the drag first.
    abandonActiveCardDrag();
    var hand = $('handRow');
    var wasDealt = hand.dataset.dealt === '1';
    var prevScrollLeft = hand.scrollLeft;
    hand.innerHTML = '';
    if (over) {
      if (campaignBattle && window.AdventureBattleResults) return;
      var wrap = el('div', 'battle-endwrap');
      wrap.appendChild(el('div', 'battle-endtitle ' + (b.phase === 'WON' ? 'win' : 'lose'),
        b.phase === 'WON' ? 'Victory!' : 'Defeat'));
      // On a portrait phone the two actions ride the dock's flanks (see
      // syncBattleEndWings); everywhere else they sit as a pair under the
      // result, Battle Recap on the left and the way on to the right.
      if (!siegeFabActive()) {
        var row = el('div', 'battle-endactions');
        var recapBtn = el('button', 'siege-btn battle-recap-btn', 'Battle Recap');
        recapBtn.type = 'button';
        recapBtn.addEventListener('click', function () { openBattleRecap(); });
        var cont = el('button', 'siege-btn primary', battleEndLabel(b));
        cont.type = 'button';
        cont.disabled = state.busy;
        cont.addEventListener('click', continueRun);
        row.appendChild(recapBtn);
        row.appendChild(cont);
        wrap.appendChild(row);
      }
      hand.appendChild(wrap);
      return;
    }
    var sorted = sortHandByOwner(b);
    var deal = state.dealAnimation;
    state.dealAnimation = false;
    var prevOwner = null;
    sorted.forEach(function (card, i) {
      var groupStart = i > 0 && card.ownerId !== prevOwner;
      prevOwner = card.ownerId;
      var c = el('div', playCardClass(card) + (deal ? ' dealt' : '') + (groupStart ? ' group-start' : ''));
      c.dataset.owner = card.ownerId;
      if (deal) c.style.setProperty('--deal-i', i);
      c.innerHTML = playCardMarkup(card);
      applyCardFrame(c);
      setupCardDrag(c, card);
      hand.appendChild(c);
    });
    bindHandFanScrolling(hand);
    // First deal centers the whole hand; later re-renders (draw/play/end turn)
    // keep whatever part of the hand the player last scrolled to.
    hand.scrollLeft = (deal || !wasDealt) ? (hand.scrollWidth - hand.clientWidth) / 2 : prevScrollLeft;
    if (sorted.length) hand.dataset.dealt = '1';
    layoutHandFan(hand);
    fitPlayCards(hand);
    // The deal animation and fan layout settle after this frame; measure again
    // then, or a phone-sized card can keep text that overflows its panel.
    window.requestAnimationFrame(function () { fitPlayCards(hand); });
  }

  /** Hand cards overflow a single screen, so the hand scrolls horizontally —
   *  swipe left/right (or spin a mouse wheel) to bring other cards to the
   *  center. As the hand scrolls, layoutHandFan() re-arcs the cards so the
   *  centered one sits upright and raised, like a wheel of cards turning
   *  through the middle, while off-center cards rotate away and dip down. */
  function bindHandFanScrolling(hand) {
    if (hand.dataset.wheelBound === '1') return;
    hand.dataset.wheelBound = '1';
    var raf = 0;
    function scheduleLayout() {
      if (raf) return;
      raf = window.requestAnimationFrame(function () { raf = 0; layoutHandFan(hand); });
    }
    hand.addEventListener('scroll', scheduleLayout, { passive: true });
    hand.addEventListener('wheel', function (event) {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      hand.scrollLeft += event.deltaY;
      event.preventDefault();
    }, { passive: false });
    window.addEventListener('resize', scheduleLayout);
  }

  var HAND_FAN_MAX_ANGLE = 16;   // deg a card rotates away from center at the edge
  // px a card RISES above the centered card at the edge. Cards arc UPWARD/outward
  // from the low centered card (like a hand held near the thumbs) rather than
  // dipping below it — a downward dip pushed edge cards past the fan's
  // overflow-y:hidden clip line and cut off their bottoms on phones (r9 bugfix).
  var HAND_FAN_MAX_LIFT = 26;
  var HAND_FAN_MAX_SHRINK = 0.08; // fraction a card shrinks away from center

  /** Re-arcs every card in the hand based on its current scroll position —
   *  distance from the container's horizontal center drives rotation, dip,
   *  and scale, so scrolling reads as a wheel of cards turning past center. */
  function layoutHandFan(hand) {
    hand = hand || $('handRow');
    if (!hand) return;
    var half = hand.clientWidth / 2;
    if (!half) return;
    var centerX = hand.scrollLeft + half;
    var dip = siegeFabActive() ? 1 : -1;
    // Measure every card before writing any style: interleaved, each card's
    // offsetLeft read forced a fresh style and layout pass after the previous
    // card's writes, once per card on every scroll frame and hand render.
    var cards = Array.prototype.slice.call(hand.querySelectorAll('.playcard'));
    var centers = cards.map(function (card) { return card.offsetLeft + (card.offsetWidth / 2); });
    cards.forEach(function (card, i) {
      var cardCenter = centers[i];
      var offset = Math.max(-1.4, Math.min(1.4, (cardCenter - centerX) / half));
      card.style.setProperty('--fan-rot', (offset * HAND_FAN_MAX_ANGLE).toFixed(2) + 'deg');
      // Negative = up: keep the lowest card at the flex-end baseline so nothing
      // dips past the fan's bottom clip line (see HAND_FAN_MAX_LIFT note).
      // On the phone dock the fan arcs over the FAB instead: the middle card
      // rides highest and the edges dip toward the wings (room is reserved
      // under the fan in siege-fab.css so nothing clips).
      card.style.setProperty('--fan-y', (dip * Math.abs(offset) * HAND_FAN_MAX_LIFT).toFixed(1) + 'px');
      card.style.setProperty('--fan-scale', (1 - (Math.abs(offset) * HAND_FAN_MAX_SHRINK)).toFixed(3));
      card.classList.toggle('is-centered', Math.abs(offset) < 0.12);
    });
  }

  /** Cards are played by dragging them onto the battle arena; a tap (no
   *  drag) just brings the card into focus for a closer look. A ghost
   *  follows the pointer while dragging, and drop targets highlight so it's
   *  obvious where the card will land. Targeted cards also draw a curved
   *  arrow from the card to the finger (snapping to a valid unit on hover).
   *
   *  activeCardDrag tracks the in-flight gesture at module scope so a hand
   *  re-render, screen change, or lost pointer capture can always tear the
   *  ghost down — otherwise a clone stays parked over the arena ("stuck card"). */
  var DRAG_THRESHOLD = 8;
  var activeCardDrag = null;
  var TARGET_ARROW_SVG_NS = 'http://www.w3.org/2000/svg';
  var DRAG_ARROW_PALETTES = {
    DAMAGE: { source: '#ffaa55', target: '#ff3344', glow: '#ff6644' },
    EXECUTE: { source: '#ffaa55', target: '#ff3344', glow: '#ff6644' },
    HEAL: { source: '#a8ffd2', target: '#3ce08a', glow: '#5bffae' },
    MAX_HP_BOOST: { source: '#a8ffd2', target: '#3ce08a', glow: '#5bffae' },
    SHIELD: { source: '#9adfff', target: '#76e6ff', glow: '#5cbcff' },
    BUFF_ATK: { source: '#9adfff', target: '#3ea6ff', glow: '#5cbcff' },
    BUFF_SPD: { source: '#9adfff', target: '#3ea6ff', glow: '#5cbcff' },
    SLOW: { source: '#dff0ff', target: '#7adfff', glow: '#a6edff' },
    STUN: { source: '#ffe9a8', target: '#d9b25c', glow: '#ffd066' },
    DRAW: { source: '#e2c2ff', target: '#9a55ff', glow: '#b985ff' },
    SWAP: { source: '#e2c2ff', target: '#9a55ff', glow: '#b985ff' },
    EVOLVE: { source: '#ffe9a8', target: '#ffd066', glow: '#ffe080' },
    default: { source: '#ffd28a', target: '#ff9a3c', glow: '#ffbd70' }
  };
  var dragArrowState = { active: false, raf: 0, source: null, target: null, path: null, startedAt: 0 };

  function dragArrowPalette(card) {
    return DRAG_ARROW_PALETTES[card.effect] || DRAG_ARROW_PALETTES.default;
  }

  function ensureDragArrowLayer() {
    var layer = document.getElementById('siegeDragArrowLayer');
    if (!layer) {
      layer = document.createElementNS(TARGET_ARROW_SVG_NS, 'svg');
      layer.id = 'siegeDragArrowLayer';
      layer.classList.add('siege-target-arrow-layer');
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('focusable', 'false');
      layer.innerHTML = '<path fill="none" stroke-width="10" stroke-linecap="round" opacity="0.2"/>' +
        '<path fill="none" stroke-width="2.5" stroke-linecap="round" opacity="0.95"/>' +
        '<path fill="none" pathLength="1" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="0.06 0.106" opacity="0.65"/>' +
        '<polygon opacity="0.92"/><circle fill="none" stroke-width="2"/>';
      document.body.appendChild(layer);
    }
    return layer;
  }

  function dragArrowClamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function dragArrowControlPoint(source, target, sceneCenterY) {
    var mx = (source.x + target.x) / 2;
    var my = (source.y + target.y) / 2;
    var dx = target.x - source.x;
    var dy = target.y - source.y;
    var len = Math.hypot(dx, dy) || 1;
    var px = -dy / len;
    var py = dx / len;
    var dirSign = my > sceneCenterY ? -1 : 1;
    if (Math.abs(dy) < 8) { px = 0; py = -1; }
    var k = dragArrowClamp(len * 0.2, 24, 140);
    return { x: mx + (px * k * dirSign), y: my + (py * k * dirSign) };
  }

  function dragArrowPath(source, control, target) {
    return 'M ' + source.x.toFixed(1) + ' ' + source.y.toFixed(1) +
      ' Q ' + control.x.toFixed(1) + ' ' + control.y.toFixed(1) +
      ' ' + target.x.toFixed(1) + ' ' + target.y.toFixed(1);
  }

  function dragArrowQuadPoint(source, control, target, t) {
    var u = 1 - t;
    return {
      x: (u * u * source.x) + (2 * u * t * control.x) + (t * t * target.x),
      y: (u * u * source.y) + (2 * u * t * control.y) + (t * t * target.y)
    };
  }

  function dragArrowPoint(el, verticalFraction) {
    if (!el) return null;
    var rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height * verticalFraction };
  }

  function drawDragArrow(timestamp) {
    dragArrowState.raf = 0;
    if (!dragArrowState.active) return;
    var source = dragArrowState.source;
    var target = dragArrowState.target;
    if (!source || !target) return;
    var svg = ensureDragArrowLayer();
    var shapes = svg.children;
    var control = dragArrowControlPoint(source, target, window.innerHeight / 2);
    var path = dragArrowPath(source, control, target);
    if (path !== dragArrowState.path) {
      dragArrowState.path = path;
      for (var i = 0; i < 3; i++) shapes[i].setAttribute('d', path);
      var tail = dragArrowQuadPoint(source, control, target, 0.965);
      var angle = Math.atan2(target.y - tail.y, target.x - tail.x);
      var leftX = target.x - Math.cos(angle - 0.52) * 14;
      var leftY = target.y - Math.sin(angle - 0.52) * 14;
      var rightX = target.x - Math.cos(angle + 0.52) * 14;
      var rightY = target.y - Math.sin(angle + 0.52) * 14;
      shapes[3].setAttribute('points', target.x + ',' + target.y + ' ' + leftX + ',' + leftY + ' ' + rightX + ',' + rightY);
      shapes[4].setAttribute('cx', target.x);
      shapes[4].setAttribute('cy', target.y);
    }
    var elapsed = Math.max(0, timestamp - dragArrowState.startedAt);
    shapes[2].setAttribute('stroke-dashoffset', -((elapsed * 0.0006) % 1));
    var pulse = (Math.sin(elapsed * 0.01) + 1) / 2;
    shapes[4].setAttribute('r', 8 + 4 * pulse);
    shapes[4].setAttribute('opacity', 0.22 + 0.2 * pulse);
    svg.classList.add('is-active');
    dragArrowState.raf = window.requestAnimationFrame(drawDragArrow);
  }

  function livingEnemies(b) {
    return (b && b.enemies ? b.enemies : []).filter(function (e) { return e.alive; });
  }

  function soleLivingEnemy(b) {
    var live = livingEnemies(b);
    return live.length === 1 ? live[0] : null;
  }

  function cardTargetsSingleEnemy(card) {
    return Boolean(card && card.target === 'ENEMY_SINGLE');
  }

  /** True when the player must drop onto a specific unit sprite. */
  function cardNeedsSpriteTarget(card, b) {
    if (!card || !card.needsTarget) return false;
    if (cardTargetsSingleEnemy(card) && soleLivingEnemy(b)) return false;
    return true;
  }

  function startDragArrow(card, ghostEl, clientX, clientY) {
    clearDragArrow();
    var source = dragArrowPoint(ghostEl, 0.5);
    if (!source) return;
    // The ghost translates with the pointer. Measure once and carry its
    // centre along with each move instead of measuring the card every frame.
    dragArrowState.offsetX = source.x - clientX;
    dragArrowState.offsetY = source.y - clientY;
    var svg = ensureDragArrowLayer();
    var palette = dragArrowPalette(card);
    var shapes = svg.children;
    svg.setAttribute('viewBox', '0 0 ' + window.innerWidth + ' ' + window.innerHeight);
    shapes[0].setAttribute('stroke', palette.glow);
    shapes[1].setAttribute('stroke', palette.source);
    shapes[3].setAttribute('fill', palette.target);
    shapes[4].setAttribute('stroke', palette.target);
    dragArrowState.active = true;
    dragArrowState.startedAt = performance.now();
  }

  function updateDragArrow(clientX, clientY, snapEl) {
    if (!dragArrowState.active) return;
    dragArrowState.source = { x: clientX + dragArrowState.offsetX, y: clientY + dragArrowState.offsetY };
    dragArrowState.target = dragArrowPoint(snapEl, 0.42) || { x: clientX, y: clientY };
    if (!dragArrowState.raf) dragArrowState.raf = window.requestAnimationFrame(drawDragArrow);
  }

  function clearDragArrow() {
    dragArrowState.active = false;
    dragArrowState.source = null;
    dragArrowState.target = null;
    dragArrowState.path = null;
    if (dragArrowState.raf) {
      window.cancelAnimationFrame(dragArrowState.raf);
      dragArrowState.raf = 0;
    }
    var svg = document.getElementById('siegeDragArrowLayer');
    if (svg) svg.classList.remove('is-active');
  }

  /** Tear down any in-flight card drag (ghost, arrow, hover rings). Safe to
   *  call when idle — also sweeps orphan `.playcard-ghost` nodes left behind
   *  if a prior cleanup was skipped (hand re-render / lost capture). */
  function abandonActiveCardDrag() {
    if (activeCardDrag && typeof activeCardDrag.cleanup === 'function') {
      activeCardDrag.cleanup();
    }
    activeCardDrag = null;
    Array.prototype.forEach.call(document.querySelectorAll('.playcard-ghost'), function (node) {
      if (node.parentNode) node.parentNode.removeChild(node);
    });
    clearDragArrow();
    document.body.classList.remove('siege-drag-active', 'siege-card-dragging');
    var stage = $('battleStage');
    if (stage) stage.classList.remove('drop-hover');
    Array.prototype.forEach.call(document.querySelectorAll('.sprite.targetable, .sprite.drop-hover'), function (n) {
      n.classList.remove('targetable');
      n.classList.remove('drop-hover');
    });
  }

  function setupCardDrag(cardEl, card) {
    var pointerId = null;
    var startX = 0, startY = 0, dragOffsetX = 0, dragOffsetY = 0;
    var dragging = false;
    var ghost = null;
    var docBound = false;

    function canInteract() {
      var b = state.run && state.run.battle;
      return Boolean(b) && b.phase === 'PLAYER_INPUT' && !state.busy;
    }

    function beginGhost(clientX, clientY) {
      var rect = cardEl.getBoundingClientRect();
      dragOffsetX = clientX - rect.left;
      dragOffsetY = clientY - rect.top;
      ghost = cardEl.cloneNode(true);
      ghost.classList.add('playcard-ghost');
      ghost.style.position = 'fixed';
      ghost.style.left = rect.left + 'px';
      ghost.style.top = rect.top + 'px';
      ghost.style.width = rect.width + 'px';
      ghost.style.margin = '0';
      ghost.style.setProperty('--fan-rot', '0deg');
      ghost.style.setProperty('--fan-y', '0px');
      ghost.style.setProperty('--fan-scale', '1');
      document.body.appendChild(ghost);
      cardEl.classList.add('playcard-dragsource');
      // Any card in flight: overlays over the arena (the spar coach) fade so the targets show through.
      document.body.classList.add('siege-card-dragging');
      collapseSparCoach();
      // Targeted drag: dim the arena behind the overlays so the lock-on ring +
      // trajectory arc read as the focus (CSS scrim keyed off this body class).
      if (cardNeedsSpriteTarget(card, state.run.battle)) {
        startDragArrow(card, ghost, clientX, clientY);
        document.body.classList.add('siege-drag-active');
      }
    }

    function moveGhost(clientX, clientY) {
      if (!ghost) return;
      ghost.style.left = (clientX - dragOffsetX) + 'px';
      ghost.style.top = (clientY - dragOffsetY) + 'px';
    }

    function updateDropHover(clientX, clientY) {
      var stage = $('battleStage');
      if (!stage) return;
      var hitEl = document.elementFromPoint(clientX, clientY);
      var overStage = Boolean(hitEl && stage.contains(hitEl));
      stage.classList.toggle('drop-hover', overStage);
      Array.prototype.forEach.call(document.querySelectorAll('.sprite.drop-hover'), function (n) { n.classList.remove('drop-hover'); });
      var snapEl = cardNeedsSpriteTarget(card, state.run.battle) ? nearestDropTarget(clientX, clientY) : null;
      if (snapEl) snapEl.classList.add('drop-hover');
      if (cardNeedsSpriteTarget(card, state.run.battle)) updateDragArrow(clientX, clientY, snapEl);
    }

    /** The valid target the arrow locks onto: the one under the finger, or
     *  else the nearest within SNAP_RANGE of its unit (plate + art box), so a
     *  drag only has to get close. Measured from the box's edge, not its
     *  centre, so big and small sprites are equally easy to hit. */
    var SNAP_RANGE = 90;
    function nearestDropTarget(x, y) {
      var best = null, bestD = Infinity;
      Array.prototype.forEach.call(document.querySelectorAll('#battleStage .sprite'), function (el) {
        if (!isValidDropTarget(el)) return;
        var r = el.getBoundingClientRect();
        if (!r.width) return;
        var dx = Math.max(r.left - x, 0, x - r.right);
        var dy = Math.max(r.top - y, 0, y - r.bottom);
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < bestD) { bestD = d; best = el; }
      });
      return bestD <= SNAP_RANGE ? best : null;
    }

    function isValidDropTarget(spriteEl) {
      var wantsEnemy = card.target === 'ENEMY_SINGLE';
      var isEnemy = spriteEl.dataset.side === 'ENEMY';
      var alive = !spriteEl.classList.contains('dead');
      return alive && (wantsEnemy ? isEnemy : !isEnemy);
    }

    function unbindDocListeners() {
      if (!docBound) return;
      document.removeEventListener('pointermove', onDocPointerMove, true);
      document.removeEventListener('pointerup', onDocPointerUp, true);
      document.removeEventListener('pointercancel', onDocPointerCancel, true);
      docBound = false;
    }

    function cleanup() {
      unbindDocListeners();
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      ghost = null;
      clearDragArrow();
      document.body.classList.remove('siege-drag-active', 'siege-card-dragging');
      if (cardEl && cardEl.classList) {
        cardEl.classList.remove('playcard-dragsource');
        cardEl.classList.remove('playcard-pressed');
      }
      var stage = $('battleStage');
      if (stage) stage.classList.remove('drop-hover');
      Array.prototype.forEach.call(document.querySelectorAll('.sprite.targetable, .sprite.drop-hover'), function (n) {
        n.classList.remove('targetable');
        n.classList.remove('drop-hover');
      });
      dragging = false;
      pointerId = null;
      if (activeCardDrag && activeCardDrag.cardEl === cardEl) activeCardDrag = null;
    }

    function onDocPointerMove(event) {
      if (pointerId === null || event.pointerId !== pointerId) return;
      var dx = event.clientX - startX, dy = event.clientY - startY;
      if (!dragging) {
        if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
        dragging = true;
        beginGhost(startX, startY);
        if (cardNeedsSpriteTarget(card, state.run.battle)) highlightTargets(card);
      }
      event.preventDefault();
      moveGhost(event.clientX, event.clientY);
      updateDropHover(event.clientX, event.clientY);
    }

    function finish(event) {
      if (pointerId === null || event.pointerId !== pointerId) return;
      var wasDragging = dragging;
      var dropX = event.clientX, dropY = event.clientY;
      try {
        if (cardEl.hasPointerCapture && cardEl.hasPointerCapture(pointerId)) {
          cardEl.releasePointerCapture(pointerId);
        }
      } catch (err) { /* element may already be gone */ }
      cleanup();
      if (!wasDragging) { toggleCardFocus(card); return; }
      if (!canInteract() || !card.playable) return;
      var b = state.run.battle;
      // A targeted card plays on whatever the arrow had locked onto, even if
      // the finger lifted just off the arena's edge.
      var snapped = cardNeedsSpriteTarget(card, b) ? nearestDropTarget(dropX, dropY) : null;
      if (snapped) { playCard(card.instanceId, snapped.dataset.id); return; }
      var dropEl = document.elementFromPoint(dropX, dropY);
      var stage = $('battleStage');
      if (!dropEl || !stage || !stage.contains(dropEl)) return; // dropped off the arena — cancel
      if (cardNeedsSpriteTarget(card, b)) {
        toast('Drop ' + card.name + ' on a valid target.');
        return;
      }
      var soleEnemy = cardTargetsSingleEnemy(card) ? soleLivingEnemy(b) : null;
      playCard(card.instanceId, soleEnemy ? soleEnemy.id : null);
    }

    function onDocPointerUp(event) { finish(event); }
    function onDocPointerCancel(event) {
      if (pointerId === null || event.pointerId !== pointerId) return;
      cleanup();
    }

    cardEl.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!canInteract() || !card.playable) return;
      // One drag at a time — drop any leftover session before starting.
      abandonActiveCardDrag();
      pointerId = event.pointerId;
      startX = event.clientX; startY = event.clientY;
      dragging = false;
      // Held cards sit above their overlapping neighbours immediately, before
      // the drag threshold — the same lift a tap gives, so what you grabbed is
      // fully visible.
      cardEl.classList.add('playcard-pressed');
      activeCardDrag = { cardEl: cardEl, cleanup: cleanup };
      // Document listeners survive the source card being destroyed mid-drag
      // (hand re-render / capture loss), which is what left stuck ghosts.
      if (!docBound) {
        document.addEventListener('pointermove', onDocPointerMove, true);
        document.addEventListener('pointerup', onDocPointerUp, true);
        document.addEventListener('pointercancel', onDocPointerCancel, true);
        docBound = true;
      }
      try {
        if (cardEl.setPointerCapture) cardEl.setPointerCapture(pointerId);
      } catch (err) { /* older WebViews can throw if the pointer already ended */ }
    });

    cardEl.addEventListener('lostpointercapture', function (event) {
      if (pointerId === null || event.pointerId !== pointerId) return;
      // Capture often drops when the hand re-renders and destroys the source
      // card. If a ghost is already up, tear it down; if we haven't crossed
      // the drag threshold yet, keep the document listeners so pointerup can
      // still resolve the tap.
      if (dragging) cleanup();
    });
  }

  // Tabbing away / minimizing mid-drag also orphans the ghost on some phones.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') abandonActiveCardDrag();
  });
  window.addEventListener('blur', function () { abandonActiveCardDrag(); });
  window.addEventListener('pagehide', function () { abandonActiveCardDrag(); });

  /** Groups the hand by owning Siegeling (left-to-right party order), Knight
   *  cards last; cards belonging to the same character always sit together. */
  function sortHandByOwner(b) {
    var rank = {};
    (b.allies || []).forEach(function (a, i) { rank[a.id] = i; });
    return b.hand.slice().sort(function (x, y) {
      var rx = x.ownerId in rank ? rank[x.ownerId] : 999;
      var ry = y.ownerId in rank ? rank[y.ownerId] : 999;
      return rx - ry;
    });
  }

  function effectClass(effect) {
    if (effect === 'DAMAGE' || effect === 'EXECUTE') return 'dmg';
    if (effect === 'HEAL' || effect === 'MAX_HP_BOOST') return 'heal';
    if (effect === 'SHIELD') return 'shield';
    if (effect === 'EVOLVE') return 'evo';
    return 'buff';
  }
  /** "(all)" whenever a card sweeps its whole side, so the reach is on the face. */
  function allSuffix(card) {
    return (card.target === 'ALL_ENEMIES' || card.target === 'ALLY_ALL') ? ' (all)' : '';
  }
  /** Mirrors SiegeCombatEngine's GAIN_AP floor so the face never promises
   *  fewer points than the play actually grants. */
  function apGain(card) {
    return Math.max(1, card && card.value ? card.value : 0);
  }
  function effectLabel(card) {
    switch (card.effect) {
      case 'DAMAGE': {
        var boosted = (card.boostedValue != null && card.boostedValue > card.value)
          ? '<span class="pc-boost">' + card.boostedValue + '</span> <s>' + card.value + '</s>'
          : card.value;
        return '⚔ ' + boosted + ' dmg' + allSuffix(card);
      }
      case 'HEAL': return '➕ Heal ' + card.value + allSuffix(card);
      case 'SHIELD': return '🛡 Shield ' + card.value + allSuffix(card);
      case 'MAX_HP_BOOST': return '❤ +' + card.value + ' max HP' + allSuffix(card);
      case 'BUFF_ATK': return '↑ +' + card.value + ' attack' + buffWindowText(card) + allSuffix(card);
      case 'BUFF_SPD': return '↑ +' + card.value + ' speed' + buffWindowText(card) + allSuffix(card);
      case 'SLOW': return '❄ Slow' + allSuffix(card);
      case 'STUN': return '💫 Stun' + allSuffix(card);
      case 'DRAW': return '🃏 Draw ' + card.value;
      case 'GAIN_AP': return '⚡ +' + apGain(card) + ' AP';
      case 'EXECUTE': return '☠ Destroy';
      case 'SWAP': return '⇄ Swap notches';
      case 'EVOLVE': return '🌟 Evolve!';
      default: return card.effect;
    }
  }

  /** Tapping a card (without dragging it) just brings it into focus — a
   *  closer look, not a play attempt. Playing a card means dragging it onto
   *  the battle arena (see setupCardDrag). */
  function toggleCardFocus(card) {
    var b = state.run.battle;
    if (!b || b.phase !== 'PLAYER_INPUT') return;
    // Phone: a tap aims the card in the FAB tray instead (drag still plays it).
    if (siegeFabActive()) { openSiegeAim(card); return; }
    state.selectedCardId = state.selectedCardId === card.instanceId ? null : card.instanceId;
    renderBattle();
  }

  function onUnitClick(u) {
    if (state.busy) return;
    if (sfab && sfab.aimCardId && siegeAimUnitTap(u)) return;
    var sel = state.knightSelectedItem ? findKnightItem(state.run, state.knightSelectedItem) : null;
    if (sel && state.run && state.run.battle && state.run.battle.phase === 'PLAYER_INPUT') {
      var isKnight = state.run.battle.knight && state.run.battle.knight.id === u.id;
      if (knightTargetValid(sel, u, isKnight)) {
        useKnightItemInBattle(sel.id, u.id);
        return;
      }
      toast(sel.kind === 'REVIVE' ? 'Choose a fallen Siegeling.' : 'Choose a living ally who needs healing.');
      return;
    }
    showBattleUnitDetails(u);
  }

  /** " (2)" — the rounds a timed buff has left; empty for battle-long buffs. */
  function buffClock(rounds) {
    var n = Number(rounds);
    return n > 0 ? '<span class="sp-buff-clock"> (' + n + ')</span>' : '';
  }

  /** Cards, abilities, and evolution info for any battlefield unit (allies AND enemies). */
  function battleUnitEffects(u) {
    var effects = [];
    if (Number(u.shield) > 0) effects.push({ icon: '🛡', label: '+' + u.shield + ' Shield', detail: 'Absorbs damage until the unit\'s next turn', negative: false });
    if (Number(u.attackBuff) > 0) {
      effects.push({ icon: '⚔', label: '+' + u.attackBuff + ' Attack',
        detail: buffDetail(u.attackBuffTimed, u.attackBuffRounds, 'damage'), negative: false });
    }
    // The standing speed bonus is what the plate shows minus the base, plus the
    // timed buffs, which sit outside `speed` so they can lapse on their own clock.
    var spdBonus = Math.max(0, Number(u.speed || 0) - Number(u.baseSpeed || 0)) + Number(u.speedBuffTimed || 0);
    if (Number(u.baseSpeed) > 0 && spdBonus > 0) {
      effects.push({ icon: '⚡', label: '+' + spdBonus + ' Speed',
        detail: buffDetail(u.speedBuffTimed, u.speedBuffRounds, 'speed'), negative: false });
    }
    if (Number(u.maxHpBonus) > 0) effects.push({ icon: '❤', label: '+' + u.maxHpBonus + ' Max Health', detail: 'Battle health bonus', negative: false });
    (u.statuses || []).forEach(function (status) {
      var meta = STATUS_META[status];
      if (!meta) return;
      var rounds = Number((u.statusRounds || {})[status]);
      // Rounds print only for statuses that run a real clock. BURN/POISON hold
      // BURN_ROUNDS (99) for the whole battle and the consumed-on-next-action
      // ones sit behind a 2-round safety net, so showing either reads as a
      // promise the engine never made ("Burn · 99 rounds").
      var clock = meta.timed && rounds > 0 ? ' · ' + rounds + ' round' + (rounds === 1 ? '' : 's') : '';
      effects.push({ icon: meta.icon, label: meta.label, detail: meta.tip + clock, negative: true });
    });
    return effects;
  }

  /**
   * Detail line for a stat buff: how long the timed part has left, and whether
   * any of it is the battle-long loadout bonus that never fades.
   */
  function buffDetail(timed, rounds, word) {
    var n = Number(rounds);
    if (Number(timed) > 0 && n > 0) {
      return 'Battle ' + word + ' bonus · ' + n + ' round' + (n === 1 ? '' : 's') + ' left';
    }
    return 'Battle ' + word + ' bonus · lasts the battle';
  }

  /* ---------- sprite finishes ----------
     A Siegeling's battle cutout can wear a skin for every card finish the
     account owns for that card in the Collection, each a sprite-sized take on
     the card's look: Holo a soft pastel sheen, SP an iridescent colour drift,
     HSP that plus a rainbow aura, GOLD the creature's own colours in a pulsing
     gold aura (as the GOLD card keeps its art in colour on a gold card), and
     CARAT the whole creature cast in gold (as the CARAT card is). A sprite has
     no SP art, so GSP and GSPx add no skin of their own; owning them unlocks
     both gold skins. A skin needs that version or higher - the ladder includes
     the tiers below. The pick is
     a look only - the server never sees it - so it lives in this browser, per
     card. Ownership comes from /api/player/progression; a guest owns none. */
  var SPRITE_FINISH_KEY = 'siegeSpriteFinish';
  var FINISH_LADDER = ['STANDARD', 'HOLO', 'SP', 'HSP', 'GOLD', 'CARAT', 'GSP', 'GSPX'];
  var SPRITE_FINISHES = [
    { key: 'NONE', label: 'Normal', needs: null },
    { key: 'HOLO', label: 'Holo', name: 'Holographic', needs: 'HOLO' },
    { key: 'SP', label: 'SP', name: 'Special', needs: 'SP' },
    { key: 'HSP', label: 'HSP', name: 'Holographic Special', needs: 'HSP' },
    { key: 'GOLD', label: 'Gold', name: 'Gold', needs: 'GOLD' },
    { key: 'CARAT', label: 'CARAT', name: 'Carat', needs: 'CARAT' }
  ];
  var ownedFinishTiers = {}; // lower-cased card id -> a FINISH_LADDER key

  function loadOwnedFinishes() {
    fetch('/api/player/progression', { credentials: 'same-origin', headers: authHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var p = data && data.progression;
        if (!p) return;
        var tiers = {};
        function mark(ids, tier) {
          (ids || []).forEach(function (id) { if (id) tiers[String(id).toLowerCase()] = tier; });
        }
        mark(p.holoCards, 'HOLO');
        mark(p.holoArtCards, 'SP');
        mark(p.holographicCards, 'HSP');
        mark(p.plainGoldCards, 'GOLD');
        mark(p.caratCards, 'CARAT');
        mark(p.goldCards, 'GSP');
        mark(p.holoGoldCards, 'GSPX');
        ownedFinishTiers = tiers;
        if (state.run && state.run.battle && document.body.dataset.screen === 'battleScreen') renderBattle();
      })
      .catch(function () { /* guests and offline play keep plain sprites */ });
  }

  // Owning a finish owns every skin at or below it on the ladder.
  function finishUnlocked(cardId, finish) {
    if (!finish.needs) return true;
    var tier = ownedFinishTiers[String(cardId || '').toLowerCase()] || 'STANDARD';
    return FINISH_LADDER.indexOf(tier) >= FINISH_LADDER.indexOf(finish.needs);
  }

  function readFinishPrefs() {
    try { return JSON.parse(localStorage.getItem(SPRITE_FINISH_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  // The finish a unit wears: its saved pick, if the account still owns it.
  function spriteFinishFor(cardId) {
    if (!cardId) return 'NONE';
    var pick = readFinishPrefs()[String(cardId).toLowerCase()];
    // The gold-cast skin was saved as 'GSP' before CARAT took that look.
    if (pick === 'GSP') pick = 'CARAT';
    var finish = SPRITE_FINISHES.filter(function (f) { return f.key === pick; })[0];
    return finish && finishUnlocked(cardId, finish) ? finish.key : 'NONE';
  }

  function saveSpriteFinish(cardId, key) {
    var prefs = readFinishPrefs();
    if (key === 'NONE') delete prefs[String(cardId).toLowerCase()];
    else prefs[String(cardId).toLowerCase()] = key;
    try { localStorage.setItem(SPRITE_FINISH_KEY, JSON.stringify(prefs)); } catch (e) { /* private mode */ }
  }

  function spriteFinishPicker(cardId) {
    var current = spriteFinishFor(cardId);
    return '<div class="um-cards-title">Look</div><div class="um-finishes" data-finish-card="' + esc(cardId) + '">' +
      SPRITE_FINISHES.map(function (f) {
        var open = finishUnlocked(cardId, f);
        return '<button type="button" class="um-finish fx-chip-' + f.key.toLowerCase() + (f.key === current ? ' on' : '') +
          (open ? '' : ' is-locked') + '" data-finish="' + f.key + '"' + (open ? '' : ' disabled') +
          ' title="' + esc(!f.name ? f.label : open ? f.name : f.name + ' unlocks when you own the ' + f.name + ' version (or higher) of this card') + '">' +
          (open ? '' : '🔒 ') + esc(f.label) + '</button>';
      }).join('') + '</div>' +
      (SPRITE_FINISHES.some(function (f) { return !finishUnlocked(cardId, f); })
        ? '<div class="um-finish-note">Each skin unlocks when you own that version of this card (or a higher one) in your Collection.</div>' : '');
  }

  function showBattleUnitDetails(u) {
    var run = state.run;
    if (u.side === 'ENEMY') {
      var intentNote = isStunned(u) ? ' · Stunned — skips its next action'
        : u.intent ? ' · Next: ' + u.intent.name : '';
      showUnitModal({
        name: u.name, element: u.element, artUrl: u.artUrl,
        subtitle: 'Enemy · HP ' + u.hp + '/' + u.maxHp + ' · ⚡ ' + u.speed + intentNote,
        cards: u.abilities || [], effects: battleUnitEffects(u)
      });
      return;
    }
    var member = (run.party || []).find(function (p) { return p.id === u.id; });
    var evoNote = '';
    if (u.hasEvolution) {
      var target = member && member.evolvesTo ? ' → ' + member.evolvesTo : '';
      evoNote = u.evoReady ? ' · 🌟 Evolution ready' + target
        : ' · 🌟 Gauge ' + u.evoGauge + '/' + u.evoGaugeMax + target;
    } else if (u.hasSignature) {
      evoNote = u.evoReady ? ' · ✦ Signature Ultimate ready'
        : ' · ✦ Ultimate gauge ' + u.evoGauge + '/' + u.evoGaugeMax;
    }
    showUnitModal({
      name: u.name, element: u.element, artUrl: u.artUrl,
      subtitle: 'HP ' + u.hp + '/' + u.maxHp + ' · ⚡ ' + u.speed + evoNote,
      cards: member ? (member.cards || []) : [], effects: battleUnitEffects(u),
      finishCardId: u.artUrl ? u.displayCardId : null
    });
  }

  function currentCard() {
    var b = state.run.battle; if (!b) return null;
    return b.hand.find(function (c) { return c.instanceId === state.selectedCardId; });
  }

  /** The focused card (tapped, not dragged) shows a drag hint; if it needs a
   *  target, valid drop targets glow so it's clear where to drag it. */
  function updateHint(b, over) {
    var hint = $('battleHint');
    if (over) { hint.textContent = ''; highlightTargets(null); return; }
    if (b.phase !== 'PLAYER_INPUT') { hint.textContent = 'Enemies are acting…'; highlightTargets(null); highlightKnightTargets(null); return; }
    var selItem = state.knightSelectedItem ? findKnightItem(state.run, state.knightSelectedItem) : null;
    if (selItem) {
      highlightTargets(null);
      highlightKnightTargets(selItem);
      hint.textContent = selItem.kind === 'REVIVE'
        ? 'Tap a fallen Siegeling to play ' + selItem.name + '.'
        : 'Tap an ally to share ' + selItem.name + '.';
      return;
    }
    var card = currentCard();
    if (card) {
      var needsSprite = cardNeedsSpriteTarget(card, b);
      highlightTargets(needsSprite ? card : null);
      highlightKnightTargets(null);
      hint.textContent = needsSprite
        ? 'Drag ' + card.name + ' onto a ' + (card.target === 'ENEMY_SINGLE' ? 'target enemy' : 'friendly Siegeling') + '.'
        : 'Drag ' + card.name + ' onto the battlefield to play it.';
    } else {
      highlightTargets(null);
      highlightKnightTargets(null);
      hint.textContent = noPlayHint(b) || 'Drag a card onto the battlefield to play it (' + b.actionPoints + ' AP left), or End Turn.';
    }
  }

  /** When no card in hand can be played (say the only Siegeling is stunned), the hint says so instead of asking for one. */
  function noPlayHint(b) {
    var hand = b.hand || [];
    if (!hand.length || hand.some(function (c) { return c.playable; })) return '';
    var up = (b.allies || []).filter(function (u) { return u.alive; });
    var stunned = up.filter(isStunned);
    if (up.length && stunned.length === up.length) {
      return (up.length === 1 ? up[0].name + ' is' : 'Your team is') + ' stunned and skips this turn. Tap End Turn.';
    }
    return 'No card can be played right now. Tap End Turn.';
  }

  function highlightKnightTargets(item) {
    Array.prototype.forEach.call(document.querySelectorAll('.sprite.ally'), function (node) {
      if (!item) { node.classList.remove('targetable'); return; }
      var id = node.dataset.id;
      var u = (state.run.battle.allies || []).find(function (a) { return a.id === id; });
      var isKnight = state.run.battle.knight && state.run.battle.knight.id === id;
      node.classList.toggle('targetable', u && knightTargetValid(item, u, isKnight));
    });
    var knightNode = $('knightPlate');
    if (siegeFabActive()) return; // the HP chip takes the heal (renderSiegeFabBattle)
    if (knightNode && state.run.battle.knight && item && item.kind === 'HEAL') {
      knightNode.classList.toggle('targetable', knightTargetValid(item, state.run.battle.knight, true));
      if (knightNode.classList.contains('targetable')) {
        knightNode.onclick = function () { useKnightItemInBattle(item.id, state.run.battle.knight.id); };
      } else {
        knightNode.onclick = null;
      }
    } else if (knightNode) {
      knightNode.classList.remove('targetable');
      knightNode.onclick = null;
    }
  }

  function highlightTargets(card) {
    Array.prototype.forEach.call(document.querySelectorAll('.sprite'), function (node) {
      if (!card) { node.classList.remove('targetable'); return; }
      var wantsEnemy = card.target === 'ENEMY_SINGLE';
      var isEnemy = node.dataset.side === 'ENEMY';
      var alive = !node.classList.contains('dead');
      node.classList.toggle('targetable', alive && (wantsEnemy ? isEnemy : !isEnemy));
    });
  }

  function onBattleActionError(error) {
    toast(error.message);
    state.busy = false;
    syncBattleActionButtons();
  }

  function playCard(cardId, targetId) {
    if (state.busy) return;
    // Playing a card is a change of mind: a queued End Turn must not fire
    // behind it.
    state.pendingEndTurn = false;
    var endBtn = $('endTurnBtn');
    if (endBtn) endBtn.classList.remove('is-queued');
    state.busy = true;
    syncBattleActionButtons();
    battleAction('play', { cardId: cardId, targetId: targetId })
      .then(function (run) {
        state.selectedCardId = null;
        if (run.error) toast(run.error);
        state.busy = false;
        applyRun(run);
      })
      .catch(onBattleActionError);
  }

  function endTurn() {
    var b = state.run && state.run.battle;
    // Tapped while the previous action is still playing back: remember it and
    // fire the moment the turn is actually ours again, rather than making the
    // player tap a second time.
    if (state.busy || (b && b.phase !== 'PLAYER_INPUT')) {
      if (b && b.phase !== 'WON' && b.phase !== 'LOST') {
        state.pendingEndTurn = true;
        var btn = $('endTurnBtn');
        if (btn) btn.classList.add('is-queued');
      }
      return;
    }
    state.pendingEndTurn = false;
    $('endTurnBtn').classList.remove('is-queued');
    state.busy = true;
    syncBattleActionButtons();
    state.selectedCardId = null;
    battleAction('end-turn')
      .then(function (run) { state.busy = false; applyRun(run); })
      .catch(onBattleActionError);
  }

  function useUltimate() {
    if (state.busy) return;
    state.busy = true;
    syncBattleActionButtons();
    battleAction('ultimate')
      .then(function (run) { if (run.error) toast(run.error); state.busy = false; applyRun(run); })
      .catch(onBattleActionError);
  }

  /** Try to run from a wild campaign fight. A failed try spends the turn, so the enemy's moves play back as usual. */
  function tryFlee() {
    var b = state.run && state.run.battle;
    if (state.busy || !b || b.phase !== 'PLAYER_INPUT') return;
    state.pendingEndTurn = false;
    state.busy = true;
    state.selectedCardId = null;
    syncBattleActionButtons();
    battleAction('flee')
      .then(function (run) {
        state.busy = false;
        var got = run && run.campaignResults && run.campaignResults.fled;
        toast(got ? 'You got away safely!' : 'Couldn’t get away!');
        applyRun(run);
      })
      .catch(onBattleActionError);
  }

  function continueRun() {
    if (state.busy) return;
    if (campaignBattle) {
      window.location.replace(CAMPAIGN_PATH);
      return;
    }
    state.busy = true;
    api('/api/siege/continue', { method: 'POST', body: { token: token() } })
      .then(function (run) { state.run = run; renderRun(); if (!moveBackKey(run)) announceLevelUps(run); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  /** After a battle, flag any Siegelings (or the knight) that leveled up. */
  function announceLevelUps(run) {
    if (!run) return;
    var leveled = [];
    menuParty(run).forEach(function (p) {
      if (p.leveledThisBattle) leveled.push(p.name + ' → Lv' + p.level);
    });
    if (run.knight && run.knight.leveledThisBattle) {
      leveled.push(run.knight.name + ' → Lv' + run.knight.level);
    }
    if (leveled.length) toast('⭐ LEVEL UP! ' + leveled.join(' · '));
  }

  // ---- phone FAB dock (map + battle) ---------------------------------------
  /* On a portrait phone the map's and battle's bottom halves are built around
     the shield FAB, the same as the Arena: two wings either side of it, counts
     riding its rim, a one-line hint under it, and tray panels that rest on the
     wings. siege-fab.css styles all of it off body.siege-fab. The battle HUD's
     own #apDisplay / #endTurnBtn / #knightUltBtn are MOVED into the dock (not
     copied), so their click handlers, waiting/queued states and the AP→charge
     animation keep working unchanged; they go back to #battleHud when the
     layout leaves portrait. */
  var SIEGE_FAB_QUERY = window.matchMedia ? window.matchMedia('(max-width: 1199px) and (orientation: portrait)') : null;
  var siegeNav = null;
  var sfab = { menu: null, page: 'root', aimCardId: null, aimTargetId: null, previewNodeId: null, face: null,
    detail: null, detailReturn: null, mapView: 'root', suppressClose: false };

  /**
   * Portrait phones and tablets dock the fight on the FAB too. The map and its stops
   * dock on it at every size, so the way on, the bag, gold and oil are one set of
   * controls in one place whichever way the screen is held.
   */
  function siegeFabActive() {
    return onRoad() || Boolean(SIEGE_FAB_QUERY && SIEGE_FAB_QUERY.matches);
  }

  function siegeFabScreen() {
    var screen = document.body.dataset.screen;
    return screen === 'battleScreen' || onRoad() ? screen : null;
  }

  /* Each stop's own buttons, by the wing they take. They are MOVED into the dock like
     End Turn, so their handlers, labels and disabled states stay theirs. An event or a
     rift has none: its choices are the content and stay on the page. */
  var STOP_WINGS = {
    campScreen: { right: 'campLeaveBtn', hint: 'Rest, shop or train' },
    caravanScreen: { right: 'caravanLeaveBtn', hint: 'Buy what you need' },
    brokerScreen: { right: 'brokerLeaveBtn', hint: 'Take on a companion' },
    smithScreen: { right: 'smithLeaveBtn', hint: 'Choose a card to forge' },
    cacheScreen: { left: 'cacheDigBtn', right: 'cacheTakeBtn', hint: 'Dig again, or bank it' },
    rewardScreen: { left: 'rewardSkipBtn', right: 'rewardConfirmBtn', hint: 'Choose one reward' },
    ampScreen: { left: 'ampSkipBtn', right: 'ampConfirmBtn', hint: 'Choose a card to strengthen' },
    tableScreen: { left: 'tableLeaveBtn', right: 'tableStakeBtn', hint: 'Stake a move, or walk away' },
    recruitScreen: { right: 'gachaClaimBtn', hint: 'A new companion' },
    interactionResultScreen: { right: 'interactionResultBtn', hint: '' },
    eventScreen: { hint: 'Make your choice' },
    riftScreen: { hint: 'Step through, or travel past' },
    minigameScreen: { hint: '' }
  };
  /** Classes that shape a button on its own page and would fight the wing's shape. */
  var STOP_BTN_LOOK = ['siege-btn', 'primary', 'spoils-skip', 'spoils-confirm', 'gacha-claim', 'interaction-result-btn'];

  /** On the map or at one of its stops, where the road's dock (#mapDock) is the one in use. */
  function onRoad() {
    var screen = document.body.dataset.screen;
    return screen === 'mapScreen' || STOP_WINGS.hasOwnProperty(screen);
  }

  /** Puts the open stop's buttons on the dock's wings and every other stop's back on its page. */
  function syncStopWings(on) {
    var screen = document.body.dataset.screen, dock = $('mapDock');
    Object.keys(STOP_WINGS).forEach(function (id) {
      ['left', 'right'].forEach(function (side) {
        var btn = STOP_WINGS[id][side] && $(STOP_WINGS[id][side]);
        if (!btn) return;
        var here = on && id === screen;
        if (here && btn.parentNode !== dock) {
          btn.sfabHome = document.createComment(btn.id);
          btn.parentNode.replaceChild(btn.sfabHome, btn);
          btn.sfabLook = STOP_BTN_LOOK.filter(function (c) { return btn.classList.contains(c); });
          btn.sfabLook.forEach(function (c) { btn.classList.remove(c); });
          dock.insertBefore(btn, $('sfabGold'));
          btn.classList.add('sn-flank', 'sfab-wing', 'sfab-stop-wing', side === 'left' ? 'is-left' : 'is-right', side === 'left' ? 'sfab-back' : 'is-gold');
        } else if (!here && btn.parentNode === dock) {
          btn.classList.remove('sn-flank', 'sfab-wing', 'sfab-stop-wing', 'is-left', 'is-right', 'sfab-back', 'is-gold', 'sfab-gone');
          btn.sfabLook.forEach(function (c) { btn.classList.add(c); });
          btn.sfabHome.parentNode.replaceChild(btn, btn.sfabHome);
        }
      });
    });
    if (on && STOP_WINGS[screen] && state.run) renderDockRim(state.run);
  }

  /** Moves the HUD controls between the battle HUD and the dock to match the layout. */
  function syncSiegeFab() {
    var on = siegeFabActive();
    document.body.classList.toggle('siege-fab', on);
    var hud = $('battleHud'), wing = $('sfabApWing'), dock = $('battleDock');
    var ap = $('apDisplay'), endBtn = $('endTurnBtn'), ult = $('knightUltBtn');
    if (!hud || !wing || !dock || !ap || !endBtn || !ult) return;
    if (on) {
      if (ult.parentNode !== hud) hud.insertBefore(ult, endBtn.parentNode === hud ? endBtn : null);
      if (ap.parentNode !== wing) wing.insertBefore(ap, wing.firstChild);
      if (endBtn.parentNode !== dock) dock.insertBefore(endBtn, $('aimCancelBtn'));
      endBtn.classList.add('sn-flank', 'is-right', 'sfab-wing', 'sfab-end');
      ap.classList.remove('ap-tight');
    } else {
      endBtn.classList.remove('sn-flank', 'is-right', 'sfab-wing', 'sfab-end');
      if (ap.parentNode !== hud) hud.insertBefore(ap, hud.firstChild);
      if (ult.parentNode !== hud) hud.insertBefore(ult, endBtn.parentNode === hud ? endBtn : null);
      if (endBtn.parentNode !== hud) hud.appendChild(endBtn);
      // Leave an open sheet up as the centred modal this layout uses. A launch
      // page's sheet stays docked: its wings are there whichever way it is held.
      if (!launchDetailScreen() || !sfab.detail) {
        stripDetailTrayChrome();
        closeSiegeFabPanels();
      }
    }
    var screen = on ? siegeFabScreen() : null;
    $('battleDock').classList.toggle('hidden', screen !== 'battleScreen');
    $('mapDock').classList.toggle('hidden', !onRoad());
    syncStopWings(on);
    placeMapLand(on);
    syncSiegeFabFace();
    syncSiegeDetailWings();
    if (on) redockDetailIfOpen();
    syncWarbandTray();
  }

  // ---- warband step: filters on the FAB (phone portrait) --------------------
  /* The element and availability filters, the roster counts, the account line
     and the help note take most of a phone screen above the Siegelings. On a
     portrait phone they move into #warbandTray, opened by the FAB or the
     filter pill; the grid keeps the room. */
  var wbTray = { open: false, suppress: false };
  var WARBAND_TRAY_PARTS = ['warbandMeta', 'warbandHelp', 'warbandStatusFilter', 'elementFilter'];
  var ROSTER_FILTER_LABEL = { READY: 'Ready', OWNED: 'Owned', ALL: 'All' };

  /** 'party' or 'knight' while that setup step is on a portrait phone. */
  function setupTrayStep() {
    if (!siegeFabActive() || document.body.dataset.screen !== 'setupScreen') return null;
    var party = $('setupStepParty'), knight = $('setupStepKnight');
    if (party && !party.classList.contains('hidden')) return 'party';
    if (knight && !knight.classList.contains('hidden') && state.roster && state.roster.knights) return 'knight';
    return null;
  }
  function warbandTrayActive() { return setupTrayStep() === 'party'; }

  function syncWarbandTray() {
    var tray = $('warbandTray');
    if (!tray) return;
    // A tray belongs to its step: moving between Knight and Warband closes it.
    var curStep = setupTrayStep();
    if (curStep !== wbTray.step) { wbTray.open = false; wbTray.knightId = null; wbTray.step = curStep; }
    var on = warbandTrayActive();
    if (on) {
      WARBAND_TRAY_PARTS.forEach(function (id) {
        var n = $(id), slot = tray.querySelector('[data-slot="' + id + '"]');
        if (n && slot && n.parentNode !== slot) slot.appendChild(n);
      });
    } else {
      // Back to their place above the grid, in their original order.
      var step = $('setupStepParty'), anchor = $('warbandLoadPanel');
      WARBAND_TRAY_PARTS.forEach(function (id) {
        var n = $(id);
        if (n && step && anchor && n.parentNode !== step) step.insertBefore(n, anchor);
      });
    }
    var step = setupTrayStep();
    if (!step) wbTray.open = false;
    var open = on && wbTray.open;
    tray.classList.toggle('hidden', !open);
    var kTray = $('knightTray');
    var kOpen = step === 'knight' && wbTray.open;
    if (kTray) {
      if (kOpen) renderKnightTray();
      kTray.classList.toggle('hidden', !kOpen);
    }
    document.body.classList.toggle('warband-tray-open', open || kOpen);
    var back = $('modeBackBtn');
    if (back) back.textContent = kOpen ? 'Close Preview' : 'Back';
    open = open || kOpen;
    var bar = $('warbandFilterBar');
    if (bar) bar.setAttribute('aria-expanded', String(open));
    var shieldUp = Boolean(siegeNav && siegeNav.isShieldOpen && siegeNav.isShieldOpen());
    if (step && !shieldUp && siegeNav && siegeNav.fab) siegeNav.fab.setAttribute('aria-expanded', String(open));
    syncSiegeFabFace();
  }

  /**
   * The knight step's tray: the shown knight's kit, XP and unlock, which the
   * compact phone cards leave out. It follows the picked knight unless a
   * locked one was tapped to read.
   */
  function renderKnightTray() {
    var tray = $('knightTray'), r = state.roster;
    if (!tray || !r || !r.knights) return;
    var k = r.knights.find(function (x) { return x.id === wbTray.knightId; })
      || r.knights.find(function (x) { return x.id === state.knightId; }) || r.knights[0];
    if (!k) { tray.innerHTML = ''; return; }
    var gold = r.gold || 0;
    var locked = !k.selectable;
    var pm = PASSIVE_META[k.passiveKind];
    var row = function (tag, cls, name, desc) {
      return desc ? '<div class="ktray-row"><span class="kdesc-tag' + cls + '">' + tag + '</span>' +
        (name ? '<b>' + esc(name) + '</b> ' : '') + esc(desc) + '</div>' : '';
    };
    var lock = '';
    if (locked) {
      var canAfford = k.canUnlock && gold >= (k.unlockCost || 0);
      lock = '<div class="ktray-lock">' + (k.canUnlock
        ? '<span>Owned · unlock for raids</span><button class="siege-btn primary ktray-unlock" type="button"' +
          (canAfford ? '' : ' data-short="1"') + '>Unlock · 🪙 ' + (k.unlockCost || 0) + '</button>'
        : '<span>🔒 ' + (!r.loggedIn ? 'Sign in to unlock this SiegeKnight' : !k.owned ? 'Own this SiegeKnight card first' : 'Locked for expeditions') + '</span>') +
        '</div>';
    }
    tray.innerHTML =
      '<div class="ktray-head ' + elClass(k.element) + '"><span class="ktray-el">' + icon(k.element) + '</span>' +
        '<span class="ktray-name">' + esc(k.name) + knightLevelHtml(k) + '</span>' +
        (pm ? '<span class="kpassive-chip pk-' + k.passiveKind + '">' + pm.icon + ' ' + esc(k.passiveName || pm.name) + '</span>' : '') +
      '</div>' +
      '<p class="ktray-flavor">' + esc(knightFlavor(k)) + (k.startingParty > 1 ? ' · warband of ' + k.startingParty : '') + '</p>' +
      knightXpHtml(k) +
      row('Active', '', k.activeName, k.activeDesc) +
      row('Passive', '', k.passiveName, k.passive) +
      row('Ultimate', ' kdesc-ult', k.ultimateName, k.ultimateDesc) +
      lock +
      '<div class="wtray-account"><span>' + esc(($('siegeAccountStatus') || {}).textContent || '') + '</span>' +
        '<button class="siege-btn" type="button" data-ktray="refresh">Refresh</button></div>' +
      '<button class="siege-btn primary wtray-done" type="button" data-ktray="done">' +
        (locked ? 'Close' : (k.id === state.knightId ? 'Done' : 'Pick ' + esc(k.name))) + '</button>';
    var unlock = tray.querySelector('.ktray-unlock');
    if (unlock) unlock.addEventListener('click', function () {
      if (k.canUnlock && gold >= (k.unlockCost || 0)) unlockKnight(k); else showKnightLockModal(k);
    });
    tray.querySelector('[data-ktray="refresh"]').addEventListener('click', function () { var b = $('siegeAccountRefresh'); if (b) b.click(); });
    tray.querySelector('[data-ktray="done"]').addEventListener('click', function () {
      if (!locked && k.id !== state.knightId) pickKnight(k.id);
      setWarbandTray(false);
    });
  }

  /** Phone knight cards: a tap picks; tapping the picked (or a locked) knight reads it in the tray. */
  function knightCardTapOnPhone(k) {
    if (setupTrayStep() !== 'knight') return false;
    if (!k.selectable || state.knightId === k.id) {
      wbTray.knightId = k.id;
      setWarbandTray(true);
    } else {
      pickKnight(k.id);
      if (wbTray.open) { wbTray.knightId = k.id; renderKnightTray(); }
    }
    return true;
  }

  function setWarbandTray(open) {
    wbTray.open = Boolean(open);
    if (!open) wbTray.knightId = null;
    if (open) {
      // the opening tap is still bubbling: it must not count as an outside tap
      wbTray.suppress = true;
      setTimeout(function () { wbTray.suppress = false; }, 0);
      renderSiegeAccount();
    }
    syncWarbandTray();
  }

  /** The pill over the grid and the tray's Done button name what is showing. */
  function syncWarbandFilterBar(filtered) {
    var bar = $('warbandFilterBar');
    var elm = state.elementFilter || 'ALL';
    var elLabel = elm === 'ALL' ? 'All elements' : icon(elm) + ' ' + elm.charAt(0) + elm.slice(1).toLowerCase();
    if (bar) {
      bar.innerHTML = '<span class="wfb-ico" aria-hidden="true">⚙</span>' +
        '<span class="wfb-text">' + esc(elLabel) + ' · ' + esc(ROSTER_FILTER_LABEL[state.rosterFilter] || 'All') + '</span>' +
        '<span class="wfb-count">' + filtered + '</span>';
      bar.setAttribute('aria-label', 'Filters: ' + elLabel + ', ' + (ROSTER_FILTER_LABEL[state.rosterFilter] || 'All') + ', ' + filtered + ' shown');
    }
    var done = $('warbandTrayDone');
    if (done) done.textContent = 'Show ' + filtered + ' Siegeling' + (filtered === 1 ? '' : 's');
  }

  /** The FAB wears the knight in battle (its menu is the knight's), the Siegelings mark elsewhere. */
  function syncSiegeFabFace() {
    if (!siegeNav || !siegeNav.setFabFace) return;
    var b = state.run && state.run.battle;
    var battle = siegeFabActive() && siegeFabScreen() === 'battleScreen';
    var onMap = onRoad();
    var k = battle ? (b && b.knight) : (onMap ? state.run && state.run.knight : null);
    var shieldOpen = Boolean(siegeNav && siegeNav.isShieldOpen && siegeNav.isShieldOpen());
    // The knight wears the button on the map and in battle until a menu opens;
    // then it turns over to the Siegelings mark, as the Arena's battle FAB does.
    var engaged = Boolean(sfab.menu || sfab.detail);
    var face = (battle || onMap) && k && k.artUrl && !engaged && !shieldOpen ? 'knight' : 'siegelings';
    // Warband step: the search face opens the filters; once they are open the
    // button turns back into the S, which opens the shield.
    var setupStep = setupTrayStep();
    var warband = Boolean(setupStep);
    if (warband && !wbTray.open && !shieldOpen && !sfab.detail) face = 'search';
    var apply = function () {
      if (face === 'search') {
        siegeNav.setFabFace({ mode: 'icon', src: '/img/fab-search.webp', alt: '',
          label: setupStep === 'knight' ? 'SiegeKnight details' : 'Filter Siegelings' });
      } else if (face === 'knight') {
        siegeNav.setFabFace({ mode: 'knight', src: k.artUrl, alt: k.name, label: k.name + (onMap ? ': expedition menu' : ': knight menu') });
      } else {
        siegeNav.setFabFace({ mode: 'siegelings', label: battle && engaged ? 'Close menu' : (onMap && engaged ? 'Siegelings menu'
          : (warbandTrayActive() ? (wbTray.open || sfab.detail ? 'Summon navigation' : 'Filter Siegelings') : 'Summon navigation')) });
      }
    };
    var fab = siegeNav.fab;
    var ready = Boolean(battle && k && k.ultReady && !sfab.menu && b.phase === 'PLAYER_INPUT');
    if (fab) fab.classList.toggle('sfab-ult-ready', ready);
    if (sfab.face && sfab.face !== face && fab && (battle || onMap || warband) && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      fab.classList.remove('sfab-flip');
      void fab.offsetWidth;
      fab.classList.add('sfab-flip');
      setTimeout(apply, 150);
      setTimeout(function () { fab.classList.remove('sfab-flip'); }, 340);
    } else {
      apply();
    }
    sfab.face = face;
  }

  /** FAB taps on the map and in battle open this page's own menu; elsewhere the shield. */
  function onSiegeFabPrimary(info) {
    // As in the hub: the sheet steps aside and the S opens its own menu.
    if (sfab.detail && launchDetailScreen()) { closeSiegeDetail(false); return false; }
    if (setupTrayStep()) {
      if (info && info.shieldOpen) return false;
      // Same rhythm as the map: first tap opens the filters, the next the shield.
      if (wbTray.open) {
        wbTray.open = false;
        if (siegeNav && siegeNav.openShield) siegeNav.openShield();
        syncWarbandTray();
        return true;
      }
      setWarbandTray(true);
      return true;
    }
    if (!siegeFabActive()) return false;
    var screen = siegeFabScreen();
    if (!screen) return false;
    if (onRoad()) {
      // Shield up: let it close, then the knight returns to the button.
      if (info && info.shieldOpen) { setTimeout(syncSiegeFabFace, 420); return false; }
    }
    // A detail tray (bag, key, land, Siegeling) sits on top of a menu. One tap
    // steps back to that menu; with nothing under it, the knight returns.
    if (sfab.detail) { closeSiegeDetail(true); return true; }
    if (onRoad()) {
      // Knight → Expedition tray (button turns to the S); S → the Siegelings menu.
      if (sfab.menu === 'map') {
        sfab.menu = null;
        $('mapMenu').classList.add('hidden');
        document.body.classList.remove('sfab-menu-open');
        if (siegeNav && siegeNav.openShield) siegeNav.openShield();
        return true;
      }
      toggleSiegeFabMenu('map');
      return true;
    }
    if (screen === 'battleScreen') {
      if (info && info.shieldOpen) { setTimeout(syncSiegeFabFace, 420); return false; }
      // Knight → battle menu (button turns to the S); S → the Siegelings menu,
      // the same as the map.
      if (sfab.menu === 'knight') {
        closeSiegeFabPanels();
        if (siegeNav && siegeNav.openShield) siegeNav.openShield();
        return true;
      }
    }
    toggleSiegeFabMenu(screen === 'battleScreen' ? 'knight' : 'map');
    return true;
  }

  function closeSiegeFabPanels() {
    if (!sfab) return;
    var wasBattleMenu = sfab.menu === 'knight';
    if (sfab.detail === 'music') closeSiegeMenuMusic();
    if (sfab.detail) hideSiegeDetailOverlays(null);
    markDetailTray(null);
    sfab.detail = null;
    sfab.detailReturn = null;
    document.body.classList.remove('sfab-detail-open', 'sfab-launch-detail');
    sfab.menu = null;
    ['knightMenu', 'mapMenu'].forEach(function (id) { var n = $(id); if (n) n.classList.add('hidden'); });
    if (siegeNav && siegeNav.fab) siegeNav.fab.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('sfab-menu-open');
    if (window.SiegeBoard) { window.SiegeBoard.showReach(null); window.SiegeBoard.clearOf(null); }
    if (wasBattleMenu) syncBattleMenuWings();
    syncSiegeDetailWings();
    syncSiegeFabFace();
  }

  /** The launch pages (saved runs, setup) keep their dock at every size, so a Siegeling's
      sheet docks there too, on wings of its own (#launchDetailDock). */
  function launchDetailScreen() {
    var screen = document.body.dataset.screen;
    return screen === 'resumeScreen' || screen === 'setupScreen';
  }

  /** A launch page, or a portrait phone while the map or battle dock is the one on screen. */
  function siegeDetailSurface() {
    return launchDetailScreen() || (siegeFabActive() && Boolean(siegeFabScreen()));
  }

  function hideSiegeDetailOverlays(except) {
    if (except !== 'bag') $('invOverlay').classList.add('hidden');
    if (except !== 'key') $('legendOverlay').classList.add('hidden');
    if (except !== 'land') $('landModal').classList.add('hidden');
    if (except !== 'unit') $('unitModal').classList.add('hidden');
  }

  /** A menu-opened player uses the existing detail Back / Close flanks. The
      ordinary music button keeps its own independent soundtrack tray. */
  function openSiegeMenuMusic() {
    var player = window.SiegelingsHubMusic;
    var opener = document.querySelector('.siege-music-btn[data-music-open]');
    if (!opener) return;
    if (!siegeDetailSurface() || !player || !player.openTray) {
      closeSiegeFabPanels();
      // The opening tap must finish bubbling before the standalone tray opens.
      setTimeout(function () { opener.click(); }, 0);
      return;
    }
    if (player.closeTray) player.closeTray();
    presentSiegeDetail('music');
    setTimeout(function () {
      if (sfab.detail === 'music') player.openTray(opener);
    }, 0);
  }

  function closeSiegeMenuMusic() {
    var player = window.SiegelingsHubMusic;
    if (player && player.closeTray) player.closeTray();
  }

  /** The open sheet's panel wears the tray frame; the others drop it. */
  function markDetailTray(kind) {
    var hosts = { bag: 'invOverlay', key: 'legendOverlay', land: 'landModal', unit: 'unitModal' };
    Object.keys(hosts).forEach(function (k) {
      var root = $(hosts[k]);
      if (!root) return;
      var panel = root.querySelector('.inv-panel, .unit-modal-card');
      if (!panel) return;
      var on = k === kind;
      panel.classList.toggle('sfab-tray', on);
      panel.classList.toggle('is-detail-tray', on);
    });
  }

  function captureMenuReturn() {
    if (!sfab.menu) return null;
    return { menu: sfab.menu, page: sfab.page, mapView: sfab.mapView };
  }

  /**
   * Bag, map key, land details and a Siegeling sheet join the FAB trays on a
   * portrait phone. The centred modal stays for every other layout. A menu
   * that was open is remembered so Back can restore it; the opening tap must
   * not also count as an outside tap that closes the tray.
   */
  function presentSiegeDetail(kind, opts) {
    if (!siegeDetailSurface()) return;
    if (!sfab.detail) sfab.detailReturn = captureMenuReturn();
    sfab.detail = kind;
    if (!opts || opts.gesture !== false) {
      sfab.suppressClose = true;
      setTimeout(function () { sfab.suppressClose = false; }, 0);
    }
    hideSiegeDetailOverlays(kind);
    markDetailTray(kind);
    if (sfab.previewNodeId != null) closeNodePreview(true);
    if (sfab.aimCardId) {
      cancelSiegeAim(true);
      var cancel = $('aimCancelBtn'), play = $('aimPlayBtn');
      if (cancel) cancel.classList.add('hidden');
      if (play) play.classList.add('hidden');
    }
    ['knightMenu', 'mapMenu', 'nodePreview', 'aimPanel'].forEach(function (id) {
      var n = $(id); if (n) n.classList.add('hidden');
    });
    document.body.classList.add('sfab-detail-open', 'sfab-menu-open');
    if (launchDetailScreen()) {
      document.body.classList.add('sfab-launch-detail');
      if (wbTray.open) setWarbandTray(false);
    }
    if (siegeNav && siegeNav.fab) siegeNav.fab.setAttribute('aria-expanded', 'true');
    syncSiegeDetailWings();
    syncSiegeFabFace();
  }

  /** Drop the tray frame without hiding the sheet, so a rotation becomes the modal. */
  function stripDetailTrayChrome() {
    if (!sfab) return;
    if (sfab.detail === 'music') closeSiegeMenuMusic();
    markDetailTray(null);
    sfab.detail = null;
    sfab.detailReturn = null;
    document.body.classList.remove('sfab-detail-open', 'sfab-launch-detail');
  }

  /** A sheet left open across a rotation back to the phone docks onto the FAB again. */
  function redockDetailIfOpen() {
    if (!siegeDetailSurface() || sfab.detail) return;
    var kind = !$('invOverlay').classList.contains('hidden') ? 'bag'
      : !$('legendOverlay').classList.contains('hidden') ? 'key'
      : !$('landModal').classList.contains('hidden') ? 'land'
      : !$('unitModal').classList.contains('hidden') ? 'unit'
      : null;
    if (kind) presentSiegeDetail(kind, { gesture: false });
  }

  /**
   * restore: step back to the menu that opened the sheet.
   * otherwise the sheet and that menu both go away.
   */
  function closeSiegeDetail(restore) {
    if (!sfab.detail && !document.body.classList.contains('sfab-detail-open')) return;
    var ret = restore ? sfab.detailReturn : null;
    if (sfab.detail === 'music') closeSiegeMenuMusic();
    hideSiegeDetailOverlays(null);
    markDetailTray(null);
    sfab.detail = null;
    sfab.detailReturn = null;
    document.body.classList.remove('sfab-detail-open', 'sfab-launch-detail');
    if (ret && ret.menu && siegeDetailSurface()) {
      sfab.menu = ret.menu;
      sfab.page = ret.page || sfab.page;
      sfab.mapView = ret.mapView || sfab.mapView;
      document.body.classList.add('sfab-menu-open');
      if (siegeNav && siegeNav.fab) siegeNav.fab.setAttribute('aria-expanded', 'true');
      if (ret.menu === 'knight') {
        renderBattleMenu();
        $('knightMenu').classList.remove('hidden');
        fitBattleMenuTray();
        syncBattleMenuWings();
      } else if (ret.mapView === 'deck') {
        $('mapMenu').classList.remove('hidden');
        openWarDeck(true);
      } else if (ret.mapView === 'help') {
        renderExpeditionHelp();
        $('mapMenu').classList.remove('hidden');
      } else if (ret.menu === 'warband' || ret.mapView === 'warband') {
        renderWarbandMenu();
        $('mapMenu').classList.remove('hidden');
      } else {
        renderMapMenu();
        $('mapMenu').classList.remove('hidden');
      }
      syncSiegeDetailWings();
      syncSiegeFabFace();
      return;
    }
    closeSiegeFabPanels();
  }

  /** Map wings: Bag | Warband, Back | Travel while a node is previewed, or Back | Close on a detail sheet. */
  function syncMapDockWings() {
    var bag = $('sfabItemsBtn');
    if (!bag || !sfab) return;
    var onMap = onRoad();
    var stop = STOP_WINGS[siegeFabScreen()];
    var detail = Boolean(sfab.detail) && onMap;
    // An open Expedition menu or Warband tray takes the same Back | Close
    // wings a detail sheet does; Back steps a menu sub-page up to the menu.
    var menu = !detail && onMap && Boolean(sfab.menu) && sfab.menu !== 'knight';
    // The lantern's own tray keeps Back on the left and puts its action on the right.
    var lamp = menu && sfab.menu === 'lantern' && state.run && state.run.lantern;
    var preview = sfab.previewNodeId != null && !detail && !menu;
    var back = $('detailBackBtn'), closeBtn = $('detailCloseBtn');
    if (back) back.classList.toggle('hidden', !detail && !menu);
    if (closeBtn) closeBtn.classList.toggle('hidden', (!detail && !menu) || Boolean(lamp));
    var lightBtn = $('lanternLightBtn');
    lightBtn.classList.toggle('hidden', !lamp);
    if (lamp) {
      lightBtn.innerHTML = lamp.canLight ? 'Light' + (lamp.scout ? ' · Free' : ' · 1 oil') : (lamp.reach.length ? 'No oil' : 'All lit');
      lightBtn.classList.toggle('is-gold', lamp.canLight);
      lightBtn.setAttribute('aria-disabled', String(!lamp.canLight));
    }
    if (detail && back) back.textContent = sfab.detail === 'music' ? '‹ Back' : sfab.detailReturn ? '‹ Menu' : 'Back';
    if (menu && back) back.textContent = mapMenuSubPage() ? '‹ Menu' : 'Back';
    var main = !detail && !preview && !menu;
    // A stop's own button may be hidden for its own reasons, so it steps aside with a class of its own.
    [stop && stop.left, stop && stop.right].forEach(function (id) { if (id) $(id).classList.toggle('sfab-gone', !main); });
    bag.classList.toggle('hidden', !main || Boolean(stop && stop.left && !$(stop.left).classList.contains('hidden')));
    $('sfabKeyBtn').classList.toggle('hidden', !main || Boolean(stop && stop.right && !$(stop.right).classList.contains('hidden')));
    if (detail || main || menu) {
      $('nodeBackBtn').classList.add('hidden');
      $('nodeTravelBtn').classList.add('hidden');
    }
  }

  /** A page inside the Expedition menu (War Deck, Help) rather than its root. */
  function mapMenuSubPage() {
    return sfab.menu === 'map' && sfab.mapView && sfab.mapView !== 'root';
  }

  function syncSiegeDetailWings() {
    syncMapDockWings();
    if ($('menuLeftBtn')) syncBattleMenuWings();
  }

  /**
   * After the battle the dock's flanks carry Battle Recap (left) and Claim
   * Rewards / End Expedition (right). A campaign fight shows its own results
   * dialog instead, so these stay hidden there.
   */
  function syncBattleEndWings(b, covered, recapOpen) {
    var recapBtn = $('battleRecapBtn'), claimBtn = $('claimRewardsBtn');
    if (!recapBtn || !claimBtn) return;
    var over = Boolean(b && (b.phase === 'WON' || b.phase === 'LOST'));
    var show = over && !covered && !(campaignBattle && window.AdventureBattleResults);
    recapBtn.classList.toggle('hidden', !show);
    claimBtn.classList.toggle('hidden', !show);
    if (!show) return;
    recapBtn.textContent = recapOpen ? 'Close Recap' : 'Battle Recap';
    recapBtn.setAttribute('aria-expanded', recapOpen ? 'true' : 'false');
    claimBtn.textContent = battleEndLabel(b);
    claimBtn.classList.toggle('is-gold', b.phase === 'WON');
    claimBtn.setAttribute('aria-disabled', state.busy ? 'true' : 'false');
  }

  /** Wings follow the menu page; with the menu shut they go back to AP | End Turn. */
  function syncBattleMenuWings() {
    var left = $('menuLeftBtn'), right = $('menuRightBtn');
    if (!left || !right) return;
    var detail = Boolean(sfab.detail) && siegeFabScreen() === 'battleScreen';
    // The recap is a tray page, but it keeps the end-of-battle wings.
    var recap = sfab.menu === 'knight' && sfab.page === 'recap' && !sfab.detail;
    var open = sfab.menu === 'knight' && !sfab.detail && !recap;
    var b = state.run && state.run.battle;
    var aiming = Boolean(sfab.aimCardId) && !sfab.detail;
    left.classList.toggle('hidden', !open);
    right.classList.toggle('hidden', !open);
    var back = $('battleDetailBackBtn'), closeBtn = $('battleDetailCloseBtn');
    if (back) back.classList.toggle('hidden', !detail);
    if (closeBtn) closeBtn.classList.toggle('hidden', !detail);
    if (detail && back) {
      back.textContent = sfab.detail === 'music' ? '‹ Back'
        : !sfab.detailReturn ? 'Back' : sfab.detailReturn.page === 'recap' ? '‹ Recap' : '‹ Menu';
    }
    syncBattleEndWings(b, open || detail || aiming, recap);
    $('sfabApWing').classList.toggle('hidden', open || detail || aiming || Boolean(b && (b.phase === 'WON' || b.phase === 'LOST')));
    $('endTurnBtn').classList.toggle('sfab-gone', open || detail || aiming);
    if (detail) {
      $('aimCancelBtn').classList.add('hidden');
      $('aimPlayBtn').classList.add('hidden');
    }
    left.classList.remove('sfab-knight-wing', 'is-ready');
    if (!open) return;
    var k = b && b.knight;
    right.classList.remove('is-gold');
    right.removeAttribute('aria-disabled');
    if (sfab.page === 'ult') {
      left.textContent = 'Knight menu';
      var ready = Boolean(k && k.ultReady && b.phase === 'PLAYER_INPUT' && !state.busy);
      right.textContent = ready ? 'Unleash' : 'Charging · ' + ((k && k.charge) || 0) + '/' + ((k && k.ultCost) || 20);
      right.classList.toggle('is-gold', ready);
      right.setAttribute('aria-disabled', ready ? 'false' : 'true');
    } else if (sfab.page === 'root') {
      left.textContent = 'SiegeKnight';
      // Yellow like the Arena's Knight wing; it pulses once the Ultimate is ready.
      left.classList.add('sfab-knight-wing');
      left.classList.toggle('is-ready', Boolean(k && k.ultReady));
      right.textContent = 'Close';
    } else {
      left.textContent = '‹ Menu';
      right.textContent = 'Close';
    }
  }

  /** The battle menu's tray tops out at the battlefield's lower edge, so the arena stays in view. */
  function fitBattleMenuTray() {
    var tray = $('knightMenu'), stage = $('battleStage'), dock = $('battleDock');
    if (!tray || !stage || !dock) return;
    var trayBottom = window.innerHeight - (dock.offsetHeight - 10);
    var room = Math.round(trayBottom - stage.getBoundingClientRect().bottom);
    if (sfab.page === 'knight' || sfab.page === 'root' || sfab.page === 'recap') {
      // The menu itself and the SiegeKnight page are sized to their content so
      // they open without scrolling: they may rise past the battlefield's edge,
      // up to just under the speed tracker (the top bar is hidden in battle).
      // The recap does the same: the fight is over, so the arena can give way
      // while the XP message in the tracker stays in view.
      tray.style.height = 'auto';
      var natural = tray.scrollHeight + 4;
      var topBar = document.querySelector('#battleScreen .battle-top');
      var topEdge = topBar ? topBar.getBoundingClientRect().bottom : 0;
      var ceiling = trayBottom - (topEdge > 0 ? topEdge + 8 : 60);
      tray.style.height = Math.min(Math.max(room, natural), ceiling) + 'px';
      return;
    }
    tray.style.height = Math.max(180, room) + 'px';
  }

  /** Open the battle menu straight on a page (All Cards, ledger, SiegeKnight). */
  function openBattleTrayPage(page) {
    // Opened from outside the dock (the log ticker): this tap is still
    // bubbling and must not count as the outside tap that closes the tray.
    sfab.suppressClose = true;
    setTimeout(function () { sfab.suppressClose = false; }, 0);
    if (sfab.menu !== 'knight') toggleSiegeFabMenu('knight');
    if (sfab.menu === 'knight') openBattleMenuPage(page);
  }

  function openBattleMenuPage(page) {
    sfab.page = page;
    renderBattleMenu();
    fitBattleMenuTray();
    syncBattleMenuWings();
    $('knightMenu').scrollTop = 0;
  }

  function toggleSiegeFabMenu(which) {
    if (sfab.menu === which) { closeSiegeFabPanels(); return; }
    closeSiegeFabPanels();
    if (which === 'knight') {
      var b = state.run && state.run.battle;
      if (!b || b.phase === 'WON' || b.phase === 'LOST') return;
      cancelSiegeAim(true);
      // A glowing (ready) knight button goes straight to the Ultimate.
      sfab.page = b.knight && b.knight.ultReady && b.phase === 'PLAYER_INPUT' ? 'ult' : 'root';
      sfab.menu = 'knight';
      renderBattleMenu();
    } else {
      closeNodePreview(true);
      if (which === 'warband') renderWarbandMenu();
      else if (which === 'lantern') renderLanternMenu();
      else if (which === 'watcher') renderWatcherMenu();
      else renderMapMenu();
    }
    sfab.menu = which;
    $(which === 'knight' ? 'knightMenu' : 'mapMenu').classList.remove('hidden');
    document.body.classList.add('sfab-menu-open');
    if (siegeNav && siegeNav.fab) siegeNav.fab.setAttribute('aria-expanded', 'true');
    if (which === 'knight') {
      fitBattleMenuTray();
      syncBattleMenuWings();
    } else {
      syncMapDockWings();
    }
    syncSiegeFabFace();
  }

  /**
   * One move as a tray row (All Cards, the SiegeKnight page): sigil, name and
   * tag, caster, the Siege effect, cost gem and Advantage token. Live hand rows
   * aim the move; the rest open its sheet.
   */
  function sfabCardRow(card, b, live) {
    var cost = card.actionCost || 0;
    var kind = card.signature ? ' is-ult' : (card.effect === 'EVOLVE' ? ' is-evo' : '');
    var attr = live ? ' data-card-id="' + esc(card.instanceId) + '"' : ' data-spec-id="' + esc(card.instanceId || card.name) + '"';
    return '<button type="button" class="sfab-qrow ' + elClass(card.element) + kind + (card.advantaged ? ' is-adv' : '') +
      (live && !card.playable ? ' is-off' : '') + '"' + attr + ' style="--sfab-el:' + (EL_COLOR[card.element] || EL_COLOR.NEUTRAL) + '">' +
      '<span class="sfab-sigil">' + icon(card.element) + '</span>' +
      '<span class="sfab-qbody"><span class="sfab-qhead"><b>' + esc(card.name) + '</b>' +
        (card.signature ? '<span class="sfab-qtag ult">Ultimate</span>' : card.effect === 'EVOLVE' ? '<span class="sfab-qtag evo">Evolve</span>' : '') + '</span>' +
        '<span class="sfab-qline"><span class="sfab-qowner">' + esc(card.ownerName || '') + '</span><span class="sfab-qeff">' + effectLabel(card) + '</span></span></span>' +
      '<span class="sfab-qcost">' + (card.advantaged ? '<span class="sfab-qadvtok" title="Advantage">◆</span>' : '') +
        '<span class="sfab-gem' + (cost === 0 ? ' free' : '') + '">' + (cost === 0 ? 'Free' : cost) + '</span></span></button>';
  }

  /**
   * One ledger action: who used what (and its AP), then a line per unit it
   * touched — damage, heal, shield, KO — with the statuses that landed on it.
   * System steps (ticks, reshuffles) keep their sentence.
   */
  function sfabLedgerRow(e, i) {
    var side = String(e.side || 'sys').toLowerCase();
    var statuses = e.statuses || [];
    var byTarget = {};
    statuses.forEach(function (st) { (byTarget[st.target] = byTarget[st.target] || []).push(st.status); });
    var chip = function (status) {
      var m = STATUS_META[status] || { icon: '', label: status };
      return '<span class="sfab-ledger-status">' + m.icon + ' ' + esc(m.label) + '</span>';
    };
    var lines = (e.targets || []).map(function (t) {
      var bits = '';
      if (t.dmg) bits += '<span class="ledger-amt dmg">−' + t.dmg + '</span>';
      if (t.heal) bits += '<span class="ledger-amt heal">+' + t.heal + '</span>';
      if (t.shield) bits += '<span class="ledger-amt shield">◇ ' + t.shield + '</span>';
      if (t.ko) bits += '<span class="ledger-amt ko">KO</span>';
      var sts = (byTarget[t.name] || []).map(chip).join('');
      delete byTarget[t.name];
      return '<span class="sfab-ledger-hit"><b>' + esc(t.name) + '</b>' + bits + sts + '</span>';
    });
    // Statuses that landed without a hit on that unit (a pure debuff).
    Object.keys(byTarget).forEach(function (name) {
      lines.push('<span class="sfab-ledger-hit"><b>' + esc(name) + '</b>' + byTarget[name].map(chip).join('') + '</span>');
    });
    var who = e.actor
      ? '<button type="button" class="sfab-ledger-actor" data-ledger-actor="' + i + '">' + esc(e.actor) + '</button>' : '';
    var what = e.card
      ? ' <span class="sfab-ledger-verb">used</span> <button type="button" class="sfab-ledger-card" data-ledger-card="' + i + '">' + esc(e.card) + '</button>' : '';
    return '<div class="sfab-ledger-row ' + esc(side) + '">' +
      '<span class="sfab-ledger-top">' + who + what + (e.cost >= 0 ? '<span class="sfab-ledger-cost">' + e.cost + ' AP</span>' : '') + '</span>' +
      (lines.length ? '<span class="sfab-ledger-hits">' + lines.join('') + '</span>'
        : '<span class="sfab-ledger-text">' + esc(e.text || '') + '</span>' + (ledgerTally(e) ? '<span class="sfab-ledger-tally">' + ledgerTally(e) + '</span>' : '')) +
      '</div>';
  }

  var SFAB_TILE_ICON = {
    cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="11" height="15" rx="2"/><path d="M17 7l3 1-3 12-3-1"/></svg>',
    ledger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v15H5z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 4 6m0-6-4 6"/></svg>',
    sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    quick: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="5" height="12" rx="1"/><rect x="9.5" y="6" width="5" height="12" rx="1"/><path d="M17 9l3 3-3 3"/></svg>',
    help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
    quit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>'
  };

  /** Knight plate shared by the tray's pages. */
  function battleMenuPlate(k) {
    return '<div class="sfab-plate ' + elClass(k.element) + '">' +
      (k.artUrl ? '<span class="sfab-sigil sfab-sigil-art" ' + bgArtAttrs(k.artUrl, 120) + '></span>'
        : '<span class="sfab-sigil">' + SFAB_ICON.helm + '</span>') +
      '<span class="sfab-plate-text"><b class="sfab-name">' + esc(k.name) + '</b>' +
      '<span class="sfab-ribbon"><span>SiegeKnight' + (k.level ? ' · Lv' + k.level : '') + '</span><span>' + k.hp + '/' + k.maxHp + ' HP</span></span></span>' +
    '</div>';
  }

  function battleMenuUltBlock(k, withLink) {
    var charge = Math.min(100, Math.round(100 * k.charge / Math.max(1, k.ultCost)));
    return '<div class="sfab-move sfab-kblock is-ult' + (k.ultReady ? ' ready' : '') + '"><div class="sfab-kblock-head"><span class="sfab-ktag">Ultimate</span><b>' + esc(k.ultimateName || 'Knight Ultimate') + '</b></div>' +
      (k.ultimateDesc ? '<div class="sfab-move-desc">' + sfabHighlightNumbers(k.ultimateDesc) + '</div>' : '') +
      '<span class="sfab-bar charge"><i style="width:' + charge + '%"></i><em>' + (k.ultReady ? 'Ready to unleash' : 'Charge ' + k.charge + '/' + k.ultCost) + '</em></span>' +
      (withLink && k.ultReady ? '<button type="button" class="sfab-link is-gold" data-act="ult">Use Ultimate ›</button>' : '') +
      '</div>';
  }

  /**
   * The knight button's tray, in pages: the first is a tile menu (SiegeKnight,
   * Bag, Mute, Music, Quit); SiegeKnight opens the knight's passive and
   * Ultimate, Bag the knight's items, and a ready Ultimate gets a page of its
   * own whose right wing unleashes it.
   */
  function renderBattleMenu() {
    var host = $('knightMenu');
    var b = state.run && state.run.battle;
    var k = b && heldVitals(b.knight);
    if (!host || !k) return;
    var items = knightBagItems(state.run);
    var kit = knightKit(b);
    var page = sfab.page || 'root';
    host.dataset.page = page;
    host.style.setProperty('--sfab-el', EL_COLOR[k.element] || EL_COLOR.NEUTRAL);
    var html = '';
    if (page === 'root') {
      var musicOn = siegeMusicOn();
      html = '<div class="sfab-menu-head">' +
        '<button type="button" class="sfab-mini is-left" data-go="ledger" aria-label="Turn ledger" title="Turn ledger">' + SFAB_TILE_ICON.ledger + '</button>' +
        '<span class="sfab-menu-title">Battle menu</span>' +
        '<button type="button" class="sfab-mini" data-act="mute" aria-pressed="' + (!musicOn) + '" aria-label="' + (musicOn ? 'Mute music' : 'Unmute music') + '" title="' + (musicOn ? 'Mute music' : 'Unmute music') + '">' +
        (musicOn ? SFAB_TILE_ICON.sound : SFAB_TILE_ICON.mute) + '</button></div><div class="sfab-tiles">' +
        '<button type="button" class="sfab-tile" data-go="cards"><span class="sfab-tile-ico">' + SFAB_TILE_ICON.cards + '</span><b>All Cards</b><small>Hand · Deck · Discard</small></button>' +
        '<button type="button" class="sfab-tile" data-go="bag"><span class="sfab-tile-ico">' + SFAB_TILE_ICON.bag + '</span><b>Bag</b><small>' + items.length + ' item' + (items.length === 1 ? '' : 's') + '</small></button>' +
        '<button type="button" class="sfab-tile" data-go="quick"><span class="sfab-tile-ico">' + SFAB_TILE_ICON.quick + '</span><b>Quick Move</b><small>' + (b.hand || []).length + ' cards by cost</small></button>' +
        '<button type="button" class="sfab-tile" data-act="music"><span class="sfab-tile-ico">' + SFAB_TILE_ICON.music + '</span><b>Music</b><small>Soundtrack</small></button>' +
        '<button type="button" class="sfab-tile" data-go="help"><span class="sfab-tile-ico">' + SFAB_TILE_ICON.help + '</span><b>Help</b><small>How battles work</small></button>' +
        // On phones the battle HUD (and its Flee button) is hidden, so a fleeable wild fight offers it here too.
        (campaignBattle && state.run.canFlee && b.phase !== 'WON' && b.phase !== 'LOST'
          ? '<button type="button" class="sfab-tile" data-act="flee"' + (b.phase === 'PLAYER_INPUT' && !state.busy ? '' : ' disabled') + '><span class="sfab-tile-ico">' +
            SFAB_TILE_ICON.quit + '</span><b>Flee</b><small>Faster teams escape more often</small></button>' : '') +
        '<button type="button" class="sfab-tile' + (campaignBattle ? '' : ' is-danger') + '" data-act="quit"><span class="sfab-tile-ico">' +
        SFAB_TILE_ICON.quit + '</span><b>' + (campaignBattle ? 'Return to Adventure' : 'Quit') + '</b><small>' +
        (campaignBattle ? 'Resume this encounter later' : 'Saves the run') + '</small></button>' +
      '</div>';
    } else if (page === 'knight') {
      html = battleMenuPlate(k) +
        (k.passiveName || k.passive ? '<div class="sfab-move sfab-kblock"><div class="sfab-kblock-head"><span class="sfab-ktag">Passive</span><b>' + esc(k.passiveName || 'Passive') + '</b></div>' +
          (k.passive ? '<div class="sfab-move-desc">' + sfabHighlightNumbers(k.passive) + '</div>' : '') + '</div>' : '') +
        battleMenuUltBlock(k, true) +
        (kit.length ? '<div class="sfab-menu-label">Knight cards</div><div class="sfab-qlist">' +
          kit.map(function (c) { return sfabCardRow(c, b, false); }).join('') + '</div>' : '');
    } else if (page === 'cards') {
      // All Cards: the hand, draw pile and discard as tabs in the tray. Hand
      // rows aim the move; the piles are read-only and open the card's sheet.
      var pile = sfab.cardsPile || 'hand';
      var list = handSheetCards(b, pile).slice().sort(function (x, y) { return (x.actionCost || 0) - (y.actionCost || 0); });
      var counts = { hand: (b.hand || []).length, deck: b.deck ? b.deck.length : (b.deckCount || 0), discard: b.discard ? b.discard.length : (b.discardCount || 0) };
      html = '<div class="sfab-menu-title">All Cards · ' + b.actionPoints + '/' + (b.maxActionPoints || 5) + ' AP</div>' +
        '<div class="sfab-tabs" role="tablist">' + [['hand', 'Hand'], ['deck', 'Deck'], ['discard', 'Discard']].map(function (t) {
          return '<button type="button" role="tab" class="sfab-tab' + (pile === t[0] ? ' on' : '') + '" data-pile="' + t[0] + '" aria-selected="' + (pile === t[0]) + '">' +
            t[1] + ' <b>' + counts[t[0]] + '</b></button>';
        }).join('') + '</div>' +
        (list.length ? '<div class="sfab-qlist">' + list.map(function (c) { return sfabCardRow(c, b, pile === 'hand'); }).join('') + '</div>'
          : '<p class="sfab-empty">' + esc(HAND_SHEET_EMPTY[pile]) + '</p>');
    } else if (page === 'ledger' || page === 'recap') {
      var entries = b.turnLog || [];
      var lastRound = null;
      html = (page === 'recap'
          ? '<div class="sfab-menu-title">Battle Recap</div>' + battleRecapSummaryHtml(b) + '<div class="sfab-menu-label">Turn by turn</div>'
          : '<div class="sfab-menu-title">Turn ledger</div>') +
        (entries.length ? '<div class="sfab-ledger">' + entries.map(function (e, i) {
        var head = '';
        if (e.round !== lastRound) { lastRound = e.round; head = '<div class="sfab-ledger-round">Round ' + e.round + '</div>'; }
        return head + sfabLedgerRow(e, i);
      }).join('') + '</div>' : '<p class="sfab-empty">No actions yet.</p>');
    } else if (page === 'bag') {
      html = '<div class="sfab-menu-title">Knight\'s bag</div>' +
        (items.length ? '<div class="sfab-bag">' + items.map(function (it) {
          return '<button type="button" class="sfab-item' + (state.knightSelectedItem === it.id ? ' sel' : '') + '" data-item-id="' + esc(it.id) + '">' +
            '<span class="sfab-item-ico">' + pxIcon('item:' + it.id, it.icon) + '</span><span class="sfab-item-text"><b>' + esc(it.name) + '</b><small>' + esc(it.effect || '') + '</small></span></button>';
        }).join('') + '</div>' : '<p class="sfab-empty">The bag is empty. Caches and caravans stock it.</p>');
    } else if (page === 'quick') {
      // Every move in hand, cheapest first, as a detailed list: one row per
      // move, Evolve/Ultimate tinted and tagged, Advantage in a gold trim.
      // A tap aims the move.
      var quick = (b.hand || []).slice().sort(function (x, y) {
        var dc = (x.actionCost || 0) - (y.actionCost || 0);
        if (dc) return dc;
        if (Boolean(x.playable) !== Boolean(y.playable)) return x.playable ? -1 : 1;
        return String(x.name || '').localeCompare(String(y.name || ''));
      });
      html = '<div class="sfab-menu-title">Quick Move · by AP cost</div>' +
        (quick.length ? '<div class="sfab-qlist" role="list">' + quick.map(function (card) {
          // Compact row: name, caster, Siege effect (never the board game's
          // printed text) and cost, plus an Advantage token. A tap opens the
          // move in the aim tray, which carries the detail and targeting.
          var cost = card.actionCost || 0;
          var kind = card.signature ? ' is-ult' : (card.effect === 'EVOLVE' ? ' is-evo' : '');
          return '<button type="button" role="listitem" class="sfab-qrow ' + elClass(card.element) + kind +
            (card.advantaged ? ' is-adv' : '') + (card.playable ? '' : ' is-off') + '" data-card-id="' + esc(card.instanceId) + '"' +
            ' style="--sfab-el:' + (EL_COLOR[card.element] || EL_COLOR.NEUTRAL) + '"' +
            ' aria-label="' + esc(card.name + ' by ' + (card.ownerName || '') + ', ' + cost + ' AP' + (card.advantaged ? ', Advantage' : '') + (card.playable ? '' : ', not playable')) + '">' +
            '<span class="sfab-sigil">' + icon(card.element) + '</span>' +
            '<span class="sfab-qbody">' +
              '<span class="sfab-qhead"><b>' + esc(card.name) + '</b>' +
                (card.signature ? '<span class="sfab-qtag ult">Ultimate</span>' : card.effect === 'EVOLVE' ? '<span class="sfab-qtag evo">Evolve</span>' : '') + '</span>' +
              '<span class="sfab-qline"><span class="sfab-qowner">' + esc(card.ownerName || '') + '</span>' +
                '<span class="sfab-qeff">' + effectLabel(card) + '</span></span>' +
            '</span>' +
            '<span class="sfab-qcost">' + (card.advantaged ? '<span class="sfab-qadvtok" title="Advantage">◆</span>' : '') +
              '<span class="sfab-gem' + (cost === 0 ? ' free' : '') + '">' + (cost === 0 ? 'Free' : cost) + '</span></span>' +
          '</button>';
        }).join('') + '</div>' : '<p class="sfab-empty">Your hand is empty. End the turn to draw.</p>');
    } else if (page === 'help') {
      // How a Siege battle turn works, in the tray's move panels; statuses
      // come from STATUS_META so the list matches the engine's.
      var tips = [
        ['Your turn', 'You get ' + (b.maxActionPoints || 5) + ' AP each round. Cards cost AP: tap one to aim it, or drag it onto the battlefield.'],
        ['End Turn', 'AP you leave unspent charges your SiegeKnight\'s Ultimate (the gold half-ring). When the button glows, tap it to unleash.'],
        ['Speed', 'The team with more total Speed acts first each round; the track at the top shows who leads.'],
        ['Advantage', 'A card marked ◆ Advantage gains its extra effect because its element beats the target\'s.'],
        ['Knight HP', 'The green half-ring is your SiegeKnight. If it falls, the expedition ends.']
      ];
      var statuses = Object.keys(STATUS_META).map(function (key) {
        var m = STATUS_META[key];
        return '<span class="sfab-help-status"><b>' + m.icon + ' ' + esc(m.label) + '</b> ' + esc(m.tip) + '</span>';
      }).join('');
      html = '<div class="sfab-menu-title">How battles work</div>' +
        tips.map(function (t) {
          return '<div class="sfab-move sfab-kblock"><div class="sfab-kblock-head"><b>' + esc(t[0]) + '</b></div><div class="sfab-move-desc">' + esc(t[1]) + '</div></div>';
        }).join('') +
        '<div class="sfab-menu-label">Statuses</div><div class="sfab-help-statuses">' + statuses + '</div>' +
        '<div class="sfab-links"><button type="button" class="sfab-link" data-act="key">Map key</button><button type="button" class="sfab-link" data-act="ledger">Turn ledger</button></div>';
    } else {
      html = battleMenuPlate(k) + battleMenuUltBlock(k, false);
    }
    host.innerHTML = html;
    Array.prototype.forEach.call(host.querySelectorAll('[data-go]'), function (btn) {
      btn.addEventListener('click', function () { openBattleMenuPage(btn.getAttribute('data-go')); });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-pile]'), function (btn) {
      btn.addEventListener('click', function () { sfab.cardsPile = btn.getAttribute('data-pile'); renderBattleMenu(); host.scrollTop = 0; });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-spec-id]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-spec-id');
        var pools = [b.deck || [], b.discard || [], b.hand || [], knightKit(b)];
        for (var i = 0; i < pools.length; i++) {
          var hit = pools[i].find(function (c) { return (c.instanceId || c.name) === id; });
          if (hit) { showCardDetails(hit, hit.ownerName); return; }
        }
      });
    });
    var ledgerRows = b.turnLog || [];
    Array.prototype.forEach.call(host.querySelectorAll('[data-ledger-actor]'), function (btn) {
      btn.addEventListener('click', function () {
        var u = ledgerUnit(b, ledgerRows[Number(btn.getAttribute('data-ledger-actor'))].actor);
        if (!u) return;
        // The knight page is a battle-menu page; after the fight that menu is
        // gone, so the recap opens the knight's sheet (Back returns here).
        if (u.knight) { if (sfab.page === 'recap') showKnightSheet(); else openBattleMenuPage('knight'); }
        else showBattleUnitDetails(u);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-ledger-card]'), function (btn) {
      btn.addEventListener('click', function () {
        var e = ledgerRows[Number(btn.getAttribute('data-ledger-card'))];
        var spec = ledgerSpec(b, e.card, e.actor);
        if (spec) showCardDetails(spec, e.actor);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('.sfab-qrow[data-card-id]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-card-id');
        var card = (b.hand || []).find(function (c) { return c.instanceId === id; });
        if (!card) return;
        if (!card.playable) { toast(card.name + ' can\'t be played right now.'); return; }
        closeSiegeFabPanels();
        openSiegeAim(card);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('.sfab-item'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-item-id');
        state.knightSelectedItem = (state.knightSelectedItem === id ? null : id);
        closeSiegeFabPanels();
        renderBattle();
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-act]'), function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        if (act === 'mute') { setSiegeMusicOn(!siegeMusicOn()); renderBattleMenu(); return; }
        if (act === 'ult') { openBattleMenuPage('ult'); return; }
        // These two stay in the tray: Back returns to this menu page.
        if (act === 'sheet') { showKnightSheet(); return; }
        if (act === 'key') { openLegend(); return; }
        if (act === 'music') { openSiegeMenuMusic(); return; }
        closeSiegeFabPanels();
        if (act === 'ledger') toggleLedger(true);
        else if (act === 'quit') quitRun();
        else if (act === 'flee') tryFlee();
      });
    });
  }

  /** Same detail sheet a map party chip opens (renderPartyStrip). */
  function showWarbandMember(p, isKnight) {
    if (isKnight) {
      showUnitModal({
        name: p.name, element: p.element, artUrl: p.artUrl,
        subtitle: 'SiegeKnight · HP ' + p.hp + '/' + p.maxHp + ' · ' + (p.passive || ''),
        brief: { sub: 'SiegeKnight', note: p.passive || '',
          stats: [['Health', p.hp + '/' + p.maxHp]].concat(p.level ? [['Level', p.level]] : []) },
        cards: p.activeSpec ? [p.activeSpec] : []
      });
      return;
    }
    showUnitModal({
      name: partyDisplayName(p), element: p.element, artUrl: p.artUrl,
      build: p.buildBase, formIndex: p.formIndex, sigilForm: p.sigilForm,
      subtitle: p.formIndex ? (p.sigilForm ? '✦ Sigil' : 'Preview') +
        ' · Max HP ' + p.forms[p.formIndex].maxHp + ' · ⚡ ' + p.speed : (p.merc ? 'Mercenary — leaves after the next battle · ' : '') +
        'HP ' + p.hp + '/' + p.maxHp + ' · ⚡ ' + p.speed,
      brief: { sub: elementTitle(p.element) + (p.level ? ' · Lv ' + p.level : ''),
        stats: [['Health', p.formIndex ? p.forms[p.formIndex].maxHp : p.hp + '/' + p.maxHp], ['Speed', p.speed]],
        note: p.evolvesTo && !p.formIndex ? 'Evolves into ' + p.evolvesTo + '.' : '' },
      currentMoves: true, showGear: !p.merc, item: p.item,
      cards: p.cards || []
    });
  }

  /** The Warband tray (map right wing): knight, Siegelings and any mercenary; a row opens its details. */
  function renderWarbandMenu() {
    var host = $('mapMenu');
    var run = state.run;
    if (!host || !run) return;
    sfab.mapView = 'warband';
    syncMapDockWings();
    var rows = [];
    if (run.knight && run.knight.hp != null) rows.push({ u: run.knight, knight: true });
    menuParty(run).forEach(function (p) { rows.push({ u: p }); });
    if (run.mercenary) rows.push({ u: run.mercenary });
    var row = function (r, i) {
      var u = r.u;
      var pct = Math.max(0, Math.round(100 * u.hp / Math.max(1, u.maxHp)));
      var tag = r.knight ? '<span class="sfab-qtag evo">Knight</span>'
        : u.merc ? '<span class="sfab-qtag adv">Mercenary</span>' : '';
      var art = u.artUrl ? '<span class="sfab-sigil sfab-sigil-art" ' + bgArtAttrs(u.artUrl, 120) + '></span>'
        : '<span class="sfab-sigil">' + (r.knight ? SFAB_ICON.helm : icon(u.element)) + '</span>';
      return '<button type="button" class="sfab-wrow ' + elClass(u.element) + sigilClass(u) + (u.alive === false ? ' is-off' : '') + '" data-i="' + i + '"' +
        ' style="--sfab-el:' + (EL_COLOR[u.element] || EL_COLOR.NEUTRAL) + '">' + art +
        '<span class="sfab-qbody"><span class="sfab-qhead"><b>' + esc(r.knight ? u.name : partyDisplayName(u)) + '</b>' + tag + '</span>' +
          '<span class="sfab-qline"><span class="sfab-qowner">' + (u.level && !u.merc ? 'Lv' + u.level + ' · ' : '') + esc(String(u.element || 'Neutral').charAt(0) + String(u.element || 'neutral').slice(1).toLowerCase()) + '</span>' +
          '<span class="sfab-qeff">' + u.hp + '/' + u.maxHp + ' HP' + (r.knight ? '' : ' · ⚡ ' + (u.speed || 0)) + '</span></span>' +
          '<span class="sfab-bar hp' + (pct <= 34 ? ' low' : '') + '"><i style="width:' + pct + '%"></i></span>' + equippedItemChip(u.item, false) + '</span>' +
        '<span class="sfab-wmore" aria-hidden="true">›</span></button>';
    };
    host.innerHTML = '<div class="sfab-menu-title">Warband</div><div class="sfab-qlist">' + rows.map(row).join('') + '</div>' +
      (run.mercenary ? '' : '<p class="sfab-empty">No mercenary under contract. Brokers hire them out.</p>');
    Array.prototype.forEach.call(host.querySelectorAll('.sfab-wrow'), function (btn) {
      btn.addEventListener('click', function () {
        var r = rows[Number(btn.getAttribute('data-i'))];
        showWarbandMember(r.u, r.knight);
      });
    });
  }

  /**
   * War Deck (Expedition tray): every move and ability the warband carries,
   * grouped by creature — the knight's passive and active, then each
   * Siegeling's and the mercenary's cards, cheapest first. A move opens its
   * detail sheet. Siege values only (effectLabel), never the board's text.
   */
  var warDeckExpansion = Object.create(null);
  var warDeckToken;
  var warDeckScroll = 0;
  function openWarDeck(restoreScroll) {
    var host = $('mapMenu');
    var run = state.run;
    if (!host || !run) return;
    if (warDeckToken !== run.token) {
      warDeckToken = run.token;
      warDeckExpansion = Object.create(null);
      warDeckScroll = 0;
    }
    sfab.mapView = 'deck';
    syncMapDockWings();
    var groups = [];
    var k = run.knight;
    if (k) {
      groups.push({ name: k.name, element: k.element, artUrl: k.artUrl, tag: 'Knight', knight: true,
        passive: k.passiveName || k.passive ? { name: k.passiveName || 'Passive', text: k.passive || '' } : null,
        cards: k.activeSpec ? [k.activeSpec] : [] });
    }
    menuParty(run).forEach(function (p) { groups.push(p); });
    if (run.mercenary) {
      var m = run.mercenary;
      groups.push({ id: m.id, name: partyDisplayName(m), element: m.element, item: m.item, artUrl: m.artUrl, tag: 'Mercenary', cards: m.cards || [] });
    }
    var specs = [];
    var moveRow = function (row, owner) {
      var c = row.spec;
      var i = specs.push({ spec: c, owner: owner }) - 1;
      var cost = c.actionCost || 0;
      var upgrade = moveUpgradeTag(c);
      var names = (c.mods || []).map(function (mod) { return esc(mod.name); }).join(' · ');
      var statuses = detailStatus(c.status, c.statusChance) + detailStatus(c.infuse, c.infuseChance);
      return '<button type="button" class="sfab-qrow ' + elClass(c.element) + (c.signature ? ' is-ult' : c.effect === 'EVOLVE' ? ' is-evo' : row.modified ? ' is-modified' : '') + '" data-spec="' + i + '"' +
        ' style="--sfab-el:' + (EL_COLOR[c.element] || EL_COLOR.NEUTRAL) + '">' +
        '<span class="sfab-sigil">' + icon(c.element) + '</span>' +
        '<span class="sfab-qbody"><span class="sfab-qhead"><b>' + esc(c.name) + '</b>' + moveCountBadge(row.count) +
          (c.signature ? '<span class="sfab-qtag ult">Ultimate</span>' : c.effect === 'EVOLVE' ? '<span class="sfab-qtag evo">Evolve</span>' : '') +
          (upgrade ? '<span class="um-upgrade-tag">' + upgrade + '</span>' : '') + '</span>' +
          '<span class="sfab-qline"><span class="sfab-qeff">' + effectLabel(c) + '</span>' + statuses + '</span>' +
          (names ? '<span class="sfab-deck-mods">' + names + '</span>' : '') + '</span>' +
        '<span class="sfab-qcost"><span class="sfab-gem' + (cost === 0 ? ' free' : '') + '">' + (cost === 0 ? 'Free' : cost) + '</span></span></button>';
    };
    host.innerHTML = '<div class="sfab-menu-title">War Deck</div>' + groups.map(function (g) {
      var cards = g.cards.slice().sort(function (a, b) { return (a.actionCost || 0) - (b.actionCost || 0); });
      var classAttr = ' class="sfab-deck-group' + sigilClass(g) + (g.knight ? ' is-knight' : '') + '" style="--sfab-el:' +
        (EL_COLOR[g.element] || EL_COLOR.NEUTRAL) + '"';
      var summaryTag = g.knight ? 'div' : 'summary';
      var head = '<' + summaryTag + ' class="sfab-deck-head">' +
        (g.artUrl ? '<span class="sfab-sigil sfab-sigil-art" ' + bgArtAttrs(g.artUrl, 120) + '></span>' : '<span class="sfab-sigil">' + icon(g.element) + '</span>') +
        '<span class="sfab-deck-identity"><span class="sfab-deck-name"><b>' + esc(g.name) + '</b>' +
        (g.tag ? '<span class="sfab-qtag ' + (g.knight ? 'evo' : 'adv') + '">' + g.tag + '</span>' : '') + '</span>' +
        equippedItemChip(g.item, false) + '</span>' +
        '<span class="sfab-deck-count">' + cards.length + ' move' + (cards.length === 1 ? '' : 's') + '</span>' +
        (g.knight ? '' : '<span class="sfab-deck-chevron" aria-hidden="true">›</span>') +
        '</' + summaryTag + '>';
      var moves = '<div class="sfab-deck-moves">' +
        (g.passive ? '<div class="sfab-move sfab-kblock"><div class="sfab-kblock-head"><span class="sfab-ktag">Passive</span><b>' + esc(g.passive.name) + '</b></div>' +
          (g.passive.text ? '<div class="sfab-move-desc">' + sfabHighlightNumbers(g.passive.text) + '</div>' : '') + '</div>' : '') +
        '<div class="sfab-qlist">' + groupMoves(cards).map(function (row) { return moveRow(row, g.name); }).join('') + '</div></div>';
      return g.knight ? '<section' + classAttr + '>' + head + moves + '</section>'
        : '<details' + classAttr + ' data-deck-member="' + esc(g.id) + '"' + (warDeckExpansion[g.id] ? ' open' : '') +
          '>' + head + moves + '</details>';
    }).join('');
    host.scrollTop = restoreScroll ? warDeckScroll : 0;
    Array.prototype.forEach.call(host.querySelectorAll('[data-deck-member]'), function (section) {
      // Toggle may fire after the tray is replaced; only remember the current sections.
      section.addEventListener('toggle', function () {
        if (host.contains(section)) warDeckExpansion[section.dataset.deckMember] = section.open;
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-spec]'), function (btn) {
      btn.addEventListener('click', function () {
        var hit = specs[Number(btn.getAttribute('data-spec'))];
        warDeckScroll = host.scrollTop;
        showCardDetails(hit.spec, hit.owner, true);
      });
    });
  }

  function mapToolRow(act, ico, title, sub) {
    return '<button type="button" class="sfab-link sfab-tool-main" data-act="' + act + '">' +
      '<span class="sfab-tool-ico">' + ico + '</span>' +
      '<span class="sfab-tool-text"><b>' + title + '</b><small>' + sub + '</small></span></button>';
  }

  function renderMapMenu() {
    var host = $('mapMenu');
    var run = state.run;
    if (!host || !run) return;
    sfab.mapView = 'root';
    syncMapDockWings();
    // At a stop the wings are taken by the way on, so the menu carries what they usually hold.
    var atStop = Boolean(STOP_WINGS[siegeFabScreen()]);
    var canExtract = !atStop && !$('extractBtn').classList.contains('hidden');
    var musicOn = siegeMusicOn();
    host.innerHTML =
      '<div class="sfab-plate el-NEUTRAL"><span class="sfab-sigil">🧭</span>' +
        '<span class="sfab-plate-text"><b class="sfab-name">Expedition</b>' +
        // The mode badge left the portrait title bar, so the plate names the mode.
        '<span class="sfab-ribbon"><span>' + esc(runSlotBadgeText(run)) + '</span><span>🪙 ' + (run.gold || 0) + '</span><span>🃏 ' + (run.deckSize || 0) + ' cards</span>' +
        (run.mode === 'ENDLESS' ? '<span>Floor ' + endlessFloor(run) + '</span><span>★ ' + fmtNum(run.score || 0) + '</span>' : '') + '</span></span></div>' +
      '<div class="sfab-links">' +
        '<button type="button" class="sfab-link" data-act="key">Map key</button>' +
        '<button type="button" class="sfab-link" data-act="land">Land details</button>' +
        '<button type="button" class="sfab-link" data-act="deck">War Deck</button>' +
        (atStop ? '<button type="button" class="sfab-link" data-act="bag">Bag</button><button type="button" class="sfab-link" data-act="warband">Warband</button>' : '') +
        (canExtract ? '<button type="button" class="sfab-link is-danger" data-act="extract">⚑ End run</button>' : '') +
      '</div>' +
      '<div class="sfab-tools">' +
        '<div class="sfab-tool">' +
          mapToolRow('music', SFAB_TILE_ICON.music, 'Music', musicOn ? 'Soundtrack · On' : 'Soundtrack · Muted') +
          '<button type="button" class="sfab-mute" data-act="mute" aria-pressed="' + (!musicOn) + '" aria-label="' + (musicOn ? 'Mute music' : 'Unmute music') + '">' +
            (musicOn ? SFAB_TILE_ICON.sound : SFAB_TILE_ICON.mute) + '</button>' +
        '</div>' +
        mapToolRow('help', SFAB_TILE_ICON.help, 'Help', 'How Siege works') +
        mapToolRow('home', SFAB_TILE_ICON.quit, 'Return to menu', 'Back to Play') +
      '</div>';
    bindMapMenuActs(host);
  }

  /** How an expedition is played, in the same tray. The field guide's Siege chapter, kept to this mode. */
  function renderExpeditionHelp() {
    var host = $('mapMenu');
    if (!host) return;
    sfab.mapView = 'help';
    syncMapDockWings();
    var tips = [
      ['The road', 'The map branches. A gold ring is a stop you can take: tap the card, then Travel. A check on a faded card means that stop is already cleared.'],
      ['Long and short roads', 'Every Land has a road of 6 stops to its boss and one of 8 to 10. A green double arrow is a shortcut: it skips a stop, and you give up that stop\'s XP, gold and drops. A blue arrow is a side road: one stop more before you move up, and the boss cannot see you take it. Take a short one to get out while you are hurt, and a long one to arrive stronger.'],
      ['Light and dark', 'Most cards lie face-down and show only a sign: Blades, Hearth or Strange. Light the lantern (on the knight button\'s rim) to turn over the cards on your paths in the next two steps. Or step in unlit: it pays gold at once, and the boss takes a seal, unless it is a side road.'],
      ['Scouts', 'Every element knows one sign. Fire, Metal, Electric and Undead know Blades. Water, Earth, Light and Wind know Hearth. Ice, Poison, Psychic and Shadow know Strange. Once a Land, a living Siegeling can go ahead and turn over a card it knows, next to you. If one of yours comes from the Land you are in, you get a free light instead.'],
      ['Seals', 'Each seal makes the boss tougher, and closes a stop ahead with an ambush. Win that ambush to break the seal and take the item inside. Tap the boss\'s eyes to see which stops it likes to seal.'],
      ['Fights', 'Drag a card from your hand onto the field, or tap it to aim. Cards spend action points. End Turn leaves leftover points as charge for your SiegeKnight\'s Ultimate.'],
      ['Stops', 'Battles and elite sieges pay gold, experience and a reward. Rest heals, upgrades a card or sells camp stock. A cache is dug for loot. The broker hires, the smith forges and the caravan trades. An event asks you to choose. At the boss\'s table you stake a move: gold makes it stronger for good, black leaves it with the boss until you win it back. A rift can drop you in another Land, or you can walk past it. The crowned stop is the boss.'],
      ['Your warband', 'You march with a SiegeKnight and your Siegelings. Bag holds items for the road. Warband opens anyone\'s cards. Gold and the deck size sit on this menu.'],
      ['The Land', 'Each land favors an element, so that element shows up more often in recruits, prizes and the road itself. Defeat the land\'s boss to enter the next one.'],
      ['Leaving', 'Return to menu takes you back to Play. This expedition stays on this device, so opening Siege again continues it. The Menu button can save before you go.']
    ];
    host.innerHTML = '<div class="sfab-menu-title">How Siege works</div>' +
      tips.map(function (t) {
        return '<div class="sfab-move sfab-kblock"><div class="sfab-kblock-head"><b>' + esc(t[0]) + '</b></div><div class="sfab-move-desc">' + esc(t[1]) + '</div></div>';
      }).join('') +
      '<div class="sfab-links is-pair">' +
        '<button type="button" class="sfab-link" data-act="key">Map key</button>' +
        '<button type="button" class="sfab-link" data-act="root">‹ Expedition</button>' +
      '</div>';
    bindMapMenuActs(host);
  }

  function bindMapMenuActs(host) {
    Array.prototype.forEach.call(host.querySelectorAll('[data-act]'), function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        if (act === 'deck') { openWarDeck(); return; }
        if (act === 'root') { renderMapMenu(); return; }
        if (act === 'help') { renderExpeditionHelp(); return; }
        if (act === 'mute') { setSiegeMusicOn(!siegeMusicOn()); renderMapMenu(); return; }
        // Key and land details replace this tray; Back returns here.
        if (act === 'land') { openLandDetails(); return; }
        if (act === 'key') { openLegend(); return; }
        if (act === 'music') { openSiegeMenuMusic(); return; }
        if (act === 'bag') { openInventory(); return; }
        if (act === 'warband') { closeSiegeFabPanels(); toggleSiegeFabMenu('warband'); return; }
        if (act === 'home') { location.href = SIEGE_EXIT_PATH; return; }
        closeSiegeFabPanels();
        if (act === 'nav' && siegeNav && siegeNav.openShield) siegeNav.openShield();
        else if (act === 'extract') $('extractBtn').click();
      });
    });
  }

  // Inline icons for the dock chips: pixel-icons.js swaps emoji for block
  // sprites, which broke the chips' one-line layout.
  var SFAB_ICON = {
    helm: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11a7 7 0 0 1 14 0v6l-3 3H8l-3-3z"/><path d="M8 13h8M12 4v4"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    deck: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/></svg>',
    discard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    pass: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V13M6 12l6-6 6 6M6 6.500l6-6 6 6"/></svg>',
    side: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h18M13 5l7 7-7 7"/></svg>',
    warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3L2.500 20h19zM12 10v4.500M12 17.300v.2"/></svg>',
    scout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    lantern: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5a3 3 0 0 1 6 0M7 8h10M8 8l-1 10h10L16 8M6 21h12"/><path class="sfab-flame" d="M12 10.5c.6 1.600 1.900 2.100 1.900 3.700a1.900 1.900 0 0 1-3.800 0c0-1.300 1.300-1.900 1.900-3.700z"/></svg>',
    foot: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h5v8l6 3a3 3 0 0 1 2 3v2H6z"/><path d="M6 16h13"/></svg>'
  };

  /** HP fills the FAB's left hemisphere, Ultimate charge its right; the crown chips carry the numbers. */
  function sfabSetVitals(hp, maxHp, charge, cost, ready) {
    if (!$('sfabGauge')) return;
    var hpFrac = Math.max(0, Math.min(1, (hp || 0) / Math.max(1, maxHp || 1)));
    var chFrac = Math.max(0, Math.min(1, (charge || 0) / Math.max(1, cost || 20)));
    $('sfabGaugeHp').style.strokeDasharray = hpFrac.toFixed(3) + ' 1';
    $('sfabGaugeCharge').style.strokeDasharray = chFrac.toFixed(3) + ' 1';
    var gauge = $('sfabGauge');
    gauge.classList.toggle('is-low', hpFrac <= 0.34);
    gauge.classList.toggle('is-ready', Boolean(ready));
    var hpChip = $('sfabHpChip'), chChip = $('sfabChargeChip');
    hpChip.innerHTML = SFAB_ICON.helm + '<b>' + Math.max(0, hp || 0) + '</b>';
    hpChip.setAttribute('aria-label', 'Knight health ' + (hp || 0) + ' of ' + (maxHp || 0));
    hpChip.classList.toggle('is-low', hpFrac <= 0.34);
    chChip.innerHTML = SFAB_ICON.bolt + '<b>' + (ready ? 'ULT' : (charge || 0) + '/' + (cost || 20)) + '</b>';
    chChip.setAttribute('aria-label', ready ? 'Ultimate ready' : 'Ultimate charge ' + (charge || 0) + ' of ' + (cost || 20));
    chChip.classList.toggle('is-ready', Boolean(ready));
  }

  // ---- battle: rim counts, hint, tap-to-aim -------------------------------
  function renderSiegeFabBattle(b, over) {
    if (!siegeFabActive()) return;
    $('sfabDrawBadge').innerHTML = SFAB_ICON.deck + (b.deckCount || 0);
    $('sfabDiscardBadge').innerHTML = SFAB_ICON.discard + (b.discardCount || 0);
    var kv = heldVitals(b.knight);
    if (kv) sfabSetVitals(kv.hp, kv.maxHp, kv.charge, kv.ultCost, kv.ultReady);
    // A healing item aimed at the knight lands on the HP hemisphere's chip,
    // which stands in for the top plate the player used to tap.
    var selItem = state.knightSelectedItem ? findKnightItem(state.run, state.knightSelectedItem) : null;
    var hpChip = $('sfabHpChip');
    hpChip.classList.toggle('targetable', Boolean(selItem && selItem.kind === 'HEAL' && b.knight && knightTargetValid(selItem, b.knight, true)));
    $('sfabDrawBadge').setAttribute('aria-label', 'Draw pile: ' + (b.deckCount || 0) + ' cards');
    $('sfabDiscardBadge').setAttribute('aria-label', 'Discard pile: ' + (b.discardCount || 0) + ' cards');
    var aim = sfab.aimCardId ? (b.hand || []).find(function (c) { return c.instanceId === sfab.aimCardId; }) : null;
    if (sfab.aimCardId && (!aim || over || b.phase !== 'PLAYER_INPUT')) { cancelSiegeAim(true); aim = null; }
    document.body.classList.toggle('sfab-aiming', Boolean(aim));
    $('aimCancelBtn').classList.toggle('hidden', !aim);
    $('aimPlayBtn').classList.toggle('hidden', !aim);
    var hint = $('sfabBattleHint');
    if (over) hint.textContent = '';
    else if (b.phase !== 'PLAYER_INPUT') hint.textContent = 'Enemies are acting…';
    else if (state.knightSelectedItem) hint.textContent = $('battleHint').textContent;
    else if (aim) hint.textContent = aimNeedsTarget(aim, b)
      ? (sfab.aimTargetId ? 'Play to confirm, or tap another target' : 'Tap a glowing ' + (aim.target === 'ENEMY_SINGLE' ? 'enemy' : 'ally'))
      : 'Play to confirm';
    else hint.textContent = noPlayHint(b) || 'Tap or drag a card · ' + b.actionPoints + ' AP left';
    if (aim) renderAimPanel(aim, b); else $('aimPanel').classList.add('hidden');
    if (sfab.menu === 'knight') { renderBattleMenu(); fitBattleMenuTray(); }
    syncBattleMenuWings();
    syncSiegeFabFace();
  }

  function aimNeedsTarget(card, b) {
    return cardNeedsSpriteTarget(card, b);
  }

  /** Tapping a card in the fan, on a phone: aim it in the tray (drag still plays directly). */
  function openSiegeAim(card) {
    var b = state.run && state.run.battle;
    if (!b || b.phase !== 'PLAYER_INPUT') return;
    closeSiegeFabPanels();
    if (sfab.aimCardId === card.instanceId) { cancelSiegeAim(); return; }
    sfab.aimCardId = card.instanceId;
    sfab.aimTargetId = null;
    var sole = cardTargetsSingleEnemy(card) ? soleLivingEnemy(b) : null;
    if (sole) sfab.aimTargetId = sole.id;
    state.selectedCardId = card.instanceId;
    state.knightSelectedItem = null;
    renderBattle();
  }

  function cancelSiegeAim(silent) {
    if (!sfab) return;
    sfab.aimCardId = null;
    sfab.aimTargetId = null;
    document.body.classList.remove('sfab-aiming');
    Array.prototype.forEach.call(document.querySelectorAll('.sprite.sfab-picked'), function (n) { n.classList.remove('sfab-picked'); });
    var panel = $('aimPanel'); if (panel) panel.classList.add('hidden');
    if (!silent) { state.selectedCardId = null; renderBattle(); }
  }

  /** A sprite tapped while a card is aimed picks that target (Play confirms). */
  function siegeAimUnitTap(u) {
    var b = state.run && state.run.battle;
    var card = b && sfab.aimCardId ? (b.hand || []).find(function (c) { return c.instanceId === sfab.aimCardId; }) : null;
    if (!card || !aimNeedsTarget(card, b)) return false;
    var wantsEnemy = card.target === 'ENEMY_SINGLE';
    var isEnemy = (b.enemies || []).some(function (e) { return e.id === u.id; });
    if (!u.alive || wantsEnemy !== isEnemy) { toast('Tap a glowing ' + (wantsEnemy ? 'enemy' : 'ally') + '.'); return true; }
    sfab.aimTargetId = u.id;
    renderBattle();
    return true;
  }

  function playSiegeAim() {
    var b = state.run && state.run.battle;
    var card = b && sfab.aimCardId ? (b.hand || []).find(function (c) { return c.instanceId === sfab.aimCardId; }) : null;
    if (!card || !card.playable || state.busy) return;
    if (aimNeedsTarget(card, b) && !sfab.aimTargetId) { toast('Tap a glowing target first.'); return; }
    var target = sfab.aimTargetId;
    if (!target && cardTargetsSingleEnemy(card)) { var sole = soleLivingEnemy(b); target = sole ? sole.id : null; }
    sfab.aimCardId = null; sfab.aimTargetId = null;
    document.body.classList.remove('sfab-aiming');
    $('aimPanel').classList.add('hidden');
    playCard(card.instanceId, target || null);
  }

  var SFAB_TARGET_TEXT = {
    ENEMY_SINGLE: 'Targets one enemy.',
    ALL_ENEMIES: 'Hits every enemy.',
    ALLY_SINGLE: 'Targets one ally.',
    ALLY_ALL: 'Affects your whole warband.',
    SELF: 'Affects the caster.'
  };

  /** Numbers in a card's rules text, boxed the way the Card View tray does. */
  function sfabHighlightNumbers(text) {
    return esc(text || '').replace(/(\d+%?)/g, '<b class="sfab-num">$1</b>');
  }

  function renderAimPanel(card, b) {
    var panel = $('aimPanel');
    var ap = b.actionPoints || 0;
    var cost = card.actionCost || 0;
    var short = Math.max(0, cost - ap);
    var needsTarget = aimNeedsTarget(card, b);
    var target = sfab.aimTargetId ? (b.enemies || []).concat(b.allies || []).find(function (u) { return u.id === sfab.aimTargetId; }) : null;
    var step = !card.playable ? (short ? 'Need ' + short + ' more AP' : 'Not playable now')
      : needsTarget ? (target ? 'Target: ' + target.name : 'Pick target') : 'Ready';
    var pips = '';
    for (var i = 0; i < Math.min(cost, 6); i++) pips += '<i class="sfab-pip' + (i < ap ? ' lit' : '') + '"></i>';
    var statusLine = '';
    if (card.status && card.statusChance) {
      var meta = STATUS_META[card.status] || { icon: '', label: card.status };
      statusLine = ' · <b class="sfab-num">' + card.statusChance + '%</b> ' + esc(meta.label);
    }
    panel.style.setProperty('--sfab-el', EL_COLOR[card.element] || EL_COLOR.NEUTRAL);
    panel.innerHTML =
      '<span class="sfab-climb" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<div class="sfab-plate ' + elClass(card.element) + '">' +
        '<span class="sfab-sigil">' + icon(card.element) + '</span>' +
        '<span class="sfab-plate-text"><b class="sfab-name">' + esc(card.name) + '</b>' +
          '<span class="sfab-ribbon"><span>' + esc(card.ownerName || '') + '</span><span>' + esc(step) + '</span></span></span>' +
        '<span class="sfab-gem' + (cost === 0 ? ' free' : '') + '" aria-label="' + (cost === 0 ? 'Free' : cost + ' AP') + '">' + (cost === 0 ? 'Free' : cost) + '</span>' +
      '</div>' +
      '<div class="sfab-move">' +
        '<div class="sfab-move-eff">' + effectLabel(card) + statusLine + '</div>' +
        // Ordinary moves carry the board game's printed text, whose numbers are
        // not the Siege ones (SiegeContentService rescales value and cost), so
        // only Siege-written text (Ultimates, Evolve) is shown; the rest get a
        // target line derived from the Siege spec.
        (card.signature || card.effect === 'EVOLVE'
          ? (card.description ? '<div class="sfab-move-desc">' + sfabHighlightNumbers(card.description) + '</div>' : '')
          : '<div class="sfab-move-desc">' + esc(SFAB_TARGET_TEXT[card.target] || '') + '</div>') +
        (card.advantaged && card.advantageText ? '<div class="sfab-move-adv">◆ ' + esc(card.advantageText) + '</div>' : '') +
        (cost ? '<div class="sfab-move-cost">' + pips + '<span>' + (short ? 'Need ' + short + ' more' : ap + ' AP held') + '</span></div>' : '') +
      '</div>';
    panel.classList.remove('hidden');
    syncAimPlayButton(card, b);
    if (needsTarget) highlightTargets(card);
    Array.prototype.forEach.call(document.querySelectorAll('.sprite'), function (n) {
      n.classList.toggle('sfab-picked', n.dataset.id === sfab.aimTargetId);
    });
  }

  function syncAimPlayButton(card, b) {
    var play = $('aimPlayBtn');
    var cost = card.actionCost || 0;
    var short = Math.max(0, cost - (b.actionPoints || 0));
    var waiting = state.busy || b.phase !== 'PLAYER_INPUT';
    var needsPick = aimNeedsTarget(card, b) && !sfab.aimTargetId;
    var ready = !waiting && card.playable && !needsPick;
    play.textContent = waiting ? 'Wait for battle'
      : !card.playable ? (short ? 'Need ' + short + ' AP' : 'Can\'t play')
      : needsPick ? 'Pick a target'
      : 'Play' + (cost ? ' · ' + cost + ' AP' : '');
    play.classList.toggle('is-gold', ready);
    play.setAttribute('aria-disabled', ready ? 'false' : 'true');
  }

  // ---- map: rim counts, hint, node preview ---------------------------------
  // Rough danger per stop, for the preview's risk pips (0-3).
  var NODE_RISK = { BATTLE: 1, ELITE: 3, BOSS: 3, REST: 0, TREASURE: 1, BROKER: 0, SMITH: 0, CARAVAN: 0, EVENT: 2, RIFT: 2, TABLE: 1 };

  function renderSiegeFabMap(run) {
    if (!siegeFabActive()) return;
    renderDockRim(run);
    var node = sfab.previewNodeId != null ? (run.map || []).find(function (n) { return n.id === sfab.previewNodeId && n.reachable; }) : null;
    if (sfab.previewNodeId != null && !node) closeNodePreview(true);
    syncSiegeFabFace();
    syncMapDockWings();
    $('sfabMapHint').textContent = node ? (node.type === 'HIDDEN' ? 'Step in, or light it first?' : node.sealed ? 'Break the seal?'
      : 'Travel to ' + (node.type === 'BOSS' && run.watcher ? run.watcher.name : node.label) + '?')
      : ($('mapHint').textContent || 'Choose your path') + bossDistance(run);
  }

  /** Gold, oil and the warband's health: the same three counts on the map and at every stop. */
  function renderDockRim(run) {
    $('sfabGold').innerHTML = '<span aria-hidden="true">🪙</span>' + (run.gold || 0);
    $('sfabGold').setAttribute('aria-label', (run.gold || 0) + ' gold');
    renderLanternChip(run);
    renderWarbandWing(run);
    var stop = STOP_WINGS[document.body.dataset.screen];
    // Chests and the wheel are caches with nothing to dig.
    if (stop) $('sfabMapHint').textContent = run.cache && run.cache.game && run.cache.game !== 'DIG' ? 'Make your choice'
      : stop === STOP_WINGS.tableScreen && (!run.table || run.table.result || run.table.nothing) ? '' : stop.hint;
    // The lantern is lit from the map; at a stop the chip only counts.
    $('sfabLantern').disabled = Boolean(stop);
  }

  /** " · Boss in 4 to 7 stops": how far every road still open runs, so the player can choose a length. */
  function bossDistance(run) {
    var left = run.watcher && window.SiegeBoard.stopsLeft();
    return !left ? '' : left.max === 1 ? ' · Boss next' : ' · Boss in ' + span(left) + ' stops';
  }
  function span(left) { return left.min === left.max ? String(left.min) : left.min + ' to ' + left.max; }

  /** What is wrong with the warband that stands before this boss: fallen, too low, or both. Empty when it is ready. */
  function weakWarning(run, atBoss) {
    var w = run.watcher || {}, low = w.levelAim && w.warbandLevel < w.levelAim, title, more;
    if (w.fallen) {
      title = w.fallen + ' of ' + w.warbandSize + ' Siegelings down';
      more = low ? 'Those standing are level ' + w.warbandLevel + '. Aim for ' + w.levelAim + ' before this boss.'
        : atBoss ? 'You would meet this boss short-handed.' : 'A camp can revive them for gold.';
    } else if (low) {
      title = 'Your warband is level ' + w.warbandLevel;
      more = 'Aim for level ' + w.levelAim + ' before this boss.';
    } else return '';
    return '<div class="sfab-road is-warn">' + SFAB_ICON.warn + '<span><b>' + title + '</b><small>' + more + '</small></span></div>';
  }

  /** The lantern's gift in a fight it showed. */
  function litHtml(n, run) {
    // A sealed stop has the most to say of any, so there the ribbon says it.
    return !n.lit || n.sealed || !run.lantern ? '' : '<div class="sfab-road is-lit">' + SFAB_ICON.lantern + '<span><b>Lit: your warband starts with ' + run.lantern.fightShield + ' shield</b></span></div>';
  }

  /** What the road to this stop does to the length, and what a short one gives up. */
  function roadHtml(n, run) {
    var kind = window.SiegeBoard.roadTo(n.id);
    if (kind === 'pass') {
      return '<div class="sfab-road is-pass">' + SFAB_ICON.pass + '<span><b>Shortcut: skips 1 stop</b>' +
        '<small>You give up that stop\'s XP, gold and drops.</small></span></div>' + weakWarning(run);
    }
    // A face-down card's tray is full with the two prices and the lantern, so its ribbon says this.
    return kind !== 'side' || n.type === 'HIDDEN' ? '' : '<div class="sfab-road is-side">' + SFAB_ICON.side + '<span><b>Side road: 1 stop more</b>' +
      '<small>Another chance at XP, gold and drops before you move up.</small></span></div>';
  }

  /**
   * The rim's right chip on the map: the lantern, with oil as pips, and a tap opens its
   * tray, the way the battle's charge chip opens the Ultimate. It stays to the last boss,
   * dark road left or not. Maps from before the lantern show the deck count instead.
   */
  function renderLanternChip(run) {
    var lamp = run.lantern, chip = $('sfabLantern'), deck = $('sfabDeck');
    chip.classList.toggle('hidden', !lamp);
    deck.classList.toggle('hidden', Boolean(lamp));
    if (!lamp) {
      deck.innerHTML = '<span aria-hidden="true">🃏</span>' + (run.deckSize || 0);
      deck.setAttribute('aria-label', (run.deckSize || 0) + ' cards in your deck');
      return;
    }
    chip.innerHTML = SFAB_ICON.lantern + oilPips(lamp);
    chip.classList.toggle('is-dry', !lamp.oil && !lamp.scout);
    chip.classList.toggle('is-free', Boolean(lamp.scout));
    chip.classList.toggle('is-ready', lamp.canLight);
    chip.setAttribute('aria-label', 'Lantern: ' + lamp.oil + ' of ' + lamp.max + ' oil' + (lamp.scout ? ', and one free light from ' + lamp.scout.name : '') + '. Open the lantern.');
  }

  function oilPips(lamp) {
    var pips = lamp.scout ? '<i class="sfab-oil is-free"></i>' : '';
    for (var i = 0; i < lamp.max; i++) pips += '<i class="sfab-oil' + (i < lamp.oil ? ' lit' : '') + '"></i>';
    return '<span class="sfab-oils">' + pips + '</span>';
  }

  /** The Warband wing carries everyone's health, so the road's main question is answered without opening it. */
  function renderWarbandWing(run) {
    var host = $('sfabWarbandHp');
    var units = (run.knight && run.knight.hp != null ? [run.knight] : []).concat(displayParty(run));
    var hp = 0, max = 0;
    host.innerHTML = units.map(function (u) {
      var pct = Math.max(0, Math.min(100, Math.round(100 * u.hp / Math.max(1, u.maxHp))));
      hp += Math.max(0, u.hp); max += u.maxHp;
      return '<i class="' + (pct <= 0 ? 'is-out' : pct <= 34 ? 'is-low' : pct <= 60 ? 'is-mid' : '') + '"><b style="width:' + pct + '%"></b></i>';
    }).join('');
    $('sfabKeyBtn').setAttribute('aria-label', 'Warband: ' + hp + ' of ' + max + ' health');
  }

  /** Which signs the warband can read: "Cacty and Applehead read Hearth cards". */
  function nosesHtml(lamp) {
    var by = {}, list = lamp.noses || [];
    if (!list.length) return '';
    var party = menuParty(state.run);
    list.forEach(function (c) {
      var reader = party.find(function (p) { return p.id === c.id; });
      (by[c.sign] = by[c.sign] || []).push(reader ? reader.name : c.name);
    });
    return '<div class="sfab-move-adv">◆ ' + Object.keys(by).map(function (sign) {
      var who = by[sign];
      return esc(who.length > 1 ? who.slice(0, -1).join(', ') + ' and ' + who[who.length - 1] : who[0]) + (who.length > 1 ? ' know ' : ' knows ') + esc(window.SiegeBoard.signs[sign].name) + ' cards';
    }).join('. ') + '. Once a Land, tap such a card next to you to send one ahead for free.</div>';
  }

  /** The lantern tray: what a light does here, what it costs, and where oil comes from. */
  function renderLanternMenu() {
    var run = state.run, lamp = run && run.lantern, host = $('mapMenu');
    if (!host || !lamp) return;
    sfab.mapView = 'lantern';
    var n = lamp.reach.length;
    host.innerHTML =
      '<div class="sfab-plate el-FIRE"><span class="sfab-sigil sfab-sigil-line">' + SFAB_ICON.lantern + '</span>' +
        '<span class="sfab-plate-text"><b class="sfab-name">Lantern</b>' +
          '<span class="sfab-ribbon"><span>' + lamp.oil + ' of ' + lamp.max + ' oil</span>' + (lamp.scout ? '<span>1 free light</span>' : '') + '</span></span>' +
        '<span class="sfab-riskbox"><em>Oil</em>' + oilPips(lamp) + '</span></div>' +
      '<div class="sfab-move"><div class="sfab-move-eff">' + (n ? 'Turns over ' + n + (n === 1 ? ' card' : ' cards') : 'Nothing left to turn over from here') + '</div>' +
        '<div class="sfab-move-desc">' + (n ? 'The glowing cards: everything on your paths in the next two steps.' : 'Every card the light would reach is already face-up.') + '</div>' +
        '<div class="sfab-move-desc">A fight it shows you starts with ' + lamp.fightShield + ' shield on each of your Siegelings.</div>' +
        (lamp.scout ? '<div class="sfab-move-adv">◆ ' + esc(lamp.scout.name) + ' comes from this Land and scouts once for free.</div>' : '') + nosesHtml(lamp) + '</div>' +
      '<p class="sfab-tip">More oil: beat an Elite, buy it from a caravan or a camp\'s trader, trim the lamp at camp instead of resting, or reach the next Land.</p>';
    window.SiegeBoard.showReach(lamp.reach);
    host.classList.remove('hidden');
    window.SiegeBoard.clearOf(host, lamp.reach);
  }

  /** The boss's tray, from a tap on its eyes: who it is, what it seals, and what its seals are worth. */
  function renderWatcherMenu() {
    var run = state.run, w = run && run.watcher, host = $('mapMenu');
    if (!host || !w) return;
    sfab.mapView = 'watcher';
    var held = w.seals ? '+' + w.seals * w.sealHealthPct + '% health and +' + w.seals * w.sealAttack + ' attack when you meet' : 'No seals yet. It fights as it is.';
    host.innerHTML =
      '<div class="sfab-plate"><span class="sfab-sigil">' + pxIcon('node:BOSS', '👑') + '</span>' +
        '<span class="sfab-plate-text"><b class="sfab-name">' + esc(w.name) + '</b>' +
          '<span class="sfab-ribbon"><span>Boss of this Land</span><span>' + w.seals + (w.seals === 1 ? ' seal' : ' seals') + '</span></span></span></div>' +
      // First, so the smallest phones show it without a scroll.
      (w.holds ? '<div class="sfab-move is-held"><div class="sfab-move-eff">It holds ' + esc(w.holds) + '.</div>' +
        '<div class="sfab-move-desc">Beat ' + esc(w.name) + ' and your deck gets it back.</div></div>' : '') +
      '<div class="sfab-move"><div class="sfab-move-eff">' + esc(held) + '</div>' +
        '<div class="sfab-move-desc">Every step onto a face-down card, side roads apart, gives it one more seal: +' + w.sealHealthPct + '% health and +' + w.sealAttack + ' attack.</div></div>' +
      '<div class="sfab-move"><div class="sfab-move-eff">' + esc(w.name + ' ' + w.habitText) + '.</div>' +
        '<div class="sfab-move-desc">A sealed stop becomes an ambush. Win it to break the seal and take the item inside. There is always another road.</div></div>' +
      weakWarning(run);
  }

  function onMapNodeTap(n, byKeyboard) {
    if (state.busy) return;
    if (sfab.previewNodeId === n.id) {
      // With a mouse, a second click on a card you can read is a yes. A face-down
      // or sealed card always goes through its Travel button.
      if (useHorizontalMap() && n.type !== 'HIDDEN' && !n.sealed) { closeNodePreview(true); travelTo(n.id); return; }
      closeNodePreview();
      return;
    }
    closeSiegeFabPanels();
    sfab.previewNodeId = n.id;
    renderNodePreview(n);
    if (byKeyboard) $('nodeTravelBtn').focus();
  }

  function closeNodePreview(silent) {
    if (!sfab) return;
    sfab.previewNodeId = null;
    var panel = $('nodePreview'); if (panel) panel.classList.add('hidden');
    document.body.classList.remove('sfab-previewing');
    if (window.SiegeBoard) { window.SiegeBoard.showReach(null); window.SiegeBoard.clearOf(null); }
    ['sfabItemsBtn', 'sfabKeyBtn'].forEach(function (id) { var n = $(id); if (n) n.classList.remove('hidden'); });
    ['nodeBackBtn', 'nodeTravelBtn'].forEach(function (id) { var n = $(id); if (n) n.classList.add('hidden'); });
    Array.prototype.forEach.call(document.querySelectorAll('#mapSvg .sfab-node-picked'), function (g) { g.classList.remove('sfab-node-picked'); });
    if (!silent && state.run) renderSiegeFabMap(state.run);
  }

  /** A stop as the road ahead shows it: its name, or its sign while it lies face-down. */
  function stopName(n) {
    return n.type === 'HIDDEN' ? window.SiegeBoard.signs[n.sign].name + ' card' : n.sealed ? 'Sealed battle' : n.label;
  }

  /** The stops a road leads to, each name once: "2 Hearth cards · Skirmish". */
  function stopNames(stops) {
    var count = {};
    stops.forEach(function (m) { var name = stopName(m); count[name] = (count[name] || 0) + 1; });
    return Object.keys(count).map(function (name) { return esc(count[name] > 1 ? count[name] + ' ' + name + 's' : name); }).join(' · ');
  }

  /** A face-down card's tray: what it might be, the light instead, and the price of not looking. */
  function darkPreviewHtml(n, run) {
    var lamp = run.lantern || { reach: [], oil: 0 }, w = run.watcher || {}, sign = window.SiegeBoard.signs[n.sign];
    var foe = w.name || 'The boss', side = window.SiegeBoard.roadTo(n.id) === 'side';
    // The board holds two sealed stops at most; past that the boss only wears the seal.
    var here = run.landSegment || 0, rows = run.landSegmentRows || 8;
    var sealsUp = (run.map || []).filter(function (m) { return m.sealed && !m.cleared && Math.floor(m.row / rows) === here; }).length >= (w.sealsOnBoard || 2);
    return '<div class="sfab-plate">' +
        '<span class="sfab-sigil sfab-sigil-line">' + window.SiegeBoard.signSvg(n.sign) + '</span>' +
        '<span class="sfab-plate-text"><b class="sfab-name">' + esc(sign.name) + ', face-down</b>' +
          '<span class="sfab-ribbon"><span>' + esc(sign.odds) + '</span>' + (side ? '<span class="is-side">Side road: 1 stop more, unseen</span>' : '') + '</span></span></div>' +
      '<div class="sfab-deal">' +
        '<span class="is-gain"><em>You gain</em><b>🪙 +' + lamp.darkGold + ' now</b>' + (n.sign === 'BLADES' ? '<small>and an extra item to pick from if you win</small>' : '<small>more for each dark step in a row</small>') + '</span>' +
        (side ? '<span class="is-cost is-free"><em>' + esc(foe) + ' gains</em><b>Nothing</b><small>It cannot see side roads</small></span>'
        : '<span class="is-cost"><em>' + esc(foe) + ' gains</em><b><i class="mw-seal"></i> 1 seal</b><small>+' + w.sealHealthPct + '% health, +' + w.sealAttack + ' attack' + (sealsUp ? '' : ', and it may seal a stop ahead') + '</small></span>') +
      '</div>' +
      lookHtml(n, run, lamp);
  }

  /** The two ways to look before stepping in: a light, and next to it a scout when one of the party can read this card. */
  function lookHtml(n, run, lamp) {
    var scout = readerOf(n, run), cards = lamp.reach.length + (lamp.reach.length === 1 ? ' card' : ' cards');
    var price = lamp.scout ? 'free' : '1 oil', dry = !lamp.canLight;
    var light = '<button type="button" class="sfab-lightrow" id="previewLightBtn"' + (dry ? ' aria-disabled="true"' : '') + '>' + SFAB_ICON.lantern;
    if (!scout) {
      return light + '<span><b>' + (dry ? 'The lantern is dry' : 'Light ' + cards) + '</b><small>' +
        (dry ? 'Elites, caravans and camps have oil' : 'Turns over the ones that glow') + '</small></span><em>' + (lamp.scout ? 'Free' : '1 oil') + '</em></button>';
    }
    return '<div class="sfab-look">' + light + '<span><b>' + (dry ? 'No oil left' : 'Light ' + cards) + '</b><small>' + price + '</small></span></button>' +
      '<button type="button" class="sfab-lightrow is-scout" id="previewScoutBtn">' + SFAB_ICON.scout +
        '<span><b>Send ' + esc(scout.name) + '</b><small>this card, free</small></span></button></div>';
  }

  /** What the table asks and pays, for its tray: walking away from it still spends the stop. */
  function tableTermsText(t) {
    return !t ? '' : ' <b>' + t.gold + ' in ' + t.tokens + ' to win. ' + (t.saferCost ? 'Safer odds ' + t.saferCost + ' gold, bigger' : 'Bigger') + ' prize ' + t.richerCost + ' gold.</b>';
  }

  function sameWord(a, b) { return String(a || '').toLowerCase() === String(b || '').toLowerCase(); }

  function renderNodePreview(n) {
    var run = state.run;
    var hidden = n.type === 'HIDDEN';
    var legend = NODE_LEGEND.find(function (row) { return row[0] === n.type; }) || [n.type, n.label, ''];
    var risk = NODE_RISK[n.type] != null ? NODE_RISK[n.type] : 1;
    if (n.sealed) risk = 2;
    var riskPips = '';
    for (var i = 0; i < 3; i++) riskPips += '<i class="sfab-risk' + (i < risk ? ' on' : '') + '"></i>';
    var next = (n.next || []).map(function (id) {
      return (run.map || []).find(function (x) { return x.id === id; });
    }).filter(Boolean);
    var boss = n.type === 'BOSS' && run.watcher ? run.watcher : null;
    var panel = $('nodePreview');
    panel.style.setProperty('--sfab-el', (hidden ? SIGN_TINT[n.sign] : n.sealed ? '#ff8f7a' : NODE_TINT[n.type]) || '#8fa3bf');
    var left = n.type === 'BOSS' || !run.watcher ? null : window.SiegeBoard.stopsLeft(n.id);
    panel.innerHTML = (hidden ? darkPreviewHtml(n, run) :
      '<div class="sfab-plate">' +
        '<span class="sfab-sigil">' + pxIcon('node:' + n.type, NODE_ICON[n.type] || '•') + '</span>' +
        '<span class="sfab-plate-text"><b class="sfab-name">' + esc(n.sealed ? 'Sealed stop' : boss ? boss.name : n.label) + '</b>' +
          '<span class="sfab-ribbon"><span>' + esc(n.sealed ? 'Ambush' : sameWord(legend[1], n.label) ? NODE_KIND[n.type] || legend[1] : legend[1]) + '</span>' + (n.cleared ? '<span>Cleared</span>' : '') +
            (n.sealed && n.lit && run.lantern ? '<span class="is-lit">Lit: you start with ' + run.lantern.fightShield + ' shield</span>' : '') + '</span></span>' +
        '<span class="sfab-riskbox" aria-label="Risk ' + risk + ' of 3"><em>Risk</em><span>' + riskPips + '</span></span>' +
      '</div>' +
      '<div class="sfab-move"><div class="sfab-move-desc">' + (n.sealed
        ? esc((run.watcher && run.watcher.name) || 'The boss') + ' closed the ' + esc(n.sealedOver || 'stop') + ' here. The enemy strikes first. Win to break the seal and take the item inside.'
        : esc(n.type === 'TABLE' && run.tableTerms ? 'Stake one of your best moves. Gold makes it stronger for good. Black: the boss holds it until you beat it.' : legend[2] || 'An unmarked stop.') + (n.type === 'SMITH' && run.smithCost
          ? ' <b>An upgrade costs ' + run.smithCost + ' gold' + ((run.gold || 0) < run.smithCost ? '. You have ' + (run.gold || 0) : '') + '.</b>' : '') + (n.type === 'TABLE' ? tableTermsText(run.tableTerms) : '') + (boss && boss.seals
          ? ' <b>It wears ' + boss.seals + (boss.seals === 1 ? ' seal' : ' seals') + ': +' + boss.seals * boss.sealHealthPct + '% health and +' + boss.seals * boss.sealAttack + ' attack.</b>' : '') + (boss && boss.holds
          ? ' <b>It holds ' + esc(boss.holds) + '. Win to get it back.</b>' : '')) + '</div></div>') +
      litHtml(n, run) + roadHtml(n, run) + (boss ? weakWarning(run, true) : '') +
      // Past the boss lies another Land, which nobody has seen yet.
      (next.length && n.type !== 'BOSS' ? '<p class="sfab-leads' + (hidden ? ' is-dark' : '') + '">' + (left && left.max > 2 ? 'Boss ' + span({ min: left.min - 1, max: left.max - 1 }) + ' stops on. ' : '') + 'Leads to ' + stopNames(next) + '</p>' : '');
    panel.classList.remove('hidden');
    document.body.classList.add('sfab-previewing');
    var travel = $('nodeTravelBtn');
    travel.textContent = hidden ? 'Step in · +' + ((run.lantern && run.lantern.darkGold) || 0) + ' 🪙' : n.sealed ? 'Break it' : 'Travel';
    travel.classList.toggle('is-gold', !hidden);
    travel.classList.toggle('sfab-dare', hidden);
    var lamp = $('previewLightBtn');
    if (lamp) lamp.addEventListener('click', lightLantern);
    var ahead = $('previewScoutBtn');
    if (ahead) ahead.addEventListener('click', function () { scoutCard(n); });
    var glow = hidden && run.lantern && run.lantern.canLight ? run.lantern.reach : null;
    window.SiegeBoard.showReach(glow);
    window.SiegeBoard.clearOf(panel, [n.id]);
    ['sfabItemsBtn', 'sfabKeyBtn'].forEach(function (id) { $(id).classList.add('hidden'); });
    ['nodeBackBtn', 'nodeTravelBtn'].forEach(function (id) { $(id).classList.remove('hidden'); });
    Array.prototype.forEach.call(document.querySelectorAll('#mapSvg [data-node-id]'), function (g) {
      g.classList.toggle('sfab-node-picked', String(g.getAttribute('data-node-id')) === String(n.id));
    });
    renderSiegeFabMap(run);
  }

  function bindSiegeFab() {
    $('aimCancelBtn').addEventListener('click', function () { cancelSiegeAim(); });
    $('aimPlayBtn').addEventListener('click', playSiegeAim);
    $('battleRecapBtn').addEventListener('click', function () { openBattleRecap(); });
    $('claimRewardsBtn').addEventListener('click', function () {
      if (state.busy) return;
      closeSiegeFabPanels();
      continueRun();
    });
    $('menuLeftBtn').addEventListener('click', function () {
      if (sfab.page === 'root') openBattleMenuPage('knight');
      else openBattleMenuPage('root');
    });
    $('menuRightBtn').addEventListener('click', function () {
      if (sfab.page !== 'ult') { closeSiegeFabPanels(); return; }
      if ($('menuRightBtn').getAttribute('aria-disabled') === 'true') return;
      closeSiegeFabPanels();
      useUltimate();
    });
    $('sfabDrawBadge').addEventListener('click', function () { handSheetPile = 'deck'; toggleHandSheet(true); });
    function onVitalsChip(e) {
      e.stopPropagation();
      var b = state.run && state.run.battle;
      var item = state.knightSelectedItem ? findKnightItem(state.run, state.knightSelectedItem) : null;
      if (item && b && b.knight && $('sfabHpChip').classList.contains('targetable')) {
        useKnightItemInBattle(item.id, b.knight.id);
        return;
      }
      // The HP/charge chips are the knight's own: they open the SiegeKnight page.
      if (sfab.menu === 'knight' && sfab.page === 'knight') { closeSiegeFabPanels(); return; }
      openBattleTrayPage(b && b.knight && b.knight.ultReady && b.phase === 'PLAYER_INPUT' ? 'ult' : 'knight');
    }
    $('sfabHpChip').addEventListener('click', onVitalsChip);
    $('sfabChargeChip').addEventListener('click', onVitalsChip);
    $('sfabDiscardBadge').addEventListener('click', function () { handSheetPile = 'discard'; toggleHandSheet(true); });
    $('sfabItemsBtn').addEventListener('click', function () {
      if (siegeDetailSurface()) closeNodePreview(true);
      openInventory();
    });
    function onDetailBack() {
      if (!sfab.detail && sfab.menu && sfab.menu !== 'knight') {
        if (mapMenuSubPage()) { renderMapMenu(); return; }
        closeSiegeFabPanels();
        return;
      }
      closeSiegeDetail(true);
    }
    function onDetailClose() {
      if (!sfab.detail && sfab.menu && sfab.menu !== 'knight') { closeSiegeFabPanels(); return; }
      closeSiegeDetail(false);
    }
    $('detailBackBtn').addEventListener('click', onDetailBack);
    $('detailCloseBtn').addEventListener('click', onDetailClose);
    $('battleDetailBackBtn').addEventListener('click', onDetailBack);
    $('battleDetailCloseBtn').addEventListener('click', onDetailClose);
    document.addEventListener('sg-hub-music-tray-close', function () {
      if (sfab.detail === 'music') closeSiegeDetail(false);
    });
    // The right wing is the Warband; the map Key moved into the FAB's Expedition tray.
    $('sfabKeyBtn').addEventListener('click', function (e) { e.stopPropagation(); toggleSiegeFabMenu('warband'); });
    $('sfabLantern').addEventListener('click', function (e) { e.stopPropagation(); toggleSiegeFabMenu('lantern'); });
    $('mapWatcher').addEventListener('click', function (e) { e.stopPropagation(); toggleSiegeFabMenu('watcher'); });
    $('lanternLightBtn').addEventListener('click', lightLantern);
    $('nodeBackBtn').addEventListener('click', function () { closeNodePreview(); });
    $('nodeTravelBtn').addEventListener('click', function () {
      var id = sfab.previewNodeId;
      closeNodePreview(true);
      if (id != null) travelTo(id);
    });
    document.addEventListener('click', function (e) {
      // The tap that opened a detail sheet is still bubbling. It is not an
      // outside tap, and a re-render may already have detached its button.
      if (sfab.suppressClose) { sfab.suppressClose = false; return; }
      if (!sfab.menu && !sfab.detail) return;
      var t = e.target;
      if (!document.contains(t)) return;
      if (sfab.detail === 'music' && t.closest && t.closest('[data-music-panel]')) return;
      if (t.closest && (t.closest('.sfab-menu') || t.closest('.is-detail-tray') || t.closest('.sn-fab')
          || t.closest('#battleDock') || t.closest('#mapDock') || t.closest('#launchDetailDock')
          || t.closest('#invOverlay') || t.closest('#legendOverlay') || t.closest('#landModal') || t.closest('#unitModal'))) return;
      if (sfab.detail) closeSiegeDetail(false);
      else closeSiegeFabPanels();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !(siegeFabActive() || sfab.detail)) return;
      if (sfab.detail) closeSiegeDetail(false);
      else if (sfab.menu) closeSiegeFabPanels();
      else if (sfab.aimCardId) cancelSiegeAim();
      else if (sfab.previewNodeId != null) closeNodePreview();
    });
    function onLayout() {
      syncSiegeFab();
      if (!state.run) return;
      if (document.body.dataset.screen === 'battleScreen' && state.run.battle) renderBattle();
      else if (document.body.dataset.screen === 'mapScreen') renderSiegeFabMap(state.run);
    }
    if (SIEGE_FAB_QUERY) {
      if (SIEGE_FAB_QUERY.addEventListener) SIEGE_FAB_QUERY.addEventListener('change', onLayout);
      else if (SIEGE_FAB_QUERY.addListener) SIEGE_FAB_QUERY.addListener(onLayout);
    }
    syncSiegeFab();
  }

  // ---- rewards ----------------------------------------------------------
  var REWARD_ICON = { CARD: '🃏', UPGRADE: '⬆️', RECRUIT: '🐾', ITEM: '🎒' };

  /**
   * The battle-XP strip: one tile per unit, its bar filling from where the
   * fight started to where it ended. A unit that levelled fills to the top,
   * flashes LEVEL UP and refills into its new level, so the level-up reads as
   * an event rather than a line of text. The fill only animates the first time
   * a recap is drawn; a re-render (busy flag, resize) shows the end state.
   */
  function renderXpRecap() {
    var host = $('xpRecap');
    if (!host) return;
    var recap = state.run && state.run.xpRecap;
    var units = recap && Array.isArray(recap.units) ? recap.units : [];
    if (!units.length) {
      host.classList.add('hidden');
      host.innerHTML = '';
      host.removeAttribute('data-sig');
      return;
    }
    var totalAwarded = recap.totalAwarded || units.reduce(function (sum, u) { return sum + (u.xpGained || 0); }, 0);
    var leveled = units.filter(xpUnitLeveled).length;
    var sig = units.map(function (u) { return (u.id || u.name) + ':' + (u.xpAfter || u.xpInLevel || 0); }).join('|');
    var fresh = host.getAttribute('data-sig') !== sig;
    host.setAttribute('data-sig', sig);
    host.classList.remove('hidden');
    host.classList.toggle('is-fresh', fresh);
    if (!host.dataset.drilldownBound) {
      host.dataset.drilldownBound = '1';
      host.addEventListener('click', function (e) {
        var row = e.target.closest ? e.target.closest('[data-xp-unit]') : null;
        if (row && host.contains(row)) showXpRecapDetails(row.getAttribute('data-xp-unit'));
      });
    }
    host.innerHTML =
      '<div class="xp-strip-head">' +
        '<span class="xp-strip-kicker">Battle XP</span>' +
        '<b class="xp-strip-total">+' + totalAwarded + ' XP</b>' +
        (leveled ? '<span class="xp-strip-lv">⭐ ' + leveled + ' level-up' + (leveled > 1 ? 's' : '') + '</span>' : '') +
      '</div>' +
      '<div class="xp-strip">' + units.map(renderXpRecapRow).join('') + '</div>';
  }

  function xpUnitLeveled(u) {
    var level = u.levelAfter || u.level || 1;
    return !!u.leveledUp || (u.levelBefore != null && level > u.levelBefore);
  }

  function renderXpRecapRow(u, i) {
    var level = u.levelAfter || u.level || 1;
    var leveled = xpUnitLeveled(u);
    var before = u.levelBefore || (leveled ? level - 1 : level);
    // xpSpan 0 is the server's "max level"; a missing span is just unknown.
    var maxed = u.xpSpan === 0;
    var span = u.xpSpan || 0;
    var inLevel = Math.max(0, u.xpInLevel || 0);
    var clampPct = function (v) { return Math.max(0, Math.min(100, Math.round(v))); };
    var toPct = span > 0 ? clampPct(100 * inLevel / span) : 100;
    // Where the bar stood before the fight. A level-up's old span is gone, so
    // the new one stands in: close enough for a fill that is mostly celebration.
    var fromPct = span > 0 ? clampPct(leveled ? 100 - 100 * Math.max(0, (u.xpGained || 0) - inLevel) / span
                                              : 100 * (inLevel - (u.xpGained || 0)) / span)
                           : (leveled ? 40 : 100);
    var member = menuParty(state.run).find(function (p) { return p.id === u.id; });
    if (member && member.sigilForm) u = Object.assign({}, u, { name: member.name, element: member.element });
    var art = member ? member.artUrl : u.kind === 'KNIGHT' && state.run.knight && state.run.knight.artUrl;
    var face = art
      ? '<span class="xp-tile-face" ' + bgArtAttrs(art, 160) + '></span>'
      : '<span class="xp-tile-face is-glyph">' + icon(u.element) + '</span>';
    var progress = maxed ? 'Max level' : (span > 0 ? (inLevel + '/' + span + ' XP') : '');
    var levelText = leveled
      ? 'Lv ' + esc(before) + ' → <b>' + esc(level) + '</b>'
      : 'Lv ' + esc(level) + (progress ? ' <i>· ' + esc(progress) + '</i>' : '');
    return '<button type="button" class="xp-tile ' + elClass(u.element) + (member ? sigilClass(member) : '') + (leveled ? ' leveled' : '') +
      '" data-xp-unit="' + esc(u.id || '') + '" style="--from:' + fromPct + '%;--to:' + toPct + '%;--i:' + (i || 0) +
      '" aria-label="' + esc(u.name) + ' — view XP and cards">' +
      face +
      '<span class="xp-tile-body">' +
        '<span class="xp-unit-name">' + esc(u.name) + '</span>' +
        '<span class="xp-tile-gain">+' + (u.xpGained || 0) + ' XP' +
          (u.killBonus > 0 ? ' <i class="xp-tile-kill" title="Killing blow bonus">⚔ +' + u.killBonus + '</i>' : '') +
        '</span>' +
        '<span class="xp-bar" title="' + esc(progress) + '"><span class="xp-fill"></span></span>' +
        '<span class="xp-tile-lv">' + levelText + '</span>' +
      '</span>' +
      (leveled ? '<span class="xp-tile-up" aria-hidden="true">Level up!</span>' : '') +
    '</button>';
  }

  /**
   * Reward-screen drill-down: tapping a recap row opens that unit's full XP
   * breakdown and the cards it currently owns in the run deck. The recap entry
   * carries the XP numbers; the live party/knight entry carries the cards, so
   * both are looked up by unit id.
   */
  function showXpRecapDetails(unitId) {
    var recap = state.run && state.run.xpRecap;
    var units = recap && Array.isArray(recap.units) ? recap.units : [];
    var u = units.find(function (e) { return e.id === unitId; });
    if (!u) return;
    var run = state.run || {};
    var isKnight = u.kind === 'KNIGHT';
    var member = menuParty(run).find(function (p) { return p.id === unitId; });
    var knight = run.knight || {};
    var cards = member ? (member.cards || [])
      : (isKnight && knight.activeSpec ? [knight.activeSpec] : []);

    var level = u.levelAfter || 1;
    var span = u.xpSpan || 0;
    var inLevel = Math.max(0, u.xpInLevel || 0);
    var stats = [
      { label: 'Level', value: u.leveledUp ? ('Lv ' + u.levelBefore + ' → Lv ' + level) : ('Lv ' + level),
        highlight: !!u.leveledUp },
      { label: 'Battle XP', value: '+' + (u.baseXp || 0) },
      { label: 'Killing blows', value: (u.killCount || 0) + ' · +' + (u.killBonus || 0) + ' XP',
        highlight: (u.killBonus || 0) > 0 },
      { label: 'XP this battle', value: '+' + (u.xpGained || 0) },
      { label: 'Total XP', value: (u.xpBefore || 0) + ' → ' + (u.xpAfter || 0) },
      { label: 'To next level', value: span > 0 ? ((u.xpToNext || 0) + ' XP') : 'Max level' }
    ];

    var subtitle = (isKnight ? 'SiegeKnight' : 'Siegeling') + ' · Lv ' + level;
    if (member) subtitle += ' · HP ' + member.hp + '/' + member.maxHp + ' · ⚡ ' + member.speed;
    else if (isKnight && knight.maxHp) subtitle += ' · HP ' + (knight.hp != null ? knight.hp : knight.maxHp) + '/' + knight.maxHp;

    showUnitModal({
      name: member ? member.name : u.name,
      element: member ? member.element : u.element,
      sigilForm: member && member.sigilForm,
      artUrl: member ? member.artUrl : knight.artUrl,
      subtitle: subtitle,
      statsTitle: 'XP breakdown',
      stats: stats,
      xpBar: {
        pct: span > 0 ? Math.max(0, Math.min(100, Math.round(100 * inLevel / span))) : 100,
        text: span > 0 ? (inLevel + '/' + span + ' XP toward Lv ' + (level + 1)) : 'Max level'
      },
      cards: cards
    });
  }

  /**
   * An upgrade offer drawn with the real card faces: the deck card as it is now
   * and, beside it, the card the upgrade makes (server: upgradeFrom / upgradeTo).
   * Shared by the victory reward, the camp's Sharpen and the smith's Chisel.
   * Call fitPlayCards on the host once it is in the document.
   */
  function upgradePreviewNode(from, to) {
    var wrap = el('div', 'upgrade-preview');
    [from, to].forEach(function (card, i) {
      if (i === 1) wrap.appendChild(el('div', 'upgrade-preview-arrow', '<span aria-hidden="true">➜</span>'));
      var face = Object.assign({}, card, { playable: true, instanceId: 'upgrade-preview' });
      var slot = el('div', 'upgrade-preview-slot ' + (i ? 'is-after' : 'is-before'));
      slot.appendChild(el('span', 'upgrade-preview-tag', i ? 'Upgraded' : 'Now'));
      var c = el('div', playCardClass(face) + ' pile-card upgrade-face' +
        (i && from && (from.value !== to.value) ? ' value-up' : '') +
        (i && from && (from.actionCost !== to.actionCost) ? ' cost-down' : ''));
      c.innerHTML = playCardMarkup(face, { preview: true });
      applyCardFrame(c);
      slot.appendChild(c);
      wrap.appendChild(slot);
    });
    return wrap;
  }

  /** Swaps an offer's glyph/art for the two card faces when the server sent them. */
  function mountUpgradePreview(card, opt, artSelector) {
    if (!opt || !opt.upgradeFrom || !opt.upgradeTo) return false;
    var preview = upgradePreviewNode(opt.upgradeFrom, opt.upgradeTo);
    var art = artSelector && card.querySelector(artSelector);
    if (art) art.replaceWith(preview); else card.appendChild(preview);
    card.classList.add('has-upgrade-preview');
    return true;
  }

  /** Card faces shrink their type to fit only once they are laid out. */
  function fitAfterLayout(root) {
    if (!root) return;
    requestAnimationFrame(function () { fitPlayCards(root); });
  }

  // ---- spoils: the shared card picker of the reward and level-up screens ----
  /* Both post-battle picks deal their options as cards: face down, then each
   * flips over in turn with a flash of its kind's colour. Tapping a card picks
   * it (it lifts, glows and gets a check); the confirm button then names the
   * pick, so taking something is two clear taps and never a stray one. Tapping
   * the picked card again also confirms. */
  var SPOIL_KIND = {
    CARD: { icon: '✦', label: 'New card' },
    UPGRADE: { icon: '⬆', label: 'Upgrade' },
    RECRUIT: { icon: '🐾', label: 'Recruit' },
    ITEM: { icon: '🎒', label: 'Item' }
  };

  /** A move card drawn exactly as the hand draws it, sized by its slot. */
  function spoilFace(card, cls) {
    var face = Object.assign({}, card, { playable: true, instanceId: 'spoil-preview' });
    var c = el('div', playCardClass(face) + ' spoil-face' + (cls ? ' ' + cls : ''));
    c.innerHTML = playCardMarkup(face, { preview: true });
    applyCardFrame(c);
    return c;
  }

  function addsInfuse(from, to) {
    return !!(to && to.infuse && to.infuseChance &&
      (!from || from.infuse !== to.infuse || from.infuseChance !== to.infuseChance));
  }

  /** The upgraded card alone; the stamp and chips under it say what changed. */
  function spoilMorph(from, to) {
    var s = el('div', 'spoil-morph');
    var newMod = addedModId(from, to);
    if (newMod) to = Object.assign({}, to, {
      newModId: newMod,
      // The ribbon already names Infuse; leave its result in the rules panel.
      previewOmitModId: addsInfuse(from, to) ? newMod : null
    });
    s.appendChild(spoilFace(to, 'spoil-hero upgrade-face' + (newMod ? ' mod-up' : '') +
      (from && from.value !== to.value ? ' value-up' : '') +
      (from && from.actionCost !== to.actionCost ? ' cost-down' : '')));
    return s;
  }

  function spoilMedal(glyph, artUrl) {
    if (artUrl) return el('div', 'spoil-hero spoil-medal is-art', '<span class="spoil-medal-art" ' + bgArtAttrs(artUrl, 480) + '></span>');
    return el('div', 'spoil-hero spoil-medal', '<span class="spoil-medal-rays" aria-hidden="true"></span>' +
      '<span class="spoil-medal-glyph">' + esc(glyph) + '</span>');
  }

  /** "⚔ 5 → 7 power": the old number struck through, the new one lit. */
  function spoilDelta(cls, glyph, a, b, unit) {
    return '<span class="spoil-chip is-' + cls + '">' + glyph + ' <s>' + esc(a) + '</s> <b>' + esc(b) + '</b>' +
      (unit ? ' ' + unit : '') + '</span>';
  }

  function spoilChanges(from, to) {
    if (!from || !to) return '';
    var out = '';
    if (from.value !== to.value) out += spoilDelta('pow', '⚔', from.value, to.value, 'power');
    if (from.actionCost !== to.actionCost) out += spoilDelta('ap', '⚡', from.actionCost, to.actionCost, 'AP');
    return out;
  }

  function spoilCard(o) {
    var b = el('button', 'spoil kind-' + o.kind + ' ' + elClass(o.element) + (o.cls ? ' ' + o.cls : ''));
    b.type = 'button';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', 'false');
    b.dataset.id = o.id;
    b.dataset.title = o.title || '';
    b.style.setProperty('--i', o.index || 0);
    b.innerHTML =
      '<span class="spoil-inner">' +
        '<span class="spoil-back" aria-hidden="true"></span>' +
        '<span class="spoil-front">' +
          '<span class="spoil-stage">' +
            '<span class="spoil-ribbon">' + o.ribbon + '</span>' +
            '<span class="spoil-sheen" aria-hidden="true"></span>' +
          '</span>' +
          '<span class="spoil-title">' + esc(o.title || '') + '</span>' +
          (o.chips ? '<span class="spoil-chips">' + o.chips + '</span>' : '') +
          (o.desc ? '<span class="spoil-desc">' + esc(o.desc) + '</span>' : '') +
        '</span>' +
      '</span>' +
      '<span class="spoil-check" aria-hidden="true">✓</span>';
    var stage = b.querySelector('.spoil-stage');
    stage.insertBefore(o.stage, stage.firstChild);
    if (o.stamp) stage.appendChild(el('span', 'spoil-stamp', o.stamp));
    return b;
  }

  /**
   * Fills a picker row. The deal-in plays only when the offer itself is new:
   * renderRun redraws this screen after every failed request, and a re-deal
   * then would read as a new set of cards.
   */
  function mountSpoils(cfg) {
    var row = cfg.row;
    var ids = cfg.cards.map(function (c) { return c.dataset.id; }).join('|');
    var fresh = row.getAttribute('data-sig') !== ids;
    var keep = fresh ? null : row.getAttribute('data-picked');
    row.setAttribute('data-sig', ids);
    row.classList.toggle('no-deal', !fresh);
    row.innerHTML = '';
    cfg.cards.forEach(function (c) { row.appendChild(c); });

    var dots = cfg.dots;
    if (dots) {
      dots.innerHTML = cfg.cards.map(function () { return '<i></i>'; }).join('');
    }
    var confirm = cfg.confirm;
    var pickedAt = 0;
    function setPick(id) {
      var btn = null;
      Array.prototype.forEach.call(row.children, function (c) {
        var on = !!id && c.dataset.id === id;
        if (on) btn = c;
        c.classList.toggle('is-picked', on);
        c.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      if (btn) row.setAttribute('data-picked', id); else row.removeAttribute('data-picked');
      row.classList.toggle('has-pick', !!btn);
      confirm.disabled = !btn;
      confirm.classList.toggle('is-ready', !!btn);
      confirm.innerHTML = btn
        ? esc(cfg.verb) + ' <b>' + esc(btn.dataset.title) + '</b>'
        : '<span class="on-page">' + esc(cfg.prompt) + '</span><span class="on-dock">Pick one</span>';
      if (cfg.onPick) cfg.onPick(btn && id);
      pickedAt = Date.now();
      return btn;
    }
    row.onclick = function (e) {
      var btn = e.target.closest ? e.target.closest('.spoil') : null;
      if (!btn || !row.contains(btn) || state.busy) return;
      var id = btn.dataset.id;
      if (row.getAttribute('data-picked') === id) {
        // A quick double tap is one nervous pick, not a pick and a confirm.
        if (Date.now() - pickedAt > 350) cfg.onConfirm(id);
        return;
      }
      setPick(id);
      if (row.classList.contains('is-carousel')) centerSpoil(row, btn);
    };
    confirm.onclick = function () {
      var id = row.getAttribute('data-picked');
      if (id && !state.busy) cfg.onConfirm(id);
    };
    row.onscroll = function () {
      if (row._depthQueued) return;
      row._depthQueued = true;
      requestAnimationFrame(function () { row._depthQueued = false; spoilDepth(row); });
    };
    setPick(keep);
    // Layout reads the row's real size, so it waits for the screen to show.
    requestAnimationFrame(function () {
      layoutSpoils(row);
      fitPlayCards(row);
    });
  }

  /**
   * Sizes the cards to the room the row actually has. Wide rows lay every
   * card out flat; a phone in portrait cannot fit three readable cards side
   * by side, so the row becomes a centred carousel whose neighbours peek in
   * from both edges (and shrink back) so it is plain there is more to see.
   */
  function layoutSpoils(row) {
    if (!row || !row.children.length || !row.clientHeight) return;
    var n = row.children.length;
    var cs = getComputedStyle(row);
    var gap = parseFloat(cs.columnGap) || 14;
    var textH = parseFloat(cs.getPropertyValue('--spoil-text')) || 104;
    var padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    var viewW = row.clientWidth;
    var byHeight = (row.clientHeight - padY - textH) * 5 / 7;
    var want = Math.max(96, Math.min(byHeight, 250));
    var flat = (viewW - gap * (n - 1) - 24) / n;
    var carousel = flat < Math.min(want, 140);
    var w = carousel ? Math.min(want, viewW * 0.66) : Math.min(want, flat);
    row.style.setProperty('--spoil-w', Math.floor(w) + 'px');
    row.style.setProperty('--spoil-pad', Math.max(12, Math.floor((viewW - w) / 2)) + 'px');
    var was = row.classList.contains('is-carousel');
    row.classList.toggle('is-carousel', carousel);
    if (carousel && !was) {
      var picked = row.querySelector('.spoil.is-picked');
      row.scrollLeft = 0;
      if (picked) centerSpoil(row, picked, true);
    }
    spoilDepth(row);
  }

  function centerSpoil(row, btn, instant) {
    var left = btn.offsetLeft + btn.offsetWidth / 2 - row.clientWidth / 2;
    if (instant || reducedMotion() || !row.scrollTo) row.scrollLeft = left;
    else row.scrollTo({ left: left, behavior: 'smooth' });
  }

  /** Carousel depth: each card shrinks and fades with its distance from centre. */
  function spoilDepth(row) {
    var cards = row.children;
    var dots = row.parentNode && row.parentNode.querySelector('.spoils-dots');
    if (!row.classList.contains('is-carousel')) {
      Array.prototype.forEach.call(cards, function (c) { c.style.removeProperty('--d'); });
      return;
    }
    var mid = row.scrollLeft + row.clientWidth / 2;
    var best = 0, bestD = Infinity;
    Array.prototype.forEach.call(cards, function (c, i) {
      var d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) / Math.max(1, c.offsetWidth);
      if (d < bestD) { bestD = d; best = i; }
      c.style.setProperty('--d', Math.min(1, d).toFixed(3));
    });
    if (dots) Array.prototype.forEach.call(dots.children, function (dot, i) { dot.classList.toggle('on', i === best); });
  }

  window.addEventListener('resize', function () {
    ['rewardGrid', 'ampGrid', 'tableGrid'].forEach(function (id) {
      var row = $(id);
      if (row && !row.closest('.hidden')) { layoutSpoils(row); fitPlayCards(row); }
    });
  });

  function rewardStage(opt) {
    if (opt.kind === 'UPGRADE' && opt.upgradeFrom && opt.upgradeTo) return spoilMorph(opt.upgradeFrom, opt.upgradeTo);
    if (opt.kind === 'CARD') {
      var face = opt.cardFace || (opt.cardEffect ? {
        name: opt.title, element: opt.element, effect: opt.cardEffect, value: opt.cardValue,
        actionCost: opt.cardCost, target: opt.cardTarget, description: opt.desc
      } : null);
      if (face) return spoilFace(face, 'spoil-hero');
    }
    return spoilMedal(opt.itemIcon || REWARD_ICON[opt.kind] || '🎁', opt.artUrl);
  }

  /** A named-upgrade pick: its rarity and the few words it does, as chips. */
  function modChips(o) {
    var r = String(o.modRarity || 'COMMON');
    return '<span class="spoil-chip is-mod r-' + esc(r.toLowerCase()) + '">' + esc(o.modIcon || '✦') + ' ' +
      esc(o.modShort || '') + '</span>' +
      '<span class="spoil-chip is-rarity r-' + esc(r.toLowerCase()) + '">' +
      esc({ COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare' }[r] || r) + '</span>';
  }

  function rewardChips(opt) {
    if (opt.kind === 'UPGRADE' && opt.mod) return modChips(opt);
    if (opt.kind === 'UPGRADE') return spoilChanges(opt.upgradeFrom, opt.upgradeTo);
    if (opt.kind === 'CARD') {
      var owner = opt.cardFace && opt.cardFace.ownerName;
      return '<span class="spoil-chip is-new">🃏 +1 card' + (owner ? ' · ' + esc(owner) : '') + '</span>';
    }
    return '';
  }

  function renderRewards() {
    showScreen('rewardScreen');
    $('rewardSub').textContent = state.run.lastReward || 'Choose one reward to strengthen the run.';
    renderXpRecap();
    var cards = (state.run.pendingRewards || []).map(function (opt, i) {
      var kind = SPOIL_KIND[opt.kind] || { icon: '✦', label: 'Reward' };
      var modded = opt.kind === 'UPGRADE' && opt.mod;
      return spoilCard({
        id: opt.id, kind: opt.kind, element: opt.element, index: i,
        cls: modded ? 'is-mod-pick mod-' + String(opt.modRarity || 'COMMON').toLowerCase() : '',
        ribbon: modded ? esc(opt.modIcon || '✦') + ' ' + esc(opt.modName || 'Upgrade') : kind.icon + ' ' + esc(kind.label),
        stage: rewardStage(opt),
        stamp: modded && !addsInfuse(opt.upgradeFrom, opt.upgradeTo) ? esc(opt.modIcon || '✦') : '',
        title: opt.title,
        chips: rewardChips(opt),
        desc: opt.desc
      });
    });
    mountSpoils({
      row: $('rewardGrid'), dots: $('rewardDots'), confirm: $('rewardConfirmBtn'), cards: cards,
      verb: 'Take', prompt: 'Tap a reward to pick it', onConfirm: chooseReward
    });
  }

  function kindLabel(kind) {
    return { CARD: 'New Card', UPGRADE: 'Upgrade', RECRUIT: 'Recruit', ITEM: 'Item' }[kind] || 'Reward';
  }

  // ---- the boss's table ---------------------------------------------------
  /* One of the party's best moves against the boss of this Land. Gold token: the move
     comes back stronger for good. Black: the boss holds it until it is beaten. The
     server drew the token when the party sat down and never sends it before the stake. */
  var tableBet = {};
  var tableDraw = null;

  /** "Vex" for Squire Vex, "the Warden" for The Hollow Warden, who has no name of its own. */
  function bossShort(name) {
    var last = String(name || 'boss').split(' ').pop();
    return /^(Squire|Dame|Ser|Siegelord) /.test(name || '') ? last : 'the ' + last;
  }
  function capital(text) { return text.charAt(0).toUpperCase() + text.slice(1); }

  function tableTokens(total, gold, drawn) {
    var html = '';
    for (var i = 0; i < total; i++) {
      html += '<i class="' + (i < gold ? 'is-gold' : 'is-black') + (i === drawn ? ' is-drawn' : '') + '">' + (i < gold ? '✓' : '✕') + '</i>';
    }
    $('tableTokens').innerHTML = html;
    $('tableTokens').setAttribute('aria-label', gold + ' gold tokens and ' + (total - gold) + ' black');
  }

  function tableTerm(cls, head, text) {
    return '<div class="table-term is-' + cls + '"><b>' + esc(head) + '</b><span>' + esc(text) + '</span></div>';
  }

  /** A move as it lies on the table. Its upgrades sit in a line under it, clear of the name being staked. */
  function tableCard(o, i) {
    var mods = (o.face.mods || []).map(function (m) {
      return '<span class="spoil-chip is-mod r-' + esc(String(m.rarity || 'COMMON').toLowerCase()) + '">' + esc((m.icon || '✦') + ' ' + (m.name || '')) + '</span>';
    }).join('');
    return spoilCard({
      id: o.id, kind: 'CARD', element: o.face.element, index: i, cls: o.cls || '', ribbon: esc(o.ribbon), title: o.name,
      stage: spoilFace(Object.assign({}, o.face, { mods: [] }), 'spoil-hero'), chips: mods
    });
  }

  function renderTable() {
    showScreen('tableScreen');
    var run = state.run, t = run.table, res = t.result;
    var sig = run.token + ':' + run.currentNodeId, boss = bossShort(t.boss);
    if (tableBet.sig !== sig) tableBet = { sig: sig };
    if (tableDraw) return;
    var words = String(t.boss).split(' '), last = words.pop();
    $('tableTitle').innerHTML = esc(words.join(' ')) + ' <em>' + esc(last) + '</em> ' + (t.nothing ? 'waits' : 'deals');
    $('tableMask').innerHTML = window.SiegeBoard.mask(t.boss, (run.watcher && run.watcher.tier) || 0);
    var says = window.SiegeBoard.tableLine(t.boss, res ? (res.won ? 'won' : 'lost') : 'offer');
    $('tableLine').textContent = says ? '“' + says + '”' : '';
    $('tableSpoils').className = 'spoils-screen is-table' + (res ? (res.won ? ' is-won' : ' is-lost') : '') + (t.nothing ? ' is-empty' : '');
    var leave = $('tableLeaveBtn'), stake = $('tableStakeBtn'), row = $('tableGrid');
    leave.classList.toggle('hidden', Boolean(res || t.nothing));
    leave.onclick = leaveTable;
    if (res || t.nothing) {
      stake.disabled = false;
      stake.classList.add('is-ready');
      stake.textContent = 'Back to the road';
      stake.onclick = leaveTable;
      showTableResult(res && res.face, res && res.won ? 'Stronger for good' : 'Lost for now');
      $('tableDots').innerHTML = '';
      $('tableBids').innerHTML = '';
    }
    if (t.nothing) {
      tableTokens(t.tokens, t.gold);
      $('tableOdds').innerHTML = '';
      $('tableTerms').innerHTML = tableTerm('plain', 'Nothing to stake', t.nothing);
      syncMapDockWings();
      return;
    }
    if (res) {
      tableTokens(t.tokens, res.gold, res.won ? 1 : res.gold);
      $('tableOdds').innerHTML = '<b>' + (res.won ? 'Gold' : 'Black') + '</b><small>' + (res.won ? 'You win' : esc(capital(boss)) + ' wins') + '</small>';
      $('tableTerms').innerHTML = tableTerm(res.won ? 'gold' : 'black', res.won ? 'Yours for good' : capital(boss) + ' keeps it for now', res.line);
      syncMapDockWings();
      return;
    }
    mountSpoils({
      row: row, dots: $('tableDots'), confirm: stake, verb: 'Stake', prompt: 'Tap a move to stake it',
      cards: t.offers.map(function (o, i) {
        return tableCard({ id: o.id, face: o.face, name: o.name, ribbon: o.only ? 'Stakes 1 of 2' : o.copies === 2 ? 'Both copies' : o.copies > 2 ? 'All ' + o.copies + ' copies' : 'Your only copy' }, i);
      }),
      onPick: function (id) { tableBet.id = id; renderTableTerms(); },
      onConfirm: stakeTable
    });
    renderTableTerms();
    syncMapDockWings();
  }

  /** The odds, what each colour means for the picked move, and the two things gold can buy. */
  function renderTableTerms() {
    var run = state.run, t = run.table, boss = bossShort(t.boss), stake = $('tableStakeBtn');
    var pick = t.offers.find(function (o) { return o.id === tableBet.id; });
    var cost = (tableBet.safer ? t.saferCost : 0) + (tableBet.richer ? t.richerCost : 0);
    var gold = t.gold + (tableBet.safer ? 1 : 0), pct = tableBet.richer ? t.richerPct : t.prizePct;
    var many = pick && pick.copies > 1, all = pick && pick.copies > 2 ? 'all ' + pick.copies : 'both';
    tableTokens(t.tokens, gold);
    $('tableOdds').innerHTML = '<b>' + gold + ' in ' + t.tokens + '</b><small>you win</small>';
    $('tableTerms').innerHTML =
      tableTerm('gold', 'Gold: ' + pct + '% stronger', !pick ? 'For good, at the same AP.'
        : (many ? capital(all) + (pick.copies > 2 ? ': ' : ' copies: ') : '') + (tableBet.richer ? pick.richerGain : pick.gain) + (pick.face.actionCost ? ', still ' + pick.face.actionCost + ' AP.' : ', still free.')) +
      tableTerm('black', 'Black: ' + boss + ' keeps ' + (many ? all : 'it'),
        'Beat ' + boss + ' to get ' + (many ? 'them' : 'it') + ' back.' + (pick && pick.only ? ' You keep the other.' : ''));
    var host = $('tableBids');
    host.innerHTML = '';
    [['safer', 'Safer odds', (t.gold + 1) + ' in ' + t.tokens, t.saferCost], ['richer', 'Bigger prize', t.richerPct + '% stronger', t.richerCost]].forEach(function (b) {
      if (b[3] == null) return;
      var on = Boolean(tableBet[b[0]]), can = on || (run.gold || 0) >= cost + b[3];
      var btn = el('button', 'table-bid', '<span><b>' + b[1] + '</b><small>' + b[2] + (can ? '' : ' · not enough gold') + '</small></span><em>🪙 ' + b[3] + '</em>');
      btn.type = 'button';
      btn.id = 'table-' + b[0];
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-disabled', String(!can));
      btn.addEventListener('click', function () {
        if (state.busy || tableDraw) return;
        if (!can) { toast('That needs ' + (cost + b[3]) + ' gold. You have ' + (run.gold || 0) + '.'); return; }
        tableBet[b[0]] = !on;
        renderTableTerms();
        $('table-' + b[0]).focus();
      });
      host.appendChild(btn);
    });
    // Longer terms leave the cards less room.
    if (pick) requestAnimationFrame(function () {
      var row = $('tableGrid'), card = row.querySelector('.spoil.is-picked');
      layoutSpoils(row);
      fitPlayCards(row);
      if (card && row.classList.contains('is-carousel')) centerSpoil(row, card);
    });
    if (pick) stake.innerHTML = '<span>Stake it' + (cost ? ' <span class="table-cost">🪙 ' + cost + '</span>' : '') + '</span>';
  }

  function stakeTable(id) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/table/stake', { method: 'POST', body: { token: token(), offerId: id, safer: Boolean(tableBet.safer), richer: Boolean(tableBet.richer) } })
      .then(function (run) {
        state.run = run;
        if (run.table && run.table.result) drawToken(run.table); else renderRun();
      })
      .catch(function (e) { toast(e.message); renderRun(); })
      .then(function () { state.busy = false; });
  }

  /** The draw: a light runs over the tokens, slows, and stops on one. A tap goes straight to it. */
  function drawToken(t) {
    var res = t.result, at = res.won ? 1 : res.gold, hops = t.tokens * 2 + at, hop = 0;
    if (siegeFabActive()) renderDockRim(state.run);
    $('tableStakeBtn').disabled = true;
    $('tableStakeBtn').textContent = 'Drawing…';
    $('tableLeaveBtn').classList.add('hidden');
    $('tableSpoils').classList.add('is-drawing');
    tableTokens(t.tokens, res.gold);
    function done() {
      if (!tableDraw) return;
      clearTimeout(tableDraw);
      tableDraw = null;
      document.removeEventListener('pointerdown', done, true);
      renderRun();
    }
    function step() {
      Array.prototype.forEach.call($('tableTokens').children, function (c, i) { c.classList.toggle('is-lit', i === hop % t.tokens); });
      tableDraw = hop++ < hops ? setTimeout(step, 45 + 190 * Math.pow(hop / hops, 3)) : setTimeout(done, 480);
    }
    if (reducedMotion()) { tableDraw = setTimeout(done, 0); return; }
    document.addEventListener('pointerdown', done, true);
    step();
  }

  // ---- a held move comes home ----------------------------------------------
  /** The last boss gave a move back and the player has not been shown it: a key for this return, or ''. */
  function moveBackKey(run) {
    var back = run && run.moveBack, key = back ? run.token + ':' + back.nodeId : '';
    var seen = null;
    try { seen = localStorage.getItem('siegeMoveBackSeen'); } catch (e) { /* private mode: moveBackSeen still holds */ }
    return key && key !== seen && key !== moveBackSeen ? key : '';
  }
  var moveBackSeen = null;

  /** The table once more, with the move in colour again. It waits for a tap, so nothing can replace it. */
  function renderMoveBack(run) {
    var back = run.moveBack, key = moveBackKey(run), row = $('tableGrid'), on = $('tableStakeBtn');
    showScreen('tableScreen');
    tableBet = {};
    $('tableTitle').innerHTML = esc(back.boss) + ' <em>falls</em>';
    $('tableMask').innerHTML = window.SiegeBoard.mask(back.boss, back.tier || 0);
    $('tableLine').textContent = '';
    $('tableSpoils').className = 'spoils-screen is-table is-won is-back';
    ['tableTokens', 'tableOdds', 'tableDots', 'tableBids'].forEach(function (id) { $(id).innerHTML = ''; });
    $('tableTerms').innerHTML = tableTerm('gold', 'Your move is back', back.names + ', in your deck again.');
    showTableResult(back.face, 'Back in your deck');
    $('tableLeaveBtn').classList.add('hidden');
    on.disabled = false;
    on.classList.add('is-ready');
    on.textContent = 'Take it back';
    on.onclick = function () {
      moveBackSeen = key;
      try { localStorage.setItem('siegeMoveBackSeen', key); } catch (e) { /* see moveBackKey */ }
      renderRun();
      announceLevelUps(state.run);
    };
    syncMapDockWings();
  }

  /** One card on the table that nobody can pick: the drawn move, or one that came home. */
  function showTableResult(face, ribbon) {
    var row = $('tableGrid');
    row.onclick = null;
    row.innerHTML = '';
    row.classList.add('no-deal');
    row.classList.remove('has-pick', 'is-carousel');
    row.removeAttribute('data-sig');
    if (!face) return;
    var shown = tableCard({ id: 'drawn', face: face, name: face.name, cls: 'is-picked', ribbon: ribbon }, 0);
    shown.disabled = true;
    row.appendChild(shown);
    requestAnimationFrame(function () { layoutSpoils(row); fitPlayCards(row); });
  }

  function leaveTable() { simplePost('/api/siege/table/leave'); }

  // ---- level-up amplification -------------------------------------------
  var AMP_KIND_ICON = { VALUE: '\u2694', COST: '\u26A1', SWAP_HEAL: '\u2764', SWAP_SHIELD: '\u25C7' };

  /**
   * One levelled Siegeling picks one of three of its own cards to amplify.
   * Each option is that card as the hand will draw it after the amp, with the
   * card as it is now tilted behind it and the change stamped on the face.
   */
  function renderAmpChoice() {
    showScreen('ampScreen');
    var offer = state.run.ampChoice || {};
    var holder = menuParty(state.run).find(function (p) { return p.id === offer.unitId; });
    if (holder && holder.sigilForm) offer = Object.assign({}, offer, {
      unitName: holder.name, element: holder.element, artUrl: holder.artUrl
    });
    var opts = offer.options || [];
    $('ampTitle').innerHTML = esc(offer.unitName || 'Siegeling') + ' reached <em>Lv ' + esc(offer.level || 2) + '</em>';
    $('ampSub').innerHTML =
      '<span class="spoil-chip is-hp">❤ +' + esc(offer.hpGained || 0) + ' max HP</span>' +
      '<span class="spoil-chip is-heal">✨ Fully healed</span>' +
      '<span class="amp-sub-ask">Pick the card this level makes stronger.</span>';

    // The screen takes the Siegeling's element, so its glow is that colour.
    $('ampSpoils').className = 'spoils-screen is-amp ' + elClass(offer.element);
    var unit = $('ampUnit');
    var sig = (offer.unitId || offer.unitName || '') + ':' + (offer.level || 0);
    var fresh = unit.getAttribute('data-sig') !== sig;
    unit.setAttribute('data-sig', sig);
    unit.className = 'amp-hero ' + elClass(offer.element) + (holder ? sigilClass(holder) : '') + (fresh ? ' is-fresh' : '');
    unit.innerHTML =
      '<span class="amp-hero-rays" aria-hidden="true"></span>' +
      (offer.artUrl
        ? '<span class="amp-hero-face" ' + bgArtAttrs(offer.artUrl, 320) + '></span>'
        : '<span class="amp-hero-face is-glyph">' + icon(offer.element) + '</span>') +
      '<span class="amp-hero-lv"><small>Lv</small><b>' + esc(offer.level || 2) + '</b></span>';

    var cards = opts.map(function (o, i) {
      var faces = ampFaces(o, offer);
      var stage = faces ? spoilMorph(faces.from, faces.to) : spoilMedal(AMP_KIND_ICON[o.kind] || '✨');
      var modded = !!o.mod;
      return spoilCard({
        id: o.id, kind: 'AMP', element: o.element || offer.element, index: i,
        cls: modded ? 'amp-MOD is-mod-pick mod-' + String(o.modRarity || 'COMMON').toLowerCase() : 'amp-' + (o.kind || 'VALUE'),
        ribbon: modded ? esc(o.modIcon || '✦') + ' ' + esc(o.modName || o.label || 'Upgrade')
          : (AMP_KIND_ICON[o.kind] || '✨') + ' ' + esc(o.label || 'Amplify'),
        stage: stage,
        stamp: faces && addsInfuse(faces.from, faces.to) ? '' : ampStamp(o),
        title: o.moveName,
        chips: ampChips(o),
        desc: o.desc
      });
    });
    mountSpoils({
      row: $('ampGrid'), dots: $('ampDots'), confirm: $('ampConfirmBtn'), cards: cards,
      verb: 'Amplify', prompt: 'Tap a card to pick it', onConfirm: chooseAmp
    });
  }

  /**
   * The card before and after this amp. The server sends both faces; a save
   * from before it did (or the tutorial's mock run) rebuilds them from the
   * party member's own move and the option's before/after numbers.
   */
  function ampFaces(o, offer) {
    if (o.faceFrom && o.faceTo) return { from: o.faceFrom, to: o.faceTo };
    var member = ((state.run && state.run.party) || []).find(function (p) { return p.id === offer.unitId; });
    var move = member && (member.cards || []).find(function (c) {
      return (o.moveId && c.id === o.moveId) || c.name === o.moveName;
    });
    if (!move) return null;
    var base = Object.assign({}, move, { ownerId: offer.unitId, ownerName: offer.unitName });
    var from = Object.assign({}, base, { value: o.beforeValue, actionCost: o.beforeCost });
    var to = Object.assign({}, base, { value: o.afterValue, actionCost: o.afterCost, name: (move.name || o.moveName) + ' ★' });
    return { from: from, to: to };
  }

  /** The change, stamped big on the amplified face. */
  function ampStamp(o) {
    if (o.mod) return esc(o.modIcon || '✦');
    if (o.afterCost !== o.beforeCost) return '−' + Math.abs(o.beforeCost - o.afterCost) + ' AP';
    if (o.afterValue !== o.beforeValue) return '+' + (o.afterValue - o.beforeValue);
    if (o.riderValue) return (AMP_KIND_ICON[o.kind] || '+') + ' +' + o.riderValue;
    return '';
  }

  function ampChips(o) {
    if (o.mod) return modChips(o);
    if (o.afterCost !== o.beforeCost) return spoilDelta('ap', '⚡', o.beforeCost, o.afterCost, 'AP');
    if (o.afterValue !== o.beforeValue) return spoilDelta('pow', '⚔', o.beforeValue, o.afterValue, 'power');
    var what = o.kind === 'SWAP_SHIELD' ? 'shield' : 'heal';
    return '<span class="spoil-chip is-new">' + (AMP_KIND_ICON[o.kind] || '✨') + ' +' + esc(o.riderValue || 0) +
      ' ' + what + ' on swap-in</span>';
  }

  function chooseAmp(optionId) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/level/amp', { method: 'POST', body: { token: token(), optionId: optionId } })
      .then(function (run) { state.run = run; renderRun(); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function chooseReward(optionId) {
    if (state.busy) return; state.busy = true;
    api('/api/siege/reward/choose', { method: 'POST', body: { token: token(), optionId: optionId } })
      .then(function (run) { state.run = run; renderRun(); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  // ---- result --------------------------------------------------------
  // ---- gacha-style join reveal ------------------------------------------
  function renderRecruitReveal() {
    showScreen('recruitScreen');
    var r = state.run.recruit;
    var stage = r.stage || 1;
    var stageCls = stage >= 3 ? 'stage3' : stage === 2 ? 'stage2' : 'stage1';
    var el3 = elClass(r.element);

    var gs = $('gachaStage');
    gs.className = 'gacha-stage ' + stageCls + ' ' + el3;
    // Restart the pop animation on each reveal.
    void gs.offsetWidth;
    gs.classList.add('go');

    $('gachaBanner').textContent = stage >= 3 ? '✦ LEGENDARY MUSTER ✦' : stage === 2 ? '✦ Rare Muster ✦' : 'A Siegeling joins!';
    $('gachaName').innerHTML = icon(r.element) + ' ' + esc(r.name);
    $('gachaStats').textContent = '❤ ' + (r.hp || '?') + ' · ⚡ ' + (r.speed || '?') + ' · 🃏 ' + (r.moveCount || 0) + ((r.moveCount || 0) === 1 ? ' move joins' : ' moves join') + ' your deck';

    var stars = '';
    for (var i = 0; i < stage; i++) stars += '★';
    $('gachaStars').textContent = stars;

    var art = $('gachaArt');
    art.innerHTML = r.artUrl
      ? '<img ' + artImgAttrs(r.artUrl, 960, 'this.parentNode.innerHTML=\'<span class=&quot;gacha-fallback&quot;>' + icon(r.element) + '</span>\'') + ' alt="">'
      : '<span class="gacha-fallback">' + icon(r.element) + '</span>';

    // Sparkle field
    var sp = $('gachaSparkles'); sp.innerHTML = '';
    for (var k = 0; k < 18; k++) {
      var dot = el('span', 'gacha-spark');
      dot.style.left = (5 + Math.random() * 90) + '%';
      dot.style.top = (5 + Math.random() * 80) + '%';
      dot.style.animationDelay = (Math.random() * 2.4) + 's';
      dot.style.fontSize = (9 + Math.random() * 14) + 'px';
      dot.textContent = '✦';
      sp.appendChild(dot);
    }
  }

  function claimRecruit() {
    if (state.busy) return; state.busy = true;
    api('/api/siege/recruit/ack', { method: 'POST', body: { token: token() } })
      .then(function (run) { state.run = run; renderRun(); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  /** The floor an Endless run stands on: the deepest cleared, or 1 before the first stop. */
  function endlessFloor(run) {
    return Math.max(1, (run && run.floorReached) || 0);
  }

  function extractTeam() {
    if (state.busy) return;
    var run = state.run || {};
    var banks = run.stats && (run.stats.bossKills || 0) > 0;
    if (!confirm('End this Endless run on floor ' + endlessFloor(run) + '?\n\nYour score of ★ ' + fmtNum(run.score || 0) +
      ' and end rewards are banked' + (banks
        ? ', and your leveled team is banked as veterans.'
        : '. Beat a boss first to bank your team as veterans too.'))) return;
    state.busy = true;
    api('/api/siege/extract', { method: 'POST', body: { token: token() } })
      .then(function (run) { applyRun(run); })
      .catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; });
  }

  function maybeRetryUnclaimedEndRewards(run) {
    var er = run && run.endRewards;
    if (!er || er.claimed || er.guestPreview) return;
    if (state.endRewardRetryPending) return;
    var auth = '';
    try { auth = localStorage.getItem(AUTH_TOKEN_KEY) || ''; } catch (e) { /* ignore */ }
    // Guests have no credential; cookie-session players store the sentinel and still
    // authenticate via credentials:'include' + the server cookie bridge.
    if (!auth) return;
    var t = token();
    if (!t) return;
    state.endRewardRetryPending = true;
    api('/api/siege/state?token=' + encodeURIComponent(t))
      .then(function (fresh) {
        state.endRewardRetryPending = false;
        if (!fresh || !fresh.endRewards) return;
        state.run = fresh;
        renderResult();
      })
      .catch(function () { state.endRewardRetryPending = false; });
  }

  // The server itemizes the score (route, battles, mastery, falls, revives,
  // gold, victory) so the player can see what the run was worth and why.
  // Same per-kind colors as the profile run review (match-review.js SCORE_KIND).
  var SCORE_COLOR = { route: '#54a8f0', battles: '#ff7a5c', mastery: '#b48cff', fallen: '#ff5d73', revived: '#4fd07a',
    goldEarned: '#ffd97a', goldSpent: '#e8a33a', victory: '#3fd8d1', carried: '#a4a3d6' };

  function resultScoreCard(breakdown, fallbackTotal) {
    if (!breakdown && fallbackTotal == null) return null;
    var total = breakdown ? breakdown.total : fallbackTotal;
    var lines = (breakdown && breakdown.lines) || [];
    var mult = breakdown && breakdown.multiplier > 1
      ? '<div class="score-mult">Battlegrounds ×' + (Math.round(breakdown.multiplier * 100) / 100) +
        ' on ' + fmtNum(breakdown.base) + '</div>'
      : '';
    var head = '<h3>Run Score</h3><div class="score-total">' + fmtNum(total || 0) + '</div>';
    // Collapsed by default so the rest of the end screen (spoils, unlocks, the
    // extracted team) stays in view; the breakdown opens on tap.
    if (!lines.length) return el('div', 'result-score', head);
    var card = el('details', 'result-score',
      '<summary>' + head + '<span class="score-toggle">See breakdown</span></summary>' +
      ('<div class="score-lines">' + lines.map(function (l) {
        var pts = Number(l.points) || 0;
        return '<div class="score-line' + (pts < 0 ? ' neg' : '') + '" style="--k:' + (SCORE_COLOR[l.key] || 'var(--good)') +
          '"><span class="score-label">' + esc(l.label) +
          '<small>' + esc(l.detail || '') + '</small></span><b>' + (pts > 0 ? '+' : pts < 0 ? '−' : '') +
          fmtNum(Math.abs(pts)) + '</b></div>';
      }).join('') + '</div>') +
      mult);
    card.addEventListener('toggle', function () {
      var t = card.querySelector('.score-toggle');
      if (t) t.textContent = card.open ? 'Hide breakdown' : 'See breakdown';
    });
    return card;
  }

  function fmtNum(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function renderResult() {
    showScreen('resultScreen');
    var run = state.run;
    var won = run.status === 'WON';
    var endless = run.mode === 'ENDLESS';
    var title = $('resultTitle');
    title.textContent = endless ? ('Endless — ★ ' + fmtNum(run.score || 0)) : (won ? 'Expedition Won' : 'Expedition Lost');
    title.className = endless ? 'win' : (won ? 'win' : 'lose');
    $('resultText').textContent = run.lastReward || (won ? 'The Siegelord has fallen.' : 'Your warband was overwhelmed.');

    var extras = $('resultExtras'); extras.innerHTML = '';

    // Run stats + end-of-run account rewards.
    var st = run.stats || {};
    var statsRow = el('div', 'result-stats',
      '⚔ ' + (st.enemiesDefeated || 0) + ' foes · 👑 ' + (st.bossKills || 0) + ' bosses · 🗺 ' +
      (st.nodesCleared || 0) + ' nodes · 🪙 ' + (st.goldEarned || 0) + ' looted' +
      (endless ? ' · 🏰 floor ' + endlessFloor(run) : ''));
    extras.appendChild(statsRow);
    var erBest = run.endRewards || {};
    if (endless && (erBest.endlessNewBest || erBest.endlessFloorNewBest)) {
      extras.appendChild(el('div', 'result-best',
        '🏆 New personal best' + (erBest.endlessNewBest && erBest.endlessPreviousBest
          ? ' — previous ★ ' + fmtNum(erBest.endlessPreviousBest) : '') +
        (erBest.endlessFloorNewBest && !erBest.endlessNewBest ? ' floor' : '')));
    }
    var scoreCard = resultScoreCard(run.scoreBreakdown || (run.endRewards && run.endRewards.scoreBreakdown), run.score);
    if (scoreCard) extras.appendChild(scoreCard);

    var er = run.endRewards;
    if (er) {
      var cardLine = er.card ? '<div>🃏 Card: <strong>' + esc(er.card.name) + '</strong> (' + esc(er.card.rarity) + ')</div>' : '';
      var note = er.claimed
        ? 'Added to your account.'
        : (er.guestPreview
          ? 'Sign in before your next run to bank rewards like these!'
          : 'Banking to your account…');
      var box = el('div', 'result-rewards',
        '<h3>Spoils of War</h3>' +
        '<div>🪙 ' + (er.gold || 0) + ' Siegecoins</div>' +
        '<div>💠 ' + (er.remnants || 0) + ' Remnants</div>' +
        cardLine +
        '<div class="result-claim' + (er.claimed ? ' ok' : '') + '">' + note + '</div>');
      extras.appendChild(box);

      // Siegelings met on the path are now pickable at warband select. Only
      // first-time unlocks are listed — a re-found Siegeling says nothing.
      var unlocked = er.unlockedSieglings || [];
      if (unlocked.length) {
        extras.appendChild(el('div', 'result-unlocks',
          '<h3>🔓 New starter Siegelings</h3>' +
          '<div class="unlock-chips">' + unlocked.map(function (name) {
            return '<span class="extract-chip">' + esc(name) + '</span>';
          }).join('') + '</div>' +
          '<div class="extract-note">Pick them at warband select on your next expedition.</div>'));
      }
    }

    // Team extraction: the leveled team was banked for Battlegrounds.
    var extraction = run.extraction;
    if (extraction) {
      var members = extraction.members || [];
      var kn = extraction.knight || {};
      var chips = members.map(function (mv) {
        return '<span class="extract-chip">' + esc(mv.name || 'Siegeling') +
          ' <strong>Lv ' + (mv.level || 1) + '</strong></span>';
      }).join('');
      var knightLine = kn.knightName
        ? '<div class="extract-knight">👑 ' + esc(kn.knightName) + ' — Lv ' + (kn.level || 1) + '</div>'
        : '';
      var xbox = el('div', 'result-extract',
        '<h3>⤴ Team banked as veterans</h3>' +
        knightLine +
        '<div class="extract-chips">' + chips + '</div>' +
        '<div class="extract-note">Your veterans keep the level they reached — field them in Endless, or bring 3 into Battlegrounds.</div>');
      extras.appendChild(xbox);
    }

    setToken(null);
    $('resultBtn').textContent = 'Return to Play';
  }

  /* Bridge for Tutorial mode (js/siege-tutorial.js). The tutorial feeds this
   * client scripted run payloads through the same render path a live
   * expedition uses, so there is exactly one implementation of every screen. */
  window.SiegeClient = {
    applyRun: function (run) { state.run = run; renderRun(); },
    // The tutorial casts its expedition from the live roster, so the cards it
    // teaches are the ones the dashboard currently ships.
    roster: function () { return state.roster; },
    // The tutorial sim resolves its own riders; it reads the wording from here so
    // the copy cannot drift from what a real run prints.
    advantageRiderText: function (spec) { return advantageRiderText(spec); },
    // True while projectiles and banners are still playing. The coach reads it so
    // a tip cannot open over the blow the previous step asked for.
    presentationBusy: function () { return !!state.busy || !!state.landTransition; },
    exitTutorial: function () {
      state.run = null; state.party = []; state.knightId = null; state.landView = null;
      state.setupStep = 'mode';
      // The practice is behind them: open on the real run, not on Start Tutorial.
      state.modePick = 'STANDARD';
      state.interactionResult = null;
      state.campMenu = null;
      updateRunMenu(false);
      if (state.tutorialFromLanding) {
        state.tutorialFromLanding = false;
        resumeOrRoster();
      } else renderSetup();
    },
    /**
     * The one-time Siege tutorial purse. This goes straight to fetch rather than
     * through api(): while the tutorial is active api() answers EVERY path from
     * the simulated run, and this is the one call that genuinely must reach the
     * account. Resolves to a plain result the finale can render either way —
     * a claim, an already-claimed, or a quiet failure worth no alarm.
     */
    claimTutorialReward: function () {
      return fetch('/api/player/siege-tutorial-complete', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include'
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, body: d || {} }; });
      })
        .then(function (res) {
          var d = res.body;
          // A signed-out player gets a 401, and a bad deploy an HTML 404 that
          // parses to {} — neither is a grant, so never report one. Only a 2xx
          // carrying the awarded amounts counts as claimed.
          if (!res.ok || d.error) {
            return { claimed: false, already: String(d.error || '').toLowerCase().indexOf('already') >= 0 };
          }
          if (!d.goldAwarded && !d.remnantsAwarded) return { claimed: false, already: false };
          return { claimed: true, gold: d.goldAwarded || 0, remnants: d.remnantsAwarded || 0 };
        })
        .catch(function () { return { claimed: false, already: false }; });
    },
    toast: toast
  };

  document.addEventListener('DOMContentLoaded', boot);
})();
