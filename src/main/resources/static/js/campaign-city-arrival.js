/*
 * Walking into a city, seen through Bob's eyes: he goes in under the gate and down a painted street past a few
 * everyday moments that show how the realm's element is lived with. It covers the time the 3D city takes to build.
 * Everyday life only: no story beat, clue or quest belongs in these lines (docs/STORYBOARD.md).
 *
 * CampaignCityArrival.play({ id, name, brief }) -> { done: Promise, ready(), cancel() }
 *   id: a realm or 'sanctuary'; brief: a return visit, one moment instead of three. The scene ends by itself once it has
 *   played AND ready() was called; Skip or Escape ends it as soon as the city stands.
 *
 * Building the city blocks the page for a moment, so nothing here is moved by script once it has started: the whole walk
 * is laid out beforehand as Web Animations on transform and opacity, which the browser's compositor keeps running.
 * Every piece is a flat card placed by its own scale (no preserve-3d: iPhones sort that wrongly, see .pp-world).
 *
 * Godot: a Path3D walk past Sprite3D billboards with an AnimationPlayer per moment, over ResourceLoader's threaded load.
 */
(function (root) {
  'use strict';
  var EYE = 1.5, STOP = 3.45;   // world units: about one per metre; STOP is how far he stands from a moment
  var ART = '/img/campaign/arrival/';

  /*
   * Painted art: one street per city and the townsfolk cut out of painted sheets, in that realm's colours. Emberfall, Frostveil,
   * Zephyr Reach and Rootwild have streets of their own; the other nine are regraded from those four until they get theirs (drop
   * a new <city>-street.webp in, 1920x1280, and set its `eye`).
   * Each piece: [height in hundredths of a unit, width / height].
   */
  var FOLK = { baker: [172, 0.963], laundry: [184, 0.907], smith: [196, 0.55], child: [112, 0.49], garden: [184, 0.856], stall: [188, 0.979], elder: [166, 0.959] };

  /** One thing in a moment, in hundredths of a unit from the left end and the ground. `move` names a CSS loop. */
  function folk(city, name, x, move, flip) { var f = FOLK[name]; return { src: ART + city + '-' + name + '.webp', x: x, y: 0, w: f[0] * f[1], h: f[0], move: move || 'breathe', flip: flip }; }
  function pal(id, x, size, move, flip, y) { return { src: '/img/siegelings/' + id + '.webp', x: x, y: y || 0, w: size, h: size, move: move || 'breathe', flip: flip, pal: true }; }
  function steam(x, y, n) { var out = []; for (var i = 0; i < (n || 3); i++) out.push({ x: x + (i % 2 ? 8 : -4), y: y, w: 30, h: 30, move: 'rise', late: i * 0.7, glow: 'puff' }); return out; }
  function sparks(x, y) { return [-1, 0, 1].map(function (i) { return { x: x + i * 9, y: y, w: 9, h: 9, move: i < 0 ? 'spark-l' : i ? 'spark-r' : 'spark', late: 0.1 * (i + 1), glow: 'spark' }; }); }

  /*
   * The moments: [line, its pieces], drawn back to front on a stage WIDE across. `eye` is where the street's vanishing point
   * is in its painting, as a share of the height.
   */
  var WIDE = 212;
  var CITIES = {
    fire: { name: 'Emberfall', eye: 0.635, air: 'ember', moments: [
      ['Nobody in Emberfall owns a match. The baker just asks Sundile nicely.', function (c) { return [].concat(folk(c, 'baker', 4), steam(128, 166), pal('sundile', 129, 82, 'hop', true)); }],
      ['Washing hung over warm stone is dry before you reach the last peg.', function (c) { return [folk(c, 'laundry', 4), pal('emberfox', 123, 88, 'breathe', true)]; }],
      ['The forges never cool. Children here learn to count by the hammer.', function (c) { return [].concat(folk(c, 'smith', 16), sparks(78, 78), folk(c, 'child', 138, 'hop')); }]
    ] },
    ice: { name: 'Frostveil', eye: 0.645, air: 'snow', moments: [
      ['Apples keep for a year in Frostveil. The whole street is the pantry.', function (c) { return [folk(c, 'stall', 0), pal('icewee', 127, 84, 'hop', true)]; }],
      ['Washing freezes stiff by noon, so you carry it home like planks.', function (c) { return [folk(c, 'laundry', 2), pal('fawny', 119, 92, 'breathe', true)]; }],
      ['Nobody buys a winter coat here. You borrow Cozycub.', function (c) { return [pal('cozycub', 74, 134, 'breathe', true), folk(c, 'child', 26, 'hop')]; }]
    ] },
    wind: { name: 'Zephyr Reach', eye: 0.64, air: 'leaf', moments: [
      ['Laundry day takes a good grip, and a Breezee to fetch what gets away.', function (c) { return [folk(c, 'laundry', 0), pal('breezee', 123, 88, 'float', true, 96)]; }],
      ['Hold on to your hat. That is the third one caught this morning.', function (c) { return [folk(c, 'elder', 0), pal('gagglestand', 119, 92, 'hop', true)]; }],
      ['Children here learn to float before they learn to climb.', function (c) { var k = folk(c, 'child', 30, 'float'); k.y = 52; return [k, pal('cloudpuff', 94, 104, 'float', true, 34)]; }]
    ] },
    earth: { name: 'Rootwild', eye: 0.605, air: 'leaf', moments: [
      ['Houses here are planted, not built. Watering the walls is a morning chore.', function (c) { return [folk(c, 'garden', 0), pal('squirebud', 133, 78, 'hop', true)]; }],
      ['Market day: the apples picked the stall, and Applehead picked the apples.', function (c) { return [folk(c, 'stall', 0), pal('applehead', 125, 86, 'hop', true)]; }],
      ['A patient Cacty makes a very good hat stand.', function (c) { return [pal('cacty', 109, 102, 'breathe', true), folk(c, 'elder', -2)]; }]
    ] },
    water: { name: 'Tideglass', eye: 0.64, air: 'bubble', moments: [
      ['Nobody in Tideglass carries water. You hold out the can, and Spoutyl fills it.', function (c) { return [folk(c, 'garden', 0), pal('spoutyl', 121, 90, 'hop', true)]; }],
      ['Clawkid hands up the pegs, and snips anything you say you are tired of.', function (c) { return [folk(c, 'laundry', 0), pal('clawkid', 127, 84, 'hop', true)]; }],
      ['When the tide covers the street, Shellpack is the school bus.', function (c) { var k = folk(c, 'child', 84, 'bob'); k.y = 66; return [k, pal('shellpack', 40, 142, 'bob', true)]; }]
    ] },
    metal: { name: 'Ironhold', eye: 0.635, air: 'spark', moments: [
      ['Nothing in Ironhold is broken. It is only waiting its turn at the anvil.', function (c) { return [].concat(pal('constructo', 83, 128, 'breathe', true), folk(c, 'smith', 8), sparks(70, 78)); }],
      ['Breakfast runs on steam. Steamy sits by the oven and keeps the time.', function (c) { return [].concat(folk(c, 'baker', -2), steam(122, 166), pal('steamy', 113, 98, 'breathe', true)); }],
      ['One whistle wakes the town. The children race the machines to school.', function (c) { return [pal('siegebot', 77, 134, 'hop'), folk(c, 'child', 24, 'hop')]; }]
    ] },
    electric: { name: 'Stormspire', eye: 0.645, air: 'spark', moments: [
      ['The oven heats as fast as Staticap is feeling cheerful.', function (c) { return [].concat(folk(c, 'baker', 0), steam(124, 166), pal('staticap', 125, 86, 'hop', true)); }],
      ['Monkwatt lights the street lamps. One tap each, and never on time.', function (c) { return [pal('newt', 128, 80, 'breathe', true), pal('monkwatt', 44, 108, 'hop'), folk(c, 'child', 6)]; }],
      ['Clothes come off the line crackling. Nobody here hugs before supper.', function (c) { return [].concat(folk(c, 'laundry', 0), pal('blinky', 129, 82, 'hop', true), sparks(36, 120)); }]
    ] },
    poison: { name: 'Venomfen', eye: 0.605, air: 'spore', moments: [
      ['Gloves go on before shoes in Venomfen. Some of the flowers bite first.', function (c) { return [folk(c, 'garden', 0), pal('spookweed', 123, 88, 'breathe', true)]; }],
      ['Two baskets are for eating, and one is for coughs. Do ask which.', function (c) { return [folk(c, 'stall', 0), pal('slimy', 109, 102, 'float', true)]; }],
      ['Slandy will hold your hat for you. You may not want it back.', function (c) { return [folk(c, 'elder', -4), pal('slandy', 107, 104, 'hop', true, -14)]; }]
    ] },
    light: { name: 'Dawnhaven', eye: 0.64, air: 'mote', moments: [
      ['Every oven is lit by one sunbeam at dawn. Glowy carries it door to door.', function (c) { return [].concat(folk(c, 'baker', -4), steam(120, 166), pal('glowy', 107, 104, 'float', true, 6)); }],
      ['The sun bleaches, dries and folds. It is only bad at socks.', function (c) { return [folk(c, 'laundry', 0), pal('glowbear', 123, 88, 'breathe', true)]; }],
      ['Anyone afraid of the dark may borrow Glowbear for the night.', function (c) { return [pal('glowbear', 69, 142, 'breathe', true), folk(c, 'child', 24, 'hop')]; }]
    ] },
    shadow: { name: 'Gloamwood', eye: 0.605, air: 'mote', moments: [
      ['The market opens when the lamps go out. You shop by trust.', function (c) { return [folk(c, 'stall', 0), pal('umbry', 103, 108, 'float', true)]; }],
      ['Your shadow says good evening first. It is only polite to lift your hat.', function (c) { var twin = folk(c, 'elder', 62, 'bob', true); twin.shade = true; return [twin, folk(c, 'elder', 0)]; }],
      ['Voib swallows the noise from the street, so the little ones sleep in.', function (c) { return [folk(c, 'child', 32), pal('Voib', 86, 116, 'float', true, 62)]; }]
    ] },
    psychic: { name: 'Dreamfold', eye: 0.64, air: 'bubble', moments: [
      ['To buy an apple, think of an apple. Try not to think of soup.', function (c) { return [folk(c, 'stall', 0), pal('thinky', 107, 104, 'float', true, 4)]; }],
      ['Children trade dreams like cards. Papapa has one of everything.', function (c) { return [pal('papapa', 84, 124, 'breathe', true), folk(c, 'child', 22, 'hop')]; }],
      ['Flowers open for whoever they like best. Luvy is a great favourite.', function (c) { return [folk(c, 'garden', 0), pal('luvy', 127, 84, 'hop', true)]; }]
    ] },
    undead: { name: 'Hollow March', eye: 0.645, air: 'mote', moments: [
      ['Bony still comes to market every morning. Seventy years, and never late.', function (c) { return [folk(c, 'stall', 0), pal('bony', 99, 112, 'breathe', true)]; }],
      ['Hats are lifted to everyone on this street, living or not.', function (c) { return [folk(c, 'elder', -2), pal('mors', 93, 118, 'float', true, 20)]; }],
      ['Every table keeps one extra chair, so the baker makes one extra loaf.', function (c) { return [].concat(folk(c, 'baker', -2), steam(122, 166), pal('bony', 107, 104, 'hop', true)); }]
    ] },
    sanctuary: { name: 'Sanctuary City', eye: 0.64, air: 'leaf', moments: [
      ['Twelve realms, one market. You can smell which stall is whose.', function (c) { return [pal('fawny', 141, 70, 'breathe', true), folk(c, 'stall', 0), pal('sundile', 112, 72, 'hop', true)]; }],
      ['The smith mends swords for the Arena, and pans for everybody else.', function (c) { return [].concat(folk(c, 'smith', 8), sparks(70, 78), pal('constructo', 99, 112, 'breathe', true)); }],
      ['Every realm shares one school. Nobody sits beside Cacty twice.', function (c) { return [pal('spoutyl', 2, 84, 'hop'), folk(c, 'child', 72), pal('cacty', 120, 86, 'hop', true)]; }]
    ] }
  };
  function streetOf(id) { return ART + id + '-street.webp'; }
  /** Fetch a city's pictures ahead of time: Bob is beside it, and may walk in. */
  var fetched = {};
  function warm(id) {
    if (!CITIES[id] || fetched[id]) return; fetched[id] = [streetOf(id)];
    CITIES[id].moments.forEach(function (m) { m[1](id).forEach(function (b) { if (b.src && fetched[id].indexOf(b.src) < 0) fetched[id].push(b.src); }); });
    fetched[id] = fetched[id].map(function (src) { var i = new Image(); i.src = src; return i; });
  }

  /* ---- The walk ---- */
  var current = null, calm = function () { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); };
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  /** When he is where: the gate, a stop before each moment, and on into the city. Times in ms. */
  function plan(n) {
    var GATE = 1700, WALK = 1150, LOOK = 3300, keys = [[0, -2.4, 0], [500, -2.2, 0], [GATE, 1.2, 0]], stops = [], t = GATE;
    for (var i = 0; i < n; i++) {
      var z = 6.4 + i * 6.4, side = i % 2 ? 1 : -1;
      if (i) { keys.push([t + 520, z - 6.4 + 0.2, side * 0.75]); }   // round the last one, on the open side
      t += WALK; keys.push([t, z - STOP - 0.25, side * 0.1]); t += LOOK; keys.push([t, z - STOP + 0.1, side * 0.16]);
      stops.push({ from: i ? t - LOOK - WALK * 0.35 : t - LOOK - WALK * 0.5, at: t - LOOK, to: t, z: z, x: side * 0.14 });
    }
    keys.push([t + 1100, 6.4 * n + 1.5, -stops[n - 1].x * 2.6]);
    return { keys: keys, stops: stops, total: t + 1100 };
  }
  function where(keys, t) {
    for (var i = 1; i < keys.length; i++) if (t <= keys[i][0]) { var a = keys[i - 1], b = keys[i], k = ease((t - a[0]) / (b[0] - a[0])); return { z: a[1] + (b[1] - a[1]) * k, x: a[2] + (b[2] - a[2]) * k }; }
    var e = keys[keys.length - 1]; return { z: e[1], x: e[2] };
  }

  function play(opts) {
    if (current) current.cancel();
    var id = CITIES[opts.id] ? opts.id : 'sanctuary', city = CITIES[id], still = calm();
    var name = opts.name || city.name, list = city.moments;
    if (opts.brief) list = [list[(opts.visit || 0) % list.length]];
    var way = plan(list.length), total = way.total, W = root.innerWidth, H = root.innerHeight;
    var F = Math.min(H * (W > H ? 1.06 : 0.72), W * 1.68), feet = F * EYE / (STOP - 0.1), hy = Math.min(H * 0.58, H * (W > H ? 0.95 : 0.9) - feet), samples = [], anims = [], timers = [], i;
    var el = document.createElement('div'), held = document.activeElement;
    warm(id);
    el.className = 'ca-scene' + (still ? ' is-still' : ''); el.dataset.city = id;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Entering ' + name);
    el.innerHTML = '<div class="ca-world"><img class="ca-street" alt="" draggable="false" src="' + streetOf(id) + '"><div class="ca-items"></div></div><div class="ca-air" aria-hidden="true"></div>' +
      '<div class="ca-title"><small>Entering</small><b></b></div><div class="ca-lines" aria-hidden="true"></div><p class="ca-live" aria-live="polite"></p><p class="ca-wait">Almost there…</p><button type="button" class="ca-skip">Skip <span aria-hidden="true">▸▸</span></button>';
    el.querySelector('.ca-title b').textContent = name;
    var items = el.querySelector('.ca-items'), world = el.querySelector('.ca-world'), street = el.querySelector('.ca-street');
    // The painting covers the screen with its own vanishing point on the scene's, and grows about that point as he walks.
    var size = Math.max(W * 1.06 / 1920, hy * 1.04 / (city.eye * 1280), (H - hy) * 1.06 / ((1 - city.eye) * 1280));
    street.style.cssText = 'width:' + (1920 * size).toFixed(1) + 'px;height:' + (1280 * size).toFixed(1) + 'px;left:' + (W / 2 - 960 * size).toFixed(1) + 'px;top:' + (hy - city.eye * 1280 * size).toFixed(1) + 'px;transform-origin:50% ' + city.eye * 100 + '%';

    // Without motion he does not walk: each stop is a picture, and the next one fades in over it.
    var times = [], step = still ? 0 : 150;
    if (still) way.stops.forEach(function (s, n) { times.push([n ? s.from : 0, s.at]); times.push([s.to + (n === way.stops.length - 1 ? 1100 : 250), s.at]); });
    else for (i = 0; i <= total; i += step) times.push([i, i]);
    if (times[times.length - 1][0] < total) times.push([total, still ? times[times.length - 1][1] : total]);
    times.forEach(function (q) { var c = where(way.keys, q[1]); samples.push({ o: Math.min(1, q[0] / total), x: c.x, z: c.z }); });

    function run(node, frames, o) { var a = node.animate(frames, Object.assign({ duration: total, fill: 'both', easing: 'linear' }, o)); anims.push(a); return a; }
    /** A card standing in the street: feet at (x, y, z), w by h units, drawn to be sharp at distance `near`. */
    function stand(x, y, z, w, h, near, cls) {
      var d = document.createElement('div'), k0 = F / near; d.className = 'ca-card ' + (cls || '');
      d.style.cssText = 'width:' + (w * k0).toFixed(1) + 'px;height:' + (h * k0).toFixed(1) + 'px;margin-left:' + (-w * k0 / 2).toFixed(1) + 'px;margin-top:' + (-h * k0).toFixed(1) + 'px;z-index:' + Math.round(1000 - z * 20);
      items.appendChild(d);
      run(d, samples.map(function (s) {
        var dist = z - s.z, k = F / Math.max(0.35, dist);
        var seen = dist < 0.45 ? 0 : dist < 0.95 ? (dist - 0.45) * 2 : 1;
        if (cls === 'is-moment') seen = Math.min(seen, Math.max(0, 8.2 - dist));   // one moment at a time: the next comes out of the distance
        return { offset: s.o, opacity: seen, transform: 'translate(' + (W / 2 + (x - s.x) * k).toFixed(1) + 'px,' + (hy + (EYE - y) * k).toFixed(1) + 'px) scale(' + (k / k0).toFixed(4) + ')' };
      }));
      return d;
    }
    way.stops.forEach(function (s, n) {
      var box = stand(s.x, 0, s.z, WIDE / 100, 2.1, STOP, 'is-moment');
      list[n][1](id).forEach(function (b) {
        var d = document.createElement('div'); d.className = 'ca-bit' + (b.pal ? ' is-pal' : '') + (b.shade ? ' is-shade' : '');
        d.style.cssText = 'left:' + b.x / WIDE * 100 + '%;bottom:' + b.y / 2.1 + '%;width:' + b.w / WIDE * 100 + '%;height:' + b.h / 2.1 + '%' + (b.flip ? ';transform:scaleX(-1)' : '');
        if (b.src && !b.glow) d.innerHTML = (b.y > 0 ? '' : '<i class="ca-foot"></i>') + '<div class="ca-move ca-' + b.move + '"><img alt="" draggable="false" src="' + b.src + '"></div>';
        else d.innerHTML = '<div class="ca-move ca-' + b.move + ' is-' + b.glow + '" style="animation-delay:' + (-b.late) + 's"></div>';
        box.appendChild(d);
      });
    });
    var far = way.keys[way.keys.length - 1][1];
    run(street, samples.map(function (s) { var k = 1 + 0.42 * Math.max(0, s.z + 2.4) / (far + 2.4); return { offset: s.o, transform: 'translateX(' + (-s.x * 14).toFixed(1) + 'px) scale(' + k.toFixed(4) + ')' }; }));

    if (!still) {
      // In under the gate's arch, which passes overhead.
      stand(0, 0, 1.9, 5.6, 2.53, 4.3, 'is-gate').innerHTML = '<img alt="" draggable="false" src="' + ART + id + '-gate.webp">';
      // His own steps: a small dip for each, only while he walks.
      var bob = []; for (i = 0; i <= total; i += 110) { var v = Math.min(1, Math.abs(where(way.keys, i + 55).z - where(way.keys, i - 55).z) * 2.2); bob.push({ offset: Math.min(1, i / total), transform: 'translateY(' + (Math.abs(Math.sin(i / 1000 * Math.PI * 1.9)) * v * H * 0.011).toFixed(2) + 'px)' }); }
      run(world, bob);
      var air = el.querySelector('.ca-air');
      for (i = 0; i < 16; i++) { var m = document.createElement('i'); m.className = 'is-' + city.air; m.style.cssText = 'left:' + (i * 61 + 7) % 100 + '%;animation-duration:' + (5 + i * 37 % 5) + 's;animation-delay:-' + (i * 1.7 % 8).toFixed(1) + 's;--s:' + (0.6 + i % 4 * 0.28).toFixed(2); air.appendChild(m); }
    }
    run(el.querySelector('.ca-title'), [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0, offset: 1 }], { duration: 2300 });
    way.stops.forEach(function (s, n) {
      var p = document.createElement('p'); p.textContent = list[n][0]; el.querySelector('.ca-lines').appendChild(p);
      var last = n === way.stops.length - 1, span = s.to - s.from + 250;
      run(p, [{ opacity: 0, transform: 'translateY(14px)', offset: 0 }, { opacity: 1, transform: 'none', offset: 260 / span }, { opacity: 1, transform: 'none', offset: 1 - 220 / span }, { opacity: last ? 1 : 0, transform: 'none', offset: 1 }], { duration: span, delay: s.from });
      if (still) run(items, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: s.from, fill: n ? 'none' : 'backwards' });
    });
    document.body.appendChild(el);

    var loaded = false, wanted = false, over = false, finish, clock = anims[0];
    var done = new Promise(function (r) { finish = r; });
    function now() { return Math.min(total, Number(clock.currentTime) || 0); }
    function close() {
      if (over) return; over = true;
      timers.forEach(clearTimeout); root.removeEventListener('keydown', key, true);
      if (current === scene) current = null;
      el.classList.add('is-over');
      // The city is uncovered while the last card fades, so it is live from the first frame seen of it.
      finish();
      setTimeout(function () { anims.forEach(function (a) { a.cancel(); }); el.remove(); if (held && held.isConnected && held.focus) held.focus({ preventScroll: true }); }, 420);
    }
    function settle() {
      if (over) return;
      var ended = now() >= total - 20;
      el.classList.toggle('is-waiting', (ended || wanted) && !loaded);
      if (loaded && (ended || wanted)) close();
    }
    function follow() {   // the spoken line, and the end: read off the animation clock, so a busy page only makes them late
      clearTimeout(timers[0]);
      if (over) return;
      var t = now(), said = '', due = total;
      way.stops.forEach(function (s, n) { if (t >= s.from - 30) said = list[n][0]; else due = Math.min(due, s.from); });
      var live = el.querySelector('.ca-live'); if (live.textContent !== said) live.textContent = said;
      settle();
      if (!over && t < total - 20) timers[0] = setTimeout(follow, Math.max(60, due - t));
    }
    function next() {   // a tap hurries him on to the next moment
      var t = now(), s = way.stops.filter(function (q) { return q.at > t + 200; })[0];
      if (!s) { wanted = true; settle(); return; }
      var by = s.at - t; anims.forEach(function (a) { a.currentTime = Number(a.currentTime) + by; });
      follow();
    }
    function skip() { wanted = true; settle(); }
    function key(e) {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') { e.preventDefault(); skip(); }
      else if (e.key === 'Tab') { e.preventDefault(); el.querySelector('.ca-skip').focus(); }
      else if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && !e.repeat) { e.preventDefault(); if (e.key !== 'ArrowRight' && document.activeElement === el.querySelector('.ca-skip')) skip(); else next(); }
    }
    el.addEventListener('click', function (e) { e.stopPropagation(); if (e.target.closest('.ca-skip')) skip(); else next(); });
    root.addEventListener('keydown', key, true);
    if (held && held.blur) held.blur();
    timers[0] = setTimeout(follow, 400);
    var scene = current = { done: done, ready: function () { loaded = true; settle(); }, cancel: close, next: next, skip: skip, time: now, total: total, stops: way.stops, seek: function (t) { var by = t - now(); anims.forEach(function (a) { a.currentTime = Number(a.currentTime) + by; }); follow(); } };
    return scene;
  }

  root.CampaignCityArrival = { play: play, warm: warm, has: function (id) { return !!CITIES[id]; }, ids: Object.keys(CITIES), lines: function (id) { return CITIES[id].moments.map(function (m) { return m[0]; }); }, current: function () { return current; } };
})(window);
