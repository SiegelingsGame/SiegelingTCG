/* Tutorial coach — the shared spotlight overlay.
 *
 * A ring around the thing you should touch, and a tip card that explains it.
 * Both tutorials use it: Siege drives a simulated expedition, Arena follows a
 * real server match, but the guiding is identical, so it lives once here rather
 * than being copied and left to drift. Every placement rule this file carries
 * was paid for by a bug report — the safe area, the buried close control, the
 * hint sitting on the hand — and a second copy would rediscover all of them.
 *
 * A step is:
 *   { id, kicker, title, body, hint, target, highlight, avoid, lock,
 *     until, next, route, skipIf, gate, skipTo, finish, finale, altLabel }
 * `altLabel` adds a second foot button on a finale (e.g. Advanced Tutorial);
 * the caller handles it via `onAlt`.
 * `highlight` names everything else the player may touch on this step; the
 * spotlight lifts the union, because the dim reads as "disabled". `nodim`
 * drops the shade altogether, for a step that hands the whole screen back.
 * `recommend` marks ONE element as the suggested choice — needed precisely
 * because lifting the union makes the spotlight too broad to single anything
 * out, and a step can both keep every option available and still advise.
 * `lock` names the candidate set that the `recommend` mark chooses from, and
 * makes the rest of that set untappable for the duration of the step. Advice
 * alone is not enough where the wrong choice derails the script rather than
 * merely costing a beat: the coach names one card, the player taps a different
 * one, and every following step is reasoning about a board that was never
 * built. It is deliberately inert without a resolvable `recommend` — locking a
 * set with nothing left open would trap the player.
 * `shade` is a caller-level (not per-step) selector set naming elements that
 * must stop answering taps whenever they sit under the dim — the hand, above
 * all. A step that hands those back names `noshade`. `shadeHost` names the
 * containers those elements live in, which the coach lifts above the shade so
 * they keep their own colour while they are out of play.
 * `until` makes the step wait on the player: the full tip renders, "Got it"
 * collapses it to a one-line hint so the play area is clear, and the step
 * advances itself the moment `until()` comes true.
 * `body` and `hint` may be functions, evaluated at render time, so a tip can
 * name what the player is actually looking at rather than a guess baked in
 * when the script was built.
 * `requires` + `recoverTo` + `recoverNote` put the player BACK on the rails.
 * A tutorial can only walk forwards, so any step that assumes a board an
 * earlier step was meant to build is one stray tap — or one Skip on a
 * collapsed hint — away from narrating a match that never happened. A step
 * declares what must already be true (`requires`) and which earlier step
 * establishes it (`recoverTo`); when the coach arrives and it is not, it
 * returns to that step and shows `recoverNote` above its tip, so the player
 * reads what happened and what to do rather than being marched past the
 * lesson. Recovery only ever jumps BACKWARDS, and a step is only recovered to
 * once per visit, so a requirement that can never be met cannot trap anyone.
 * `gate` renders nothing and HOLDS the script until it comes true. This is not
 * the same as `skipIf`, and the difference cost a whole chapter: skipIf is
 * evaluated once, at the instant the coach advances onto the step, and a step
 * skipped is skipped for good. So a "not yet" condition written as skipIf
 * (`turn() < 2` on every round-two lesson) fires while round one is still
 * playing and silently discards the lot, stranding the coach on the last step
 * that happened to survive. A gate expresses "not yet" correctly: the coach
 * parks, showing the gate's `hint`, and walks on the moment it opens. `skipTo`
 * names where its Skip button lands, since skipping a wait means giving up the
 * chapter it was waiting for.
 *
 * `chapter` is what the kicker prints instead of "Step N of T". Steps skip and
 * branch on live state, so a step total is a promise the script cannot keep.
 * `quiet` is a wait with nothing to read: one line, no shade, no Skip.
 * `live` re-renders the body as the state it quotes changes; a hint is always live.
 * `tags` returns [{ sel, text }]: small name labels pinned to real elements, for
 * a word ("notch", "socket") that means nothing until you have seen the thing.
 *
 * ES5-flavoured (var, function statements, IIFE) to match its two callers.
 */
(function () {
  'use strict';

  var ACTIVE = false;
  var cfg = null;
  var STEPS = null;
  var idx = -1;
  var shown = 0;         // steps actually rendered, for the "Step N of T" counter
  var collapsed = false; // a read tip shrinks to a one-line hint so the play area is clear
  var recoveryNote = '';  // why the coach just walked the player back, shown once
  var recovered = {};     // steps already recovered from, so a recovery cannot loop
  var total = 0;
  var visited = null;    // step ids the coach has actually rendered, for fork routing
  var held = false;      // parked on a `gate` step, waiting for the match to catch up
  var parked = 0;        // when the coach started waiting out an animation, else 0
  var confirming = false; // the "leave?" card is up in place of the tip
  var paused = false;    // tips hidden by the player; the Resume chip brings them back
  var chipEl = null, tagBox = null, lastTags = '';
  /** An animation that never reports its end must not strand the script. */
  var PARK_MAX_MS = 15000;
  var WATCH = 'Watch what happens';

  var layer = null, ringEl = null, cardEl = null, safeProbe = null;
  // The shade lives on its own element, one z-index step BELOW the layer, so a
  // `shade` host can be lifted between the two: dimmed screen, lit hand.
  var dimEl = null;
  var raf = 0, lastRect = '', renderedKey = '';

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function buildLayer() {
    dimEl = el('div', 'tut-dim');
    document.body.appendChild(dimEl);
    layer = el('div', 'tut-layer');
    ringEl = el('div', 'tut-ring');
    cardEl = el('div', 'tut-card');
    safeProbe = el('div', 'tut-safe');
    layer.appendChild(ringEl);
    layer.appendChild(cardEl);
    layer.appendChild(safeProbe);
    tagBox = el('div', 'tut-tags');
    layer.insertBefore(tagBox, cardEl);
    document.body.appendChild(layer);
    chipEl = el('button', 'tut-resume hidden', 'Resume<br>tutorial');
    chipEl.type = 'button';
    chipEl.addEventListener('click', function () { if (paused) resume(); else askToLeave(); });
    document.body.appendChild(chipEl);
    cardEl.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (confirming) {
        if (!btn) return;
        if (btn.classList.contains('tut-stay')) { confirming = false; redraw(); }
        else if (btn.classList.contains('tut-pause')) pause();
        else if (btn.classList.contains('tut-leave')) stop();
        return;
      }
      if (!btn) {
        // A folded tip is still there: tapping its line opens it again.
        if (collapsed && !held) { collapsed = false; redraw(); }
        return;
      }
      if (btn.classList.contains('tut-quit')) { askToLeave(); return; }
      if (held) {
        // Parked on a gate: the tip on screen is the gate's own hint, so the
        // only meaningful control is giving up on what it is waiting for.
        if (btn.classList.contains('tut-skip')) skipGate();
        return;
      }
      if (btn.classList.contains('tut-hide')) { collapsed = true; redraw(); return; }
      if (btn.classList.contains('tut-next')) {
        if (btn.getAttribute('data-detour')) {
          if (cfg.onDetourContinue) cfg.onDetourContinue();
          return;
        }
        advance();
      } else if (btn.classList.contains('tut-alt')) {
        if (cfg && cfg.onAlt) cfg.onAlt(current());
      } else if (btn.classList.contains('tut-skip')) advance();
    });
  }

  function redraw() {
    lastRect = '';
    renderedKey = '';
    if (held) renderHeld(); else renderStep();
  }

  /** The ✕ used to end the tutorial outright, and it is the first ✕ a new
   *  player sees — they press it to close a tip. Ask, and offer the thing they
   *  most likely wanted, which is the tips out of the way. */
  function askToLeave() {
    var s = current();
    if (s && s.finish) { stop(); return; }
    confirming = true;
    showChip(false);
    clearTags();
    cardEl.className = 'tut-card is-confirm';
    cardEl.dataset.stepId = 'leave';
    cardEl.innerHTML =
      '<h3 class="tut-title">Stop the tutorial?</h3>' +
      '<p class="tut-body">' + ((cfg && cfg.leaveNote) || 'You can hide the tips and keep playing. A <b>Resume tutorial</b> button brings them back.') + '</p>' +
      '<div class="tut-foot tut-foot-stack">' +
        '<button class="tut-next tut-stay" type="button">Keep going</button>' +
        '<button class="tut-alt tut-pause" type="button">Hide tips</button>' +
        (cfg && cfg.leaveLabel ? '<button class="tut-alt tut-leave" type="button">' + esc(cfg.leaveLabel) + '</button>' : '') +
      '</div>';
    position();
  }

  /** The small edge button: "Resume tutorial" while the tips are hidden, or the
   *  way to the options while a quiet stretch has no card of its own. */
  function showChip(html) {
    chipEl.classList.toggle('hidden', !html);
    if (html && chipEl.innerHTML !== html) chipEl.innerHTML = html;
    if (!paused) layer.classList.toggle('tut-parked', !!html);
  }

  function pause() {
    confirming = false;
    paused = true;
    if (recommended) { recommended.classList.remove('tut-pick'); recommended = null; }
    clearLock();
    clearShade();
    clearTags();
    layer.classList.add('hidden');
    dimEl.classList.add('hidden');
    showChip('Resume<br>tutorial');
  }

  /** Back to the tips. The match may have moved on without them, so the caller
   *  can name a better step than the one the player left (`resumeAt`). */
  function resume() {
    if (!ACTIVE || !paused) return;
    paused = false;
    held = false;
    collapsed = false;
    showChip(false);
    layer.classList.remove('hidden');
    var at = -1;
    if (cfg.resumeAt) { try { at = indexOfId(cfg.resumeAt((current() || {}).id)); } catch (e) { at = -1; } }
    enter(at >= 0 ? at : Math.max(0, idx));
  }

  function isBusy() {
    try { return !!(cfg && cfg.busy && cfg.busy()); } catch (e) { return false; }
  }

  function current() { return (STEPS && STEPS[idx]) || null; }

  function indexOfId(id) {
    if (!STEPS) return -1;
    for (var i = 0; i < STEPS.length; i++) { if (STEPS[i].id === id) return i; }
    return -1;
  }

  /**
   * Move to the next step. A step names its successor with `next` (a branch lane
   * rejoining the trunk), otherwise the script runs in order; `route` steps
   * render nothing and hand straight on to whichever id they resolve to, which
   * is what lets one script follow either lane of a fork.
   */
  function advance() {
    // The note explains one jump; it does not follow the player onward.
    recoveryNote = '';
    var cur = current();
    var target = null;
    if (cur && cur.next) target = typeof cur.next === 'function' ? cur.next() : cur.next;
    enter(target ? indexOfId(target) : idx + 1);
  }

  /** Settle on step `i`, or the first one after it that has something to say. */
  function enter(i) {
    idx = i;
    // STEPS is null once the coach has stopped; a stale click on a card the
    // layer is already hiding must not throw its way out of the handler.
    if (!STEPS) return;
    // The skips and targets below read the screen as well as the state, and a
    // tip opened under a phase banner or a flying hit is a tip nobody reads.
    if (isBusy()) {
      if (!parked) parked = Date.now();
      if (Date.now() - parked < PARK_MAX_MS) { layer.classList.add('tut-parked'); dimEl.classList.add('hidden'); return; }
    }
    parked = 0;
    showChip(false);
    held = false;
    var guard = 0;
    while (idx >= 0 && idx < STEPS.length && guard++ < 60) {
      var s = STEPS[idx];
      if (s.gate) {
        var open = false;
        try { open = !!s.gate(); } catch (e) { open = true; }
        if (!open) { held = true; renderHeld(); return; }
        idx++;
        continue;
      }
      if (s.skipIf && s.skipIf()) { idx++; continue; }
      // Back on the rails before anything reasons about a board that is not
      // there. Strictly backwards, and at most once per step per advance, so a
      // requirement nothing can satisfy walks on instead of looping.
      if (s.requires && s.recoverTo && !recovered[s.id || idx]) {
        var ok = true;
        try { ok = !!s.requires(); } catch (e) { ok = true; }
        if (!ok) {
          var back = indexOfId(s.recoverTo);
          if (back >= 0 && back < idx) {
            recovered[s.id || idx] = true;
            recoveryNote = text(s.recoverNote) || '';
            idx = back;
            continue;
          }
        }
      }
      if (s.route) {
        var j = indexOfId(s.route());
        if (j < 0) { idx++; continue; }
        idx = j;
        continue;
      }
      break;
    }
    if (idx < 0 || idx >= STEPS.length) { stop(); return; }
    if (STEPS[idx].id) visited[STEPS[idx].id] = true;
    collapsed = false;
    shown++;
    lastRect = '';
    renderedKey = keyOf(current());
    renderStep();
  }

  /** The tap this step asked for has landed and the screen is still playing it
   *  out (`until.met`), or the page is not taking taps yet (`wait`). The tip
   *  used to stand there asking for a card that had already been played. */
  function watching(s) {
    if (!s || !s.until || s.quiet || s.gate) return false;
    try { return !!((s.until.met && s.until.met()) || (s.wait && s.wait())); } catch (e) { return false; }
  }

  /** Everything the card prints, so a change to any of it repaints. */
  function keyOf(s) {
    var det = detour();
    if (!det && watching(s)) return idx + '|watch';
    var key = idx + (det ? '|detour' : '|step') + (collapsed ? '|c' : '');
    if (det || !s) return key;
    if (typeof s.hint === 'function') key += '|' + text(s.hint);
    if (s.live) key += '|' + text(s.body);
    return key;
  }

  /** A modal the caller says is interrupting the script — point at its way out
   *  rather than at a button that is no longer reachable. */
  function detour() {
    return cfg && cfg.detour ? (cfg.detour() || null) : null;
  }

  /** A step's copy may be a string or a function of live state. Resolved at
   *  render time — which also means a rotation re-render picks up any change. */
  function text(v) {
    if (typeof v !== 'function') return v;
    try { return v(); } catch (e) { return ''; }
  }

  /** The parked card: the gate's own one-line hint, so the player knows what
   *  the coach is waiting for rather than staring at the last tip they read. */
  function renderHeld() {
    var s = STEPS[idx];
    if (!s) return;
    quietCard(s, !!s.skipTo);
    renderedKey = 'held|' + idx + '|' + text(s.hint);
  }

  /** One line and no shade: the player is playing and the tip is only saying
   *  what it is waiting for. */
  function quietCard(s, skippable) {
    layer.classList.add('tut-nodim');
    dimEl.classList.add('hidden');
    clearLock();
    clearShade();
    clearTags();
    // A page with a hint line of its own needs no second line over the board.
    var chip = false;
    try { chip = !skippable && !!(cfg.quietChip && cfg.quietChip()); } catch (e) { chip = false; }
    showChip(chip ? 'Tutorial<br>options' : false);
    if (chip) { ringEl.classList.add('off'); return; }
    cardEl.className = 'tut-card is-hint is-quiet';
    cardEl.dataset.step = text(s.title) || '';
    cardEl.dataset.stepId = s.id || '';
    cardEl.innerHTML =
      '<span class="tut-hint">' + (text(s.hint) || esc(text(s.title) || 'Play on')) + '</span>' +
      (skippable ? '<button class="tut-skip" type="button" title="Skip this step">Skip &#9656;</button>' : '') +
      '<button class="tut-quit" type="button" aria-label="Tutorial options">✕</button>';
    lastRect = '';
    position();
  }

  /** Skipping a gate gives up the chapter behind it, so it lands where the gate
   *  says rather than on the very lessons the wait was protecting. */
  function skipGate() {
    var s = STEPS[idx];
    held = false;
    var j = s && s.skipTo ? indexOfId(s.skipTo) : -1;
    enter(j < 0 ? idx + 1 : j);
  }

  function renderStep() {
    var det = detour();
    var s = det || current();
    if (!s) return;
    var waits = !!s.until && !det;
    layer.classList.remove('tut-parked');
    if (s.quiet) { quietCard(s, false); applyRecommendation(s); return; }
    if (!det && watching(s)) {
      quietCard({ id: s.id, title: s.title, hint: WATCH }, false);
      // Two seconds need no options button, and it would sit on the toasts.
      if (!chipEl.classList.contains('hidden')) { showChip(false); layer.classList.add('tut-parked'); }
      // Nothing is asked for, so nothing is ringed; a locked hand stays locked.
      applyRecommendation({ lock: s.waitLock || s.lock, lockAll: true });
      return;
    }
    // A free-play step ("carry on until you win") has no one control to point
    // at, and shading the board it is inviting you to use is the same
    // misleading grey-out as a dimmed choice. Drop the shade for those.
    if (layer) layer.classList.toggle('tut-nodim', !!s.nodim);
    if (dimEl) dimEl.classList.toggle('hidden', !!s.nodim);

    // Second stage: the player has read the tip and now needs the screen. The
    // card shrinks to a single line naming the tap, so it can sit clear of the
    // hand, the board or whatever the step is actually about.
    if (waits && collapsed) {
      cardEl.className = 'tut-card is-hint';
      cardEl.dataset.step = text(s.title);
      // Stable identity alongside the title, which is copy and gets reworded.
      cardEl.dataset.stepId = s.id || '';
      cardEl.innerHTML =
        '<span class="tut-hint">' + (text(s.hint) || esc(text(s.title))) + '</span>' +
        '<button class="tut-skip" type="button" title="Skip this step">Skip &#9656;</button>';
      position();
      applyRecommendation(s);
      applyShade(s);
      return;
    }

    // EVERY tip carries a button, so no card can sit on screen with no way past
    // it. A step that waits on a tap gets "Hide", never "Got it": the green
    // button there looked like the answer, and pressing it did nothing.
    cardEl.className = 'tut-card' + (s.finale ? ' is-finale' : '');
    cardEl.dataset.step = text(s.title);
    cardEl.dataset.stepId = s.id || '';
    var label = s.finish ? 'Finish' : 'Got it ▸';
    cardEl.innerHTML =
      '<div class="tut-head">' +
        '<span class="tut-kicker">' + esc(s.kicker || text(s.chapter) || ('Step ' + shown + ' of ' + total)) + '</span>' +
        '<button class="tut-quit" type="button" aria-label="Tutorial options">✕</button>' +
      '</div>' +
      '<h3 class="tut-title">' + esc(text(s.title)) + '</h3>' +
      (recoveryNote ? '<p class="tut-recover">' + recoveryNote + '</p>' : '') +
      '<p class="tut-body">' + text(s.body) + '</p>' +
      (s.finale ? '<div class="tut-reward" id="tutReward">Claiming your first-time reward…</div>' : '') +
      '<div class="tut-foot">' +
        (waits ? '<span class="tut-do">' + (text(s.hint) || esc(text(s.title))) + '</span>' : '') +
        (s.altLabel && !det && !waits
          ? '<button class="tut-alt" type="button">' + esc(s.altLabel) + '</button>'
          : '') +
        // On a detour the button dismisses the popup it is describing, rather
        // than advancing a step the player has not reached the end of.
        (waits ? '<button class="tut-hide" type="button">Hide</button>'
          : '<button class="tut-next" type="button"' + (det ? ' data-detour="1"' : '') + '>' + label + '</button>') +
      '</div>';
    position();
    applyRecommendation(s);
    applyShade(s);
    if (s.finale && cfg.onFinale) cfg.onFinale(document.getElementById('tutReward'), position);
  }

  /** A step's target may be a selector, or a function returning one — the
   *  Arena needs the latter, because the cells it points at only exist once a
   *  card is selected and it must fall back to the grid until then. */
  var recommended = null;

  /** Marks the step's suggested choice, so a broad spotlight can still advise.
   *  Exactly one element carries the class at a time, and it is always cleared
   *  when the step changes or the coach stops. */
  function applyRecommendation(s) {
    var sel = s && s.recommend;
    if (typeof sel === 'function') { try { sel = sel(); } catch (e) { sel = null; } }
    var node = null;
    if (sel) { try { node = document.querySelector(sel); } catch (e) { node = null; } }
    if (node === recommended) { applyLock(s, node); return; }
    if (recommended) recommended.classList.remove('tut-pick');
    recommended = node;
    if (recommended) { recommended.classList.add('tut-pick'); revealSideways(recommended); }
    applyLock(s, node);
  }

  /** The hand scrolls — sideways on a phone, downwards in the landscape side
   *  panel — so the card a tip names ("Tap Squire Bud") can sit out of sight
   *  with nothing to say it is there. Scroll only the nearest scroller:
   *  scrollIntoView would also move the page's overflow:hidden columns and
   *  shift the board. */
  function revealSideways(node) {
    var box = node.getBoundingClientRect();
    var floor = floorTop(window.innerHeight);
    for (var p = node.parentElement; p && p !== document.body; p = p.parentElement) {
      var cs = window.getComputedStyle(p);
      var wide = p.scrollWidth > p.clientWidth + 1 && /auto|scroll/.test(cs.overflowX);
      var tall = p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(cs.overflowY);
      if (!wide && !tall) continue;
      var view = p.getBoundingClientRect();
      var dx = wide ? into(box.left, box.right, Math.max(view.left, 0), Math.min(view.right, window.innerWidth)) : 0;
      var dy = tall ? into(box.top, box.bottom, Math.max(view.top, 0), Math.min(view.bottom, floor)) : 0;
      if (dx || dy) {
        try { p.scrollBy({ left: dx, top: dy, behavior: 'smooth' }); } catch (e) { p.scrollLeft += dx; p.scrollTop += dy; }
      }
      return;
    }
    function into(from, to, lo, hi) {
      return from < lo + 8 ? from - lo - 12 : to > hi - 8 ? to - hi + 12 : 0;
    }
  }

  var locked = [];

  function clearLock() {
    for (var i = 0; i < locked.length; i++) locked[i].classList.remove('tut-locked');
    locked = [];
  }

  /**
   * Shuts every member of the step's candidate set except the recommended one.
   * Re-run each frame off the same node `recommend` just resolved, so the two
   * can never disagree about which card is the open one, and so a re-rendered
   * hand (new nodes, same indices) is re-locked rather than left live.
   */
  function applyLock(s, open) {
    var sel = s && s.lock;
    if (typeof sel === 'function') { try { sel = sel(); } catch (e) { sel = null; } }
    // No set, or nothing recommended to leave open: lock nothing. Locking a set
    // with no open member would trap a player whose only legal tap is inside it.
    // `lockAll` is the exception, and it has to be declared: it says the step's
    // action lives somewhere else entirely — the tip card's Got it, a control
    // off to the side, the board — so shutting the whole set strands nobody.
    if (!sel || (!open && !(s && s.lockAll))) { if (locked.length) clearLock(); return; }
    var nodes;
    try { nodes = document.querySelectorAll(sel); } catch (e) { clearLock(); return; }
    var next = [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (open && (n === open || n.contains(open) || open.contains(n))) continue;
      next.push(n);
    }
    var same = next.length === locked.length;
    if (same) {
      for (var j = 0; j < next.length; j++) { if (next[j] !== locked[j]) { same = false; break; } }
    }
    if (same) return;
    clearLock();
    locked = next;
    for (var k = 0; k < locked.length; k++) locked[k].classList.add('tut-locked');
  }

  var shaded = [];

  function clearShade() {
    for (var i = 0; i < shaded.length; i++) shaded[i].classList.remove('tut-shaded');
    shaded = [];
    liftHosts(false);
  }

  var lifted = [];
  var liftZ = 199;

  /** The player has opened a menu the current step is not about (`cfg.aside`).
   *  The whole coach stands above the page, so its tip, ring and lifted hand
   *  covered what they had just asked to see. Synced before anything in tick()
   *  can return early: a lift left on by a parked step would do the same. */
  var aside = false;
  function syncAside() {
    var on = false;
    try { on = !confirming && !!(cfg && cfg.aside && cfg.aside(current())); } catch (e) { on = false; }
    if (on) liftHosts(false);
    if (on === aside) return;
    aside = on;
    layer.classList.toggle('tut-aside', on);
    dimEl.classList.toggle('tut-aside', on);
  }

  /**
   * Raises the containers named by `shadeHost` (the hand tray, the draw
   * reveal) between the shade and the layer, so their cards keep their own
   * colour instead of being flattened to grey by a screen-wide wash. They are
   * already untappable — a card that is out of play should read as disabled,
   * which `.tut-shaded` says on its own, not as part of a darkened backdrop.
   */
  function liftHosts(on) {
    var want = [];
    if (on && !aside) {
      var sel = cfg && cfg.shadeHost;
      if (typeof sel === 'function') { try { sel = sel(); } catch (e) { sel = null; } }
      if (sel) {
        (typeof sel === 'string' ? [sel] : sel).forEach(function (one) {
          var nodes;
          try { nodes = document.querySelectorAll(one); } catch (e) { return; }
          for (var i = 0; i < nodes.length; i++) want.push(nodes[i]);
        });
      }
    }
    for (var j = 0; j < lifted.length; j++) {
      if (want.indexOf(lifted[j]) === -1) {
        lifted[j].classList.remove('tut-lift');
        lifted[j].style.zIndex = lifted[j].dataset.tutZ || '';
        delete lifted[j].dataset.tutZ;
      }
    }
    var kept = [];
    for (var k = 0; k < want.length; k++) {
      var n = want[k];
      var already = lifted.indexOf(n) !== -1;
      if (!already) {
        // A host that already outranks the shade (a reveal overlay at 1200)
        // needs no help, and forcing it down to the lift height would bury it
        // under the very screen it is covering.
        var own = parseInt(window.getComputedStyle(n).zIndex, 10);
        if (isFinite(own) && own > liftZ) continue;
        n.dataset.tutZ = n.style.zIndex || '';
      }
      n.classList.add('tut-lift');
      n.style.zIndex = String(liftZ);
      kept.push(n);
    }
    lifted = kept;
  }

  /**
   * The shade is not decoration: everything it covers is off this step. But a
   * dimmed card still answered taps, so the hand read as greyed-out-but-live —
   * the player picked a card the coach had just darkened and the script carried
   * on describing a board they had not built. Anything under the shade that the
   * caller names in `shade` is made untappable for as long as it stays there,
   * which is the same contract `lock` already gives a candidate set.
   *
   * A node inside the spotlight (the step's own subject) is left alone, as is
   * anything already carrying `lock`'s own mark — that class says the same
   * thing and says it more loudly.
   */
  function applyShade(s) {
    var sel = cfg && cfg.shade;
    if (typeof sel === 'function') { try { sel = sel(); } catch (e) { sel = null; } }
    // Independent of the dim. `nodim` only says the screen keeps its colour; a
    // step can hand the screen back and still not be about the hand.
    if (!sel || (s && s.noshade)) { if (shaded.length) clearShade(); return; }
    var spot = spotlightRect(s);
    var next = [];
    (typeof sel === 'string' ? [sel] : sel).forEach(function (one) {
      var nodes;
      try { nodes = document.querySelectorAll(one); } catch (e) { return; }
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.classList.contains('tut-locked') || n.classList.contains('tut-pick')) continue;
        var r = rectOfNode(n);
        if (!r) continue;
        // Partly lit counts as lit: the spotlight is a union rect, so a card
        // clipped by its edge is still part of what the step is pointing at.
        if (spot && r.right > spot.left && r.left < spot.right &&
            r.bottom > spot.top && r.top < spot.bottom) continue;
        next.push(n);
      }
    });
    var same = next.length === shaded.length;
    if (same) {
      for (var j = 0; j < next.length; j++) { if (next[j] !== shaded[j]) { same = false; break; } }
    }
    if (same) {
      // The shaded set can hold still while the host set moves under it — a
      // drawer opening mid-step changes which hosts may be lifted, not which
      // cards are dimmed. Re-running the lift is idempotent, so ask every time
      // rather than only when the shade itself changes.
      liftHosts(shaded.length > 0);
      return;
    }
    clearShade();
    shaded = next;
    for (var k = 0; k < shaded.length; k++) shaded[k].classList.add('tut-shaded');
    liftHosts(shaded.length > 0);
  }

  function targetNode(s) {
    if (!s || !s.target) return null;
    var sel = typeof s.target === 'function' ? s.target() : s.target;
    if (!sel) return null;
    try { return document.querySelector(sel); } catch (e) { return null; }
  }

  function rectOfNode(n) {
    if (!n || !n.getClientRects || !n.getClientRects().length) return null;
    var r = n.getBoundingClientRect();
    return (r.width || r.height) ? r : null;
  }

  /**
   * The rect the spotlight lifts out of the dim. A step may name `highlight`
   * selectors alongside its target, and the hole becomes the union of them all.
   *
   * This matters because the dim reads as "disabled": the mulligan ringed only
   * its Keep/Redraw buttons, so the cards above — which you tap to choose what
   * to redraw — sat under the shade and looked greyed out. Anything the player
   * may touch on this step has to be inside the light. Selectors are matched
   * with querySelectorAll, so "every legal cell" and "every reachable node" are
   * one entry, not one per element.
   */
  function spotlightRects(s) {
    var rects = [];
    var first = rectOfNode(targetNode(s));
    if (first) rects.push(first);
    var extra = s && s.highlight;
    if (typeof extra === 'function') { try { extra = extra(); } catch (e) { extra = null; } }
    if (extra) {
      (typeof extra === 'string' ? [extra] : extra).forEach(function (sel) {
        var nodes = [];
        try { nodes = document.querySelectorAll(sel); } catch (e) { return; }
        for (var i = 0; i < nodes.length; i++) {
          var r = rectOfNode(nodes[i]);
          if (r) rects.push(r);
        }
      });
    }
    return rects;
  }

  function spotlightRect(s) {
    var rects = spotlightRects(s);
    if (!rects.length) return null;
    var top = Infinity, left = Infinity, right = -Infinity, bottom = -Infinity;
    rects.forEach(function (r) {
      if (r.top < top) top = r.top;
      if (r.left < left) left = r.left;
      if (r.right > right) right = r.right;
      if (r.bottom > bottom) bottom = r.bottom;
    });
    return { top: top, left: left, right: right, bottom: bottom,
             width: right - left, height: bottom - top };
  }

  /**
   * The safe area the phone actually leaves us, measured rather than assumed:
   * a hidden probe carries the env() insets as padding, so the tip card clears
   * the notch and the home indicator instead of tucking its Got it button
   * underneath them.
   */
  function safeInsets() {
    if (!safeProbe) return { top: 0, bottom: 0 };
    var cs = window.getComputedStyle(safeProbe);
    return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  }

  /**
   * Puts the shade's hole over the spotlight, and keeps the shade one step
   * under the layer's OWN z-index — which some pages raise per step so a tip
   * can sit above a drawer or a modal. Reading it back rather than hard-coding
   * a number means the shade follows every one of those bumps for free.
   */
  function syncDim(r) {
    if (!dimEl || !layer) return;
    var z = parseInt(window.getComputedStyle(layer).zIndex, 10);
    if (!isFinite(z)) z = 200;
    dimEl.style.zIndex = String(z - 2);
    liftZ = z - 1;
    if (!r) {
      dimEl.classList.add('whole');
      dimEl.style.left = dimEl.style.top = '-10px';
      dimEl.style.width = dimEl.style.height = '0px';
      return;
    }
    dimEl.classList.remove('whole');
    var pad = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    dimEl.style.left = Math.max(2, r.left - pad) + 'px';
    dimEl.style.top = Math.max(2, r.top - pad) + 'px';
    dimEl.style.width = Math.min(vw - 4, r.width + pad * 2) + 'px';
    dimEl.style.height = Math.min(vh - 4, r.height + pad * 2) + 'px';
  }

  /**
   * Finds the tip card a place. Every element the step talks about, asks for a
   * tap on, or that the player needs to play is an obstacle with a price, and
   * the cheapest spot on screen wins.
   *
   * It used to choose only "above" or "below" the highlight. On a phone on its
   * side neither fits, and the card lay across the one enemy it was asking the
   * player to tap; so sideways places are tried as well.
   */
  function position() {
    var s = detour() || current();
    var vh = window.innerHeight, vw = window.innerWidth;
    var safe = safeInsets();
    var gap = 14, pad = 8, edge = 8;
    var h = cardEl.offsetHeight || 160, w = cardEl.offsetWidth || 300;
    var minTop = safe.top + 8;
    // The usable room stops at the page's bottom-docked chrome (cfg.floor),
    // not the screen edge: measured to the edge, a card that "fit" below its
    // target slid under the shield dock and hid its own button there.
    var maxTop = Math.max(minTop, Math.min(vh - safe.bottom, floorTop(vh)) - h - 8);
    var quiet = held || confirming || !!(s && s.quiet) || (!detour() && watching(s));
    var r = quiet ? null : spotlightRect(s);
    if (r && !r.width && !r.height) r = null;
    ringEl.classList.toggle('off', !r);
    syncDim(r);
    if (r) {
      ringEl.style.left = Math.max(2, r.left - pad) + 'px';
      ringEl.style.top = Math.max(2, r.top - pad) + 'px';
      ringEl.style.width = Math.min(vw - 4, r.width + pad * 2) + 'px';
      ringEl.style.height = Math.min(vh - 4, r.height + pad * 2) + 'px';
    }

    var walls = [];
    function wall(rect, price) {
      if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
      // A target as big as the screen (the whole board) cannot be stepped
      // round, and pricing it like a button would push the card off the rest.
      if (rect.width * rect.height > vw * vh * 0.4) price = Math.min(price, 20);
      walls.push({ r: rect, price: price });
    }
    if (!confirming) {
      avoided(detour() || s).forEach(function (x) { wall(x, 900); });
      if (!quiet) spotlightRects(s).forEach(function (x) { wall(x, 500); });
      if (recommended) wall(rectOfNode(recommended), 900);
      if (cfg.keepOut) { try { (cfg.keepOut() || []).forEach(function (x) { wall(x, 30); }); } catch (e) { /* no strip to keep clear */ } }
      playAreas().forEach(function (x) { wall(x, quiet || collapsed || (s && s.until) ? 60 : 12); });
    }

    var xs = [(vw - w) / 2];
    if (vw - w > 60) {
      xs.push(edge, vw - w - edge);
      if (r) xs.push(r.right + gap, r.left - gap - w, (r.left + r.right - w) / 2);
    }
    var ys = [(minTop + maxTop) / 2, minTop, maxTop];
    if (r) ys.push(r.bottom + gap, r.top - gap - h);
    for (var y = minTop; y < maxTop; y += 14) ys.push(y);
    var cx = r ? (r.left + r.right) / 2 : vw / 2;
    // With nothing to point at, a one-line card belongs at the top, out of play.
    var cy = r ? (r.top + r.bottom) / 2 : quiet && !confirming ? minTop : vh / 2;
    var best = null, bestCost = Infinity;
    xs.forEach(function (x) {
      x = Math.max(edge, Math.min(vw - w - edge, x));
      ys.forEach(function (top) {
        top = Math.max(minTop, Math.min(maxTop, top));
        var cost = (Math.abs(top + h / 2 - cy) + Math.abs(x + w / 2 - cx) * 0.6) / 100;
        for (var i = 0; i < walls.length; i++) {
          var k = walls[i].r;
          var ox = Math.min(x + w, k.right) - Math.max(x, k.left);
          var oy = Math.min(top + h, k.bottom) - Math.max(top, k.top);
          if (ox > 2 && oy > 2) cost += walls[i].price * (0.15 + (ox * oy) / Math.min(w * h, k.width * k.height));
        }
        if (cost < bestCost) { bestCost = cost; best = [x, top]; }
      });
    });
    cardEl.style.bottom = 'auto';
    cardEl.style.transform = 'none';
    cardEl.style.left = Math.round(best[0]) + 'px';
    cardEl.style.top = Math.round(best[1]) + 'px';
    placeTags(quiet ? null : s);
  }

  function clearTags() { if (tagBox) { tagBox.innerHTML = ''; lastTags = ''; } }

  /** Name labels beside the real thing. Clear of the thing, and on screen. */
  function placeTags(s) {
    var list = [];
    if (s && s.tags) { try { list = s.tags() || []; } catch (e) { list = []; } }
    var html = '';
    list.forEach(function (tag) {
      var r = tag && rectOf(tag.sel);
      if (!r) return;
      var left = Math.max(30, Math.min(window.innerWidth - 30, r.left + r.width / 2));
      html += '<i class="tut-dotring" style="left:' + Math.round(r.left - 5) + 'px;top:' + Math.round(r.top - 5) +
        'px;width:' + Math.round(r.width + 10) + 'px;height:' + Math.round(r.height + 10) + 'px"></i>' +
        '<span class="tut-tag' + (tag.above ? ' is-above' : '') + '" style="left:' + Math.round(left) + 'px;top:' +
        Math.round(tag.above ? r.top - 8 : r.bottom + 8) + 'px">' + esc(tag.text) + '</span>';
    });
    if (html !== lastTags) { lastTags = html; tagBox.innerHTML = html; }
  }

  /** Top of the highest visible bottom-docked bar named by cfg.floor (the
   *  shield dock), or the viewport height when none is showing. Only bars in
   *  the lower half count, so a docked sheet stretched up the screen cannot
   *  squeeze the card out entirely. */
  function floorTop(vh) {
    var top = vh;
    (cfg && cfg.floor || []).forEach(function (sel) {
      var nodes = [];
      try { nodes = document.querySelectorAll(sel); } catch (e) { return; }
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (!n || !n.getClientRects || !n.getClientRects().length) continue;
        if (window.getComputedStyle(n).visibility === 'hidden') continue;
        var r = n.getBoundingClientRect();
        if (r.height > 0 && r.top > vh * 0.5 && r.top < top) top = r.top;
      }
    });
    return top;
  }

  /** What the step's copy is about beyond its ring: read it, so stay off it. */
  function avoided(s) {
    var sel = s && s.avoid;
    if (typeof sel === 'function') { try { sel = sel(); } catch (e) { sel = null; } }
    return sel ? rectsOf(sel) : [];
  }

  /** The regions a player touches to actually play, which a read hint must clear. */
  function playAreas() {
    var out = [];
    (cfg.playAreas || []).forEach(function (sel) {
      var nodes = [];
      // querySelectorAll, not querySelector: the Arena names the *lit cells*
      // rather than the whole grid, because a 3x3 board fills a phone and
      // demanding the hint clear all of it leaves nowhere for it to go.
      try { nodes = document.querySelectorAll(sel); } catch (e) { return; }
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        // getClientRects, not offsetParent: offsetParent is null for a
        // position:fixed element, and the Arena's action bar and hand fan are
        // both fixed on a phone — testing offsetParent called them invisible
        // and let the hint sit straight on top of End Turn.
        if (!n || !n.getClientRects || !n.getClientRects().length) continue;
        var r = n.getBoundingClientRect();
        if (r.height > 40) out.push(r);
      }
    });
    return out;
  }

  /** Rect of a selector, or null — used for the control a card must not cover. */
  function rectOf(sel) {
    var n = null;
    try { n = document.querySelector(sel); } catch (e) { return null; }
    if (!n || !n.getBoundingClientRect) return null;
    var r = n.getBoundingClientRect();
    return (r.width || r.height) ? r : null;
  }

  /** Every on-screen rect for a selector or a list of them. */
  function rectsOf(sel) {
    var out = [];
    (typeof sel === 'string' ? [sel] : sel || []).forEach(function (one) {
      var nodes = [];
      try { nodes = document.querySelectorAll(one); } catch (e) { return; }
      for (var i = 0; i < nodes.length; i++) { var r = rectOfNode(nodes[i]); if (r) out.push(r); }
    });
    return out;
  }

  function tick() {
    if (!ACTIVE) return;
    raf = window.requestAnimationFrame(tick);
    if (paused) {
      if (cfg.autoResume && cfg.autoResume()) resume();
      return;
    }
    syncAside();
    if (confirming) return;
    if (parked) { enter(idx); return; }
    var s = current();
    if (!s) return;
    // The player can run ahead of the tips. The caller knows when a step's
    // moment has gone; forwards only, or it would undo its own progress.
    if (cfg.jump) {
      var ahead = -1;
      try { ahead = indexOfId(cfg.jump(s.id)); } catch (e) { ahead = -1; }
      if (ahead > idx) { enter(ahead); return; }
    }
    if (held) {
      var open = false;
      try { open = !!(s.gate && s.gate()); } catch (e) { open = true; }
      if (open) { enter(idx); return; }
      // What the gate waits for changes while it waits ("Raydile's move", then
      // "the enemy is acting"), so its line is re-read, never printed once.
      if (renderedKey !== 'held|' + idx + '|' + text(s.hint)) renderHeld();
      return;
    }
    if (s.until && !detour()) {
      var done = false;
      try { done = !!s.until(); } catch (e) { done = false; }
      if (done) { advance(); return; }
    }
    // Cheap re-layout: only touch the DOM when the copy or the target moved.
    var det = detour();
    // A hint can name a two-tap path through the FAB ("Tap your Knight, then
    // Map key"); once the first tap lands it has to say what is left, so its
    // text is part of the key.
    var key = keyOf(s);
    if (key !== renderedKey) { renderedKey = key; lastRect = ''; renderStep(); return; }
    if (!det && watching(s)) return;
    // Watch the whole spotlight, not just the target: a step highlighting the
    // legal cells has to re-light when the set of lit cells changes.
    var r = spotlightRect(det || s);
    var rect = r ? [r.left, r.top, r.width, r.height].join(',') : 'none';
    applyRecommendation(det || s);
    if (recommended) { var rr = recommended.getBoundingClientRect(); rect += '|' + rr.left + ',' + rr.top; }
    // A tray sliding up under the card is not the target, so it has to be
    // watched too: the tip was left lying across the card preview.
    avoided(det || s).concat(playAreas()).forEach(function (x) { rect += '|' + Math.round(x.top) + ',' + Math.round(x.left); });
    if (rect !== lastRect) { lastRect = rect; position(); }
    if ((det || s).quiet) return;
    applyShade(det || s);
  }

  // ---- rotation -----------------------------------------------------------

  var viewportTimer = 0;

  /**
   * A rotation invalidates everything the placement was measured from: the
   * safe-area insets swap, the card's own width changes with the landscape
   * media query (so its height does too), the play areas move, and in Siege the
   * map is re-drawn on a transposed axis entirely.
   *
   * The rAF tick alone is not enough. It repositions only when the spotlight
   * RECT STRING changes, which silently misses the case where it reads 'none'
   * both before and after — a target that exists in only one layout, like the
   * Arena's desktop-only #btnEndTurn — leaving the card parked where the old
   * orientation put it. So a viewport change forces a full re-render.
   *
   * Debounced past adventure.js's own 150ms map re-render, because resize fires
   * in bursts through a rotation and the ring has to land on the transposed
   * nodes rather than on their old geometry.
   */
  function onViewportChange() {
    if (!ACTIVE) return;
    if (viewportTimer) clearTimeout(viewportTimer);
    viewportTimer = setTimeout(function () {
      viewportTimer = 0;
      if (!ACTIVE) return;
      if (paused || parked) return;
      if (confirming) { position(); return; }
      redraw();
      // Re-measure once more on the next frame: the card's height is only
      // final after the new width has reflowed its copy.
      window.requestAnimationFrame(function () { if (ACTIVE) position(); });
    }, 220);
  }

  var VIEWPORT_EVENTS = ['resize', 'orientationchange'];

  function watchViewport(on) {
    var fn = on ? 'addEventListener' : 'removeEventListener';
    VIEWPORT_EVENTS.forEach(function (ev) { window[fn](ev, onViewportChange); });
    // iOS reports a rotation on visualViewport before window.resize settles.
    if (window.visualViewport) window.visualViewport[fn]('resize', onViewportChange);
  }

  // ---- lifecycle ----------------------------------------------------------

  /**
   * @param options {steps, playAreas, floor, detour, onDetourContinue, onFinale,
   *                 onAlt, onStop, bodyClass, busy, jump, keepOut, quietChip, resumeAt, autoResume,
   *                 leaveLabel, leaveNote}
   *   busy: true while an animation owns the screen; the next tip waits for it.
   *   leaveLabel: names a third way out of the ✕ card, for a caller whose
   *   tutorial can end (Siege's practice run) rather than only go quiet.
   *   keepOut: rects the card stays off whenever it can (where toasts appear).
   *   quietChip: true where the page shows its own hint line, so gates and quiet
   *   steps fold down to the edge button.
   *   floor: selectors for bottom-docked chrome the card must stay above.
   */
  function start(options) {
    if (ACTIVE) return;
    cfg = options || {};
    STEPS = cfg.steps || [];
    if (!STEPS.length) { cfg = null; return; }
    ACTIVE = true;
    visited = {};
    total = STEPS.filter(function (s) { return !s.route && !s.gate; }).length;
    idx = -1;
    shown = 0;
    collapsed = false;
    held = false;
    parked = 0;
    confirming = false;
    paused = false;
    lastRect = '';
    renderedKey = '';
    recoveryNote = '';
    recovered = {};
    if (!layer) buildLayer();
    layer.classList.remove('hidden');
    chipEl.classList.add('hidden');
    if (cfg.bodyClass) document.body.classList.add(cfg.bodyClass);
    advance();
    watchViewport(true);
    raf = window.requestAnimationFrame(tick);
  }

  /**
   * Swap in a new chapter without tearing the overlay down — used when the
   * Arena finale offers an Advanced Tutorial and the same match keeps going.
   */
  function continueWith(newSteps, patch) {
    if (!ACTIVE) {
      var opts = patch || {};
      opts.steps = newSteps || [];
      start(opts);
      return;
    }
    if (patch) {
      Object.keys(patch).forEach(function (k) {
        if (k === 'steps') return;
        cfg[k] = patch[k];
      });
    }
    STEPS = newSteps || [];
    if (!STEPS.length) { stop(); return; }
    total = STEPS.filter(function (s) { return !s.route && !s.gate; }).length;
    idx = -1;
    shown = 0;
    collapsed = false;
    held = false;
    visited = {};
    lastRect = '';
    renderedKey = '';
    recoveryNote = '';
    recovered = {};
    advance();
  }

  function stop() {
    if (!ACTIVE) return;
    ACTIVE = false;
    held = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
    watchViewport(false);
    if (viewportTimer) { clearTimeout(viewportTimer); viewportTimer = 0; }
    if (recommended) { recommended.classList.remove('tut-pick'); recommended = null; }
    clearLock();
    clearShade();
    if (layer) layer.classList.add('hidden');
    // The shade is its own element, a sibling of the layer rather than a child
    // of it (so a lifted host can sit between the two) — hiding the layer left
    // the screen-wide wash painted over a live board with no tip on it, which
    // is what the player saw after the advanced chapter finished and they were
    // handed the rest of the battle to play out.
    if (dimEl) dimEl.classList.add('hidden');
    if (chipEl) chipEl.classList.add('hidden');
    clearTags();
    confirming = false;
    paused = false;
    parked = 0;
    var done = cfg;
    if (done && done.bodyClass) document.body.classList.remove(done.bodyClass);
    cfg = null;
    STEPS = null;
    if (done && done.onStop) done.onStop();
  }

  window.TutorialCoach = {
    start: start,
    stop: stop,
    continueWith: continueWith,
    active: function () { return ACTIVE; },
    paused: function () { return paused; },
    /** The line a waiting step is asking for, as plain text, or ''. The Arena's
     *  own hint bar prints it, so the bar and the tip can never disagree. */
    ask: function () {
      var s = current();
      if (!ACTIVE || paused || confirming || parked || held || !s || !s.until || s.quiet || detour()) return '';
      if (watching(s)) return WATCH;
      return String(text(s.hint) || '').replace(/<[^>]+>/g, '');
    },
    /** Which step ids have actually been shown — fork routing keys off this. */
    visited: function () { return visited || {}; }
  };
})();
