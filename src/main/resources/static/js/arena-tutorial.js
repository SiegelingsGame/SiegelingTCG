/* Arena — guided Tutorial Match coach.
 *
 * The Siege tutorial simulates its expedition; this one does not, and does not
 * need to. The Arena tutorial match is already pinned server-side — Squire Bob
 * with Ashen Roots against a fixed Ice Training Dummy, the player always first,
 * the partner on the standard 50 HP — so every run deals the same board and
 * the script can simply FOLLOW the real match. Nothing here fakes a response or
 * writes into game state: each step names what to touch and waits for the live
 * `gameState` to show the player did it.
 *
 * That is also why the steps are written as predicates over state rather than
 * as a fixed sequence of taps. A player who places on a different cell, casts a
 * different Strategy, or takes an extra round to finish the Dummy still walks
 * the same lesson list — the coach waits for the *kind* of thing to happen, not
 * for one exact move.
 *
 * The overlay itself is coach.js, shared with Siege.
 *
 * ES5-flavoured to match game.js's older half and siege-tutorial.js.
 */
(function () {
  'use strict';

  var ACTIVE = false;
  /** Latched observations a single state snapshot cannot show, such as "round
   *  one's battle has been fought". */
  var seen = null;
  var watchRaf = 0;

  /** game.js declares its state with `let`, which in a classic script is
   *  script-scoped and never lands on window — so it hands us a reader instead
   *  of us reaching for a global that would always read undefined. */
  function bridge() { return window.ArenaTutorialBridge || null; }
  function gs() { var b = bridge(); return b ? b.state() : null; }
  function phase() { var g = gs(); return g ? g.currentPhase : null; }
  function myTurn() { var g = gs(); return !!g && g.activeSide === 'PLAYER'; }
  function turn() { var g = gs(); return g ? (g.turnNumber || 0) : 0; }

  function boardCount(board) {
    var n = 0;
    (board || []).forEach(function (row) {
      (row || []).forEach(function (c) { if (c) n++; });
    });
    return n;
  }

  /** firstOf, but null rather than the last entry when nothing is on screen —
   *  a step that must SKIP when its subject is absent cannot be handed a
   *  fallback selector that always resolves. */
  function firstOf2(list) {
    for (var i = 0; i < list.length; i++) { if (visible(list[i])) return list[i]; }
    return null;
  }

  /** Any full-screen ability/affliction modal. Like the drawer, it is meant to
   *  cover the hand, so the shade-lift has to stay out of its way. */
  function trainerOverlayOpen() {
    return visible('.trainer-ability-overlay:not(.hidden)');
  }

  /** Any menu, tray or sheet over the match. `:not(.hidden)` rather than
   *  `.visible`, so a tray still sliding shut counts. */
  function menuOpen() {
    return fabMenuOpen() || peekOpen() || trainerOverlayOpen() ||
      document.body.classList.contains('arena-fab-tray-open') ||
      visible('.drawer:not(.hidden)') || visible('#mobileStatSheet.is-open') || visible('#cardInspector:not(.hidden)');
  }
  function knightTrayOpen() { return visible('#drawerKnight:not(.hidden)') || trainerOverlayOpen(); }
  /** ...and the step is about something else. A card preview is part of playing
   *  the card, so its tip stays; so do the Knight's and the summary's lessons. */
  function menuInTheWay(s) {
    if (!menuOpen() || !s || s.finish) return false;
    if (knightTrayOpen()) return !/-knight$/.test(s.id);
    if (visible('#drawerSelected:not(.hidden)')) return false;
    return !(s.id === 't2-peek' && peekOpen());
  }

  /** True while the mulligan's redraw reveal is still playing. The server ends
   *  the MULLIGAN phase the moment the redraw lands, so any step that waits on
   *  the phase alone would open on top of the cards turning over. */
  function revealingMulligan() {
    var b = bridge();
    try { return !!(b && b.mulliganRevealing && b.mulliganRevealing()); } catch (e) { return false; }
  }

  /** Combos not spent yet: each counts as 1 of every element in it, 1 in the total. */
  function openCombos(side) { return (side && (side.spendableComboPoints || side.comboPoints)) || []; }
  function comboCredit(side, element) {
    var want = String(element).toUpperCase();
    return openCombos(side).filter(function (p) {
      return (p.elements || []).some(function (e) { return String(e).toUpperCase() === want; });
    }).length;
  }

  /** What one element can pay: its `<element>Energy` field and the combos holding it. */
  function poolFor(element) {
    var g = gs();
    if (!g || !g.player || !element) return 0;
    return (Number(g.player[String(element).toLowerCase() + 'Energy']) || 0) + comboCredit(g.player, element);
  }

  /**
   * A Siegeling this Setup could actually put on the board: a BASE form (an
   * evolution needs its precursor on the board and has its own lesson),
   * affordable from the pool, with room under the five-per-side cap. The
   * "use your remaining action" lesson has to release on this rather than on
   * the action counter alone — actions can remain with nothing legal left to
   * spend them on, which held the tip open on a hand of one Deception and one
   * evolution and stalled the chapter.
   */
  function placeableSieglingInHand() {
    if (mine() >= 5) return null;
    return hand().filter(function (c) {
      if (!c || c.type !== 'SIEGLING' || c.evolvesFromId) return false;
      var cost = Number(c.costAmount) || 0;
      return cost <= 0 || poolFor(c.costElement) >= cost;
    })[0] || null;
  }

  /** True while action-queue playback is still showing an effect that already
   *  landed in state — damage numbers, knockouts, Siege damage. A step whose
   *  lesson is "watch what that did" has to outlast the animation, not the
   *  state diff that started it. */
  function presentationBusy() {
    var q = window.SieglingsActionQueue;
    try { return !!(q && q.isPresentationBusy && q.isPresentationBusy()); } catch (e) { return false; }
  }

  /** The versus splash covers the whole page, tips included. */
  function splashUp() {
    var gate = window.SieglingsLoadingGate;
    try { return !!(gate && gate.isVisible && gate.isVisible()); } catch (e) { return false; }
  }

  /** A step whose tap has landed waits for the screen to finish showing it. The
   *  coach reads `met` and stops asking in the meantime. */
  function played(landed) {
    var fn = function () { return (landed() && !presentationBusy()) || !mySetup(); };
    fn.met = landed;
    return fn;
  }

  function mine() { var g = gs(); return g ? boardCount(g.playerBoard) : 0; }
  function theirs() { var g = gs(); return g ? boardCount(g.enemyBoard) : 0; }

  function hand() { var g = gs(); return (g && g.player && g.player.hand) || []; }
  function selectedType() {
    var b = bridge();
    var card = b ? b.selected() : null;
    return card ? card.type : null;
  }

  /** The player put the card back. Placing one clears the selection too, a beat
   *  before the server answers, so a drop only counts once it has lasted. */
  var droppedAt = 0;
  function putBack() {
    if (selectedType() === 'SIEGLING') { droppedAt = 0; return false; }
    if (!droppedAt) droppedAt = Date.now();
    return Date.now() - droppedAt > 2500;
  }

  var ENERGY_KEYS = ['fire', 'earth', 'wind', 'water', 'ice', 'shadow', 'poison', 'electric', 'metal', 'psychic', 'light', 'undead'];

  function playerEnergyTotal() {
    var g = gs();
    if (!g || !g.player) return 0;
    var total = 0;
    ENERGY_KEYS.forEach(function (key) {
      total += Number(g.player[key + 'Energy'] || 0);
    });
    return total + openCombos(g.player).length;
  }

  function comboCount() {
    var g = gs();
    return g && g.player && g.player.comboPoints ? g.player.comboPoints.length : 0;
  }
  /** offsetParent is null for a position:fixed element, and the action bar and
   *  hand fan are both fixed on a phone — so measure rects instead. */
  function visible(sel) {
    var n = null;
    try { n = document.querySelector(sel); } catch (e) { return false; }
    return !!n && !!n.getClientRects && n.getClientRects().length > 0;
  }

  /**
   * A step's target may not exist yet (the legal cells only light up once a
   * Siegeling is selected). Falling back keeps the ring on something real
   * instead of dropping it to the centre of the screen mid-lesson.
   */
  function firstOf(list) {
    for (var i = 0; i < list.length; i++) { if (visible(list[i])) return list[i]; }
    return list[list.length - 1];
  }

  /** The phone collapses the action bar to a single button whose label changes
   *  with the phase, so #btnEndTurn — a desktop-only control — points at nothing
   *  there. Always ring whichever action button is actually on screen. */
  function actionBtn() {
    return firstOf(['#btnEndTurn', '#btnDraw']);
  }

  /* In a match the HUD docks on the SiegeKnight FAB (game.js
   * ensureArenaFabHosts): Knight and Draw/End Turn ride its wings, the action
   * badge rides the button itself, and Card View, Battle View, Log, Energy,
   * Hints, Speed and Mute move into the options fan the Knight opens. Those
   * buttons are hidden until the fan is up, so a step about one of them names
   * the Knight first and the button once it is on screen. */
  var FAB = '.sn-fab';
  function fabMenuOpen() { return document.body.classList.contains('arena-fab-menu-open'); }
  /** While a FAB tray (the Knight, a card preview, Energy…) or the options fan
   *  is up, the wings belong to it and End Turn is parked out of sight. The way
   *  back is Cancel on the left wing when the tray offers an action, otherwise
   *  Close on the right. */
  function dockCloser() {
    if (!document.body.classList.contains('arena-fab-tray-open') && !fabMenuOpen()) return null;
    var quit = document.getElementById('arenaFabQuit');
    if (quit && /cancel/i.test(quit.textContent || '') && visible('#arenaFabQuit')) return '#arenaFabQuit';
    return visible('#arenaFabClose') ? '#arenaFabClose' : null;
  }
  function dockCloserLabel() {
    var sel = dockCloser();
    var n = sel && document.querySelector(sel);
    return n ? String(n.textContent || '').trim() : '';
  }
  /** End Turn, or the wing that closes whatever tray is covering it. */
  function endTurnTarget() { return dockCloser() || actionBtn(); }
  function endTurnHint() {
    var close = dockCloserLabel();
    return close ? 'Tap <b>' + esc(close) + '</b>, then <b>End Turn</b>' : 'Tap <b>End Turn</b>';
  }

  // ---- recommending the opening cell ---------------------------------------

  /**
   * How many of `card`'s notches would reach a perimeter socket from cell (r,c).
   *
   * Mirrors PlacementService.resolveExternalSocketKey for the player's side:
   * a LEFT notch in column 0, a RIGHT notch in column 2, a BOTTOM notch in
   * row 0. Diagonals never reach a socket, and a NEUTRAL notch opens no call
   * well (EnergyService.collectExternalSocketTouches skips it). This is the
   * frontend half of a server rule, so it has to stay in step with both.
   */
  function socketScore(card, r, c) {
    var notches = (card && card.notches) || [];
    var n = 0;
    notches.forEach(function (notch) {
      if (!notch || notch.element === 'NEUTRAL') return;
      var d = notch.direction;
      if ((d === 'LEFT' && c === 0) || (d === 'RIGHT' && c === 2) || (d === 'BOTTOM' && r === 0)) n++;
    });
    return n;
  }

  /**
   * The cell the coach rings for the opening placement: whichever legal cell
   * earns the selected card the most socket energy. Ringing the first legal
   * cell taught nothing — the opening play IS "reach a socket", because with
   * no neighbours to link to, a socket is the only energy on offer.
   * Falls back to the legal set, then the grid, when nothing scores.
   */
  function recommendedCell() {
    var b = bridge();
    var card = b && b.selected ? b.selected() : null;
    var cells = (b && b.legalPlacements) ? (b.legalPlacements() || []) : [];
    var best = null, bestScore = 0;
    cells.forEach(function (p) {
      var r = p[0], c = p[1];
      var score = socketScore(card, r, c);
      if (score > bestScore) { bestScore = score; best = p; }
    });
    if (!best) return firstOf(['#playerGrid .board-cell.legal', '#playerGrid']);
    var sel = '#playerGrid .board-cell[data-row="' + best[0] + '"][data-col="' + best[1] + '"]';
    return visible(sel) ? sel : firstOf(['#playerGrid .board-cell.legal', '#playerGrid']);
  }

  /**
   * The legal cell where the SELECTED card would actually connect: one of its
   * notches and a neighbour's facing each other. Round two's lesson is "point
   * them at each other", and ringing every legal cell left the player to work
   * out which one of three actually makes the link — so the coach names it.
   *
   * Same-element pairs score above mixed ones, because the lesson that follows
   * this placement is the same-element link; a mixed pair still connects, so it
   * is taken when nothing matches. Returns null when no legal cell links at all,
   * which leaves the broad legal-cell spotlight as the only guidance rather than
   * pointing confidently at a cell that would teach nothing.
   *
   * Same adjacency rule as forEachPlayerLink, one board deeper: that walks links
   * that EXIST, this scores links a placement WOULD make.
   */
  function linkCell() {
    var b = bridge();
    var card = b && b.selected ? b.selected() : null;
    var cells = (b && b.legalPlacements) ? (b.legalPlacements() || []) : [];
    var g = gs();
    var board = (g && g.playerBoard) || [];
    if (!card || !cells.length) return null;
    var best = null, bestScore = 0;
    cells.forEach(function (p) {
      var r = p[0], c = p[1], score = 0;
      (card.notches || []).forEach(function (notch) {
        if (!notch || !notch.direction) return;
        var d = playerDelta(notch.direction);
        var nr = r + d[0], nc = c + d[1];
        if (nr < 0 || nr > 2 || nc < 0 || nc > 2) return;
        var neighbour = board[nr] && board[nr][nc];
        if (!neighbour) return;
        var wanted = OPPOSITE_DIR[notch.direction];
        (neighbour.notches || []).forEach(function (n) {
          if (!n || n.direction !== wanted) return;
          var same = notch.element && n.element
            && String(notch.element).toUpperCase() === String(n.element).toUpperCase();
          score = Math.max(score, same ? 2 : 1);
        });
      });
      if (score > bestScore) { bestScore = score; best = p; }
    });
    if (!best) return null;
    var sel = '#playerGrid .board-cell[data-row="' + best[0] + '"][data-col="' + best[1] + '"]';
    return visible(sel) ? sel : null;
  }

  /** The legal cell where the selected Siegeling would face a notch of a
   *  DIFFERENT element — the combo the round-three lesson asks for. linkCell
   *  prefers matching elements, so it would steer this lesson the wrong way,
   *  and with no mark at all the player had to work out the notch geometry
   *  alone (round two's Pylook is often gone by now, leaving one partner). */
  function comboSpot() {
    var b = bridge();
    var card = b && b.selected ? b.selected() : null;
    var cells = (b && b.legalPlacements) ? (b.legalPlacements() || []) : [];
    var g = gs();
    var board = (g && g.playerBoard) || [];
    if (!card || !cells.length) return null;
    var best = null;
    cells.forEach(function (p) {
      var mixed = (card.notches || []).some(function (notch) {
        if (!notch || !notch.direction || !notch.element) return false;
        var mine = String(notch.element).toUpperCase();
        if (mine === 'NEUTRAL') return false;
        var d = playerDelta(notch.direction);
        var nr = p[0] + d[0], nc = p[1] + d[1];
        if (nr < 0 || nr > 2 || nc < 0 || nc > 2) return false;
        var neighbour = board[nr] && board[nr][nc];
        return !!neighbour && (neighbour.notches || []).some(function (n) {
          if (!n || n.direction !== OPPOSITE_DIR[notch.direction] || !n.element) return false;
          var theirs = String(n.element).toUpperCase();
          return theirs !== 'NEUTRAL' && theirs !== mine;
        });
      });
      if (!mixed) return;
      // A cell that also lights a socket pays 2 on the very tap that is meant to
      // show a mixed link paying 1, so it is the second choice.
      var sockets = newSockets(card, p[0], p[1]);
      if (!best || sockets < best.sockets) best = { r: p[0], c: p[1], sockets: sockets };
    });
    return best;
  }
  /** Sockets this card would light here that are not lit already. */
  function newSockets(card, r, c) {
    var g = gs(), lit = (g && g.playerCallWells) || {};
    var key = { LEFT: 'left-' + r, RIGHT: 'right-' + r, BOTTOM: 'outer-' + c };
    return (card.notches || []).filter(function (n) {
      return n && socketScore({ notches: [n] }, r, c) > 0 && !lit[key[n.direction]];
    }).length;
  }
  function comboCell() {
    var p = comboSpot();
    var sel = p && '#playerGrid .board-cell[data-row="' + p.r + '"][data-col="' + p.c + '"]';
    return sel && visible(sel) ? sel : null;
  }
  function comboCellSocket() { var p = comboSpot(); return !!p && p.sockets > 0; }

  /** Fire in the pool — the claim lesson is about reaching Ashfall's cost of 3. */
  function fireEnergy() {
    var g = gs();
    return g && g.player ? poolFor('fire') : 0;
  }

  /** A hand card by id, so copy can name it without hard-coding the name. */
  function handCardNamed(id) {
    return hand().filter(function (c) {
      return c && String(c.id || '').toLowerCase() === String(id).toLowerCase();
    })[0] || null;
  }

  /** Placements still available this Setup. The budget is one placement plus one
   *  per unit of pooled energy, and the lesson after the wipe reads it back. */
  function actsRemaining() {
    var b = bridge();
    var data = null;
    try { data = b && b.setupActions ? b.setupActions() : null; } catch (e) { data = null; }
    if (!data || !Number.isFinite(Number(data.remaining))) return 1;
    return Math.max(0, Number(data.remaining));
  }

  /** The phone's battle-center HUD is up: move plates under the board. The
   *  old queue panel still measures as on screen there, but sits under the
   *  plates, so a ring on it would point at nothing the player can see. */
  function centerHud() { return document.body.classList.contains('battle-center-hud'); }
  /** The acting Siegeling's move list: the queue's actions, or the phone fan. */
  function movesTarget() {
    if (centerHud() && visible('#mobileTargetingHud .bc-fan')) return '#mobileTargetingHud .bc-fan';
    return firstBattleField('.battle-queue-actions') || firstBattleField('.bc-fan');
  }

  // Scope every action-bar tip to the visible layout, never a hidden duplicate.
  function firstBattleField(field) {
    var panels = MOVE_PANELS;
    for (var i = 0; i < panels.length; i++) {
      var selector = panels[i] + ' ' + field;
      if (visible(selector)) return selector;
    }
    return null;
  }

  /** The round-three combo partner as a hand selector, so its step can mark and
   *  lock the same way the round-two pick does. */
  function comboPartnerTarget() {
    return handCardTarget(comboPartnerInHand());
  }

  /** The Deception in hand, and its hand selector. */
  function trapCardInHand() {
    return hand().filter(function (c) { return c && c.type === 'TRAP'; })[0] || null;
  }
  function trapTarget() { return handCardTarget(trapCardInHand()); }

  /** One element out of the OPPONENT's pool. A Deception's printed number is
   *  their energy, not yours — reading the other side is the whole lesson. */
  function enemyPoolFor(element) {
    var g = gs();
    if (!g || !g.enemy || !element) return 0;
    return (Number(g.enemy[String(element).toLowerCase() + 'Energy']) || 0) + comboCredit(g.enemy, element);
  }

  /** True when the opponent holds what the Deception in hand asks for. Mirrors
   *  the server's own gate — `EnergyService.canTriggerTrap` is `canAfford` on
   *  the OTHER side — so the coach never asks for a set the backend refuses. */
  function trapTriggerMet() {
    var t = trapCardInHand();
    if (!t) return false;
    var need = Number(t.trapBucketAmount) || 0;
    return need <= 0 || enemyPoolFor(t.trapBucketElement) >= need;
  }

  /** The Siegeling whose turn to act it is, read from the battle queue's pick. */
  function actingCard() {
    var g = gs();
    var p = g && g.pendingBattle;
    if (!p) return null;
    var board = (g.playerBoard) || [];
    var cell = board[p.row] && board[p.row][p.col];
    return cell || null;
  }

  function battleTargeting() {
    var b = bridge();
    try { return !!(b && b.battleTargeting && b.battleTargeting()); } catch (e) { return false; }
  }

  /**
   * Every cell the current aim may legally hit. The dim reads as "disabled", so
   * any targeting step that lit only ONE card left the other valid enemies
   * greyed out under the shade and the player could not tell they were choices.
   * Both the badge lesson and the pick itself widen the hole with this.
   */
  function targetableHighlight() {
    var out = [];
    if (visible('#enemyGrid .board-cell.targetable')) out.push('#enemyGrid .board-cell.targetable');
    if (visible('#playerGrid .board-cell.targetable')) out.push('#playerGrid .board-cell.targetable');
    return out;
  }

  /* All three panels renderBattlePanel() writes the acting card's moves into.
     #desktopHandBattlePanel is the bottom dock, and on a phone it is the only
     one on screen — leaving it out meant every move-button lookup came back
     null there, so the row and Burn lessons named a move ("Tap Lavaburst")
     they then failed to mark, highlight or lock.
     #mobileTargetingHud is the phone's battle-center fan: with the HUD docked
     on the FAB, the acting Siegeling's moves are plates under the board
     (game.js renderBattleCenterFan), and the queue panel above is not shown. */
  var MOVE_PANELS = ['#battleActionPanel', '#desktopHandBattlePanel', '#desktopBattleActionPanel', '#mobileTargetingHud'];

  var MOVE_BTNS = MOVE_PANELS.map(function (id) { return id + ' .battle-ability-btn'; }).join(', ');

  /** The visible move button printing `name`, scoped to the panel it lives in.
   *  The same button is rendered into every panel with the same ability index,
   *  so an unscoped selector resolves to whichever copy comes first in the
   *  document — usually a hidden one. */
  function moveButtonNamed(name) {
    if (!name) return null;
    var want = String(name).trim().toLowerCase();
    var btns;
    try { btns = document.querySelectorAll(MOVE_BTNS); } catch (e) { return null; }
    for (var i = 0; i < btns.length; i++) {
      var label = btns[i].querySelector('.battle-ability-move-name, .bc-slot-name');
      if (!label || String(label.textContent || '').trim().toLowerCase() !== want) continue;
      var idx = btns[i].getAttribute('data-ability-index');
      if (idx == null) continue;
      var panel = btns[i].closest(MOVE_PANELS.join(', '));
      if (!panel) continue;
      var sel = '#' + panel.id + ' .battle-ability-btn[data-ability-index="' + idx + '"]';
      if (visible(sel)) return sel;
    }
    return null;
  }

  /**
   * Round two's battle is OVER — the escape for the lessons that play out
   * during it. Deliberately not `seen.sawBattle2`, which means "it started":
   * that latches on the battle's first frame, so any wait keyed to it is
   * already satisfied when the coach gets there. The battle is done once the
   * phase has left BATTLE again, or the round counter has moved on.
   */
  function battleTwoDone() {
    if (ended()) return true;
    if (!seen.sawBattle2) return false;
    return phase() !== 'BATTLE' || turn() >= 3;
  }

  /** The linking cell when there is one, else whatever legal cells are lit. */
  function linkCellOrLegal() {
    return linkCell() || firstOf(['#playerGrid .board-cell.legal', '#playerGrid']);
  }

  /** Card names come from the catalog and land inside tip HTML, so escape them
   *  here rather than trusting them. coach.js has its own copy in its closure;
   *  this file cannot see it. */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /** The hand slot the scripted mulligan allows, as a selector. */
  function mulliganSwapSlot() {
    var g = gs();
    var h = (g && g.player && g.player.hand) || [];
    var allowed = g && g.mulligan && g.mulligan.allowedIndices;
    var i = (allowed && allowed.length) ? Number(allowed[0]) : h.length - 1;
    return '#mulliganHandPreview .mulligan-card-slot[data-index="' + Math.max(0, i) + '"]';
  }

  function swapCardName() {
    var g = gs();
    var h = (g && g.player && g.player.hand) || [];
    var allowed = g && g.mulligan && g.mulligan.allowedIndices;
    var i = (allowed && allowed.length) ? Number(allowed[0]) : h.length - 1;
    var card = h[i];
    return (card && card.name) || '';
  }

  /** The hand Siegeling that an evolution in hand grows out of — Sundile for
   *  Raydile in the pinned tutorial deal. Named live rather than hard-coded so
   *  a retuned deck cannot make the lesson point at a card you do not hold. */
  function baseOfEvolutionInHand() {
    var h = hand();
    var evo = h.filter(function (c) { return c && c.type === 'SIEGLING' && c.evolvesFromId; })[0];
    if (!evo) return null;
    var base = h.filter(function (c) { return c && c.id === evo.evolvesFromId; })[0];
    return base ? { base: base, evolution: evo } : null;
  }

  /**
   * The evolution in hand that can actually go down RIGHT NOW — one whose base
   * is standing on the board, has survived a battle phase and is not cursed.
   *
   * This used to be "the first evolution in hand", full stop, and that stranded
   * the chapter outright: the tutorial hand holds two of them (Raydile over
   * Sundile, Flora Knight over Squire Bud). Play Raydile and the reader still
   * answered Flora Knight — whose base is not on the board — so the place step's
   * `until` never came true, no cell could light for it, and the hint fell back
   * to "Tap the lit cell on your board" with nothing lit and no way forward.
   * A lesson about a move must only ever name a move the game would allow.
   */
  function evolutionInHand() {
    return hand().filter(function (c) {
      return c && c.type === 'SIEGLING' && c.evolvesFromId && evolutionBaseCells(c).length > 0;
    })[0] || null;
  }

  /** Board coords of the bases an in-hand evolution could actually go down on.
   *  Mirrors game.js getEvolutionPlacements — same cardId, at least one battle
   *  phase survived, not cursed — because a coach that rings a cell the game
   *  would refuse is worse than no ring at all. Board cells carry `cardId`
   *  where hand cards carry `id`; that asymmetry is the server's, not a typo. */
  function evolutionBaseCells(evo) {
    var g = gs();
    var board = (g && g.playerBoard) || [];
    var out = [];
    if (!evo || !evo.evolvesFromId) return out;
    for (var r = 0; r < board.length; r++) {
      for (var c = 0; c < (board[r] || []).length; c++) {
        var cell = board[r][c];
        if (!cell || cell.cardId !== evo.evolvesFromId) continue;
        if (!(Number(cell.battlePhasesSeen || 0) > 0)) continue;
        if (hasCurse(cell)) continue;
        out.push([r, c, cell]);
      }
    }
    return out;
  }

  function hasCurse(cell) {
    var rows = (cell && cell.afflictions) || [];
    return rows.some(function (row) {
      return row && String(row.kind || '').toUpperCase() === 'CURSE' && Number(row.stacks) > 0;
    });
  }

  /** The base cell the evolve lesson rings — the actual card on the board the
   *  evolution grows out of, not the grid at large. */
  function evolutionBaseTarget() {
    var cells = evolutionBaseCells(evolutionInHand());
    if (cells.length) {
      var sel = '#playerGrid .board-cell[data-row="' + cells[0][0] + '"][data-col="' + cells[0][1] + '"]';
      if (visible(sel)) return sel;
    }
    return firstOf(['#playerGrid .board-cell.legal', '#playerGrid']);
  }

  function evolutionBaseName() {
    var cells = evolutionBaseCells(evolutionInHand());
    return (cells.length && cells[0][2] && cells[0][2].name) || '';
  }

  /** Both halves of the evolution are on the table: the card is in hand AND a
   *  base it may legally land on is on the board. The guided pick/place pair
   *  only runs when this holds — otherwise the coach would ask for a move the
   *  match cannot accept, which is how a lesson strands itself. */
  function evolutionReady() {
    return evolutionBaseCells(evolutionInHand()).length > 0;
  }

  function selectedIsEvolution() {
    var b = bridge();
    var card = b ? b.selected() : null;
    return !!(card && card.evolvesFromId);
  }

  /** Where a given hand card is rendered, so a step can mark that one card.
   *  Hand cards carry data-hand-index, which is stable for a given hand. */
  function handCardTarget(card) {
    var h = hand();
    for (var i = 0; i < h.length; i++) {
      if (h[i] === card) {
        var sel = '#playerHand .hand-card[data-hand-index="' + i + '"]';
        if (visible(sel)) return sel;
      }
    }
    return null;
  }

  /**
   * The opener the pick step marks. First choice is the base the round-two
   * evolution grows out of — that is a sequencing requirement, not a
   * preference: evolving needs the base to have already survived a battle
   * phase, so it must go down now.
   *
   * Not every deal holds the evolution at this point though (the tutorial hand
   * after a Keep is Sundile, Pylook, Ashfall, Shatter Seal, Pylook —
   * no Raydile), and there the tip falls back to generic wording. Rather than
   * mark an arbitrary card, fall back to the rule the very next step teaches:
   * whichever playable Siegeling reaches the most perimeter sockets.
   */
  function openerCard() {
    var pair = baseOfEvolutionInHand();
    if (pair) return pair.base;
    var h = hand();
    var best = null, bestScore = -1;
    for (var i = 0; i < h.length; i++) {
      var c = h[i];
      if (!c || c.type !== 'SIEGLING' || c.evolvesFromId) continue;
      var score = 0;
      for (var r = 0; r < 3; r++) {
        for (var col = 0; col < 3; col++) {
          var v = socketScore(c, r, col);
          if (v > score) score = v;
        }
      }
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  function openerTarget() {
    var sel = handCardTarget(openerCard());
    return sel || firstOf(['#playerHand .hand-card', '#playerHand']);
  }

  /** A plain (non-evolution) Siegeling in hand that is NOT the named base — the
   *  partner the round-two link is built with. */
  function partnerSiegling(excludeId) {
    return hand().filter(function (c) {
      return c && c.type === 'SIEGLING' && !c.evolvesFromId && c.id !== excludeId;
    })[0] || null;
  }

  /**
   * The one card the round-two pick step names, marks and leaves open. It used
   * to be worked out three times in that step — the hint excluding nothing, the
   * body excluding the evolution's base — so the tip could name one card while
   * a different one was the "right" answer. One reader now, and the lock is fed
   * from the same place as the copy.
   */
  function partnerCard() {
    var pair = baseOfEvolutionInHand();
    return partnerSiegling(pair && pair.base ? pair.base.id : null);
  }

  function partnerTarget() {
    return handCardTarget(partnerCard());
  }

  /** Every card in the hand, as one selector — the candidate set a pick step
   *  narrows to its recommendation. */
  var HAND_CARDS = '#playerHand .hand-card';

  /** The Cast/Set control inside a card preview. Locking the hand stops a card
   *  being PICKED; it does nothing about a preview that is already open, and
   *  the round-three lessons run with Ashfall's preview up on purpose. */
  var CAST_BTNS = '.spell-confirm-btn';

  /** In a match on a phone the preview's Cast / Set (and the Claim tray's
   *  Claim) ride the dock's right wing instead; the tray's own buttons are
   *  hidden behind the card art. Lessons have to ring and lock this one. */
  var CAST_FLANK = '#arenaFabDock #arenaFabClose.is-tray-action';
  /** The wing is up and actually offers its action (not the greyed "Select"
   *  it shows while a target is still to be picked). */
  function knightUsableNow() {
    var g = gs();
    var tr = g && g.player && g.player.trainer;
    return !!(tr && tr.active && tr.canUseActive !== false);
  }
  function castControlLive() {
    return visible(CAST_FLANK) && !document.querySelector(CAST_FLANK + '.is-tray-action-off');
  }
  /** The claim is waiting on the right wing. On a phone, tapping your own
   *  Siegeling opens its preview with Claim on the wing (the Claim tray is the
   *  other route), so the lesson has to follow either one there. */
  function claimTrayOpen() {
    if (!castControlLive()) return false;
    var n = document.getElementById('drawerClaim');
    if (n && n.classList.contains('visible')) return true;
    return !!document.querySelector('#drawerSelected.visible .selected-claim-btn:not([disabled])');
  }

  var OPPOSITE_DIR = {
    TOP: 'BOTTOM', TOP_RIGHT: 'BOTTOM_LEFT', RIGHT: 'LEFT', BOTTOM_RIGHT: 'TOP_LEFT',
    BOTTOM: 'TOP', BOTTOM_LEFT: 'TOP_RIGHT', LEFT: 'RIGHT', TOP_LEFT: 'BOTTOM_RIGHT'
  };

  /** Player-side notch travel. Mirrors game.js directionDelta(dir, true), which
   *  itself mirrors the server — the player's grid is drawn flipped, so TOP
   *  walks toward increasing row on this half. */
  function playerDelta(direction) {
    switch (direction) {
      case 'TOP': return [1, 0];
      case 'TOP_RIGHT': return [1, 1];
      case 'RIGHT': return [0, 1];
      case 'BOTTOM_RIGHT': return [-1, 1];
      case 'BOTTOM': return [-1, 0];
      case 'BOTTOM_LEFT': return [-1, -1];
      case 'LEFT': return [0, -1];
      case 'TOP_LEFT': return [1, -1];
      default: return [0, 0];
    }
  }

  /** Walks every live reciprocal link on the player's board, calling back with
   *  both cells and the two facing notches. One adjacency rule for the whole
   *  file: the lesson that spotlights a link and the check for whether one
   *  already exists must never disagree about what counts as linked. */
  function forEachPlayerLink(cb) {
    var g = gs();
    var board = (g && g.playerBoard) || [];
    for (var r = 0; r < board.length; r++) {
      for (var c = 0; c < (board[r] || []).length; c++) {
        var card = board[r][c];
        if (!card) continue;
        /* jshint loopfunc:true */
        (function (row, col, self) {
          (self.notches || []).forEach(function (notch) {
            if (!notch || !notch.direction) return;
            var d = playerDelta(notch.direction);
            var nr = row + d[0], nc = col + d[1];
            if (nr < 0 || nr > 2 || nc < 0 || nc > 2) return;
            var neighbour = board[nr] && board[nr][nc];
            if (!neighbour) return;
            var wanted = OPPOSITE_DIR[notch.direction];
            var facing = null;
            (neighbour.notches || []).forEach(function (n) {
              if (!facing && n && n.direction === wanted) facing = n;
            });
            if (!facing) return;
            cb({ row: row, col: col }, { row: nr, col: nc }, notch, facing);
          });
        }(r, c, card));
      }
    }
  }

  /** Selectors for every player cell holding a Siegeling that is in a live
   *  reciprocal link. The link lesson spotlights the two cards it is talking
   *  about; ringing the whole grid left the player hunting for them. */
  function linkedCellSelectors() {
    var out = [];
    function push(r, c) {
      var sel = '#playerGrid .board-cell[data-row="' + r + '"][data-col="' + c + '"]';
      if (out.indexOf(sel) < 0 && visible(sel)) out.push(sel);
    }
    forEachPlayerLink(function (a, b) {
      push(a.row, a.col);
      push(b.row, b.col);
    });
    return out;
  }

  /** How many live links already pay a single element — both facing notches
   *  carrying the same one. The same-element lesson must not ask for a link the
   *  board already has: the natural play of dropping the second Siegeling
   *  beside the first usually makes one on the spot, which left the coach
   *  demanding something the player had already done. */
  function sameElementLinkCount() {
    var n = 0;
    forEachPlayerLink(function (a, b, notch, facing) {
      var one = String((notch && notch.element) || '').toUpperCase();
      var two = String((facing && facing.element) || '').toUpperCase();
      if (one && one === two) n++;
    });
    return n / 2 || 0;   // each link is walked from both ends
  }

  /** The turn-three combo partner: a hand Siegeling whose element is NOT already
   *  on your board. GameService hoists one (Earth, in the pinned Fire/Earth
   *  deck) to the top of the tutorial deck for the round-three draw, so this
   *  reads what actually arrived rather than naming a card by hand. */
  function comboPartnerInHand() {
    var g = gs();
    var onBoard = {};
    ((g && g.playerBoard) || []).forEach(function (row) {
      (row || []).forEach(function (c) { if (c && c.element) onBoard[c.element] = true; });
    });
    return hand().filter(function (c) {
      return c && c.type === 'SIEGLING' && !c.evolvesFromId && c.element && !onBoard[c.element];
    })[0] || null;
  }

  // ---- latching watcher ---------------------------------------------------

  function watch() {
    if (!ACTIVE) return;
    watchRaf = window.requestAnimationFrame(watch);
    var g = gs();
    if (!g) return;
    if (phase() === 'BATTLE') {
      if (turn() <= 1) seen.sawBattle = true;
      else if (turn() === 2) seen.sawBattle2 = true;
    }
    // The enemy can finish a round before a frame ever samples its battle.
    if (turn() >= 2) seen.sawBattle = true;
    if (turn() >= 3) seen.sawBattle2 = true;
    hand().forEach(function (c) { if (c && c.evolvesFromId) seen.evolutions[c.id] = true; });
    // The board as it went into battle, for the tip that says who fell. Kept up
    // through Setup: the first BATTLE snapshot can already hold a fast enemy's kill.
    if (phase() === 'SETUP') {
      seen.before = { turn: turn(), energy: playerEnergyTotal(),
        cards: playerCells().map(function (p) { return { id: p.card.instanceId, name: p.card.name }; }) };
    }
    // The bottom line quotes the open tip, which changes without a new state.
    var line = window.ArenaTutorial.dockHint();
    line = line ? line.text : '';
    if (line !== seen.line) {
      seen.line = line;
      if (typeof window.renderArenaDockHint === 'function') window.renderArenaDockHint();
    }
  }

  // ---- what the script reads ------------------------------------------------

  /** The player's own Setup, as opposed to "it is the Setup phase": the enemy
   *  sets up in the same phase, and nothing may be asked of the player then. */
  function mySetup() { return phase() === 'SETUP' && myTurn(); }
  function ended() { var g = gs(); return !!(g && (g.winner || g.gameOver)); }
  function hp(side) { var g = gs(); return Math.max(0, Number(g && g[side] && g[side].health) || 0); }
  function word(element) { return esc(String(element || '').charAt(0).toUpperCase() + String(element || '').slice(1).toLowerCase()); }
  function b(name, fallback) { return name ? '<b>' + esc(name) + '</b>' : fallback; }

  function playerCells() {
    var g = gs(), out = [];
    ((g && g.playerBoard) || []).forEach(function (row, r) {
      (row || []).forEach(function (card, c) { if (card) out.push({ r: r, c: c, card: card }); });
    });
    return out;
  }
  /** Board cells do not say they are evolutions; the hand card did. */
  function evolved(card) { return !!(seen && seen.evolutions[card.cardId]); }
  function playerCellSel(r, c) { return '#playerGrid .board-cell[data-row="' + r + '"][data-col="' + c + '"]'; }

  /** Your HP bar and theirs, whichever HUD is up. */
  function hpBars() {
    return firstOf2(['#mobileEnemyHpBar']) ? ['#mobileEnemyHpBar', '#mobilePlayerHpBar']
      : firstOf2(['#railEnemyHpBar']) ? ['#railEnemyHpBar', '#railPlayerHpBar'] : ['#enemyHealth', '#playerHealth'];
  }
  function myEnergyTarget() { return firstOf(['#mobilePlayerEnergySummary', '#playerEnergy', '#playerGrid']); }
  /** The action count: the badge on the Knight, or the desktop counter. */
  function actionsTarget() { return firstOf(['#setupActionsCounter', FAB]); }
  /** The coloured counts on the Knight, once there is energy to count. */
  function energyRing() { return visible('.sn-fab-energy-chip') ? '.sn-fab-energy' : null; }
  var ENERGY_PEEK = '#arenaEnergyPeek';
  function peekOpen() { return !!document.querySelector(ENERGY_PEEK); }
  /** The combo chip, so the lesson can point at it rather than describe it. */
  function comboChip() { return visible('.sn-fab-energy-chip.is-combo') ? '.sn-fab-energy-chip.is-combo' : null; }
  /** The landscape phone aims on the board alone; everywhere else has Select. */
  function hasSelectList() { return !(window.usesLandscapeInspectorMenuDock && window.usesLandscapeInspectorMenuDock()); }

  var AIM_ENEMY = '#enemyGrid .board-cell.targetable', AIM_ALLY = '#playerGrid .board-cell.targetable';
  /**
   * One card, played in as many taps as the layout wants: the card, the gold
   * button, and for a card that aims, an enemy and the gold button again. Each
   * tap used to be its own step, or worse, no step — the ring stayed on a hand
   * card hidden behind the tray while the game waited for Choose Target.
   */
  /** The enemy worth aiming a speed trick at is the fastest one. The ring used
   *  to sit on whichever came first in the page, often the slowest. */
  function speedAim(card) {
    var kind = String((card && card.ability && card.ability.effectType) || '');
    if (!/speed|slow|stun|freeze|root/i.test(kind)) return null;
    var g = gs(), best = null;
    ((g && g.enemyBoard) || []).forEach(function (row, r) {
      (row || []).forEach(function (c, col) {
        if (!c) return;
        var sel = '#enemyGrid .board-cell.targetable[data-row="' + r + '"][data-col="' + col + '"]';
        if (visible(sel) && (!best || Number(c.spd) > Number(best.card.spd))) best = { sel: sel, card: c };
      });
    });
    return best;
  }
  function playStage(card) {
    // The Knight's own button rides the same wing, and it is not this card's.
    if (castControlLive() && !knightTrayOpen()) return CAST_FLANK;
    if (visible(AIM_ENEMY)) return (speedAim(card) || {}).sel || AIM_ENEMY;
    if (visible(AIM_ALLY)) return AIM_ALLY;
    if (selectedCardIs(card)) { var btn = firstOf2([CAST_BTNS]); if (btn) return btn; }
    // Some other tray (an empty preview, the menu) lies over the hand.
    return dockCloser() || handCardTarget(card);
  }
  function playStageHint(card) {
    var sel = playStage(card);
    if (sel === AIM_ENEMY) return 'Tap an <b>enemy</b>';
    var fast = visible(AIM_ENEMY) && speedAim(card);
    if (fast && sel === fast.sel) return 'Tap ' + b(fast.card.name) + ', the fastest';
    if (sel === AIM_ALLY) return 'Tap a <b>friend</b>';
    if (sel === CAST_FLANK || sel === CAST_BTNS) {
      var n = document.querySelector(sel);
      return 'Tap <b>' + esc(String((n && n.textContent) || '').trim() || 'the gold button') + '</b>';
    }
    if (sel && sel === dockCloser()) return 'Tap <b>' + esc(dockCloserLabel()) + '</b>';
    return 'Tap ' + b(card && card.name, 'the card');
  }

  /** The claim's next tap. A phone opens the card and puts Claim on the wing; a
   *  phone on its side and a desktop have the green flag on the card instead,
   *  then a Claim button of their own. */
  function claimStage() {
    if (claimTrayOpen()) return CAST_FLANK;
    if (visible('#btnConfirmClaim')) return '#btnConfirmClaim';
    if (knightTrayOpen() && dockCloser()) return dockCloser();
    var p = claimPick();
    if (!p) return null;
    var cell = playerCellSel(p.r, p.c), flag = cell + ' .claim-prompt';
    return !visible('#mobilePhaseBadge') && visible(flag) ? flag : cell;
  }
  function claimHint() {
    var sel = claimStage() || '', p = claimPick();
    if (sel === CAST_FLANK || sel === '#btnConfirmClaim') return 'Tap <b>Claim</b>';
    if (sel && sel === dockCloser()) return 'Tap <b>' + esc(dockCloserLabel()) + '</b>';
    return / \.claim-prompt$/.test(sel) ? 'Tap the <b>green flag</b> on ' + b(p && p.card.name, 'your card') : 'Tap ' + b(p && p.card.name, 'the ringed card');
  }
  function selectedCardIs(card) {
    var br = bridge();
    var picked = br ? br.selected() : null;
    return !!(picked && card && picked.id === card.id);
  }

  /** How many same-element links a cell stands in: what claiming it gives up. */
  function linksAt(r, c) {
    var n = 0;
    forEachPlayerLink(function (from, to, notch, facing) {
      if (from.row === r && from.col === c && notch.element && notch.element === facing.element) n++;
    });
    return n;
  }

  function ashfallCard() { return handCardNamed('tutorial_ashfall'); }
  function ashfallCost() { var c = ashfallCard(); return Number(c && c.costAmount) || 3; }

  /**
   * The Fire Siegeling whose claim pays for Ashfall, or null when none would.
   * A claim adds one energy but takes the card's links with it (its sockets
   * stay lit), so claiming the wrong one leaves the pool where it was. Plain
   * ones first: nobody wants to give up the card they have just evolved.
   */
  function claimPick() {
    var need = ashfallCost(), fire = fireEnergy();
    return playerCells().filter(function (p) {
      return p.card.element === 'FIRE' && visible(playerCellSel(p.r, p.c) + '.claimable') &&
        fire - linksAt(p.r, p.c) + 1 >= need;
    }).sort(function (x, y) { return (evolved(x.card) ? 1 : 0) - (evolved(y.card) ? 1 : 0); })[0] || null;
  }

  /** A friend the Knight's heal would do something for. Asking for a heal on a
   *  full board taught the player to waste it. */
  function hurtFriend() {
    return playerCells().filter(function (p) { return Number(p.card.hp) < Number(p.card.maxHp); })
      .sort(function (x, y) { return (y.card.maxHp - y.card.hp) - (x.card.maxHp - x.card.hp); })[0] || null;
  }
  function knightHeal() {
    var g = gs(), active = g && g.player && g.player.trainer && g.player.trainer.active;
    return active && String(active.effectType || '').toLowerCase() === 'heal' ? Number(active.effectValue) || 0 : 0;
  }
  /** Not for a scratch either: a heal of 2 on a card missing 1 is half wasted. */
  function knightWorthUsing() {
    var g = gs();
    if (!knightUsableNow() || !(g.player.trainer.active)) return false;
    var heal = knightHeal(), h = hurtFriend();
    return !heal || (!!h && Number(h.card.maxHp) - Number(h.card.hp) >= heal);
  }
  /** The whole rule in two sentences, wherever it is first needed. */
  function knightRule() {
    var g = gs(), tr = (g && g.player && g.player.trainer) || {};
    var heal = knightHeal();
    return '<b>Knight ready</b> means ' + b(tr.name, 'your Knight') + ' can ' + (heal ? 'heal a friend for <b>' + heal + ' HP</b>' : 'use a power') +
      ', ' + (tr.oncePerGame ? 'once per match' : 'once a round') + '. It uses <b>no action</b>.';
  }
  /** Taught once, in the first Setup where the help would not be wasted. */
  function knightStep(id, round, chapter) {
    return { id: id, round: round, chapter: chapter, title: 'Ask your Knight for help',
      target: knightStage, recommend: knightStage, hint: knightStageHint,
      body: function () { seen.knightTaught = true; return knightRule(); },
      skipIf: function () { return !mySetup() || seen.knightTaught || !knightWorthUsing(); },
      until: function () { return !knightUsableNow() || !mySetup(); } };
  }
  function knightStage() {
    if (castControlLive() && knightTrayOpen()) return CAST_FLANK;
    if (visible('#playerGrid .board-cell.targetable')) {
      var hurt = hurtFriend();
      var sel = hurt && playerCellSel(hurt.r, hurt.c) + '.targetable';
      return sel && visible(sel) ? sel : '#playerGrid .board-cell.targetable';
    }
    if (visible('#btnUseTrainerAbility')) return '#btnUseTrainerAbility';
    return dockCloser() || '#btnTrainerAbility';
  }
  function knightStageHint() {
    var sel = knightStage();
    if (sel === '#btnTrainerAbility') return 'Tap the <b>Knight</b> button';
    if (sel === dockCloser() && sel !== CAST_FLANK) return 'Tap <b>' + esc(dockCloserLabel()) + '</b>';
    if (sel === CAST_FLANK || sel === '#btnUseTrainerAbility') {
      var n = document.querySelector(sel);
      return 'Tap <b>' + esc(String((n && n.textContent) || '').trim() || 'the gold button') + '</b>';
    }
    var hurt = hurtFriend();
    return 'Tap ' + b(hurt && hurt.card.name, 'a glowing friend');
  }

  /** The move worth pointing a first-timer at: one that hits an enemy and can
   *  be used now. Read from the server's own list for the acting Siegeling. */
  function firstHit() {
    var g = gs();
    var moves = (g && g.pendingBattle && g.pendingBattle.abilities) || [];
    return moves.filter(function (a) {
      return a && a.affordable && String(a.effectType || '').toLowerCase() === 'damage' && /ENEM/.test(String(a.targetType || '')) &&
        String(a.targetType) !== 'ENEMY_PLAYER';
    })[0] || null;
  }
  function firstHitButton() { var m = firstHit(); return m ? moveButtonNamed(m.name) : null; }

  /** The game's own advice line. Only the upright phone draws it; everywhere
   *  else the coach's quiet card prints the same words. Never a line of our own
   *  here: ours promised "Pylook's turn" to a Pylook the engine had skipped. */
  function battleLine() {
    var bar = document.getElementById('arenaDockHint');
    var said = bar && !bar.hidden ? String(bar.textContent || '').trim() : '';
    return esc(said) || 'Watch the battle';
  }
  function adviceWord() {
    // The sideways table keeps that line over the moves, not under the shield.
    if (centerHud() && document.body.classList.contains('arena-table-phone')) return 'line <b>above the moves</b>';
    return visible('#arenaDockHint') ? 'line at the <b>bottom of the screen</b>' : '<b>small tip card</b>';
  }

  /** One of yours the engine passed over for want of a usable move. */
  function skippedName() {
    var g = gs();
    var names = [];
    ((g && g.gameLog) || []).forEach(function (line) {
      var m = /^\[Turn (\d+)[^\]]*\]\s*(.+?) cannot find an ability it can afford/i.exec(String(line));
      if (m && Number(m[1]) === turn() - 1) names.push(m[2]);
    });
    // Still standing: its notches are what the tip goes on to talk about.
    var up = playerCells().map(function (p) { return p.card.name; });
    return names.filter(function (n) { return up.indexOf(n) >= 0; })[0] || '';
  }
  /** One of yours that went into the last battle and did not come out. */
  function fallenName() {
    var was = seen.before;
    if (!was || was.turn !== turn() - 1) return '';
    var up = playerCells().map(function (p) { return p.card.instanceId; });
    return (was.cards.filter(function (c) { return up.indexOf(c.id) < 0; })[0] || {}).name || '';
  }

  /** The placed Siegeling's socket and the notch in hand that will reach it, so
   *  the two new words are pinned to the two real things. */
  function notchTags() {
    var br = bridge();
    var card = br && br.selected ? br.selected() : null;
    var cell = card && recommendedCell();
    var node = cell && document.querySelector(cell);
    if (!node || !node.hasAttribute('data-row')) return [];
    var r = Number(node.getAttribute('data-row')), c = Number(node.getAttribute('data-col'));
    var dir = ['BOTTOM', 'LEFT', 'RIGHT'].filter(function (d) {
      return socketScore({ notches: (card.notches || []).filter(function (n) { return n && n.direction === d; }) }, r, c) > 0;
    })[0];
    if (!dir) return [];
    var box = node.getBoundingClientRect();
    var x = dir === 'LEFT' ? box.left : dir === 'RIGHT' ? box.right : (box.left + box.right) / 2;
    var y = dir === 'BOTTOM' ? box.bottom : (box.top + box.bottom) / 2;
    var best = null, near = 60;
    Array.prototype.forEach.call(document.querySelectorAll('.external-energy-point'), function (n) {
      n.classList.remove('tut-socket');
      var q = n.getBoundingClientRect();
      var d = Math.abs(q.left + q.width / 2 - x) + Math.abs(q.top + q.height / 2 - y);
      if (d < near) { near = d; best = n; }
    });
    if (best) best.classList.add('tut-socket');
    return [
      { sel: '#playerHand .hand-card.selected .notch-dot.notch-' + dir, text: 'Notch', above: true },
      { sel: '.external-energy-point.tut-socket', text: 'Socket', above: true }
    ];
  }

  // ---- the script ---------------------------------------------------------

  /* Three guided rounds, then the player finishes the match. Every step is one
   * idea and one tap. `round` marks a step that asks for something in that
   * round's Setup, so a player who runs ahead is moved on rather than told to
   * do what is already past (see nextRoundFor). */
  function buildSteps() {
    var R1 = 'Round 1 of 3', R2 = 'Round 2 of 3', R3 = 'Round 3 of 3';
    return [
      { id: 'welcome', chapter: 'Tutorial match', title: 'Beat the Training Dummy',
        target: function () { return hpBars()[0]; }, highlight: hpBars,
        body: 'You both start with <b>' + (hp('player') || 50) + ' HP</b>. Bring theirs to <b>0</b> before yours to win. Your fighters are creatures called <b>Siegelings</b>.' +
          '<span class="tut-p">I will guide you for three rounds. Then you finish the match yourself.</span>' },

      { id: 'mulligan', chapter: 'Opening hand', title: 'Swap one card',
        target: function () { return mulliganMarked() ? '#btnMulliganRedraw' : mulliganSwapSlot(); },
        recommend: function () { return mulliganMarked() ? '#btnMulliganRedraw' : mulliganSwapSlot(); },
        hint: function () { var n = document.getElementById('btnMulliganRedraw'); return mulliganMarked() ? 'Tap <b>' + esc(String((n && n.textContent) || 'Redraw').trim()) + '</b>' : 'Tap the ringed ' + b(swapCardName(), 'card'); },
        body: function () {
          var n = swapCardName();
          var twice = n && hand().filter(function (c) { return c && c.name === n; }).length > 1;
          return 'Before round 1 you may swap cards once. ' +
            (twice ? 'You hold two ' + b(n) + '. Swap one of them for something new.' : 'Swap ' + b(n, 'this card') + ' for something new.');
        },
        skipIf: function () { return phase() !== 'MULLIGAN' && !revealingMulligan(); },
        // Hold through the reveal as well as the phase: the redraw ends MULLIGAN
        // server-side straight away, and letting the next tip open there put the
        // board lesson on screen while the cards were still turning over.
        until: function () { return phase() !== 'MULLIGAN' && !revealingMulligan(); } },

      // ---- Round 1 ---------------------------------------------------------
      { id: 'draw', round: 1, chapter: R1, title: 'Draw, set up, battle', target: '#btnDraw', recommend: '#btnDraw',
        hint: 'Tap <b>Draw</b>',
        body: 'Every round has three parts. You <b>draw</b> a card, you <b>set up</b> your board, then your Siegelings <b>battle</b>. Your board is the bottom 3×3.',
        skipIf: function () { return phase() !== 'DRAW'; },
        until: function () { return phase() !== 'DRAW'; } },

      { id: 'pick', round: 1, chapter: R1, title: 'Pick your first Siegeling', target: openerTarget,
        highlight: ['#playerHand', '#handTray'],
        // Marked AND locked: the opener is the base the round-two evolution
        // grows out of, so opening with a different card costs the player that
        // lesson. Gated on the real card being findable, because openerTarget
        // falls back to the FIRST hand card.
        recommend: openerTarget,
        lock: function () { return handCardTarget(openerCard()) ? HAND_CARDS : null; },
        hint: function () { return 'Tap ' + b((openerCard() || {}).name, 'a Siegeling'); },
        body: function () {
          var pair = baseOfEvolutionInHand();
          if (pair) return 'Start with ' + b(pair.base.name) + '. Next round it can grow into ' + b(pair.evolution.name) + ', a stronger form.';
          return 'Start with ' + b((openerCard() || {}).name, 'the marked card') + '. It can reach the edge of the board, which matters next.';
        },
        until: function () { return selectedType() === 'SIEGLING' || mine() > 0 || !mySetup(); } },

      { id: 'place', round: 1, chapter: R1, title: 'Point a notch at a socket',
        target: recommendedCell, recommend: recommendedCell,
        // Only the marked cell is open. All nine glow gold, a new player tapped
        // the middle one, got no energy, and nobody said a word.
        lock: '#playerGrid .board-cell.legal',
        highlight: ['#playerHand .hand-card.selected'],
        tags: notchTags,
        hint: 'Tap the <b>bright cell</b>',
        body: 'A dot <b>with a symbol</b> on a card’s edge is a <b>notch</b>. Plain dots do nothing. The dots round the board are <b>sockets</b>. A notch that points at a socket gives you <b>1 energy</b>.',
        until: function () { return mine() > 0 || !mySetup(); } },

      { id: 'energy', chapter: R1, title: function () { return playerEnergyTotal() > 0 ? 'You made energy' : 'No energy yet'; },
        target: function () { return energyRing() || myEnergyTarget(); },
        body: function () {
          var n = playerEnergyTotal();
          return n > 0
            ? 'It worked: you have <b>' + n + ' energy</b>. ' + (energyRing() ? 'Your <b>Knight</b> counts it in the element’s colour. ' : '') + 'A socket stays lit for the <b>whole match</b>. Energy powers better moves, Strategies and stronger Siegelings.'
            : 'No notch met a socket this time, so you have <b>0 energy</b>. Energy powers better moves, Strategies and stronger Siegelings.';
        },
        skipIf: function () { return mine() === 0; } },

      { id: 'endturn', round: 1, chapter: R1, title: 'Finish Setup', target: endTurnTarget, recommend: endTurnTarget, hint: endTurnHint,
        // Last chance to build the board: once the turn ends the round is spent
        // and the battle chapter has nothing to teach on.
        requires: function () { return mine() > 0; },
        recoverTo: 'pick',
        recoverNote: function () {
          return 'Your board is still empty, so nothing could fight. Place ' + b((openerCard() || {}).name, 'a Siegeling') + ' first.';
        },
        body: 'In round 1, whoever goes first can only place <b>one Siegeling</b>. That was yours. The enemy sets up next, then the battle starts.',
        until: function () { return !mySetup(); } },

      { id: 'gate-first-move', hint: function () { return phase() === 'BATTLE' ? 'Fastest first. Yours is coming up' : 'The enemy is setting up'; },
        gate: function () { return !!actingCard() || turn() > 1 || (seen.sawBattle && phase() !== 'BATTLE'); } },

      { id: 'first-choose', round: 1, chapter: R1, title: function () { return ((actingCard() || {}).name || 'Your Siegeling') + ' is up'; },
        target: movesTarget, recommend: firstHitButton,
        // Ringed, not locked: a locked plate turns grey, which reads as "not enough energy".
        hint: function () { var m = firstHit(); return 'Tap ' + b(m && m.name, 'a move'); },
        body: function () {
          var g = gs(), moves = (g && g.pendingBattle && g.pendingBattle.abilities) || [];
          var grey = moves.some(function (a) { return a && !a.affordable && !a.fromPrintedPassive; });
          return 'In battle the <b>fastest</b> Siegeling acts first, whoever owns it. You win ties.' +
            (grey ? ' A <b>grey</b> move needs more energy than you have.' : '') + ' <b>Moves never use energy up</b>, so use your best one every round.';
        },
        skipIf: function () { return !actingCard(); },
        until: function () { return battleTargeting() || !actingCard() || phase() !== 'BATTLE'; } },

      { id: 'target', round: 1, chapter: R1, title: 'Choose a target',
        target: function () { return firstOf(['#enemyGrid .board-cell.targetable', '#enemyGrid']); },
        highlight: targetableHighlight,
        hint: 'Tap a <b>glowing enemy</b>',
        body: 'Some elements beat others. <b>Weak</b> on an enemy means your hit does <b>1 more</b> damage. <b>Strong</b> means <b>1 less</b>.',
        skipIf: function () { return !battleTargeting(); },
        until: function () { return !battleTargeting(); } },

      { id: 'kill', chapter: R1, title: 'How you win and lose',
        target: function () { return hpBars()[0]; }, highlight: hpBars,
        body: 'When a Siegeling falls, <b>its owner</b> loses HP: <b>5</b> for a Common, up to <b>10</b> for a Legendary. This is <b>Siege damage</b>, and yours cost you too.' +
          '<span class="tut-p">If a side has <b>no Siegelings</b>, hits land on that player’s HP. <b>0 HP loses.</b></span>' },

      // ---- Round 2 ---------------------------------------------------------
      //
      // A gate, not a skipIf: skipIf is evaluated once, on arrival, so written
      // that way the whole chapter was thrown away during round one's battle.
      { id: 'gate-t2', hint: battleLine,
        gate: function () { return turn() >= 2 && seen.sawBattle; } },

      { id: 't2-draw', round: 2, chapter: R2, title: 'Round 2', target: '#btnDraw', recommend: '#btnDraw', hint: 'Tap <b>Draw</b>',
        body: 'This round you will link two Siegelings and evolve one.',
        skipIf: function () { return phase() !== 'DRAW'; },
        until: function () { return phase() !== 'DRAW'; } },

      // Before the enemy visibly does it: it puts four cards down at once in
      // round two, and with no count explained that looked like cheating.
      { id: 't2-actions', round: 2, chapter: R2, title: function () { var n = actsRemaining(); return 'You have ' + n + ' action' + (n === 1 ? '' : 's'); },
        target: actionsTarget, recommend: actionsTarget,
        hint: 'Tap the <b>number</b> on your Knight',
        body: 'You get <b>1 action, plus 1 for each energy</b> you start Setup with. Placing, evolving or playing a card uses one. The energy itself stays.' +
          '<span class="tut-p">This round the Dummy gets enough extra actions to fill its board.</span>',
        skipIf: function () { return !mySetup(); },
        until: function () { return peekOpen() || mine() >= 2 || !mySetup(); } },

      // Waits on the closing rather than on Got it: a tap on the summary opens
      // the Energy tray, which covers the tip and the hand the next one needs.
      { id: 't2-peek', round: 2, chapter: R2, title: 'Where it comes from',
        target: function () { return peekOpen() ? ENERGY_PEEK : dockCloser() || actionsTarget(); },
        recommend: function () { return dockCloser() || actionsTarget(); },
        hint: function () { return dockCloser() ? 'Tap <b>' + esc(dockCloserLabel()) + '</b>' : 'Tap the <b>number</b> again to close it'; },
        body: 'The small map is <b>your board</b>. Beside it is each element you have, and the links and sockets that make it.' +
          '<span class="tut-p">Open it whenever you like. Tap the summary itself for the full Energy screen.</span>',
        skipIf: function () { return !peekOpen(); },
        until: function () { return (!peekOpen() && !dockCloser()) || !mySetup(); } },

      { id: 't2-pick', round: 2, chapter: R2, title: 'Add a partner', target: '#playerHand',
        highlight: ['#playerHand', '#handTray'],
        // Marked AND locked. The placement step scores cells for whichever
        // Siegeling is selected, and the evolution after it needs the link.
        recommend: partnerTarget,
        lock: function () { return partnerTarget() ? HAND_CARDS : null; },
        hint: function () { return 'Tap ' + b((partnerCard() || {}).name, 'a Siegeling'); },
        body: function () {
          var evo = hand().filter(function (c) { return c && c.type === 'SIEGLING' && c.evolvesFromId; })[0];
          return b((partnerCard() || {}).name, 'This Siegeling') + ' will stand next to your first one.' +
            (evo ? ' Together they make the <b>' + (evo.costAmount || 0) + ' ' + word(evo.costElement) + ' energy</b> that ' + b(evo.name) + ' needs.' : '');
        },
        skipIf: function () { return !mySetup() || mine() >= 2 || !partnerCard() || selectedType() === 'SIEGLING'; },
        until: function () { return selectedType() === 'SIEGLING' || mine() >= 2 || !mySetup(); } },

      { id: 't2-place', round: 2, chapter: R2, title: 'Make a link',
        target: linkCellOrLegal, recommend: linkCell,
        lock: '#playerGrid .board-cell.legal',
        hint: 'Tap the <b>bright cell</b>',
        body: 'Two notches that <b>face each other</b> make a <b>link</b>. After your first Siegeling, a new one must link to a friend or touch a socket. Other cells will not take it.',
        skipIf: function () { return !mySetup() || mine() >= 2 || selectedType() !== 'SIEGLING'; },
        until: function () { return mine() >= 2 || !mySetup(); } },

      // Spotlight the two cards that are actually linked, not the whole grid.
      { id: 't2-notches', chapter: R2, title: 'Linked',
        target: function () { return linkedCellSelectors()[0] || '#playerGrid'; },
        highlight: function () { var cells = linkedCellSelectors(); return cells.length ? cells : ['#playerGrid']; },
        body: function () {
          return 'A link between the <b>same element</b> gives <b>1 energy</b> while both cards stand. You now have <b>' + playerEnergyTotal() +
            '</b>. It stays there until you add <b>links or sockets</b>.';
        },
        skipIf: function () { return sameElementLinkCount() < 1; } },

      { id: 't2-evolve', round: 2, chapter: R2, title: function () { return 'Evolve ' + (evolutionBaseName() || 'your Siegeling'); },
        target: function () { return handCardTarget(evolutionInHand()) || '#playerHand'; },
        highlight: ['#playerHand', '#handTray'],
        recommend: function () { return handCardTarget(evolutionInHand()); },
        lock: function () { return handCardTarget(evolutionInHand()) ? HAND_CARDS : null; },
        hint: function () { return 'Tap ' + b((evolutionInHand() || {}).name, 'the evolution'); },
        body: function () {
          var evo = evolutionInHand() || {};
          return b(evolutionBaseName(), 'Your Siegeling') + ' lasted a <b>whole battle</b>, so it can evolve. ' + b(evo.name, 'The evolution') +
            ' needs <b>' + (evo.costAmount || 0) + ' ' + word(evo.costElement) + ' energy</b>. It does <b>not</b> use it up.';
        },
        skipIf: function () { return !evolutionPlayable() || selectedIsEvolution(); },
        until: function () { return selectedIsEvolution() || !evolutionInHand() || !mySetup(); } },

      { id: 't2-evolve-place', round: 2, chapter: R2, title: 'Put it on top',
        target: evolutionBaseTarget, recommend: evolutionBaseTarget,
        hint: function () { return 'Tap ' + b(evolutionBaseName(), 'the glowing card') + ' on your board'; },
        body: function () { return b((evolutionInHand() || {}).name, 'The evolution') + ' goes <b>on top of</b> ' + b(evolutionBaseName(), 'its base') + ', in the same cell. Check its notches: they can differ.'; },
        skipIf: function () { return !evolutionPlayable() || !selectedIsEvolution(); },
        until: function () { return !evolutionInHand() || !selectedIsEvolution() || !mySetup(); } },

      knightStep('t2-knight', 2, R2),

      { id: 't2-end', round: 2, chapter: R2, title: 'Finish Setup', target: endTurnTarget, recommend: endTurnTarget, hint: endTurnHint,
        // The card that has just evolved is the thing to look at.
        avoid: function () { return playerCells().filter(function (p) { return evolved(p.card); }).map(function (p) { return playerCellSel(p.r, p.c); }); },
        body: 'Now the Dummy fills its board. Then both teams fight.',
        skipIf: function () { return !mySetup(); },
        until: function () { return !mySetup(); } },

      { id: 'gate-t2-move', hint: function () { return phase() === 'BATTLE' ? battleLine() : 'The enemy is setting up'; },
        gate: function () { return !!actingCard() || battleTwoDone(); } },

      { id: 't2-battle', chapter: R2, title: 'Your battle',
        target: movesTarget,
        body: function () { return 'Pick a move for each of your Siegelings as it comes up. The ' + adviceWord() + ' suggests a good one and says why. If every move is grey, tap <b>Pass</b>.' +
          '<span class="tut-p">With <b>one enemy</b> left, your attack hits it by itself. With more, tap the one you want' + (hasSelectList() ? ', or tap <b>Select</b> for a list' : '') + '. A <b>row</b> attack asks for a row instead.</span>'; },
        skipIf: function () { return !actingCard(); } },

      { id: 'gate-t3', hint: battleLine,
        gate: function () { return turn() >= 3 && seen.sawBattle2; } },

      // What the last battle did to the player's own side, whichever it was. A
      // fallen Siegeling matters more than a skipped turn, and saying that a
      // dead one's notches still make energy was simply wrong.
      { id: 'after-battle', chapter: R3,
        title: function () { var f = fallenName(); return f ? f + ' fell' : 'Why ' + skippedName() + ' did not act'; },
        body: function () {
          var f = fallenName(), now = playerEnergyTotal(), was = seen.before ? seen.before.energy : now;
          if (!f) return b(skippedName()) + ' had no move it could use, so its turn was <b>skipped</b>. Its notches still make energy for the rest.';
          return 'It cost you Siege damage, so you are at <b>' + hp('player') + ' HP</b>.' +
            (now < was ? ' Its links went dark too: your energy fell from <b>' + was + '</b> to <b>' + now + '</b>. Sockets it touched stay lit.' : '');
        },
        skipIf: function () { return !fallenName() && !skippedName(); } },

      // ---- Round 3 ---------------------------------------------------------
      { id: 't3-draw', round: 3, chapter: R3, title: 'Round 3', target: '#btnDraw', recommend: '#btnDraw', hint: 'Tap <b>Draw</b>',
        body: function () { return 'Now the big plays: a combo, a Deception, and a Strategy that ' + (ashfallCard() ? 'clears the enemy board.' : 'hits hard.'); },
        skipIf: function () { return phase() !== 'DRAW'; },
        until: function () { return phase() !== 'DRAW'; } },

      { id: 't3-pick', round: 3, chapter: R3, title: 'A different element', target: '#playerHand',
        highlight: ['#playerHand', '#handTray'],
        recommend: comboPartnerTarget,
        lock: function () { return comboPartnerTarget() ? HAND_CARDS : null; },
        hint: function () { return 'Tap ' + b((comboPartnerInHand() || {}).name, 'the marked card'); },
        body: function () {
          var c = comboPartnerInHand() || {};
          return b(c.name, 'This one') + ' is <b>' + word(c.element) + '</b>. Your others are not. You can have up to <b>5 Siegelings</b> at once.';
        },
        skipIf: function () { return !mySetup() || comboCount() > 0 || !comboPartnerInHand() || actsRemaining() < 2; },
        until: function () { return selectedType() === 'SIEGLING' || comboCount() > 0 || !mySetup(); } },

      { id: 't3-link-combo', round: 3, chapter: R3, title: 'Make a combo point',
        target: function () { return comboCell() || linkCellOrLegal(); },
        recommend: function () { return comboCell() || linkCell(); },
        lock: '#playerGrid .board-cell.legal',
        hint: 'Tap the <b>bright cell</b>',
        body: function () {
          return 'A link between two <b>different</b> elements makes a <b>combo</b>. It works as <b>1 energy of either element</b>. Some strong Strategies ask for one too.' +
            (comboCellSocket() ? ' This cell also lights a <b>socket</b>: 1 more.' : '');
        },
        skipIf: function () { return !mySetup() || selectedType() !== 'SIEGLING' || comboCount() > 0; },
        until: function () { return comboCount() > 0 || putBack() || !mySetup(); } },

      { id: 't3-combo-chip', chapter: R3, title: 'Your combo',
        target: function () { return comboChip() || myEnergyTarget(); },
        body: 'This chip is your <b>combo</b>. Its colours are the elements in it. All your combos share this <b>one chip</b>, and the number says how many you have.',
        // Asks the match, not the screen: the chip is drawn a beat after the combo.
        skipIf: function () { return comboCount() < 1 || !mySetup(); } },

      { id: 't3-trap', round: 3, chapter: R3, title: 'Play a Deception', live: true,
        target: function () { return playStage(trapCardInHand()) || '#playerHand'; },
        recommend: function () { return playStage(trapCardInHand()); },
        highlight: function () { return visible('#enemyGrid .board-cell.targetable') ? targetableHighlight() : null; },
        lock: function () { return trapTarget() ? HAND_CARDS : null; },
        hint: function () { return playStageHint(trapCardInHand()); },
        body: function () {
          var t = trapCardInHand() || {};
          return 'A <b>Deception</b> works <b>right away</b>. It reads the <b>enemy’s</b> energy: they need to <b>have</b> the number on the card. ' + b(t.name, 'This one') + ' asks for <b>' +
            (Number(t.trapBucketAmount) || 0) + ' ' + word(t.trapBucketElement) + '</b>. They have <b>' + enemyPoolFor(t.trapBucketElement) + '</b>.';
        },
        // Not when it would eat the action Ashfall needs: that is this round's point.
        skipIf: function () { return !mySetup() || !trapTriggerMet() || theirs() === 0 || actsRemaining() < (ashfallCard() ? 2 : 1); },
        until: function () { return !trapCardInHand() || !mySetup(); } },

      { id: 't3-claim', round: 3, chapter: R3, title: 'Give one up for energy', live: true,
        target: function () { return claimStage() || '#playerGrid'; }, recommend: claimStage,
        // Not the wings: the right one is Claim itself on this step.
        lock: function () { return HAND_CARDS + (visible('#mobilePhaseBadge') ? ', #playerGrid .board-cell.claimable' : ''); }, lockAll: true,
        hint: claimHint,
        body: function () {
          return '<b>Ashfall</b> destroys <b>every</b> enemy Siegeling, but costs <b>' + ashfallCost() + ' Fire</b>. You have <b>' + fireEnergy() + '</b>. <b>Claiming</b> removes one of your own Siegelings for <b>1 energy this round</b>.' +
            '<span class="tut-p">Often a bad trade. Today it is a good one: every enemy that falls costs the Dummy HP.</span>';
        },
        skipIf: function () { return !mySetup() || !ashfallCard() || fireEnergy() >= ashfallCost() || actsRemaining() < 1 || theirs() === 0 || !claimPick(); },
        until: function () { return fireEnergy() >= ashfallCost() || !mySetup() || !ashfallCard(); } },

      { id: 't3-wipe', round: 3, chapter: R3, title: 'Cast Ashfall',
        target: function () { return playStage(ashfallCard()) || '#playerHand'; },
        recommend: function () { return playStage(ashfallCard()); },
        // `lockAll` matters after the cast, not before it: once Ashfall leaves
        // the hand there is nothing left to recommend, and without it the lock
        // would drop and hand the player a stray card while the wipe animates.
        lock: HAND_CARDS, lockAll: true,
        hint: function () { return playStageHint(ashfallCard()); },
        body: 'A <b>Strategy</b> <b>spends</b> its energy. You get it back next round. Until then your moves have less to work with.',
        skipIf: function () { return !mySetup() || !ashfallCard() || fireEnergy() < ashfallCost() || actsRemaining() < 1 || theirs() === 0; },
        // The board emptying is the SERVER's answer; the knockouts and the Siege
        // Damage are still playing out on screen for a second or two after it.
        // `met` turns the tip into "Watch" for those seconds: it used to go on
        // asking for a card that had left the hand.
        until: played(function () { return theirs() === 0 || !ashfallCard(); }) },

      // An empty board takes every hit on the player's HP, and a claim plus a
      // spell can leave exactly that.
      { id: 't3-summon', round: 3, chapter: R3, title: 'Keep a fighter up', live: true,
        target: function () { return selectedType() === 'SIEGLING' ? linkCellOrLegal() : handCardTarget(placeableSieglingInHand()) || '#playerHand'; },
        recommend: function () { return selectedType() === 'SIEGLING' ? linkCell() || recommendedCell() : handCardTarget(placeableSieglingInHand()); },
        lock: function () { return selectedType() === 'SIEGLING' ? null : HAND_CARDS; },
        highlight: function () { return selectedType() === 'SIEGLING' ? ['#playerGrid .board-cell.legal'] : ['#playerHand', '#handTray']; },
        hint: function () { return selectedType() === 'SIEGLING' ? 'Tap the <b>marked cell</b>' : 'Tap ' + b((placeableSieglingInHand() || {}).name, 'a Siegeling'); },
        body: function () { return 'You have <b>' + actsRemaining() + '</b> action left. Another Siegeling on the board means another hit this battle, and no open door to your HP.'; },
        skipIf: function () { return !mySetup() || mine() >= 3 || actsRemaining() < 1 || !placeableSieglingInHand(); },
        until: function () { return actsRemaining() < 1 || !placeableSieglingInHand() || !mySetup(); } },

      knightStep('t3-knight', 3, R3),

      { id: 't3-end', round: 3, chapter: R3, title: 'Finish Setup', target: endTurnTarget, recommend: endTurnTarget, hint: endTurnHint,
        body: function () {
          return theirs() === 0
            ? 'Their board is empty. If they cannot refill it, your hits land on <b>their HP</b>.'
            : 'End your turn, then fight the battle.';
        },
        skipIf: function () { return !mySetup(); },
        until: function () { return !mySetup(); } },

      { id: 'gate-free', hint: function () { return phase() === 'BATTLE' ? battleLine() : 'The enemy is setting up'; },
        gate: function () { return turn() > 3 || ended(); } },

      // ---- the rest of the match -------------------------------------------
      { id: 'free', chapter: 'Your turn', title: 'Now win it yourself',
        target: function () { return firstOf2(['#arenaDockHint']); },
        body: function () {
          return 'Enemy: <b>' + hp('enemy') + ' HP</b>. You: <b>' + hp('player') + ' HP</b>. The ' + adviceWord() + ' keeps suggesting a next move. Follow it, or try your own plan.' +
            '<span class="tut-p">' + (seen.knightTaught ? '' : knightRule() + ' ') + 'Tap your <b>Knight’s round face</b> for Hints, Energy and the Log, or its <b>number</b> for your actions and energy.</span>';
        },
        skipIf: ended },
      { id: 'free-play', quiet: true, title: 'Your match',
        hint: battleLine,
        skipIf: ended, until: ended },

      { id: 'done', chapter: 'Tutorial complete', finish: true, finale: true,
        title: function () { return won() ? 'You won!' : 'Good fight'; },
        body: function () {
          return (won() ? 'You beat the Training Dummy.' : 'The Dummy got you this time. You still finished the tutorial, and you can play it again.') +
            '<ul class="tut-recap">' +
            '<li>0 HP loses. A fallen Siegeling costs its <b>owner</b> HP.</li>' +
            '<li>Sockets and links make energy. A mixed link counts as either element.</li>' +
            '<li>Actions each Setup: 1, plus 1 per energy.</li>' +
            '<li>Moves never use energy up. Strategies do.</li>' +
            '<li>Keep a Siegeling on the board.</li></ul>';
        } }
    ];
  }

  function won() { var g = gs(); return !!g && g.winner === (g.playerName || 'Player'); }
  function mulliganMarked() { return !!document.querySelector('#mulliganHandPreview .mulligan-card-slot.is-selected'); }
  /** In hand, on a base that may take it, and paid for: the server's own test. */
  function evolutionPlayable() {
    var evo = evolutionInHand();
    if (!mySetup() || !evo || !evolutionReady() || actsRemaining() < 1) return false;
    var cost = Number(evo.costAmount) || 0;
    return cost <= 0 || poolFor(evo.costElement) >= cost;
  }

  // ---- the advanced match ---------------------------------------------------

  function adviceFor(card) {
    return card ? 'Tap ' + b(card.name) : 'Tap a card, or <b>End Turn</b>';
  }
  /** A hand card the pool pays for right now. */
  function readyCard() {
    return hand().filter(function (c) {
      if (!c || c.requiredComboSize) return false;
      if (c.type === 'TRAP') return enemyPoolFor(c.trapBucketElement) >= (Number(c.trapBucketAmount) || 0);
      if (c.type === 'SPELL') return poolFor(c.costElement) >= (Number(c.costAmount) || 0);
      return false;
    })[0] || null;
  }
  function comboNames() {
    var g = gs();
    var p = g && g.player && g.player.comboPoints && g.player.comboPoints[0];
    return ((p && p.elements) || []).map(word).join(' + ');
  }
  function shieldCell() {
    return playerCells().filter(function (p) { return Number(p.card.shieldHp || p.card.shield) > 0; })[0] || null;
  }

  /* The second match teaches decisions, not buttons: what a shield and a badge
   * mean, which play is worth an action, when a claim is worth it. It used to
   * be a tour of the menu, and the player never attacked. */
  function buildAdvancedSteps() {
    var SETUP = 'Advanced · Setup', FIGHT = 'Advanced · Battle';
    return [
      { id: 'adv-welcome', chapter: 'Advanced match', title: 'A match in full swing',
        body: function () { return 'Round ' + turn() + ', five Siegelings each, <b>' + hp('player') + ' HP</b> a side. Last time you learned the rules. Now learn to choose. Then win it.'; } },

      { id: 'adv-shield', chapter: SETUP, title: 'Shields and badges',
        target: function () { var p = shieldCell(); return p ? playerCellSel(p.r, p.c) : '#playerGrid'; },
        body: 'The small badges on a card are its <b>effects</b>. This one has a <b>Shield</b>: it takes the damage before HP does. <b>Burn</b> costs 1 HP a stack at its owner’s next Setup. <b>Chill</b> slows a card, and enough of it <b>freezes</b> the card for a battle.' +
          '<span class="tut-p">Tap any card to read its badges.</span>',
        skipIf: function () { return !shieldCell(); } },

      { id: 'adv-energy', chapter: SETUP, title: 'Read your energy', target: function () { return energyRing() || myEnergyTarget(); },
        body: function () {
          return 'Your <b>links, combos and sockets</b> make <b>' + playerEnergyTotal() + ' energy</b>, so <b>' + actsRemaining() + ' actions</b>.' +
            (comboCount() ? ' The <b>many-coloured chip</b> is your combo: <b>' + (comboNames() || 'mixed') + '</b>. It pays for either element, once. Strategies marked <b>Combo</b> need one like it.' : '') +
            '<span class="tut-p">Lose a Siegeling and its links go dark. Its sockets stay lit.</span>';
        } },

      { id: 'adv-cast-deception', chapter: SETUP, title: 'Open with the Deception', live: true,
        target: function () { return playStage(trapCardInHand()) || '#playerHand'; },
        recommend: function () { return playStage(trapCardInHand()); },
        highlight: function () { return visible('#enemyGrid .board-cell.targetable') ? targetableHighlight() : null; },
        lock: function () { return trapTarget() ? HAND_CARDS : null; },
        hint: function () { return playStageHint(trapCardInHand()); },
        body: function () {
          var t = trapCardInHand() || {};
          return 'Deceptions read the <b>enemy’s</b> energy. The Dummy holds <b>' + enemyPoolFor(t.trapBucketElement) + ' ' + word(t.trapBucketElement) + '</b>, and ' + b(t.name, 'this Deception') + ' needs ' + (Number(t.trapBucketAmount) || 0) + '.';
        },
        skipIf: function () { return !mySetup() || !trapTriggerMet(); },
        until: function () { return !trapCardInHand() || !mySetup(); } },

      { id: 'adv-spend', chapter: SETUP, title: 'Use what you have', live: true, noshade: true,
        target: function () { var c = readyCard(); return c ? playStage(c) || '#playerHand' : endTurnTarget(); },
        recommend: function () { var c = readyCard(); return c ? playStage(c) : endTurnTarget(); },
        highlight: function () { var c = readyCard(); return visible(AIM_ENEMY) ? targetableHighlight() : c && playStage(c) === handCardTarget(c) ? ['#playerHand', '#handTray'] : null; },
        // A card opened while the last one is still resolving shows no Play
        // button at all, only a way to close it again.
        wait: function () { return presentationBusy() && !visible(AIM_ENEMY) && !visible(AIM_ALLY); }, waitLock: HAND_CARDS,
        hint: function () { var c = readyCard(); return c ? playStage(c) === handCardTarget(c) ? adviceFor(c) + ', or <b>End Turn</b>' : playStageHint(c) : endTurnHint(); },
        body: function () {
          return readyCard()
            ? '<b>' + actsRemaining() + '</b> action' + (actsRemaining() === 1 ? '' : 's') + ' left. Unused ones are lost. A card with a <b>cost number</b> spends that energy, and your moves have less this battle. Cards with no number are free, so play those first.'
            : 'Nothing left to pay for. A <b>claim</b> would give 1 energy and lose a fighter, so only claim when that energy plays something big. End your turn.';
        },
        skipIf: function () { return !mySetup(); },
        until: function () { return !mySetup(); } },

      { id: 'adv-wait-action', hint: function () { return phase() === 'BATTLE' ? battleLine() : 'The enemy is setting up'; },
        gate: function () { return !!actingCard() || ended() || turn() > 6; } },

      { id: 'adv-moves', chapter: FIGHT, title: 'Pick your fights', target: movesTarget,
        body: function () { return 'Finish a hurt enemy before starting on a fresh one: a fallen Siegeling cannot hit back, costs its owner HP and breaks its links. Go for <b>Weak</b> enemies, and hit a <b>row</b> when it is full' + (hasSelectList() ? ': tap <b>Select</b> to see who is in each' : '') + '.' +
          '<span class="tut-p">Moves do not use energy up, so use the strongest one you can.</span>'; },
        skipIf: function () { return !actingCard(); } },

      { id: 'adv-free', chapter: 'Your turn', title: 'Finish the match', target: FAB,
        body: function () {
          return 'Your <b>Knight’s round face</b> opens Hints, the Log and Energy when you want to know why something happened. Enemy: <b>' + hp('enemy') + ' HP</b>. Go and win.';
        },
        skipIf: ended },
      { id: 'adv-free-play', quiet: true, title: 'Your match',
        hint: battleLine,
        skipIf: ended, until: ended },

      { id: 'adv-done', chapter: 'Advanced complete', finish: true, finale: true,
        title: function () { return won() ? 'You won!' : 'Good fight'; },
        body: function () {
          return (won() ? 'That was a full match, played your way.' : 'The Dummy got you this time. The plan still holds:') +
            '<ul class="tut-recap"><li>Play free cards first. Pay for a Strategy only if it beats the moves it weakens.</li><li>Finish hurt enemies first.</li>' +
            '<li>Protect the Siegelings that hold your links.</li></ul>You are ready for a real match.';
        } }
    ];
  }

  /** Regions the card must never cover, because a tip lying across them blocks
   *  the very tap it is asking for. The *lit* cells rather than whole grids: two
   *  3x3 boards plus the hand is the entire phone screen. */
  var PLAY_AREAS = ['#handTray', '#mulliganActions', '#mulliganHandPreview',
    '#playerGrid .board-cell.legal', '#playerGrid .board-cell.claimable',
    '#enemyGrid .board-cell.targetable', '#playerGrid .board-cell.targetable',
    '#mobileTargetingHud .bc-fan', '#drawerSelected.visible', '#drawerKnight.visible', '#arenaDockHint', '#arenaEnergyPeek'];

  // ---- lifecycle ----------------------------------------------------------

  var steps = [];

  /** Where the script should be, when the match has moved past a step that
   *  asked for something. Null while the current step still makes sense. */
  function overtaken(id) {
    if (ended()) return id === 'done' || id === 'adv-done' ? null : steps[steps.length - 1].id;
    var s = steps.filter(function (x) { return x.id === id; })[0];
    if (!s || !s.round || turn() <= s.round) return null;
    return s.round >= 3 ? 'free' : 'gate-t' + (s.round + 1);
  }

  function start() { begin(buildSteps); }

  /** Boot straight into the advanced script on a FRESH match. The end screen
   *  deals a new tutorial game before calling this, because the advanced lessons
   *  need a live board to happen on. */
  function startAdvancedFromFreshMatch() { begin(buildAdvancedSteps); }

  function begin(stepsFn) {
    if (ACTIVE || !window.TutorialCoach) return;
    if (window.TutorialCoach.active()) return;
    ACTIVE = true;
    seen = { sawBattle: false, sawBattle2: false, evolutions: {} };
    watchRaf = window.requestAnimationFrame(watch);
    steps = stepsFn();
    window.TutorialCoach.start({
      steps: steps,
      playAreas: PLAY_AREAS,
      // The shield dock (wings + FAB) is the floor the tip card stays above.
      floor: ['.sn-dock:not([hidden])'],
      // The dim means "not this step", and a dimmed card that still answers a
      // tap says the opposite. Hand cards (and the draw reveal's copies of
      // them) stop taking taps while they sit under it; a step that wants them
      // back lights them with `highlight`, as the picking steps do.
      shade: ['#playerHand .hand-card', '#drawAbilityRevealCards .hand-card'],
      // Drop the hand from the lift while a menu is covering it: the lift would
      // punch the hand straight through it.
      shadeHost: function () {
        if (menuOpen()) return ['#drawAbilityReveal'];
        return ['#handTray', '#playerHand', '#drawAbilityReveal'];
      },
      // No tip opens under a phase banner, a flying hit or a card turning over.
      busy: function () { return splashUp() || presentationBusy() || revealingMulligan() || visible('#drawAbilityReveal:not(.hidden)'); },
      // Battle toasts slide in just under the HUD.
      keepOut: function () {
        var hud = visible('#mobilePhaseBadge') && document.getElementById('mobilePhaseBadge').getBoundingClientRect();
        if (!hud) {
          // On its side or on a desktop the messages have a column of their own.
          var short = window.innerHeight <= 600, w = Math.min(560, window.innerWidth * 0.92);
          var y = short ? 46 : Math.max(96, Math.min(168, window.innerHeight * 0.16)), x = (window.innerWidth - w) / 2;
          return [{ left: x, right: x + w, top: y, bottom: y + 58, width: w, height: 58 }];
        }
        var top = hud.top + 40;
        return [{ left: 0, right: window.innerWidth, top: 0, bottom: top + 56, width: window.innerWidth, height: top + 56 }];
      },
      aside: menuInTheWay,
      quietChip: function () { return visible('#arenaDockHint'); },
      jump: overtaken,
      resumeAt: overtaken,
      autoResume: ended,
      onFinale: claimReward,
      onStop: function () {
        ACTIVE = false;
        if (watchRaf) window.cancelAnimationFrame(watchRaf);
        watchRaf = 0;
      },
      bodyClass: 'arena-tutorial'
    });
  }

  var rewardClaim = null;

  /** The Arena tutorial's own one-time reward, claimed on reaching the finale.
   *  Winning already claims it through game.js; this is the same endpoint, and
   *  the server's own flag makes a second call a harmless "already claimed". */
  function claimReward(box, reposition) {
    if (!rewardClaim) {
      rewardClaim = fetch('/api/player/tutorial-complete', {
        method: 'POST',
        headers: (bridge() && bridge().authHeaders
          ? bridge().authHeaders({ 'Content-Type': 'application/json' })
          : { 'Content-Type': 'application/json' }),
        credentials: 'include'
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, body: d || {} }; });
      }).then(function (res) {
        var d = res.body;
        if (!res.ok || d.error) {
          return { claimed: false, already: String(d.error || '').toLowerCase().indexOf('already') >= 0 };
        }
        return { claimed: true };
      }).catch(function () { return { claimed: false, already: false }; });
    }
    rewardClaim.then(function (r) {
      if (!box) return;
      if (r && r.claimed) {
        box.className = 'tut-reward is-claimed';
        box.innerHTML = '<b>Tutorial reward</b> A second starter pack and 250 Siegecoins have been added to your account.';
      } else if (r && r.already) {
        box.className = 'tut-reward is-claimed';
        box.innerHTML = '<b>Tutorial reward</b> You have already claimed this reward.';
      } else {
        box.className = 'tut-reward';
        box.innerHTML = 'Sign in to claim your tutorial reward.';
      }
      if (reposition) reposition();
    });
  }

  function stop() {
    if (window.TutorialCoach && window.TutorialCoach.active()) window.TutorialCoach.stop();
  }

  window.ArenaTutorial = {
    start: start,
    startAdvanced: startAdvancedFromFreshMatch,
    stop: stop,
    active: function () { return ACTIVE; },
    /** What the open step is asking for, in the shape game.js's bottom line
     *  prints, so the bar and the tip never ask for two different things. */
    dockHint: function () {
      var ask = ACTIVE && window.TutorialCoach.ask ? window.TutorialCoach.ask() : '';
      return ask ? { lead: 'Next', text: ask } : null;
    }
  };
})();
