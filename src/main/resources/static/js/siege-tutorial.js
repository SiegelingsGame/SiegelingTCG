/* Siege — guided Tutorial mode.
 *
 * The tutorial is a *simulated expedition*: it drives the real adventure.js
 * screens by standing in for the server. adventure.js keeps posting to
 * /api/siege/** exactly as it does in a live run; while the tutorial is active
 * those calls are answered here from a scripted, in-memory run instead of
 * reaching Cloud Run. Nothing about the tutorial touches the player's account,
 * their saves, or their gold — that is the whole reason it fakes the server
 * rather than starting a real run with training wheels.
 *
 * The cast is REAL card data, not invented placeholders: Squire Bob leads Draco
 * and Fawny, read out of the roster adventure.js already loaded, so the art,
 * stats, moves, passive and Ultimate the tutorial teaches are the ones the
 * player will actually meet — and they follow the dashboard when it retunes
 * them. Baked copies of the same cards stand in only if the roster is missing.
 *
 * The map branches twice. Both lanes of each diamond carry the same node types
 * in the opposite order, so branching is taught honestly while every path still
 * visits every kind of stop.
 *
 * On top sits the coach: a spotlight ring plus a tip card. Steps are addressed
 * by id and can route on live state, which is what lets one script follow
 * either lane of a branch.
 *
 * ES5-flavoured (var, function statements, IIFE) to match adventure.js.
 */
(function () {
  'use strict';

  var ACTIVE = false;
  var M = null;          // the simulated run (wire-shaped, mutated in place)
  var STEPS = null;
  var flags = null;      // things the coach waits on that state alone cannot show
  var visited = null;    // mirror of the coach's visited map, for fork routing

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function hidden(id) { var n = $(id); return !n || n.classList.contains('hidden'); }
  function screenIs(id) { return document.body.dataset.screen === id; }

  /* Portrait phones (and portrait tablets) build the map and the battle round
   * the shield FAB (adventure.js syncSiegeFab): the Key, the party strip, the
   * Items button and the Knight's plate are hidden there, and their jobs move
   * to the FAB's trays and wings. A step that names one of those controls has
   * to name the FAB's instead, or the ring points at nothing. Read per render,
   * because the layout follows the device's rotation mid-tutorial. */
  function fab() { return document.body.classList.contains('siege-fab'); }
  function onScreen(sel) {
    var n = null;
    try { n = document.querySelector(sel); } catch (e) { return false; }
    return !!n && n.getClientRects().length > 0;
  }
  function trayOpen(id, page) {
    var n = $(id);
    return !!n && !n.classList.contains('hidden') && (!page || n.getAttribute('data-page') === page);
  }
  /** Map stops: a tap on a node only previews it in FAB mode; Travel goes. */
  function travelHint(what) {
    return fab() && !onScreen('#nodeTravelBtn') ? 'Tap ' + what + ', then <b>Travel</b>' : fab() ? 'Tap <b>Travel</b>' : 'Tap ' + what;
  }
  function travelTarget(sel) {
    return function () { return fab() && onScreen('#nodeTravelBtn') ? '#nodeTravelBtn' : sel; };
  }
  var TRAVEL_LIT = ['.map-node-g.reachable', '#nodeTravelBtn'];
  /** "Close with ✕" on desktop; the FAB's sheets close on their Close wing. */
  function closeHint() { return fab() ? 'Tap <b>Close</b>' : 'Close with <b>✕</b>'; }
  function closeWord() { return fab() ? 'tap <b>Close</b> on the right wing' : 'close it with the ✕'; }

  var MAX_AP = 5;
  var HAND_MAX = 6;
  // The rules below are a real run's (SiegeBattle, SiegeCombatEngine). Practice
  // used to have its own, so the first real run went against what it had taught.
  var ULT_COST = 20;     // round two opens with it full, and the tip says so
  var KNIGHT_KO = 5;     // SiegeCombatEngine.KNIGHT_KO_DAMAGE
  var EVOLVE_COST = 2;   // SiegeContentService.evolveCardSpec, stage 2
  var EVOLVE_GAUGE = 5;  // SiegeBattle.EVOLVE_GAUGE — AP a Siegeling spends to evolve

  // ---- real card data ---------------------------------------------------

  /* The roster adventure.js loaded before the mode screen rendered. Everything
   * below prefers it, so the tutorial teaches whatever the dashboard currently
   * ships rather than a snapshot that silently rots. */
  function roster() {
    try {
      var r = window.SiegeClient && window.SiegeClient.roster ? window.SiegeClient.roster() : null;
      if (!r) return null;
      return {
        siegelings: r.siegelings || r.sieglings || [],
        knights: r.knights || []
      };
    } catch (e) { return null; }
  }

  function fromRoster(list, id) {
    for (var i = 0; i < (list || []).length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  /* Baked stand-ins, used only when the roster never arrived. Values mirror the
   * live cards at the time of writing; the roster path is the one that stays
   * correct, so these are a floor, not a source of truth. */
  var BAKED = {
    'squire-bob': {
      id: 'squire-bob', name: 'Squire Bob', element: 'NEUTRAL',
      // Same path a live run puts on knight.artUrl — party strip falls back to a
      // shield glyph when this is missing (the tutorial used to hardcode null).
      artUrl: '/img/knights/squire-bob-full-card.png',
      passive: 'Musters an extra Siegeling: choose 2 starting Siegelings instead of 1.',
      passiveKind: 'MARSHAL', passiveName: 'Marshal', level: 1,
      ultimateName: 'Muster the Line',
      ultimateDesc: 'Evolves up to 2 Siegelings on the spot — no AP gauge, no card.',
      active: { name: 'Squire Bob: Pep Talk', element: 'NEUTRAL', effect: 'HEAL', value: 4, actionCost: 2, target: 'ALLY_SINGLE', description: 'Heal 1 ally for 4' }
    },
    draco: {
      id: 'draco', name: 'Draco', element: 'FIRE', hp: 54, speed: 8, evolves: true, artUrl: null,
      moves: [
        { name: 'Embers', element: 'FIRE', effect: 'DAMAGE', value: 5, actionCost: 0, target: 'ENEMY_SINGLE', description: 'Deal 5 Fire Damage to an Enemy', status: 'BURN', statusChance: 20 },
        { name: 'Spark', element: 'FIRE', effect: 'BUFF_ATK', value: 2, actionCost: 0, target: 'ALLY_SINGLE', description: 'Grant Ally +2 Damage', durationRounds: 2 }
      ]
    },
    fawny: {
      id: 'fawny', name: 'Fawny', element: 'ICE', hp: 46, speed: 4, evolves: true, artUrl: null,
      moves: [
        { name: 'Frozen Fist', element: 'ICE', effect: 'DAMAGE', value: 3, actionCost: 1, target: 'ENEMY_SINGLE', description: 'Deal 3 damage to 1 enemy', status: 'SLOW', statusChance: 25 },
        { name: 'Snowball Fight', element: 'ICE', effect: 'DAMAGE', value: 4, actionCost: 2, target: 'ALL_ENEMIES', description: 'Deal 4 damage to every enemy', status: 'SLOW', statusChance: 30 }
      ]
    },
    applehead: {
      id: 'applehead', name: 'Applehead', element: 'EARTH', hp: 82, speed: 8, evolves: false, artUrl: null,
      moves: [
        { name: 'Fruit Fight', element: 'EARTH', effect: 'DAMAGE', value: 4, actionCost: 0, target: 'ENEMY_SINGLE', description: 'Deal 4 damage to an Enemy' },
        { name: 'Share Berries', element: 'EARTH', effect: 'HEAL', value: 6, actionCost: 1, target: 'ALLY_ALL', description: 'Heal the warband' }
      ]
    },
    shellpack: {
      id: 'shellpack', name: 'Shellpack', element: 'WATER', hp: 74, speed: 6, evolves: false, artUrl: null,
      moves: [{ name: 'Bubble Blast', element: 'WATER', effect: 'DAMAGE', value: 3, actionCost: 0, target: 'ENEMY_SINGLE', description: 'Deal 3 damage to an Enemy' }]
    },
    monkwatt: {
      id: 'monkwatt', name: 'Monkwatt', element: 'ELECTRIC', hp: 70, speed: 7, evolves: false, artUrl: null,
      moves: [{ name: 'Zap', element: 'ELECTRIC', effect: 'DAMAGE', value: 4, actionCost: 0, target: 'ENEMY_SINGLE', description: 'Deal 4 damage to an Enemy' }]
    }
  };

  /* Evolutions are not selectable, so they never appear in the roster — these
   * two are read from the live card catalog and baked. Only what the evolved
   * form has to *show* is needed: its name, its art and the stats it gains. */
  var EVOLUTIONS = {
    draco: {
      id: 'dracoil', name: 'Dracoil', hp: 82, speed: 12,
      artUrl: 'https://firebasestorage.googleapis.com/v0/b/siegelingstcgtesting.firebasestorage.app/o/cards%2Fdracoil.png?alt=media&token=9c268396-5eab-4679-a448-dcab83a334ce',
      // The evolved form brings its OWN cards, as a real run does — the deck is
      // rebuilt around the new Siegeling rather than keeping the basic's.
      moves: [
        { name: 'Magma Lash', element: 'FIRE', effect: 'DAMAGE', value: 8, actionCost: 0, target: 'ENEMY_SINGLE', description: 'Deal 8 Fire damage to an Enemy', status: 'BURN', statusChance: 35 },
        // Keep a BUFF_ATK in slot 1: Draco's Spark sits there, and it is the
        // only card in the tutorial that demonstrates an attack buff — swapping
        // it out for a second damage move would quietly delete that lesson.
        { name: 'Emberbrand', element: 'FIRE', effect: 'BUFF_ATK', value: 3, actionCost: 0, target: 'ALLY_SINGLE', description: 'Grant Ally +3 Damage', durationRounds: 2 }
      ]
    },
    fawny: {
      id: 'chilldoe', name: 'Chilldoe', hp: 58, speed: 5,
      artUrl: 'https://firebasestorage.googleapis.com/v0/b/siegelingstcgtesting.firebasestorage.app/o/cards%2Fchilldoe.png?alt=media&token=500918f8-06c5-4353-ac5c-af96f850ef97',
      moves: [
        { name: 'Glacier Fist', element: 'ICE', effect: 'DAMAGE', value: 6, actionCost: 1, target: 'ENEMY_SINGLE', description: 'Deal 6 Ice damage to an Enemy', status: 'SLOW', statusChance: 40 },
        { name: 'Whiteout', element: 'ICE', effect: 'DAMAGE', value: 7, actionCost: 2, target: 'ALL_ENEMIES', description: 'Deal 7 Ice damage to every Enemy', status: 'SLOW', statusChance: 45 }
      ]
    }
  };

  function card(id) {
    var r = roster();
    return (r && fromRoster(r.siegelings, id)) || BAKED[id] || null;
  }
  function knightCard() {
    var r = roster();
    var live = r && fromRoster(r.knights, 'squire-bob');
    var baked = BAKED['squire-bob'];
    if (!live) return baked;
    // Roster knights omit artUrl today; keep the baked floor so the party strip
    // matches a real expedition (which resolves art via knightArtUrl).
    if (!live.artUrl && baked && baked.artUrl) {
      var out = {};
      for (var key in live) {
        if (Object.prototype.hasOwnProperty.call(live, key)) out[key] = live[key];
      }
      out.artUrl = baked.artUrl;
      return out;
    }
    return live;
  }

  // ---- wire-shape builders ----------------------------------------------

  function unitFrom(src, opts) {
    opts = opts || {};
    var hp = opts.hp != null ? opts.hp : src.hp;
    return {
      id: opts.id || ('u-' + src.id), name: src.name, element: src.element,
      side: opts.side || 'PLAYER', hp: hp, maxHp: hp, shield: 0,
      speed: src.speed, baseSpeed: src.speed, effectiveSpeed: src.speed,
      attackBuff: 0, attackBuffTimed: 0, attackBuffRounds: 0,
      speedBuffTimed: 0, speedBuffRounds: 0, maxHpBonus: 0,
      level: 1, xp: 0, xpToNext: 40, xpInLevel: 0, xpSpan: 40, leveledThisBattle: false,
      sourceCardId: src.id, itemId: null, item: null, alive: true,
      artUrl: src.artUrl || null, shadeOf: opts.shadeOf || null,
      position: opts.position == null ? 0 : opts.position,
      statuses: [], statusRounds: {}, evoStage: 0, size: opts.size || 'MEDIUM',
      hasEvolution: !!src.evolves, hasStage3Evolution: false,
      // The gauge the plate draws. hasEvolution without these printed
      // "undefined/undefined" on the badge; the real payload always carries
      // them together. apSpent drives it, the way a real run does.
      apSpent: 0, evoGauge: 0, evoGaugeMax: EVOLVE_GAUGE, evoReady: false,
      leader: !!opts.leader, cards: clone(src.moves || []),
      abilities: opts.side === 'ENEMY' ? (src.moves || []).slice() : [],
      evolvesTo: src.evolves && EVOLUTIONS[src.id] ? EVOLUTIONS[src.id].name : null
    };
  }

  /** One deck card per move, exactly as a real run builds its deck. */
  function deckCardsFor(ownerId, ownerName, moves, tag) {
    return (moves || []).map(function (m, i) {
      return {
        instanceId: tag + '-' + i, ownerId: ownerId, ownerName: ownerName,
        name: m.name, element: m.element, effect: m.effect, value: m.value,
        actionCost: m.actionCost, target: m.target, description: m.description,
        status: m.status, statusChance: m.statusChance, durationRounds: m.durationRounds
      };
    });
  }

  /** What a damage card will ACTUALLY hit for, owner's attack buff included.
   *  `resolve` already adds it (`c.value + owner.attackBuff`) but the card face
   *  was built with `boostedValue: tpl.value`, so a buffed Siegeling's cards
   *  kept advertising the unbuffed number — standard Siege strikes through the
   *  old value and shows the new one, and the tutorial did not. */
  function boostedFor(tpl) {
    if (tpl.effect !== 'DAMAGE' && tpl.effect !== 'EXECUTE') return tpl.value;
    var owner = M.battle ? findUnit(tpl.ownerId) : null;
    return tpl.value + ((owner && owner.attackBuff) || 0);
  }

  /** A fallen Siegeling's cards go dead, and an Evolution card waits on its gauge. */
  function canPlay(tpl) {
    if (!M.battle || String(tpl.ownerId).indexOf('knight-') === 0) return true;
    var owner = findUnit(tpl.ownerId);
    if (!owner || !owner.alive || (owner.statuses || []).indexOf('STUN') >= 0) return false;
    return tpl.effect !== 'EVOLVE' || owner.evoReady;
  }

  function handCard(tpl, ap) {
    var needs = tpl.target === 'ENEMY_SINGLE' || tpl.target === 'ALLY_SINGLE';
    var h = {
      instanceId: tpl.instanceId, name: tpl.name, element: tpl.element,
      effect: tpl.effect, value: tpl.value, boostedValue: boostedFor(tpl),
      target: tpl.target, actionCost: tpl.actionCost, description: tpl.description,
      ownerId: tpl.ownerId, ownerName: tpl.ownerName, needsTarget: needs,
      playable: ap >= tpl.actionCost && canPlay(tpl)
    };
    if (tpl.effect === 'EVOLVE') {
      var grower = M.battle && findUnit(tpl.ownerId);
      h.gauge = (grower && grower.evoGauge) || 0;
      h.gaugeMax = EVOLVE_GAUGE;
    }
    if (tpl.durationRounds) h.durationRounds = tpl.durationRounds;
    if (tpl.status && tpl.statusChance) { h.status = tpl.status; h.statusChance = tpl.statusChance; }
    return h;
  }

  function pileCard(c) {
    var m = {
      instanceId: c.instanceId, name: c.name, element: c.element, effect: c.effect,
      value: c.value, target: c.target, actionCost: c.actionCost,
      description: c.description, ownerId: c.ownerId, ownerName: c.ownerName
    };
    if (c.durationRounds) m.durationRounds = c.durationRounds;
    if (c.status && c.statusChance) { m.status = c.status; m.statusChance = c.statusChance; }
    return m;
  }

  function item(id, name, ic, kind, value, effect, desc) {
    return { id: id, name: name, icon: ic, kind: kind, value: value, effect: effect, desc: desc };
  }

  // ---- the branching map -------------------------------------------------

  /* Three diamonds, then the shared tail. Each lane of a diamond carries the
   * same two node types in the opposite order, so whichever way the player goes
   * they still meet every kind of stop — the tutorial can teach branching
   * without a route that skips a lesson. A real expedition's lanes differ in
   * what they hold; the coach says so. Cache/Rift mirrors broker/smith:
   * Buried Cache → Deep Rift, and Rift → Sealed Cache. */
  var NODES = [
    { id: 0, row: 0, col: 0, type: 'BATTLE', label: 'Ruined Gate', next: [1, 2] },
    { id: 1, row: 1, col: 0, type: 'REST', label: 'Camp', next: [3] },
    { id: 2, row: 1, col: 1, type: 'CARAVAN', label: 'Caravan', next: [4] },
    { id: 3, row: 2, col: 0, type: 'CARAVAN', label: 'Caravan', next: [5, 6] },
    { id: 4, row: 2, col: 1, type: 'REST', label: 'Camp', next: [5, 6] },
    { id: 5, row: 3, col: 0, type: 'BROKER', label: 'Broker', next: [7] },
    { id: 6, row: 3, col: 1, type: 'SMITH', label: 'Smith', next: [8] },
    { id: 7, row: 4, col: 0, type: 'SMITH', label: 'Smith', next: [9, 10] },
    { id: 8, row: 4, col: 1, type: 'BROKER', label: 'Broker', next: [9, 10] },
    { id: 9, row: 5, col: 0, type: 'TREASURE', label: 'Buried Cache', next: [11] },
    { id: 10, row: 5, col: 1, type: 'RIFT', label: 'Rift', next: [12] },
    { id: 11, row: 6, col: 0, type: 'RIFT', label: 'Deep Rift', next: [13] },
    { id: 12, row: 6, col: 1, type: 'TREASURE', label: 'Sealed Cache', next: [13] },
    { id: 13, row: 7, col: 0, type: 'EVENT', label: 'Standing Stone', next: [14] },
    { id: 14, row: 8, col: 0, type: 'BOSS', label: 'The Siegelord', next: [] }
  ];

  function nodeById(id) {
    for (var i = 0; i < M.map.length; i++) { if (M.map[i].id === id) return M.map[i]; }
    return null;
  }
  function nodeType(id) { var n = nodeById(id); return n ? n.type : null; }

  // ---- the simulated run -------------------------------------------------

  function buildModel() {
    var k = knightCard();
    var land = {
      id: 'fire', name: 'Emberfall', kind: 'ELEMENTAL', elements: ['FIRE'],
      background: '/img/lands/fire.webp', feature: 'Ember Forge', featureType: 'SMITH',
      terrain: 'Cinder heat', effect: 'FIRE Siegelings start battles with +1 Attack.',
      encounters: 'Fire Siegelings turn up far more often as recruits, at brokers and as card prizes.',
      eventTitle: 'The Cinder Smith'
    };
    var dracoSrc = card('draco');
    var fawnySrc = card('fawny');
    var draco = unitFrom(dracoSrc, { id: 'ally-draco', position: 0 });
    var fawny = unitFrom(fawnySrc, { id: 'ally-fawny', position: 1 });

    var deck = deckCardsFor('ally-draco', draco.name, dracoSrc.moves, 'd')
      .concat(deckCardsFor('ally-fawny', fawny.name, fawnySrc.moves, 'f'));
    var active = k.active || BAKED['squire-bob'].active;
    deck.push({
      instanceId: 'k-0', ownerId: 'knight-squire-bob', ownerName: k.name,
      name: active.name, element: active.element, effect: active.effect,
      value: active.value, actionCost: active.actionCost, target: active.target,
      description: active.description
    });

    var map = NODES.map(function (n) {
      return {
        id: n.id, row: n.row, col: n.col, type: n.type, label: n.label,
        cleared: false, current: false, reachable: n.row === 0, next: n.next.slice()
      };
    });

    return {
      token: 'tutorial', status: 'ACTIVE', currentNodeId: -1, lastReward: '',
      deckSize: deck.length, gold: 140, mode: 'STANDARD', slot: 'SIEGE',
      slotLabel: 'Tutorial', score: 0, loop: 0, partyMax: 3, tutorial: true,
      land: land, landHistory: [land], landSegment: 0, landSegmentRows: 9, // nine rows, or the boss the coach points at is cut off
      landBoons: [], boonOffer: null,
      stats: { nodesCleared: 0, bossKills: 0, enemiesDefeated: 0, goldEarned: 0 },
      endRewards: null, xpRecap: null, ampChoice: null, ampsPending: 0,
      extraction: null, recruit: null, mercenary: null,
      camp: null, cache: null, broker: null, smith: null, caravan: null,
      event: null, rift: null, minigame: null, checkpoint: false,
      knight: {
        id: k.id, name: k.name, element: k.element,
        passive: k.passive, passiveKind: k.passiveKind, passiveName: k.passiveName,
        active: active.name, activeSpec: active,
        ultimateName: k.ultimateName, ultimateDesc: k.ultimateDesc,
        ultimateValue: 2, accountLevel: k.level || 1,
        unitId: 'knight-unit', hp: 40, maxHp: 40, artUrl: k.artUrl || null, alive: true,
        level: 1, xp: 0, xpToNext: 60, xpInLevel: 0, xpSpan: 60, leveledThisBattle: false
      },
      party: [draco, fawny],
      deckTemplates: deck,
      deckList: deck.map(function (c, i) {
        return { index: i, name: c.name, element: c.element, owner: c.ownerName };
      }),
      inventory: [],
      knightBag: [item('tut-tonic', 'Field Tonic', '🧪', 'HEAL', 6, 'Heal 6 HP', 'A knight consumable — usable on the map or mid-battle.')],
      map: map,
      pendingRewards: [],
      battle: null
    };
  }

  function refreshDeckList() {
    M.deckSize = M.deckTemplates.length;
    M.deckList = M.deckTemplates.map(function (c, i) {
      return { index: i, name: c.name, element: c.element, owner: c.ownerName };
    });
  }

  // ---- simulated battle ---------------------------------------------------

  function livingAllies() { return M.battle.allies.filter(function (u) { return u.alive; }); }
  function livingFoes() { return M.battle.enemies.filter(function (u) { return u.alive; }); }
  function findUnit(id) {
    var all = M.battle.allies.concat(M.battle.enemies);
    for (var i = 0; i < all.length; i++) { if (all[i].id === id) return all[i]; }
    if (M.battle.knight.id === id) return M.battle.knight;
    return null;
  }
  function vitalsOf(ids) {
    return ids.map(function (id) {
      var u = findUnit(id);
      return u ? { id: u.id, hp: u.hp, maxHp: u.maxHp, shield: u.shield || 0, alive: u.alive } : null;
    }).filter(Boolean);
  }

  function isBossNode() { return nodeType(M.currentNodeId) === 'BOSS'; }

  /** Foes are real Siegelings worn as shades, the way the expedition dresses
   *  them. Their HP is cut well below the catalog value: a tutorial fight has to
   *  end in three rounds or so, not fifteen. */
  function foesFor(boss) {
    if (!boss) {
      return [
        unitFrom(card('shellpack'), { id: 'foe-shell', side: 'ENEMY', hp: 22, position: 0, leader: true, shadeOf: card('shellpack').name, size: 'LARGE' }),
        unitFrom(card('monkwatt'), { id: 'foe-monk', side: 'ENEMY', hp: 14, position: 1, shadeOf: card('monkwatt').name })
      ];
    }
    var lord = unitFrom(card('monkwatt'), { id: 'foe-boss', side: 'ENEMY', hp: 60, position: 0, leader: true, shadeOf: card('monkwatt').name, size: 'LARGE' });
    lord.abilities = [{ name: 'Crushing Order', element: lord.element, effect: 'DAMAGE', value: 9, actionCost: 0, target: 'ENEMY_SINGLE', description: 'Deal 9 damage to an Enemy' }];
    return [lord, unitFrom(card('shellpack'), { id: 'foe-guard', side: 'ENEMY', hp: 18, position: 1, shadeOf: card('shellpack').name })];
  }

  function startBattle() {
    var boss = isBossNode();
    var allies = M.party.map(function (p) {
      var c = clone(p);
      c.side = 'PLAYER';
      return c;
    });
    var deck = M.deckTemplates.slice();
    if (M.mercenary) {
      var merc = clone(M.mercenary);
      merc.side = 'PLAYER';
      merc.position = allies.length;
      allies.push(merc);
      deck = deck.concat(deckCardsFor(merc.id, merc.name, merc.cards, 'merc'));
    }
    allies.forEach(function (a) {
      var evo = EVOLUTIONS[a.sourceCardId];
      if (evo && a.hasEvolution) deck.push(evolveCard(a, evo));
    });
    var foes = foesFor(boss);
    foes.forEach(function (f) {
      var lord = f.leader && boss;
      f.name = lord ? 'The Siegelord' : 'Shade of ' + f.name;
      if (lord) f.shadeOf = null;   // the plate prints this name when it is set
    });
    // The Land's own rule, which the Land lesson has the player read.
    allies.concat(foes).forEach(function (u) {
      if (M.land.id === 'fire' && u.element === 'FIRE') u.attackBuff += 1;
      if (M.land.id === 'ice' && u.element === 'ICE') u.shield += 5;
    });

    M.battle = {
      phase: 'PLAYER_INPUT', roundNumber: 1, playerActsFirst: true,
      playerSpeed: 0, enemySpeed: 0,
      actionPoints: MAX_AP, maxActionPoints: MAX_AP, handMax: HAND_MAX,
      leadId: allies.length ? allies[0].id : null, nodeType: boss ? 'BOSS' : 'BATTLE',
      deckCount: 0, discardCount: 0,
      log: [boss ? 'The Siegelord bars the way.' : 'Shades bar the Ruined Gate.'], turnLog: [],
      knight: null, allies: allies, enemies: foes,
      targetedPositions: [], sweepIncoming: false, events: [],
      hand: [], deck: [], discard: [],
      _draw: boss ? shuffled(deck) : deck, _hand: [], _discard: []
    };
    refillKnight();
    shuffleIntents();
    syncSpeeds();
    rebuildAdvantage(false);
    drawTo(HAND_MAX);
    syncPiles();
  }

  function shuffled(list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var keep = out[i]; out[i] = out[j]; out[j] = keep;
    }
    return out;
  }

  /** The Evolution card a real battle deck carries for each Siegeling that can
   *  still evolve. Playing it needs the owner's gauge to be full. */
  function evolveCard(unit, evo) {
    return {
      instanceId: 'evo-' + unit.id, ownerId: unit.id, ownerName: unit.name,
      name: 'Evolve: ' + evo.name, element: unit.element, effect: 'EVOLVE', value: 0,
      actionCost: EVOLVE_COST, target: 'SELF',
      description: unit.name + ' evolves into ' + evo.name + ' until this battle ends. Unlocks after ' + unit.name +
        ' spends ' + EVOLVE_GAUGE + ' AP on its own cards.'
    };
  }

  function refillKnight() {
    var k = M.knight;
    M.battle.knight = {
      id: 'knight-unit', name: k.name, element: k.element, hp: k.hp, maxHp: k.maxHp,
      artUrl: k.artUrl || null, level: k.level, xp: k.xp, xpToNext: k.xpToNext,
      xpInLevel: k.xpInLevel, xpSpan: k.xpSpan, leveledThisBattle: false,
      // The boss fight opens charged: the player has no tips there, and the
      // Ultimate is the one thing worth reminding them of.
      charge: isBossNode() ? ULT_COST : 1, ultCost: ULT_COST,
      passiveKind: k.passiveKind, passiveName: k.passiveName, passive: k.passive,
      ultimateName: k.ultimateName, ultimateDesc: k.ultimateDesc,
      ultimateValue: k.ultimateValue, ultReady: false
    };
  }
  function syncUlt() {
    var kb = M.battle.knight;
    kb.ultReady = kb.charge >= kb.ultCost && M.battle.phase === 'PLAYER_INPUT';
  }
  function syncSpeeds() {
    M.battle.playerSpeed = livingAllies().reduce(function (s, u) { return s + u.effectiveSpeed; }, 0);
    M.battle.enemySpeed = livingFoes().reduce(function (s, u) { return s + u.effectiveSpeed; }, 0);
    M.battle.playerActsFirst = M.battle.playerSpeed >= M.battle.enemySpeed;
  }

  function rebuildAdvantage(wrapped) {
    var b = M.battle;
    var firstSide = b.playerActsFirst ? 'PLAYER' : 'ENEMY';
    var units = livingAllies().concat(livingFoes());
    units.sort(function (a, c) {
      var speed = (c.effectiveSpeed || c.speed) - (a.effectiveSpeed || a.speed);
      if (speed) return speed;
      var position = (a.position == null ? 999 : a.position) - (c.position == null ? 999 : c.position);
      if (position) return position;
      if (a.side !== c.side) return a.side === firstSide ? -1 : 1;
      return String(a.id).localeCompare(String(c.id));
    });
    b.advantageOrder = units.map(function (u) {
      return {
        id: u.id, name: u.name, element: u.element, side: u.side,
        effectiveSpeed: u.effectiveSpeed || u.speed, position: u.position,
        artUrl: u.artUrl, alive: u.alive
      };
    });
    b.advantageIndex = units.length ? 0 : -1;
    b.advantageHolderId = units.length ? units[0].id : null;
    b.advantageCycle = (b.advantageCycle || 0) + ((wrapped || !b.advantageCycle) ? 1 : 0);
    syncAdvantageFlags();
  }

  function syncAdvantageFlags() {
    var b = M.battle;
    (b.advantageOrder || []).forEach(function (entry) {
      var unit = findUnit(entry.id);
      if (!unit) return;
      entry.name = unit.name;
      entry.element = unit.element;
      entry.effectiveSpeed = unit.effectiveSpeed || unit.speed;
      entry.artUrl = unit.artUrl;
      entry.alive = unit.alive;
    });
    var holder = findUnit(b.advantageHolderId);
    b.advantageActiveForPlayer = b.phase === 'PLAYER_INPUT' && holder && holder.side === 'PLAYER' && holder.alive;
    // A shade that holds Advantage telegraphs its rider next to its intent, the
    // same way an advantaged hand card prints one (SiegeService#combatantView).
    livingAllies().concat(livingFoes()).forEach(function (u) {
      u.advantaged = !!holder && u.id === holder.id;
      u.advantageText = u.advantaged && u.intent ? riderTextFor(u.intent) : null;
    });
  }

  function advanceAdvantage(events, completedSide) {
    var b = M.battle;
    var previous = b.advantageHolderId;
    var holder = findUnit(previous);
    // Hold the token through the other team's turn. Passing on every team turn
    // made some Siegelings hold it only while their cards were unplayable.
    if (holder && holder.alive && holder.side !== completedSide) return;
    for (var i = b.advantageIndex + 1; i < (b.advantageOrder || []).length; i++) {
      var next = findUnit(b.advantageOrder[i].id);
      if (next && next.alive) {
        b.advantageIndex = i;
        b.advantageHolderId = next.id;
        syncAdvantageFlags();
        events.push({ type: 'advantage-pass', fromId: previous, holderId: next.id, cycle: b.advantageCycle });
        return;
      }
    }
    rebuildAdvantage(true);
    if (b.advantageHolderId) events.push({ type: 'advantage-pass', fromId: previous, holderId: b.advantageHolderId, cycle: b.advantageCycle });
  }

  /** Enemy intents are public in Siege: each foe telegraphs the notch it will hit. */
  function shuffleIntents() {
    var allies = livingAllies();
    livingFoes().forEach(function (f, i) {
      var ability = (f.abilities || [])[0];
      if (!ability) return;
      var mark = allies.length ? allies[i % allies.length] : null;
      f.intent = {
        name: ability.name, effect: 'DAMAGE', value: ability.value,
        element: ability.element || f.element, target: 'ENEMY_SINGLE',
        sweep: false, position: mark ? mark.position : -1
      };
    });
    M.battle.targetedPositions = livingFoes()
      .map(function (f) { return f.intent ? f.intent.position : -1; })
      .filter(function (p) { return p >= 0; });
    // Rider copy on a plate is derived from the intent, so it is refreshed here too.
    syncAdvantageFlags();
  }

  function drawTo(n) {
    var b = M.battle;
    while (b._hand.length < n) {
      if (!b._draw.length) {
        if (!b._discard.length) break;
        b._draw = b._discard.slice();
        b._discard = [];
      }
      b._hand.push(b._draw.shift());
    }
  }

  function syncPiles() {
    var b = M.battle;
    b.hand = b._hand.map(function (c) { return handCard(c, b.actionPoints); });
    b.hand.forEach(function (c) {
      c.advantaged = c.ownerId === b.advantageHolderId;
      if (c.advantaged) c.advantageText = riderTextFor(c);
    });
    b.deck = b._draw.map(pileCard);
    b.discard = b._discard.slice().reverse().map(pileCard);
    b.deckCount = b._draw.length;
    b.discardCount = b._discard.length;
    syncUlt();
  }

  /* Rider damage on a card the attack already struck — Sear, Expose, Drain, Reap. */
  var BURN_FX = { visual: 'burn' };

  /* fx (optional) is presentation only, mirroring advantageDamage in
   * SiegeCombatEngine: { origin: id } launches a chain-lightning arc from the card
   * that was just struck, { visual: 'burn' } drops the projectile entirely for
   * rider damage landing on a card the attack already hit. Credit stays with
   * sourceId either way. A plain attack passes nothing and flies as normal. */
  function damage(target, amount, events, sourceId, element, fx) {
    var absorbed = Math.min(target.shield || 0, amount);
    target.shield = (target.shield || 0) - absorbed;
    target.hp = Math.max(0, target.hp - (amount - absorbed));
    if (target.hp <= 0) target.alive = false;
    events.push({
      type: 'hit', sourceId: sourceId,
      originId: (fx && fx.origin) || null,
      visual: (fx && fx.visual) || null,
      targetId: target.id, element: element,
      amount: amount, ko: !target.alive, vitals: vitalsOf([target.id])
    });
    if (!target.alive && target.side === 'PLAYER') hitKnight(KNIGHT_KO, events, target.name);
    return !target.alive;
  }

  /** The Knight is the run's life: he pays for every Siegeling that falls, and
   *  takes the blows himself once none is left to stand in front of him. */
  function hitKnight(amount, events, cause) {
    var k = M.battle.knight;
    if (!k || k.hp <= 0) return;
    var dealt = Math.min(k.hp, amount);
    k.hp -= dealt;
    events.push({ type: 'knightHit', targetId: k.id, amount: dealt, hp: k.hp, cause: cause, vitals: vitalsOf([k.id]) });
    logLine(cause + ' costs ' + k.name + ' ' + dealt + ' HP.');
  }

  /* Riders are rolled at their printed chance so the card's "20% BURN" is not a
   * decoration. Only the damage-over-time tick is modelled; other statuses show
   * their chip and nothing more. */
  function applyStatus(target, card, events) {
    if (!card.status || !card.statusChance) return;
    if (Math.random() * 100 >= card.statusChance) return;
    if ((target.statuses || []).indexOf(card.status) >= 0) return;
    target.statuses.push(card.status);
    target.statusRounds[card.status] = 2;
    events.push({ type: 'status', targetId: target.id, status: card.status, element: card.element, vitals: vitalsOf([target.id]) });
  }

  function logLine(line) { M.battle.log.push(line); }

  function isFriendlyTarget(target) {
    return target === 'ALLY_SINGLE' || target === 'ALLY_ALL' || target === 'SELF';
  }

  /* One source of rider wording: adventure.js already prints it on every card
   * sheet, and the server's SiegeAdvantage#riderText is the original. The rider
   * itself is gated on the element list below, not on this copy, so a rider
   * still lands if the wording is unavailable. */
  var ADVANTAGE_ELEMENTS = ['FIRE', 'EARTH', 'WIND', 'WATER', 'ICE',
    'ELECTRIC', 'METAL', 'SHADOW', 'UNDEAD', 'PSYCHIC'];

  /* A step whose condition is met the instant the sim resolves would open its
   * successor's tip over the projectile it just asked the player to fire, so a
   * battle wait also holds until the presentation has finished playing. */
  function settled(condition) {
    var fn = function () {
      if (!condition()) return false;
      return !(window.SiegeClient && window.SiegeClient.presentationBusy
        && window.SiegeClient.presentationBusy());
    };
    fn.met = condition;   // coach.js stops asking for the tap once it has landed
    return fn;
  }

  function riderTextFor(spec) {
    return (window.SiegeClient && window.SiegeClient.advantageRiderText
      ? window.SiegeClient.advantageRiderText(spec) : '') || null;
  }

  function healUnit(target, amount, events) {
    if (!target || !target.alive || amount <= 0) return;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    events.push({ type: 'heal', targetId: target.id, amount: amount, vitals: vitalsOf([target.id]) });
  }

  function shieldUnit(target, amount, events) {
    if (!target || !target.alive || amount <= 0) return;
    target.shield = (target.shield || 0) + amount;
    events.push({ type: 'shield', targetId: target.id, amount: amount, vitals: vitalsOf([target.id]) });
  }

  function inflict(target, status, events, element) {
    if (!target || !target.alive) return;
    if ((target.statuses || []).indexOf(status) >= 0) return;
    target.statuses.push(status);
    target.statusRounds[status] = 2;
    events.push({ type: 'status', targetId: target.id, status: status, element: element, vitals: vitalsOf([target.id]) });
  }

  function triggerAdvantage(owner, c, targets, events) {
    var b = M.battle;
    targets = (targets || []).filter(function (target) { return target && target.alive; });
    if (!owner || owner.id !== b.advantageHolderId || !targets.length) return;
    var friendly = isFriendlyTarget(c.target);
    if (ADVANTAGE_ELEMENTS.indexOf(c.element) < 0) return;
    var text = riderTextFor(c);
    // The rider lands on the single worst-off resolved target, as the server does,
    // except where the printed wording says "target" of a multi-hit card.
    var focus = targets.slice().sort(function (a, d) {
      return (a.hp / Math.max(1, a.maxHp)) - (d.hp / Math.max(1, d.maxHp));
    })[0];
    var others = (owner.side === 'PLAYER' ? livingFoes() : livingAllies()).filter(function (u) {
      return targets.indexOf(u) < 0;
    });
    switch (c.element) {
      case 'FIRE':
        if (friendly) {
          targets.forEach(function (target) {
            target.attackBuff = (target.attackBuff || 0) + 1;
            events.push({ type: 'buff', kind: 'atk', amount: 1, targetIds: [target.id] });
          });
        } else {
          targets.forEach(function (target) { damage(target, 2, events, owner.id, c.element, BURN_FX); });
        }
        break;
      case 'EARTH':
        if (friendly) shieldUnit(focus, 4, events);
        else inflict(focus, 'SLOW', events, c.element);
        break;
      case 'WIND':
        if (friendly) {
          if (owner.side === 'PLAYER') b.actionPoints += 1;
        } else inflict(focus, 'SHOCK', events, c.element);
        break;
      case 'WATER':
        if (friendly) healUnit(focus, 3, events);
        else healUnit(owner, 2, events);
        break;
      case 'ICE':
        if (friendly) shieldUnit(focus, 3, events);
        else if ((focus.statuses || []).indexOf('SLOW') >= 0) inflict(focus, 'STUN', events, c.element);
        else inflict(focus, 'SLOW', events, c.element);
        break;
      case 'ELECTRIC':
        if (friendly) {
          if (owner.side === 'PLAYER') b.knight.charge = Math.min(b.knight.ultCost, b.knight.charge + 1);
        } else if (others[0]) damage(others[0], 2, events, owner.id, c.element, { origin: focus.id });
        break;
      case 'METAL':
        if (friendly) shieldUnit(focus, 5, events);
        else if ((focus.shield || 0) > 0) {
          focus.shield = Math.max(0, focus.shield - 4);
          events.push({ type: 'shield', targetId: focus.id, amount: 0, vitals: vitalsOf([focus.id]) });
        } else damage(focus, 1, events, owner.id, c.element, BURN_FX);
        break;
      case 'SHADOW':
        if (friendly) { healUnit(focus, 2, events); shieldUnit(focus, 2, events); }
        else { damage(focus, 2, events, owner.id, c.element, BURN_FX); healUnit(owner, 2, events); }
        break;
      case 'UNDEAD':
        if (focus.hp * 2 < focus.maxHp) {
          if (friendly) healUnit(focus, 3, events);
          else damage(focus, 3, events, owner.id, c.element, BURN_FX);
        }
        break;
      case 'PSYCHIC':
        if (friendly) {
          if (owner.side === 'PLAYER') drawTo(b._hand.length + 1);
        } else inflict(focus, 'SHOCK', events, c.element);
        break;
      default:
        return;
    }
    events.push({
      type: 'advantage-trigger', sourceId: owner.id, targetId: focus.id,
      element: c.element, friendly: friendly, text: text
    });
    if (text) logLine('Advantage — ' + text);
  }

  function playCard(cardId, targetId) {
    var b = M.battle;
    if (!b || b.phase !== 'PLAYER_INPUT') return;
    var i = -1;
    b._hand.forEach(function (c, n) { if (c.instanceId === cardId) i = n; });
    if (i < 0) return;
    var c = b._hand[i];
    if (b.actionPoints < c.actionCost) { M.error = 'Not enough AP for that card.'; return; }
    if (!canPlay(c)) {
      M.error = c.effect === 'EVOLVE' ? c.ownerName + ' must spend ' + EVOLVE_GAUGE + ' AP on its own cards first.' : c.ownerName + ' cannot act.';
      return;
    }
    b._hand.splice(i, 1);
    if (c.effect !== 'EVOLVE') b._discard.push(c);   // an Evolution card is used up
    b.actionPoints -= c.actionCost;
    if (String(c.ownerId).indexOf('knight-') === 0) {
      b.knight.charge = Math.min(b.knight.ultCost, b.knight.charge + 1);
    }
    flags.played++;

    var owner = findUnit(c.ownerId) || b.knight;
    if (owner && owner.hasEvolution && c.effect !== 'EVOLVE') {
      owner.apSpent = (owner.apSpent || 0) + c.actionCost;
      owner.evoGauge = Math.min(owner.apSpent, EVOLVE_GAUGE);
      owner.evoReady = owner.evoGauge >= EVOLVE_GAUGE;
    }
    var events = [{ type: 'card', sourceId: owner.id, name: c.name, element: c.element }];
    b.turnLog.push({
      round: b.roundNumber, actor: owner.name, card: c.name,
      cost: c.actionCost, text: owner.name + ' uses ' + c.name + '.'
    });

    if (c.effect === 'EVOLVE') {
      evolveUnit(owner, EVOLUTIONS[owner.sourceCardId], events);
    } else if (c.effect === 'DAMAGE') {
      var marks = c.target === 'ALL_ENEMIES' ? livingFoes() : [];
      if (!marks.length) {
        var foe = findUnit(targetId);
        if (!foe || !foe.alive || foe.side !== 'ENEMY') foe = livingFoes()[0];
        if (foe) marks = [foe];
      }
      marks.forEach(function (foe) {
        var power = c.value + (owner.attackBuff || 0);
        var ko = damage(foe, power, events, owner.id, c.element);
        logLine(owner.name + ' hits ' + foe.name + ' for ' + power + '.');
        if (ko) logLine(foe.name + ' is destroyed!');
        else applyStatus(foe, c, events);
      });
      triggerAdvantage(owner, c, marks, events);
    } else if (c.effect === 'HEAL') {
      var pool = c.target === 'ALLY_ALL' ? livingAllies() : [];
      if (!pool.length) {
        var ally = findUnit(targetId);
        if (!ally || !ally.alive || ally.side !== 'PLAYER') ally = livingAllies()[0];
        if (ally) pool = [ally];
      }
      pool.forEach(function (a) {
        a.hp = Math.min(a.maxHp, a.hp + c.value);
        events.push({ type: 'heal', targetId: a.id, amount: c.value, vitals: vitalsOf([a.id]) });
        logLine(a.name + ' recovers ' + c.value + ' HP.');
      });
      triggerAdvantage(owner, c, pool, events);
    } else if (c.effect === 'SHIELD') {
      var me = findUnit(c.ownerId) || livingAllies()[0];
      if (me) {
        me.shield = (me.shield || 0) + c.value;
        events.push({ type: 'shield', targetId: me.id, amount: c.value, vitals: vitalsOf([me.id]) });
        logLine(me.name + ' raises a ' + c.value + ' shield.');
      }
    } else if (c.effect === 'BUFF_ATK' || c.effect === 'BUFF_ATTACK') {
      var mark = findUnit(targetId);
      if (!mark || !mark.alive || mark.side !== 'PLAYER') mark = livingAllies()[0];
      if (mark) {
        mark.attackBuff += c.value;
        mark.attackBuffTimed = mark.attackBuff;
        mark.attackBuffRounds = c.durationRounds || 2;
        events.push({ type: 'buff', kind: 'atk', amount: c.value, targetIds: [mark.id], rounds: c.durationRounds || 2 });
        logLine(mark.name + ' hits for +' + c.value + '.');
        triggerAdvantage(owner, c, [mark], events);
      }
    } else if (c.effect === 'BUFF_SPD') {
      var sm = findUnit(targetId) || livingAllies()[0];
      if (sm) {
        sm.speedBuffTimed = c.value;
        sm.speedBuffRounds = c.durationRounds || 2;
        sm.effectiveSpeed = sm.speed + c.value;
        events.push({ type: 'buff', kind: 'spd', amount: c.value, targetIds: [sm.id], rounds: c.durationRounds || 2 });
      }
    }

    if (c.heals) healUnit(owner, c.heals, events);

    syncSpeeds();
    finishIfWon(events);
    syncPiles();
    // A real turn closes itself once nothing in hand can be paid for.
    if (b.phase === 'PLAYER_INPUT' && b.actionPoints <= 0 && !b.hand.some(function (h) { return h.playable; })) {
      endTurn(events);
      return;
    }
    b.events = events;
  }

  /**
   * What evolving does to the deck, as SiegeContentService does it: the cards
   * IN HAND turn into the new form's moves (upgradeHandCards), the new moves
   * join the deck (addNewStageCards), and cards in the other piles stay what
   * they were, upgrades included. Practice used to rewrite every pile, so a
   * card the player had paid to improve was gone for the whole fight. A card
   * keeps its instanceId so the DOM node it is animating survives the swap.
   */
  function swapCardsForEvolution(unit, evo) {
    var b = M.battle;
    var moves = (evo.moves && evo.moves.length) ? evo.moves : null;
    ['_draw', '_discard'].forEach(function (pile) {
      (b[pile] || []).forEach(function (c) { if (c && c.ownerId === unit.id) c.ownerName = evo.name; });
    });
    if (moves) b._draw = (b._draw || []).concat(deckCardsFor(unit.id, evo.name, moves, unit.id + '-evo'));
    ['_hand'].forEach(function (pile) {
      b[pile] = (b[pile] || []).map(function (c) {
        if (!c || c.ownerId !== unit.id || c.effect === 'EVOLVE') return c;
        if (!moves) {
          // No evolved moveset baked: at least stop the card claiming the
          // pre-evolution owner.
          c.ownerName = evo.name;
          return c;
        }
        var m = moves[cardSlotOf(c)] || moves[0];
        return {
          instanceId: c.instanceId, ownerId: unit.id, ownerName: evo.name,
          name: m.name, element: m.element, effect: m.effect, value: m.value,
          actionCost: m.actionCost, target: m.target, description: m.description,
          status: m.status, statusChance: m.statusChance, durationRounds: m.durationRounds, heals: c.heals
        };
      });
    });
    unit.cards = moves ? moves.slice() : unit.cards;
  }

  /** Deck cards are built one per move and tagged "<tag>-<i>", so the trailing
   *  index says which of its owner's moves a card came from. */
  function cardSlotOf(c) {
    var m = /-(\d+)$/.exec(String(c.instanceId || ''));
    return m ? Number(m[1]) : 0;
  }

  /** The next form, with SiegeContentService#evolve's arithmetic: never less max
   *  HP than before, and a heal of 30% of it. Not written back to M.party,
   *  because an evolution lasts one battle (clearBattleBuffs). */
  function evolveUnit(a, evo, events) {
    if (!a || !evo || a.evoStage > 0) return;
    var was = a.name;
    a.maxHp = Math.max(a.maxHp + 6, evo.hp);
    a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.3));
    a.name = evo.name;
    a.sourceCardId = evo.id;
    a.artUrl = evo.artUrl;
    a.speed = evo.speed;
    a.effectiveSpeed = evo.speed + (a.speedBuffTimed || 0);
    a.evoStage = 1;
    a.hasEvolution = false;
    a.evoGauge = 0;
    a.evoReady = false;
    a.evolvesTo = null;
    events.push({
      type: 'evolve', targetId: a.id, from: was, to: evo.name,
      element: a.element, vitals: vitalsOf([a.id])
    });
    ['_hand', '_draw', '_discard'].forEach(function (pile) {
      M.battle[pile] = M.battle[pile].filter(function (c) { return !(c.ownerId === a.id && c.effect === 'EVOLVE'); });
    });
    swapCardsForEvolution(a, evo);
    logLine(was + ' evolves into ' + evo.name + '!');
  }

  /* Squire Bob is a Marshal, so his Ultimate is Muster the Line: it evolves
   * Siegelings on the spot. The tutorial plays the real evolve event and takes
   * the evolved form's name, art, stats and cards, as a real run does. */
  function useUltimate() {
    var b = M.battle;
    if (!b || b.knight.charge < b.knight.ultCost) { M.error = 'The Ultimate is not charged yet.'; return; }
    b.knight.charge = 0;
    flags.ulted = true;
    var events = [{ type: 'ultimate', name: M.knight.ultimateName, element: M.knight.element }];
    var evolved = 0;
    livingAllies().forEach(function (a) {
      var evo = EVOLUTIONS[a.sourceCardId];
      if (!evo || evolved >= 2 || a.evoStage > 0) return;
      evolved++;
      evolveUnit(a, evo, events);
    });
    if (!evolved) {
      logLine(M.knight.name + ' calls the muster, but no Siegeling can evolve.');
    }
    syncSpeeds();
    finishIfWon(events);
    syncPiles();
    b.events = events;
  }

  function endTurn(sofar) {
    var b = M.battle;
    if (!b || b.phase !== 'PLAYER_INPUT') return;
    var events = sofar || [];
    b.knight.charge = Math.min(b.knight.ultCost, b.knight.charge + b.actionPoints);
    if (b.actionPoints > 0) {
      events.push({ type: 'apCharge', amount: b.actionPoints, total: b.knight.charge });
    }

    advanceAdvantage(events, 'PLAYER');

    livingFoes().forEach(function (f) {
      if (!f.intent || b.knight.hp <= 0) return;
      var mark = null;
      livingAllies().forEach(function (a) { if (a.position === f.intent.position) mark = a; });
      if (!mark) mark = livingAllies()[0];
      events.push({ type: 'enemyAct', sourceId: f.id, name: f.intent.name, element: f.element });
      if (mark) {
        damage(mark, f.intent.value, events, f.id, f.element);
        logLine(f.name + ' hits ' + mark.name + ' for ' + f.intent.value + '.');
        triggerAdvantage(f, {
          element: f.element, target: 'ENEMY_SINGLE'
        }, [mark], events);
      } else hitKnight(f.intent.value, events, f.name + '’s attack');
    });

    advanceAdvantage(events, 'ENEMY');

    // End-of-round damage-over-time on whatever is still standing.
    livingFoes().concat(livingAllies()).forEach(function (u) {
      ['BURN', 'POISON'].forEach(function (s) {
        if ((u.statuses || []).indexOf(s) < 0 || !u.alive) return;
        u.hp = Math.max(0, u.hp - 1);
        if (u.hp <= 0) u.alive = false;
        events.push({ type: s.toLowerCase(), targetId: u.id, amount: 1, vitals: vitalsOf([u.id]) });
        if (!u.alive && u.side === 'PLAYER') hitKnight(KNIGHT_KO, events, u.name);
      });
    });

    if (b.knight.hp <= 0) {
      b.phase = 'LOST';
      b.events = events;
      syncPiles();
      return;
    }
    if (!livingFoes().length) {
      finishIfWon(events);
      syncPiles();
      b.events = events;
      return;
    }

    b.roundNumber++;
    b.actionPoints = MAX_AP;
    b.knight.charge = Math.min(b.knight.ultCost, b.knight.charge + 1);   // the Knight steels
    // Round 2 always opens with a charged Ultimate: a tutorial that cannot
    // demonstrate the button is not teaching it. With the real accrual above a
    // player who banked their AP is already there; this only tops up one who
    // spent it all.
    if (b.roundNumber === 2 && !isBossNode() && b.knight.charge < b.knight.ultCost) {
      b.knight.charge = b.knight.ultCost;
    }
    b._discard = b._discard.concat(b._hand);
    b._hand = [];
    events.push({ type: 'discardHand' });
    drawTo(HAND_MAX);
    shuffleIntents();
    syncSpeeds();
    events.push({
      type: 'round', round: b.roundNumber, playerSpeed: b.playerSpeed,
      enemySpeed: b.enemySpeed, playerFirst: b.playerActsFirst
    });
    syncPiles();
    b.events = events;
  }

  var GATE_GOLD = 48, BOSS_GOLD = 120;

  function finishIfWon(events) {
    var b = M.battle;
    if (livingFoes().length) return;
    b.phase = 'WON';
    logLine(isBossNode() ? 'The Siegelord falls!' : 'The Ruined Gate is clear!');
    events.push({ type: 'loot', name: (isBossNode() ? BOSS_GOLD : GATE_GOLD) + ' gold recovered' });
  }

  /** Battle over → XP, a level-up pick, spoils, and a Siegeling asking to join. */
  function battleSpoils() {
    // Battle over: the party keeps its base form and carries the damage home,
    // exactly as clearBattleBuffs does — evolution does not survive the fight.
    if (M.battle) {
      M.battle.allies.forEach(function (a) {
        M.party.forEach(function (p) {
          if (p.id !== a.id) return;
          p.hp = Math.min(p.maxHp, a.hp);
          // Practice stands the fallen up at half HP; a real run leaves them down
          // until a camp revives them, which the last tip says.
          p.alive = true;
          if (!a.alive) p.hp = Math.ceil(p.maxHp / 2);
        });
      });
      M.knight.hp = M.battle.knight.hp;
    }
    M.battle = null;
    if (isBossNode()) {
      M.mercenary = null;
      M.gold += BOSS_GOLD;
      M.stats.goldEarned += BOSS_GOLD;
      M.stats.enemiesDefeated += 2;
      M.stats.nodesCleared += 1;
      M.stats.bossKills = 1;
      markCleared(M.currentNodeId);
      flags.bossWon = true;
      M.lastReward = '';
      return;
    }
    flags.won = true;
    M.gold += GATE_GOLD;
    M.stats.goldEarned += GATE_GOLD;
    M.stats.enemiesDefeated += 2;
    M.stats.nodesCleared += 1;
    markCleared(0);

    var lead = M.party[0];
    M.party.forEach(function (p) { p.xp += 30; });
    lead.level = 2;
    // No leveledThisBattle: its toast lay over the new teammate's name, and the
    // level has a screen of its own two taps later.
    lead.maxHp += 4;
    lead.hp = lead.maxHp;

    M.xpRecap = {
      totalAwarded: 60,
      // The same fields a real recap carries: without xpInLevel/xpSpan the
      // reward screen read "Max level", and without levelBefore "Lv ? → 2".
      units: M.party.map(function (p) {
        var up = p === lead;
        return {
          id: p.id, kind: 'SIEGELING', name: p.name, element: p.element,
          xpGained: 30, baseXp: 30, killBonus: 0, killCount: 0,
          xpBefore: p.xp - 30, xpAfter: p.xp,
          levelBefore: up ? p.level - 1 : p.level, levelAfter: p.level, leveledUp: up,
          xpInLevel: up ? 10 : 30, xpSpan: up ? 70 : (p.xpSpan || 40), xpToNext: up ? 60 : (p.xpSpan || 40) - 30
        };
      }),
      levelUps: [{ id: lead.id, name: lead.name, levelBefore: 1, levelAfter: 2 }]
    };

    var move = (lead.cards || [])[0] || { name: 'Strike', value: 5, actionCost: 0 };
    var move2 = (lead.cards || [])[1] || move;
    M.ampChoice = {
      unitId: lead.id, unitName: lead.name, element: lead.element,
      artUrl: lead.artUrl, level: 2, levelBefore: 1, hpGained: 4, maxHp: lead.maxHp,
      options: [
        { id: 'amp-power', moveName: move.name, kind: 'VALUE', label: '+2 power', element: lead.element, desc: move.name + ' hits harder every time you play it.', beforeValue: move.value, afterValue: move.value + 2, beforeCost: move.actionCost, afterCost: move.actionCost, riderValue: 0 },
        { id: 'amp-cost', moveName: move2.name, kind: move2.actionCost > 0 ? 'COST' : 'VALUE', label: move2.actionCost > 0 ? '−1 AP' : '+1 power', element: lead.element, desc: move2.name + (move2.actionCost > 0 ? ' costs less to play.' : ' does a little more.'), beforeValue: move2.value, afterValue: move2.value + (move2.actionCost > 0 ? 0 : 1), beforeCost: move2.actionCost, afterCost: Math.max(0, move2.actionCost - 1), riderValue: 0 },
        { id: 'amp-heal', moveName: move.name, kind: 'SWAP_HEAL', label: 'Heals on arrival', element: lead.element, desc: move.name + ' also heals ' + lead.name + ' for 2.', beforeValue: move.value, afterValue: move.value, beforeCost: move.actionCost, afterCost: move.actionCost, riderValue: 2 }
      ]
    };

    M.pendingRewards = [
      { id: 'rw-item', kind: 'ITEM', title: 'Emberheart Charm', desc: 'A Siegeling that wears it hits for 2 more, all run.', element: 'FIRE', artUrl: null, itemId: 'tut-charm', itemIcon: '🔥' },
      { id: 'rw-card', kind: 'CARD', title: 'Second ' + move.name, desc: 'A second copy of ' + move.name + ' for the deck.', element: lead.element, artUrl: null, cardEffect: 'DAMAGE', cardValue: move.value, cardCost: move.actionCost, cardTarget: 'ENEMY_SINGLE',
        cardFace: Object.assign({}, move, { ownerId: lead.id, ownerName: lead.name }) },
      { id: 'rw-heal', kind: 'UPGRADE', title: 'Warband Tonic', desc: 'Heal every Siegeling to full.', element: 'WATER', artUrl: null, itemIcon: '🧪' }
    ];

    var joiner = card('applehead');
    M.recruit = {
      id: joiner.id, name: joiner.name, element: joiner.element, stage: 2,
      hp: joiner.hp, speed: joiner.speed, moveCount: (joiner.moves || []).length,
      artUrl: joiner.artUrl || null
    };
    M.lastReward = 'Victory at the Ruined Gate — 48 gold.';
  }

  /** A lasting change to one of a Siegeling's moves. Every copy in the deck and
   *  the move on its sheet change together: practice used to announce these
   *  upgrades and then deal the old card. */
  function improveMove(ownerId, name, change) {
    function better(c) {
      if (c.name !== name) return c;
      var out = Object.assign({}, c);
      change(out);
      return out;
    }
    M.deckTemplates = M.deckTemplates.map(function (c) { return c.ownerId === ownerId ? better(c) : c; });
    M.party.forEach(function (p) { if (p.id === ownerId) p.cards = p.cards.map(better); });
  }
  function addPower(n) {
    return function (c) {
      if (c.description) c.description = c.description.replace(String(c.value), String(c.value + n));
      c.value += n;
    };
  }

  function claimRecruit() {
    var r = M.recruit;
    M.recruit = null;
    if (!r) return;
    var src = card(r.id);
    var joined = unitFrom(src, { id: 'ally-' + src.id, position: M.party.length });
    M.party.push(joined);
    M.deckTemplates = M.deckTemplates.concat(deckCardsFor(joined.id, joined.name, src.moves, 'j'));
    refreshDeckList();
    flags.claimed = true;
  }

  function markCleared(nodeId) {
    var n = nodeById(nodeId);
    if (n) n.cleared = true;
  }

  /** Reachability mirrors SiegeRun#reachableNodeIds: nothing is open mid-stop. */
  function refreshReachable() {
    var busy = M.battle || M.camp || M.cache || M.broker || M.smith || M.caravan ||
      M.event || M.rift || M.recruit || M.ampChoice || (M.pendingRewards && M.pendingRewards.length);
    var current = null;
    M.map.forEach(function (n) {
      n.current = n.id === M.currentNodeId;
      if (n.current) current = n;
    });
    var open = busy ? [] : (current ? current.next : [0]);
    M.map.forEach(function (n) { n.reachable = open.indexOf(n.id) >= 0 && !n.cleared; });
  }

  // ---- stops --------------------------------------------------------------

  function campOpt(id, kind, title, desc, cost, itm) {
    var o = {
      id: id, kind: kind, title: title, desc: desc, cost: cost, element: null,
      artUrl: null, used: false, affordable: true, templateIndex: -1
    };
    if (itm) o.item = itm;
    return o;
  }

  function openStop(nodeId) {
    M.currentNodeId = nodeId;
    var node = nodeById(nodeId);
    if (!node) return;
    M.lastReward = '';
    // Upgrades for sale here go to a Siegeling that will not evolve: evolving
    // swaps the cards in hand, and the boss fight opens with the Ultimate ready.
    var lead = M.party.filter(function (p) { return !EVOLUTIONS[p.sourceCardId]; })[0] || M.party[0];
    if (node.type === 'BATTLE') { startBattle(); return; }
    if (node.type === 'REST') {
      M.camp = {
        note: 'A banked fire, a trader, and a broker share the clearing.',
        options: [
          campOpt('camp-rest', 'REST', 'Rest by the fire', 'Heal your Siegelings and your Knight for 40% of their HP.', 0),
          campOpt('camp-upgrade', 'SHOP_UPGRADE', 'Whetstone', lead.name + "'s " + ((lead.cards || [])[0] || {}).name + ': +2 power.', 25),
          campOpt('camp-card', 'SHOP_CARD', 'Guard Stance', 'Add a 5-shield card to the deck.', 30)
        ]
      };
      return;
    }
    if (node.type === 'CARAVAN') {
      M.caravan = {
        options: [
          campOpt('cv-item', 'SHOP_ITEM', 'Ironbark Ward', 'Equip: +4 max HP for the run.', 35, item('tut-ward', 'Ironbark Ward', '🪵', 'HEALTH', 4, '+4 max HP', 'Field equipment.')),
          campOpt('cv-card', 'SHOP_CARD', 'Emberflask', 'FIRE · 8 damage · 2 AP.', 45),
          campOpt('cv-heal', 'SHOP_HEAL', 'Hot Rations', 'Heal the warband 8 HP each.', 20)
        ]
      };
      return;
    }
    if (node.type === 'BROKER') {
      var mercSrc = card('shellpack');
      var hireSrc = card('monkwatt');
      M.broker = {
        hireCost: 60, swapCost: 45, merc: false, mercUnderContract: !!M.mercenary, partyFull: M.party.length >= M.partyMax,
        offers: [
          {
            id: 'br-merc', kind: 'MERC', merc: true, cost: 40, name: mercSrc.name,
            element: mercSrc.element, artUrl: mercSrc.artUrl || null, used: false,
            hp: mercSrc.hp, speed: mercSrc.speed, evolves: !!mercSrc.evolves, moves: mercSrc.moves
          },
          {
            id: 'br-hire', kind: 'HIRE', merc: false, cost: 60, name: hireSrc.name,
            element: hireSrc.element, artUrl: hireSrc.artUrl || null, used: false,
            hp: hireSrc.hp, speed: hireSrc.speed, evolves: !!hireSrc.evolves, moves: hireSrc.moves
          }
        ]
      };
      return;
    }
    if (node.type === 'SMITH') {
      var seen = {};
      var cards = M.deckTemplates.filter(function (c) {
        var key = c.ownerId + c.name;
        if (seen[key] || String(c.ownerId).indexOf('knight-') === 0) return false;
        seen[key] = true;
        return true;
      });
      var lasting = cards.filter(function (c) { return c.ownerId === lead.id; });
      if (lasting.length) cards = lasting;
      M.smith = {
        options: cards.slice(0, 3).map(function (c, i) {
          var o = campOpt('sm-' + i, 'UPGRADE', 'Upgrade ' + c.name,
            c.name + ' → ' + c.name + '+ (' + c.name + ': +3 power)', 0);
          o.ownerId = c.ownerId;
          o.moveName = c.name;
          // The two card faces a real smith shows, so the card is named.
          var after = clone(c);
          addPower(3)(after);
          o.upgradeFrom = handCard(c, MAX_AP);
          o.upgradeTo = handCard(after, MAX_AP);
          return o;
        })
      };
      return;
    }
    if (node.type === 'TREASURE') {
      M.cache = { game: 'DIG', options: [], loot: 0, digs: 0, maxDigs: 4, bustChance: 15 };
      return;
    }
    if (node.type === 'RIFT') {
      M.rift = { open: true };
      return;
    }
    if (node.type === 'EVENT') {
      M.event = {
        title: 'The Standing Stone', icon: '🗿',
        prompt: 'A humming monolith offers a bargain: strength for blood, or coin for nothing.',
        // Action only, no outcome — the same payload the real server now sends,
        // so the tutorial teaches the rule it demonstrates.
        options: [
          campOpt('ev-power', 'EVENT_CHOICE', 'Touch the stone', '', 0),
          campOpt('ev-gold', 'EVENT_CHOICE', 'Pry loose a shard', '', 0),
          campOpt('ev-leave', 'EVENT_CHOICE', 'Leave it alone', '', 0)
        ]
      };
      return;
    }
    if (node.type === 'BOSS') startBattle();
  }

  function markOptionUsed(list, optionId) {
    var found = null;
    (list || []).forEach(function (o) { if (o.id === optionId) { o.used = true; found = o; } });
    return found;
  }
  function healParty(amount) {
    M.party.forEach(function (p) {
      if (!p.alive) return;
      p.hp = Math.min(p.maxHp, p.hp + amount);
    });
  }
  function restParty() {
    M.party.concat([M.knight]).forEach(function (p) {
      p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.4));
    });
  }
  function spend(cost) {
    M.gold = Math.max(0, M.gold - (cost || 0));
    ['camp', 'caravan', 'smith', 'event', 'cache'].forEach(function (k) {
      var stop = M[k];
      if (stop && stop.options) {
        stop.options.forEach(function (o) { o.affordable = M.gold >= (o.cost || 0); });
      }
    });
  }
  function clearStop(key) {
    M[key] = null;
    markCleared(M.currentNodeId);
    M.stats.nodesCleared++;
  }
  function addCard(c) {
    M.deckTemplates.push(c);
    refreshDeckList();
  }

  // ---- the fake server ----------------------------------------------------

  function respond(path, body) {
    body = body || {};
    M.error = null;
    handle(path, body);
    refreshReachable();
    var out = clone(M);
    if (M.error) out.error = M.error;
    if (M.battle) M.battle.events = [];   // events are delivered exactly once
    return Promise.resolve(out);
  }

  function handle(path, body) {
    var lead = M.party[0];
    switch (path) {
      case '/api/siege/node/enter':
        openStop(Number(body.nodeId));
        return;

      case '/api/siege/battle/play': playCard(body.cardId, body.targetId); return;
      case '/api/siege/battle/end-turn': endTurn(); return;
      case '/api/siege/battle/ultimate': useUltimate(); return;
      case '/api/siege/continue':
        // A lost practice fight is dealt again; the coach has just said that a
        // real run would have ended here.
        if (M.battle && M.battle.phase === 'LOST') startBattle(); else battleSpoils();
        return;
      case '/api/siege/recruit/ack': claimRecruit(); return;

      case '/api/siege/level/amp':
        if (M.ampChoice && body.optionId !== 'skip') {
          M.ampChoice.options.forEach(function (o) {
            if (o.id !== body.optionId) return;
            improveMove(M.ampChoice.unitId, o.moveName, function (c) {
              if (o.afterValue !== o.beforeValue) addPower(o.afterValue - o.beforeValue)(c);
              c.actionCost = o.afterCost;
              if (o.riderValue) c.heals = o.riderValue;
            });
          });
        }
        M.ampChoice = null;
        return;

      case '/api/siege/reward/choose': {
        var pick = null;
        (M.pendingRewards || []).forEach(function (r) { if (r.id === body.optionId) pick = r; });
        if (pick) {
          if (pick.kind === 'ITEM') {
            M.inventory.push(item('tut-charm', 'Emberheart Charm', '🔥', 'ATTACK', 2, '+2 attack', 'Run-long equipment for one Siegeling.'));
          } else if (pick.kind === 'CARD') {
            var base = (lead.cards || [])[0] || {};
            addCard({
              instanceId: 'rw-0', ownerId: lead.id, ownerName: lead.name,
              name: base.name || 'Strike', element: base.element || lead.element,
              effect: 'DAMAGE', value: base.value || 5, actionCost: base.actionCost || 0,
              target: 'ENEMY_SINGLE', description: base.description || 'Strike one foe.'
            });
          } else healParty(999);
          M.lastReward = pick.title + ' taken.';
          flags.rewarded = true;
        }
        M.pendingRewards = [];
        return;
      }

      case '/api/siege/camp/choose': {
        var copt = markOptionUsed(M.camp && M.camp.options, body.optionId);
        if (!copt) return;
        spend(copt.cost);
        if (copt.kind === 'REST') { restParty(); M.lastReward = 'The warband rests. Everyone heals 40%.'; }
        else if (copt.kind === 'SHOP_CARD') {
          addCard({
            instanceId: 'camp-0', ownerId: lead.id, ownerName: lead.name, name: 'Guard Stance',
            element: 'NEUTRAL', effect: 'SHIELD', value: 5, actionCost: 1, target: 'SELF',
            description: 'Gain 5 shield.'
          });
          M.lastReward = 'Guard Stance joins the deck.';
        } else {
          improveMove(lead.id, ((lead.cards || [])[0] || {}).name, addPower(2));
          M.lastReward = 'The whetstone bites. +2 power.';
        }
        flags.camped = true;
        return;
      }
      case '/api/siege/camp/leave': clearStop('camp'); return;

      case '/api/siege/caravan/buy': {
        var vopt = markOptionUsed(M.caravan && M.caravan.options, body.optionId);
        if (!vopt) return;
        spend(vopt.cost);
        if (vopt.kind === 'SHOP_ITEM') {
          M.inventory.push(item('tut-ward', 'Ironbark Ward', '🪵', 'HEALTH', 4, '+4 max HP', 'Field equipment.'));
          M.lastReward = 'Ironbark Ward stowed in the backpack.';
        } else if (vopt.kind === 'SHOP_CARD') {
          addCard({
            instanceId: 'cv-0', ownerId: lead.id, ownerName: lead.name, name: 'Emberflask',
            element: 'FIRE', effect: 'DAMAGE', value: 8, actionCost: 2, target: 'ENEMY_SINGLE',
            description: 'Strike one foe for 8.'
          });
          M.lastReward = 'Emberflask joins the deck.';
        } else { healParty(8); M.lastReward = 'Hot rations all round. +8 HP each.'; }
        flags.bought = true;
        return;
      }
      case '/api/siege/caravan/leave': clearStop('caravan'); return;

      case '/api/siege/broker/hire': {
        var offer = null;
        (M.broker.offers || []).forEach(function (o) { if (o.id === body.optionId) offer = o; });
        if (!offer) return;
        spend(offer.kind !== 'MERC' && body.replaceId ? M.broker.swapCost : offer.cost);
        offer.used = true;
        if (offer.kind !== 'MERC' && body.replaceId) {
          M.party = M.party.filter(function (p) {
            if (p.id !== body.replaceId) return true;
            if (p.item) M.inventory.push(p.item);
            return false;
          });
          M.party.forEach(function (p, n) { p.position = n; });
          M.deckTemplates = M.deckTemplates.filter(function (c) { return c.ownerId !== body.replaceId; });
        }
        var src = card(offer.kind === 'MERC' ? 'shellpack' : 'monkwatt');
        if (offer.kind === 'MERC') {
          M.broker.mercUnderContract = true;
          M.mercenary = unitFrom(src, { id: 'merc-' + src.id, position: 3 });
          M.mercenary.name = src.name + ' (Merc)';
          M.mercenary.merc = true;
          M.lastReward = src.name + ' rides with you for the next battle.';
        } else {
          var hired = unitFrom(src, { id: 'ally-' + src.id, position: M.party.length });
          M.party.push(hired);
          M.deckTemplates = M.deckTemplates.concat(deckCardsFor(hired.id, hired.name, src.moves, 'h'));
          refreshDeckList();
          M.lastReward = src.name + ' joins the warband.';
        }
        flags.rented = true;
        return;
      }
      case '/api/siege/broker/leave': clearStop('broker'); return;

      case '/api/siege/smith/choose': {
        var sopt = markOptionUsed(M.smith && M.smith.options, body.optionId);
        if (sopt) improveMove(sopt.ownerId, sopt.moveName, addPower(3));
        clearStop('smith');
        M.lastReward = sopt ? sopt.moveName + ' has 3 more power.' : 'A card was scrapped.';
        flags.smithed = true;
        return;
      }
      case '/api/siege/smith/leave': clearStop('smith'); return;

      case '/api/siege/cache/dig':
        M.cache.digs++;
        M.cache.loot += 22;
        M.cache.bustChance = Math.min(85, 15 + M.cache.digs * 20);
        M.lastReward = 'You pry loose another 22 gold. The shaft groans.';
        flags.dug++;
        return;
      case '/api/siege/cache/take':
        M.gold += M.cache.loot;
        M.stats.goldEarned += M.cache.loot;
        M.lastReward = 'Banked ' + M.cache.loot + ' gold.';
        clearStop('cache');
        return;
      case '/api/siege/cache/choose': clearStop('cache'); return;

      case '/api/siege/rift/cross': {
        // Deterministic destination so the lesson names a Land the banner will show.
        var frost = {
          id: 'ice', name: 'Frostveil', kind: 'ELEMENTAL', elements: ['ICE'],
          background: '/img/lands/ice.webp', feature: 'Frost Shelter', featureType: 'REST',
          terrain: 'Glacial cover', effect: 'ICE Siegelings start battles with +5 Shield.',
          encounters: 'Ice Siegelings turn up far more often as recruits, at brokers and as card prizes.',
          eventTitle: 'The Frozen Waystation'
        };
        M.land = frost;
        M.landHistory = (M.landHistory || []).concat([frost]);
        M.lastReward = 'The Rift closes. You stand in Frostveil.';
        flags.rifted = true;
        clearStop('rift');
        return;
      }
      case '/api/siege/rift/pass': {
        var stay = (M.land && M.land.name) || 'this Land';
        M.lastReward = 'You travel past the Rift. ' + stay + ' still holds.';
        flags.rifted = true;
        clearStop('rift');
        return;
      }

      case '/api/siege/event/choose': {
        flags.evented = true;
        var eopt = null;
        (M.event.options || []).forEach(function (o) { if (o.id === body.optionId) eopt = o; });
        if (eopt && eopt.id === 'ev-power') {
          M.party.forEach(function (p) { p.hp = Math.max(1, p.hp - 4); p.attackBuff += 1; });
          M.lastReward = 'The stone takes 4 HP from each Siegeling. They all hit for 1 more.';
        } else if (eopt && eopt.id === 'ev-gold') {
          M.gold += 30;
          M.stats.goldEarned += 30;
          M.lastReward = 'A shard of the monolith is worth 30 gold.';
        } else {
          M.lastReward = 'You leave the stone humming behind you.';
        }
        clearStop('event');
        return;
      }

      case '/api/siege/item/equip': {
        var eq = null, rest = [];
        M.inventory.forEach(function (it) { if (!eq && it.id === body.itemId) eq = it; else rest.push(it); });
        if (!eq) return;
        M.inventory = rest;
        M.party.forEach(function (p) {
          if (p.id !== body.memberId) return;
          if (p.item) M.inventory.push(p.item);
          p.item = eq;
          p.itemId = eq.id;
          if (eq.kind === 'ATTACK') p.attackBuff += eq.value;
          if (eq.kind === 'HEALTH') { p.maxHp += eq.value; p.hp += eq.value; }
        });
        flags.equipped = true;
        return;
      }
      case '/api/siege/item/unequip':
        M.party.forEach(function (p) {
          if (p.id !== body.memberId || !p.item) return;
          if (p.item.kind === 'ATTACK') p.attackBuff -= p.item.value;
          if (p.item.kind === 'HEALTH') { p.maxHp -= p.item.value; p.hp = Math.min(p.hp, p.maxHp); }
          M.inventory.push(p.item);
          p.item = null;
          p.itemId = null;
        });
        return;
      case '/api/siege/knight/use': {
        var target = null;
        M.party.forEach(function (p) { if (p.id === body.targetId) target = p; });
        if (M.battle) {
          M.battle.allies.forEach(function (a) { if (a.id === body.targetId) target = a; });
          if (M.battle.knight.id === body.targetId) target = M.battle.knight;
        }
        if (target) target.hp = Math.min(target.maxHp, target.hp + 6);
        M.knightBag = M.knightBag.filter(function (it) { return it.id !== body.itemId; });
        M.lastReward = 'Field Tonic used.';
        return;
      }

      case '/api/siege/result/ack': M.lastReward = ''; return;
      case '/api/siege/run/save': M.checkpoint = true; return;
      default: return;
    }
  }

  // ---- the coach script ---------------------------------------------------

  /* Which lane of a fork to teach next. The screen the player actually landed
   * on wins; when they clicked the tip through instead of travelling, fall back
   * to whichever lane the coach has not shown yet — routing on "did the action
   * happen" instead would loop forever on a click-through. */
  function lane1() {
    visited = window.TutorialCoach.visited();
    if (screenIs('campScreen')) return 'camp-a';
    if (screenIs('caravanScreen')) return 'caravan-a';
    return visited['camp-a'] ? 'caravan-a' : 'camp-a';
  }
  function lane2() {
    visited = window.TutorialCoach.visited();
    if (screenIs('brokerScreen')) return 'broker-a';
    if (screenIs('smithScreen')) return 'smith-a';
    return visited['broker-a'] ? 'smith-a' : 'broker-a';
  }
  function lane3() {
    visited = window.TutorialCoach.visited();
    if (screenIs('cacheScreen')) return 'cache-a';
    if (screenIs('riftScreen')) return 'rift-a';
    return visited['cache-a'] ? 'rift-a' : 'cache-a';
  }

  function knightName() { return M.knight.name; }

  /** The word the map prints under each kind of stop (adventure.js). */
  var STOP_WORD = { BATTLE: 'Battle', REST: 'Rest', CARAVAN: 'Caravan', BROKER: 'Broker', SMITH: 'Smith', TREASURE: 'Cache', RIFT: 'Rift', EVENT: 'Event', BOSS: 'Boss' };
  /** The stop open ahead, by the name on its card. */
  function openStopName() {
    var n = null;
    M.map.forEach(function (x) { if (x.reachable && !n) n = x; });
    return n ? 'the <b>' + STOP_WORD[n.type] + '</b> card' : 'the <b>open card</b>';
  }
  /** The walk to the next stop plays before its screen opens. The tap has landed
   *  by then, so the tip must not go on asking for it. */
  function travelling(there) {
    var fn = function () { return there(); };
    fn.met = function () { return onMap() && !M.map.some(function (n) { return n.reachable; }); };
    return fn;
  }
  function onMap() { return screenIs('mapScreen'); }
  function knightHp() {
    var k = (M.battle && M.battle.knight) || M.knight;
    return k.hp;
  }

  /* Every step is one idea and one tap. The chapters are honest: four parts,
   * and the last one ends in a boss fight the player has to win. */
  function buildSteps() {
    var k = M.knight;
    var P1 = 'Part 1 of 4 · First fight', P2 = 'Part 2 of 4 · Rest and shop',
      P3 = 'Part 3 of 4 · Better cards', P4 = 'Part 4 of 4 · Luck and the boss';
    return [
      { id: 'welcome', chapter: 'Siege practice', title: 'Reach the boss and beat it',
        body: '<b>' + esc(knightName()) + '</b> is your <b>SiegeKnight</b>. He leads a team of Siegelings, your <b>warband</b>, across a map of stops. Win fights, grow stronger, then beat the boss.' +
          '<span class="tut-p">If the Knight’s HP reaches <b>0</b>, the run is lost. This run is practice, so nothing is saved.</span>' },
      { id: 'map', chapter: P1, hint: function () { return travelHint('the <b>Battle</b> card'); }, title: 'Travel to the first stop',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: 'Each card is a stop. A <b>gold edge</b> means you can go there. You never walk back, and the boss waits at the far end. This first stop is a fight.',
        until: travelling(function () { return screenIs('battleScreen'); }) },

      // ---- the first fight -------------------------------------------------
      { id: 'intents', fight: true, chapter: P1, title: 'Beat every foe', target: '#enemyRow', highlight: ['#enemyRow', '#allyRow'],
        body: 'Foes stand on one side, your Siegelings on the other. Each foe shows its next attack, and a <b>▼</b> marks who it will hit. So you always know what is coming.' },
      { id: 'targeting', fight: true, chapter: P1, title: 'Play an attack', target: '#handRow', highlight: ['#handRow', '#enemyRow'],
        hint: function () { return fab() ? 'Drag an attack onto a foe, or tap it, tap a foe, then <b>Play</b>' : 'Drag an attack card <b>onto a foe</b>'; },
        body: 'Each card is a move of <b>one of your Siegelings</b>. That Siegeling makes the attack.',
        until: settled(function () { return flags.played > 0; }) },
      { id: 'ap', fight: true, chapter: P1, title: 'Action Points', target: '#apDisplay',
        body: 'You get <b>' + MAX_AP + ' AP</b> each turn. The number in a card’s corner is its AP cost. Play as many as you can pay for. AP you do <b>not</b> spend charges your Knight’s <b>Ultimate</b>.' },
      // FAB layout: the plate is gone; the Knight IS the FAB (HP on the left
      // of its ring, charge on the right) and its page sits in the battle menu.
      { id: 'passive', fight: true, chapter: P1, title: 'Keep your Knight alive',
        hint: function () {
          if (!fab()) return 'Tap your <b>SiegeKnight</b>';
          if (trayOpen('knightMenu', 'ult')) return 'Tap <b>Knight menu</b>, then <b>SiegeKnight</b>';
          return trayOpen('knightMenu', 'root') ? 'Tap <b>SiegeKnight</b>' : 'Tap your <b>Knight</b>, then <b>SiegeKnight</b>';
        },
        target: function () {
          if (!fab()) return '#knightPlate';
          if (trayOpen('knightMenu', 'ult')) return '#menuLeftBtn';   // where a full charge opens
          return trayOpen('knightMenu', 'root') ? '#menuLeftBtn' : '.sn-fab';
        },
        body: function () {
          return 'Your Knight has <b>' + knightHp() + ' HP</b>. Each time one of your Siegelings falls, he loses <b>' + KNIGHT_KO + '</b>. With no Siegelings left, foes hit <b>him</b>. At 0 HP the run ends.' +
            '<span class="tut-p">He has two powers. ' + (fab() ? 'Open his page to read them.' : 'Tap him to read them.') + '</span>';
        },
        until: function () { return !hidden('unitModal') || trayOpen('knightMenu', 'knight'); } },
      { id: 'passive-cards', fight: true, chapter: P1, title: 'His two powers',
        // Ring the effect cards, not the whole sheet: the sheet also lists his
        // own cards, and the lesson is about the two above them.
        target: function () { return trayOpen('knightMenu', 'knight') ? '#knightMenu .sfab-kblock' : '.um-effects'; },
        highlight: function () { return trayOpen('knightMenu', 'knight') ? ['#knightMenu .sfab-kblock'] : ['.um-effects']; },
        avoid: '#unitModalClose',
        hint: closeHint,
        body: function () {
          return '<b>' + esc(k.passiveName) + '</b> is the <b>passive</b>. It always works, for free.' +
            '<span class="tut-p"><b>' + esc(k.ultimateName) + '</b> is the <b>Ultimate</b>. It needs <b>' + ULT_COST + ' charge</b>, which builds up each turn. I will fill it next turn, so you can try it.</span>';
        },
        until: function () { return hidden('unitModal') && !trayOpen('knightMenu', 'knight'); } },
      { id: 'endturn', fight: true, chapter: P1, hint: 'Play more cards, or tap <b>End Turn</b>', title: 'End your turn', target: '#endTurnBtn',
        highlight: ['#handRow', '#enemyRow', '#endTurnBtn'],
        body: 'Play what you want, then tap <b>End Turn</b>. The foes make the attacks they showed you, and you get a new hand. At 0 AP with no free card, the turn ends by itself.',
        until: settled(function () { return M.battle && M.battle.roundNumber > 1; }) },
      // FAB layout: a ready Knight glows; its tap opens the Ultimate page with
      // Unleash on the right wing.
      { id: 'ultimate', fight: true, chapter: P1, title: 'Use the Ultimate',
        hint: function () {
          if (!fab()) return 'Tap <b>⚡ ULT!</b>';
          return trayOpen('knightMenu', 'ult') ? 'Tap <b>Unleash</b>' : 'Tap your glowing <b>Knight</b>, then <b>Unleash</b>';
        },
        target: function () {
          if (!fab()) return '#knightUltBtn';
          return trayOpen('knightMenu', 'ult') ? '#menuRightBtn' : '.sn-fab';
        },
        body: function () { return 'The charge is full. <b>' + esc(k.ultimateName) + '</b>: ' + esc(k.ultimateDesc || '') + ' Watch your Siegelings when you use it.'; },
        until: settled(function () { return flags.ulted; }),
        skipIf: function () { return !M.battle || M.battle.knight.charge < ULT_COST; } },
      { id: 'evolved', fight: true, chapter: P1, title: 'They evolved', target: '#allyRow',
        body: 'More HP, and <b>new cards</b> in your hand, <b>until this fight ends</b>. You can also evolve without the Ultimate: spend <b>' + EVOLVE_GAUGE +
          ' AP</b> on one Siegeling’s cards to fill its <b>🌟</b> gauge, then play its <b>Evolve</b> card.',
        skipIf: function () { return !flags.ulted; } },
      { id: 'speed', fight: true, chapter: P1, title: 'Speed and Advantage', target: '#speedTrack',
        body: '<b>Team Speed</b> adds up your Siegelings’ Speed. The faster team goes first each round.' +
          '<span class="tut-p">One Siegeling at a time holds <b>Advantage</b>, fastest to slowest. Its cards get a bonus, printed <b>on the card</b>. It passes on after that team’s turn, and foes can hold it too.</span>' },
      { id: 'finish', fight: true, chapter: P1, hint: 'Attack, <b>End Turn</b>, repeat until both foes fall', title: 'Finish the fight', nodim: true, target: '#handRow', highlight: ['#handRow', '#enemyRow'],
        body: 'Now you do it. Unlike in the Arena, <b>no element is weak</b> to another here, so hit whoever is the bigger threat.',
        until: settled(function () { return !M.battle || M.battle.phase === 'WON'; }) },
      { id: 'spoils', chapter: P1, hint: 'Tap <b>Claim Rewards</b>', title: 'You won the fight',
        target: function () { return fab() ? '#claimRewardsBtn' : '.battle-endactions .siege-btn.primary'; },
        body: 'Every win pays XP, gold and one reward you choose.',
        until: function () { return !screenIs('battleScreen'); } },

      { id: 'recruit', chapter: P1, hint: 'Tap <b>Claim</b>', title: 'A new teammate', target: '#gachaClaimBtn', avoid: ['#gachaName', '#gachaStats', '#gachaBanner'],
        highlight: ['#gachaName', '#gachaStats', '#gachaClaimBtn'],
        body: 'A Siegeling wants to join. It adds <b>its own cards</b> to your deck. If it falls in a fight, you cannot play its cards.',
        until: function () { return flags.claimed; },
        skipIf: function () { return !M.recruit && !flags.claimed; } },
      { id: 'levelup', chapter: P1, hint: 'Tap a card, then <b>Amplify</b>', title: 'Level up', target: '#ampPick > *',
        avoid: ['#ampGrid > *', '#ampConfirmBtn'],
        body: function () {
          var row = document.getElementById('ampGrid');
          return b(M.ampChoice && M.ampChoice.unitName) + ' is level 2. Choose <b>one of three</b> upgrades.' +
            (row && row.scrollWidth > row.clientWidth + 8 ? ' <b>Swipe</b> to see them all.' : '');
        },
        until: function () { return !M.ampChoice; },
        skipIf: function () { return !M.ampChoice; } },
      { id: 'reward', chapter: P1, hint: 'Tap the <b>Emberheart Charm</b>, then <b>Take</b>', title: 'Choose a reward', target: '#rewardPick > *',
        body: 'You get one of these. Take the <b>Emberheart Charm</b>: it is an item, and you will put it on a Siegeling soon.',
        until: function () { return flags.rewarded; },
        skipIf: function () { return !(M.pendingRewards && M.pendingRewards.length) && !flags.rewarded; } },

      // ---- first branch ----------------------------------------------------
      { id: 'land-open', chapter: P2, title: 'The Land you are in', target: '#mapLand', hint: 'Tap the <b>Land banner</b>',
        body: function () { return 'Every map belongs to a <b>Land</b>, and each Land has its own rule. This is <b>' + esc(M.land.name) + '</b>. Tap the banner to read it.'; },
        until: function () { return !hidden('landModal'); } },
      { id: 'land-rules', chapter: P2, hint: 'Tap <b>Close</b>', title: 'What the Land changes', target: '#landDetails .land-rule', avoid: '#landClose',
        // The first two boxes are the lesson; a card over the footnote is fine.
        highlight: ['#landDetails .land-rule:nth-of-type(1)', '#landDetails .land-rule:nth-of-type(2)'],
        body: '<b>Terrain</b> is a bonus in every fight here, for foes too. <b>Encounters</b> says who you will meet most.',
        until: function () { return hidden('landModal'); } },
      { id: 'branch-1', chapter: P2, hint: function () { return travelHint('<b>either</b> card'); }, title: 'Choose a road',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: 'The map splits, and you can only take one road. In this practice both roads hold the <b>same two stops</b>. In a real run they differ, and stops further ahead are <b>face down</b>. Choosing is the game.',
        until: travelling(function () { return screenIs('campScreen') || screenIs('caravanScreen'); }) },
      { id: 'branch-1-route', route: function () { return lane1(); } },

      { id: 'camp-a', chapter: P2, title: 'Camp: rest', live: true,
        hint: function () { return flags.camped ? 'Tap <b>Break Camp</b>' : 'Tap <b>Rest by the fire</b>'; },
        target: function () { return flags.camped ? '#campLeaveBtn' : '#campGrid'; },
        body: function () {
          return flags.camped ? 'Rested. You may still buy something here with gold. <b>Break Camp</b> when you are ready.'
            : '<b>Rest</b> is free, once per camp. It heals every standing Siegeling and your Knight for <b>40%</b> of their HP. Damage stays between fights, so camps matter.';
        },
        until: function () { return flags.camped && onMap(); }, next: 'stop-1-done' },

      { id: 'caravan-a', chapter: P2, title: 'Caravan: spend your gold', live: true,
        hint: function () { return flags.bought ? 'Tap <b>Move On</b>' : 'Buy the <b>Ironbark Ward</b>'; },
        target: function () { return flags.bought ? '#caravanLeaveBtn' : '#caravanGrid'; },
        body: function () {
          return flags.bought ? 'It is in your bag now. Buy more if you like, then <b>Move On</b>.'
            : 'You have <b>' + M.gold + ' gold</b>. Shops sell <b>items</b> for a Siegeling to wear, new <b>cards</b> for your deck, and healing. Buy the <b>Ironbark Ward</b>.';
        },
        until: function () { return flags.bought && onMap(); }, next: 'equip-a' },

      // FAB layout: the backpack is the Bag wing, and it closes on Close.
      { id: 'equip-a', chapter: P2, title: 'Put your items on',
        hint: function () { return fab() ? 'Tap <b>🎒 Bag</b>' : 'Tap <b>🎒 Items</b>'; },
        target: function () { return fab() ? '#sfabItemsBtn' : '#inventoryBtn'; },
        body: 'An item does nothing while it is in the bag. A Siegeling has to wear it.',
        until: function () { return !hidden('invOverlay'); }, next: 'equip-b' },
      { id: 'equip-b', chapter: P2, title: 'One item each', live: true,
        hint: function () { return onScreen('.inv-target-action') ? 'Tap <b>Equip</b> on a Siegeling' : !flags.equipped ? 'Tap an <b>item</b>' : fab() ? 'Tap <b>Close</b>' : 'Tap <b>✕</b> to close the bag'; },
        target: function () { return onScreen('.inv-target-action') ? '#invParty' : !flags.equipped ? '#invBag > *' : fab() && onScreen('#detailCloseBtn') ? '#detailCloseBtn' : '#invClose'; },
        highlight: function () { return !flags.equipped && !onScreen('.inv-target-action') ? '#invBag > *' : null; },
        avoid: ['.inv-target-action', '#invParty > *'],
        // Marked so that the bag scrolls to it: on a phone on its side it starts out of sight.
        recommend: function () { return onScreen('.inv-target-action') ? '.inv-target-action' : !flags.equipped ? '#invBag > *' : null; },
        body: function () {
          return flags.equipped ? (onScreen('.inv-target-action') ? 'Now <b>Equip</b> it on someone else.' : 'Done. Put the other item on too, or close the bag.')
            : 'Tap an item, then <b>Equip</b> on the Siegeling that should wear it. Each can wear <b>one</b>.';
        },
        until: function () { return flags.equipped && hidden('invOverlay'); }, next: 'stop-1-done' },

      { id: 'stop-1-done', route: function () {
        return (visited['camp-a'] && visited['caravan-a']) ? 'branch-2' : 'other-lane-1';
      } },
      { id: 'other-lane-1', chapter: P2, hint: function () { return travelHint(openStopName()); }, title: 'Keep going',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: function () { return 'Your road leads on to ' + openStopName() + '.'; },
        until: travelling(function () { return screenIs('campScreen') || screenIs('caravanScreen'); }),
        next: 'other-lane-1-route' },
      { id: 'other-lane-1-route', route: function () { return lane1(); } },

      // ---- second branch ---------------------------------------------------
      { id: 'branch-2', chapter: P3, hint: function () { return travelHint('<b>either</b> card'); }, title: 'Broker or smith',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: 'A <b>broker</b> trades Siegelings. A <b>smith</b> makes a card stronger. Your road visits both. Pick which comes first.',
        until: travelling(function () { return screenIs('brokerScreen') || screenIs('smithScreen'); }) },
      { id: 'branch-2-route', route: function () { return lane2(); } },

      { id: 'broker-a', chapter: P3, title: 'Broker: hire help', live: true,
        hint: function () { return flags.rented ? 'Tap <b>Move On</b>' : 'Tap <b>Rent</b>'; },
        target: function () { return flags.rented ? '#brokerLeaveBtn' : '#brokerGrid'; },
        body: function () {
          return flags.rented ? '<b>' + esc((M.mercenary || {}).name || 'Your new ally') + '</b> will fight beside you in your <b>next battle</b>. <b>Move On.</b>'
            : '<b>Rent</b> brings a Siegeling for your <b>next battle only</b>. <b>Swap</b> trades one of yours for a new one, for good. Your next battle is the boss, so <b>rent</b> one.';
        },
        until: function () { return flags.rented && onMap(); }, next: 'stop-2-done' },

      { id: 'smith-a', chapter: P3, hint: 'Pick a card to <b>upgrade</b>', title: 'Smith: upgrade a card', target: '#smithGrid',
        body: function () {
          var o = ((M.smith && M.smith.options) || [])[0], who = o && o.upgradeFrom && o.upgradeFrom.ownerName;
          return 'One card gets stronger, for free.' +
            (who ? ' ' + b(who) + ' never evolves, so it keeps its cards.' : '');
        },
        until: function () { return onMap(); }, next: 'stop-2-done' },

      { id: 'stop-2-done', route: function () {
        return (visited['broker-a'] && visited['smith-a']) ? 'branch-3' : 'other-lane-2';
      } },
      { id: 'other-lane-2', chapter: P3, hint: function () { return travelHint(openStopName()); }, title: 'Keep going',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: function () { return 'Next on this road: ' + openStopName() + '.'; },
        until: travelling(function () { return screenIs('brokerScreen') || screenIs('smithScreen'); }),
        next: 'other-lane-2-route' },
      { id: 'other-lane-2-route', route: function () { return lane2(); } },

      // ---- cache / rift fork -----------------------------------------------
      { id: 'branch-3', chapter: P4, hint: function () { return travelHint('<b>either</b> card'); }, title: 'Treasure or a Rift',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: 'A <b>cache</b> holds gold, if your luck lasts. A <b>Rift</b> leads to another Land. Your road visits both.',
        until: travelling(function () { return screenIs('cacheScreen') || screenIs('riftScreen'); }) },
      { id: 'branch-3-route', route: function () { return lane3(); } },

      { id: 'cache-a', chapter: P4, title: 'Cache: push your luck', live: true,
        hint: function () { return flags.dug ? 'Tap <b>Bank the Loot</b>' : 'Tap <b>Dig Deeper</b>'; },
        target: function () { return flags.dug ? '#cacheTakeBtn' : '#cacheDigBtn'; },
        avoid: ['.cache-risk', '#cacheLoot', '#cacheDigBtn', '#cacheTakeBtn'],
        body: function () {
          return flags.dug ? 'You have <b>' + ((M.cache && M.cache.loot) || 0) + ' gold</b> here, but it is not yours until you bank it. <b>Bank the Loot</b> now.'
            : 'Every dig finds gold and raises the chance of a <b>collapse</b>. A collapse takes all the gold in this cache. Dig once.';
        },
        until: function () { return flags.dug > 0 && onMap(); }, next: 'stop-3-done' },

      { id: 'rift-a', chapter: P4, hint: 'Tap <b>Step through the Rift</b>', title: 'Rift: change the Land', target: '#riftCrossBtn', avoid: '#riftPassBtn',
        body: 'A Rift takes you to a <b>random</b> Land with other rules. You may also <b>travel past</b> it. Step through this one: it leads to <b>Frostveil</b>.',
        until: function () { return onMap() && flags.rifted; }, next: 'stop-3-done' },

      { id: 'stop-3-done', route: function () {
        return (visited['cache-a'] && visited['rift-a']) ? 'event-a' : 'other-lane-3';
      } },
      { id: 'other-lane-3', chapter: P4, hint: function () { return travelHint(openStopName()); }, title: 'Keep going',
        target: travelTarget('.map-node-g.reachable'), highlight: TRAVEL_LIT,
        body: function () { return 'Next on this road: ' + openStopName() + '.'; },
        until: travelling(function () { return screenIs('cacheScreen') || screenIs('riftScreen'); }),
        next: 'other-lane-3-route' },
      { id: 'other-lane-3-route', route: function () { return lane3(); } },

      // ---- the shared tail --------------------------------------------------
      { id: 'event-a', chapter: P4, title: 'An event', live: true,
        hint: function () { return screenIs('eventScreen') ? 'Choose an <b>option</b>' : travelHint('the <b>Event</b> card'); },
        target: function () { return screenIs('eventScreen') ? '#eventChoices' : travelTarget('.map-node-g.reachable')(); },
        highlight: function () { return screenIs('eventScreen') ? '#eventScreen .location-copy' : TRAVEL_LIT; },
        // The tip says to read it, so neither the tip nor its folded line may lie on it.
        avoid: ['#eventScreen .location-copy', '#eventChoices button'],
        body: function () {
          return screenIs('eventScreen')
            ? 'Read the story, then choose. The result is never shown first. Leaving is always safe.'
            : 'The roads meet again here. An <b>event</b> is a short story with a choice.';
        },
        until: travelling(function () { return flags.evented && onMap(); }) },

      { id: 'boss', chapter: P4, title: 'Fight the boss', hint: function () { return travelHint('the <b>Boss</b> card'); },
        target: travelTarget('.map-node-g.type-BOSS'), highlight: TRAVEL_LIT,
        body: function () {
          return 'Everything you gained was for this. Your warband has <b>' + M.party.length + ' Siegelings</b>' + (M.mercenary ? ' and a rented ally' : '') +
            ', and your Knight has <b>' + M.knight.hp + ' HP</b>. Beat the boss to win.';
        },
        until: travelling(function () { return screenIs('battleScreen') || flags.bossWon; }) },
      { id: 'boss-fight', chapter: P4, title: 'Beat the boss on your own', target: '#enemyRow',
        body: 'I will stay quiet now. Watch who the boss aims at. Your Knight glows, so the <b>Ultimate</b> is ready: it heals and evolves, but swaps those Siegelings’ cards in your hand. Play your upgraded ones first.',
        skipIf: function () { return !M.battle; } },
      { id: 'boss-play', quiet: true, avoid: ['#speedTrack', '#allyRow', '#enemyRow'], title: 'Beat the boss', hint: function () { return 'Boss fight · your Knight has <b>' + knightHp() + ' HP</b>'; },
        skipIf: function () { return !M.battle; },
        until: settled(function () { return flags.bossWon || !M.battle || M.battle.phase === 'WON'; }) },
      { id: 'boss-spoils', chapter: P4, hint: function () { return 'Tap <b>' + claimWord() + '</b>'; }, title: 'The boss is down!',
        target: function () { return fab() ? '#claimRewardsBtn' : '.battle-endactions .siege-btn.primary'; },
        body: 'You won the hardest fight on the map.',
        until: function () { return !screenIs('battleScreen'); },
        skipIf: function () { return !M.battle; } },
      { id: 'done', chapter: 'Siege practice complete', title: 'You won the run!', finish: true, finale: true,
        body: 'That was a whole Siege map. In a real run:' +
          '<ul class="tut-recap">' +
          '<li>You beat <b>three bosses</b>, one map each, to win.</li>' +
          '<li>Your Knight at 0 HP ends the run. Guard your Siegelings to guard him.</li>' +
          '<li>A fallen Siegeling stays down until you pay a camp to revive it.</li>' +
          '<li>Most stops are <b>face down</b>. The <b>lantern</b> button on the map shows some early.</li>' +
          '<li>Win, and you keep the team you built.</li></ul>' }
    ];
  }

  function b(name) { return name ? '<b>' + esc(name) + '</b>' : 'Your Siegeling'; }
  function claimWord() {
    var n = document.querySelector(fab() ? '#claimRewardsBtn' : '.battle-endactions .siege-btn.primary');
    return esc(String((n && n.textContent) || 'Claim Rewards').trim());
  }

  /** Fight steps are over once the fight is; a fast win must not leave a tip
   *  about AP pointing at the reward screen. */
  function overtaken(id) {
    var s = STEPS && STEPS.filter(function (x) { return x.id === id; })[0];
    if (!s || !s.fight) return null;
    if (!M.battle && flags.won) return 'recruit';
    return M.battle && M.battle.phase === 'WON' ? 'spoils' : null;
  }

  // ---- the finale's first-time reward -------------------------------------

  // The first-time purse is claimed once per arrival at the finale, not once per
  // repaint: position() and the resize tick both re-render this card.
  var rewardClaim = null;

  /** Fills the finale's reward strip. Never blocks the player: any failure just
   *  reports that the purse is still claimable, since the flag is server-side. */
  function claimFinaleReward(box0, reposition) {
    if (!rewardClaim) {
      rewardClaim = (window.SiegeClient && window.SiegeClient.claimTutorialReward)
        ? window.SiegeClient.claimTutorialReward()
        : Promise.resolve({ claimed: false, already: false });
    }
    rewardClaim.then(function (r) {
      var box = box0 || document.getElementById('tutReward');
      if (!box) return;
      if (r && r.claimed) {
        box.className = 'tut-reward is-claimed';
        box.innerHTML = '<b>First-time reward</b> 🪙 ' + (r.gold || 0) + ' Siegecoins &nbsp;·&nbsp; 🔮 '
          + (r.remnants || 0) + ' Remnants';
      } else if (r && r.already) {
        box.className = 'tut-reward is-claimed';
        box.innerHTML = '<b>First-time reward</b> already claimed on this account.';
      } else {
        box.className = 'tut-reward';
        box.innerHTML = 'Sign in to claim the first-time reward — it stays available.';
      }
      if (reposition) reposition();
    });
  }

  /** The panel that interrupts every stop. The first time it is explained; after
   *  that it has its own Continue button and the coach gets out of the way. */
  function eventDetour() {
    if (M && M.battle && M.battle.phase === 'LOST' && screenIs('battleScreen')) {
      // The blows that lost it are still landing; a tap now would do nothing.
      if (window.SiegeClient && window.SiegeClient.presentationBusy()) return null;
      return {
        title: 'Your Knight fell', kicker: 'Defeat',
        body: 'In a real run, <b>the run ends here</b>. This is practice, so you get the fight again. Hit the foe that aims at your weakest Siegeling first.',
        target: function () { return fab() ? '#claimRewardsBtn' : '.battle-endactions .siege-btn.primary'; }
      };
    }
    if (!screenIs('interactionResultScreen')) return null;
    if (flags.outcomeAt == null) flags.outcomeAt = M.currentNodeId;
    if (flags.outcomeAt !== M.currentNodeId) return { quiet: true, hint: 'Tap <b>Continue</b>', target: '#interactionResultBtn' };
    return {
      title: 'What you got', kicker: 'Result',
      body: 'Every stop ends with this panel. It says what changed.',
      target: '#interactionResultBtn', avoid: ['#interactionResultTitle', '#interactionResultText']
    };
  }

  /** The regions a player taps to actually play, which a read hint should clear.
   *  The arena counts: a card is played by dragging it ONTO a sprite, so a hint
   *  lying across the foe line blocks the drop itself. */
  var PLAY_AREAS = ['#handRow', '#enemyRow', '#allyRow', '#campGrid', '#smithGrid',
    '#caravanGrid', '#brokerGrid', '#rewardPick', '#ampPick', '#xpRecap', '#eventChoices',
    '#riftChoices', '#tableGrid', '#invBag', '#cacheOptions'];

  // ---- lifecycle ----------------------------------------------------------

  function start() {
    if (ACTIVE) return;
    ACTIVE = true;
    M = buildModel();
    flags = {
      played: 0, dug: 0, ulted: false, claimed: false, rewarded: false, camped: false,
      bought: false, equipped: false, rented: false, smithed: false, rifted: false, evented: false,
      won: false, bossWon: false, outcomeAt: null
    };
    visited = {};
    rewardClaim = null;   // a second run must re-ask the server, not replay the first answer
    refreshReachable();
    if (window.SiegeClient) window.SiegeClient.applyRun(clone(M));
    STEPS = buildSteps();
    window.TutorialCoach.start({
      steps: STEPS,
      playAreas: PLAY_AREAS,
      // The shield dock (wings + FAB) is the floor the tip card stays above.
      floor: ['.sn-dock:not([hidden])'],
      busy: function () { return !!(window.SiegeClient && window.SiegeClient.presentationBusy && window.SiegeClient.presentationBusy()); },
      jump: overtaken,
      leaveLabel: 'Leave practice',
      leaveNote: 'You can hide the tips and keep playing, and a <b>Resume tutorial</b> button brings them back. Leaving ends this practice run.',
      detour: eventDetour,
      onDetourContinue: function () {
        var sel = M && M.battle && M.battle.phase === 'LOST'
          ? (fab() ? '#claimRewardsBtn' : '.battle-endactions .siege-btn.primary') : '#interactionResultBtn';
        var cont = document.querySelector(sel);
        if (cont) cont.click();
      },
      onFinale: claimFinaleReward,
      onStop: finish,
      bodyClass: 'siege-tutorial'
    });
  }

  /** Called when the coach ends, however it ended. */
  function finish() {
    if (!ACTIVE) return;
    ACTIVE = false;
    M = null;
    if (window.SiegeClient) window.SiegeClient.exitTutorial();
  }

  function stop() {
    if (!ACTIVE) return;
    // Ending the coach calls finish() back, which is what tears the run down.
    if (window.TutorialCoach.active()) window.TutorialCoach.stop();
    else finish();
  }

  window.SiegeTutorial = {
    start: start,
    stop: stop,
    active: function () { return ACTIVE; },
    respond: function (path, body) {
      // run/abandon means "get me out" — hand the session back to the real API.
      if (path === '/api/siege/run/abandon') { stop(); return Promise.resolve({}); }
      return respond(path, body);
    }
  };
})();
