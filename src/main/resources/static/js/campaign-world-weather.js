/**
 * The elements in the open air (campaign-world3d.js): embers over Emberfall's land, snow and ice glints over
 * Frostveil's, streaks of wind, leaves and pollen, and each further realm's own in its city and caves.
 *
 * One point cloud, one draw. The points live in a box that travels with the camera and wraps round it, so the air is as
 * full at the map's edge as at a gate, and every bit of motion is worked out in the vertex shader. In the Wildlands each
 * point takes the element of the ground under it, so walking from one region to the next changes the air by degrees.
 * Every ten seconds or so a surge comes through: the wind quickens and the ley lines (campaign-world-ground.js) flare.
 * Godot: a GPUParticles3D that follows the camera, with a process material per element.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;
  var BOX = [21, 6.4, 25], COUNT = 300, MAX = 6, PX = 40;

  // move: tiles a second along x, y, z. sway: how far it wanders. turn: spin. size in tiles. shape: cell of the sheet
  // below. a, b: the two colours points come in. glow 1 adds light, 0 covers what is behind it (snow must show on snow).
  var AIR = {
    fire: { move: [0.25, 0.95, -0.1], sway: 0.35, turn: 0.4, size: 0.38, shape: 0, a: '#ff7a1e', b: '#ffe27a', glow: 0.75 },
    ice: { move: [0.35, -0.85, 0.2], sway: 0.45, turn: 0.5, size: 0.3, shape: 1, a: '#ffffff', b: '#cdeaff', glow: 0 },
    wind: { move: [3.4, 0.05, 0.5], sway: 0.3, turn: 0, size: 1.15, shape: 2, a: '#ffffff', b: '#c8fff0', glow: 0.25 },
    earth: { move: [0.5, -0.42, 0.25], sway: 0.6, turn: 1.6, size: 0.3, shape: 3, a: '#ffd84a', b: '#a9dc4e', glow: 0.1 },
    sanctuary: { move: [0.12, 0.2, 0], sway: 0.5, turn: 0.2, size: 0.2, shape: 0, a: '#ffd76a', b: '#fff6d0', glow: 0.6 },
    home: { move: [0.55, 0.1, 0.12], sway: 0.6, turn: 0.5, size: 0.34, shape: 7, a: '#ffffff', b: '#fff3b8', glow: 0.1 },
    water: { move: [0.1, 0.55, 0], sway: 0.3, turn: 0, size: 0.36, shape: 4, a: '#eafcff', b: '#8fe4ff', glow: 0.15 },
    metal: { move: [0.7, -0.75, 0.1], sway: 0.15, turn: 0, size: 0.2, shape: 6, a: '#ffb060', b: '#ffe2b0', glow: 0.8 },
    electric: { move: [0.2, 0.35, 0], sway: 1.1, turn: 2.6, size: 0.34, shape: 5, a: '#fff04a', b: '#ffffff', glow: 0.55 },
    poison: { move: [0.08, 0.4, 0], sway: 0.35, turn: 0, size: 0.38, shape: 4, a: '#c8ff4a', b: '#8fd83a', glow: 0.3 },
    light: { move: [0.05, 0.24, 0], sway: 0.4, turn: 0.3, size: 0.3, shape: 6, a: '#fff2b0', b: '#ffffff', glow: 0.7 },
    shadow: { move: [0.15, 0.16, 0.05], sway: 0.7, turn: 0.5, size: 0.28, shape: 6, a: '#c9a8ff', b: '#8f6af0', glow: 0.5 },
    psychic: { move: [0.1, 0.28, 0], sway: 0.9, turn: 0.4, size: 0.42, shape: 4, a: '#ffc2f2', b: '#c9a2ff', glow: 0.35 },
    undead: { move: [0.3, 0.25, 0], sway: 0.8, turn: 0.2, size: 0.42, shape: 0, a: '#a8fff0', b: '#5fd8c8', glow: 0.45 }
  };

  // The element of each cave (CAVE_LANDS on the server).
  var CAVES = { 'hollow-gaze': 'wind', 'cinder-maw': 'fire', 'frozen-gullet': 'ice', mossroot: 'earth', 'whisper-hollow': 'wind', tidewell: 'water', ironvein: 'metal', thunderburrow: 'electric', mirefall: 'poison', dawnlit: 'light' };

  /** Eight little paper shapes on one sheet, four across: ember, snowflake, streak, leaf, ring, bolt, spark, seed. */
  var sheet = null;
  function sprites() {
    if (sheet) return sheet;
    var C = 64, c = document.createElement('canvas'), g; c.width = C * 4; c.height = C * 2; g = c.getContext('2d');
    function cell(i, f) { g.save(); g.translate((i % 4 + 0.5) * C, (Math.floor(i / 4) + 0.5) * C); g.lineCap = g.lineJoin = 'round'; f(); g.restore(); }
    function soft(r, a) { var d = g.createRadialGradient(0, 0, 0, 0, 0, r); d.addColorStop(0, 'rgba(255,255,255,' + a + ')'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    function disc(r, col) { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    cell(0, function () { soft(30, 0.6); disc(8, '#fff'); });
    cell(1, function () {   // a blue rim, so a flake can be seen against snow
      [['#5b9fd6', 11], ['#fff', 5]].forEach(function (s) { g.strokeStyle = s[0]; g.lineWidth = s[1]; for (var i = 0; i < 6; i++) { var a = i / 6 * 6.2832; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 22, Math.sin(a) * 22); g.stroke(); } });
      disc(6, '#fff');
    });
    cell(2, function () { [[0, 30], [9, 15]].forEach(function (l, i) { var d = g.createLinearGradient(-l[1], 0, l[1], 0); d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(0.75, 'rgba(255,255,255,.95)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.strokeStyle = d; g.lineWidth = 3.4 - i; g.beginPath(); g.moveTo(-l[1], l[0] + 3); g.quadraticCurveTo(0, l[0] - 7, l[1], l[0]); g.stroke(); }); });
    cell(3, function () { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-24, 0); g.quadraticCurveTo(0, -20, 24, 0); g.quadraticCurveTo(0, 20, -24, 0); g.fill(); g.strokeStyle = 'rgba(70,60,30,.65)'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.moveTo(-22, 0); g.lineTo(20, 0); g.stroke(); });
    cell(4, function () { soft(26, 0.25); g.strokeStyle = 'rgba(70,80,120,.55)'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.stroke(); g.beginPath(); g.arc(-7, -8, 4, 0, 7); g.fillStyle = '#fff'; g.fill(); });
    cell(5, function () { soft(28, 0.3); g.fillStyle = '#fff'; g.beginPath(); [[4, -27], [-13, 4], [-2, 4], [-6, 27], [14, -6], [2, -6]].forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.fill(); });
    cell(6, function () { soft(24, 0.4); g.fillStyle = '#fff'; g.beginPath(); for (var i = 0; i < 8; i++) { var r = i % 2 ? 6 : 27, a = i / 8 * 6.2832; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
    cell(7, function () { g.strokeStyle = '#fff'; g.lineWidth = 3; for (var i = 0; i < 7; i++) { var a = -2.9 + i * 0.44; g.beginPath(); g.moveTo(0, 8); g.lineTo(Math.cos(a) * 22, 6 + Math.sin(a) * 26); g.stroke(); } g.lineWidth = 4; g.beginPath(); g.moveTo(0, 8); g.lineTo(0, 24); g.stroke(); });
    sheet = new THREE.CanvasTexture(c); sheet.userData.shared = true;
    return sheet;
  }

  var FRAG = [
    'uniform sampler2D uSheet; varying vec4 vTint; varying vec3 vCell;',   // vCell: shape, turn, glow
    'void main() {',
    '  vec2 p = gl_PointCoord - .5; float s = sin(vCell.y), c = cos(vCell.y); p = mat2(c, s, -s, c) * p;',
    '  if (max(abs(p.x), abs(p.y)) > .5) discard;',
    '  vec2 cell = vec2(mod(vCell.x, 4.), floor(vCell.x / 4.));',
    '  vec4 t = texture2D(uSheet, vec2((cell.x + p.x + .5) / 4., 1. - (cell.y + p.y + .5) / 2.));',
    '  float a = t.a * vTint.a; if (a < .01) discard;',
    '  gl_FragColor = vec4(t.rgb * vTint.rgb, 1.);',
    '  #include <encodings_fragment>',
    '  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - vCell.z));',   // one blend for both: glow adds, the rest covers
    '}'
  ].join('\n');
  var VERT = [
    'attribute vec3 seed; uniform float uTime, uDrift, uSurge, uPx; uniform vec3 uAt, uBox; uniform vec2 uPad; uniform float uN; uniform vec3 uSeal;',
    'uniform vec4 uMove[' + MAX + ']; uniform vec4 uForm[' + MAX + ']; uniform vec3 uA[' + MAX + ']; uniform vec3 uB[' + MAX + ']; uniform vec3 uLand[' + MAX + '];',
    'varying vec4 vTint; varying vec3 vCell;',
    'vec3 wrap(vec3 p) { return uAt + mod(p - uAt + uBox * .5, uBox) - uBox * .5; }',
    'void main() {',
    // where it is before it moves decides nothing: the element comes from the spot of land this point haunts just now
    '  vec3 home = wrap(position * uBox); float left = seed.x; int k = 0;',
    '  if (uN > 1.5) {',
    '    float sum = 0.; k = ' + (MAX - 1) + ';',
    '    for (int i = 0; i < ' + (MAX - 1) + '; i++) {',
    '      float w = clamp((1. - distance(home.xz - uPad, uLand[i].xy) / uLand[i].z) * 1.55, 0., 1.); w = w * w * (3. - 2. * w);',
    '      sum += w; if (k == ' + (MAX - 1) + ' && seed.x < sum) k = i;',
    '    }',
    '  }',
    '  vec4 mv = uMove[0], fm = uForm[0]; vec3 ca = uA[0], cb = uB[0];',
    '  for (int i = 1; i < ' + MAX + '; i++) if (i == k) { mv = uMove[i]; fm = uForm[i]; ca = uA[i]; cb = uB[i]; }',   // WebGL1 wants constant indices
    '  float pace = .65 + .7 * seed.y;',
    '  vec3 p = position * uBox + mv.xyz * uDrift * pace;',
    '  p += vec3(sin(uTime * .9 + seed.z * 40.), sin(uTime * .6 + seed.x * 30.) * .35, cos(uTime * .7 + seed.y * 35.)) * mv.w;',
    '  p = wrap(p);',
    '  vec3 q = abs(p - uAt) / (uBox * .5);',
    '  float fade = (1. - smoothstep(.8, 1., q.x)) * (1. - smoothstep(.8, 1., q.y)) * (1. - smoothstep(.85, 1., q.z));',
    // a town's emblem stays clear: whatever would hang between it and the camera (which looks down at about 49 degrees) fades out
    '  fade *= mix(1., smoothstep(1.5, 2.3, distance(p.xz - vec2(0., p.y * .87), uSeal.xy)), uSeal.z);',
    '  vec4 eye = modelViewMatrix * vec4(p, 1.);',
    '  float size = fm.x * (.5 + seed.z * seed.z) * (1. + .35 * uSurge);',
    '  gl_PointSize = clamp(size * uPx / -eye.z, 2., 64.); gl_Position = projectionMatrix * eye;',
    '  float shine = .8 + .2 * sin(uTime * 3. + seed.x * 60.);',
    '  vTint = vec4(mix(ca, cb, step(.5, seed.y)), fade * mix(1., shine, fm.w) * step(0., p.y));',
    '  vCell = vec3(fm.y, fm.z * (uTime * (seed.y - .5) * 4. + seed.z * 6.3), fm.w);',
    '}'
  ].join('\n');

  function material(world, vert, extra) {
    var u = { uSheet: { value: sprites() }, uTime: world.uTime, uSurge: world.uSurge, uPx: world.uPx };
    Object.keys(extra).forEach(function (k) { u[k] = extra[k]; });
    return new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  }
  function rnd(i, k) { var v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }

  /** Fill the air of a scene. wild: the Wildlands' padding in tiles, whose regions share the air; else `land` alone. */
  function build(world, land, wild) {
    var G = root.CampaignWorldGround, lands = wild && G ? G.REGIONS.map(function (r) { return r.id; }).concat('home') : [AIR[land] ? land : 'home'];
    var g = new THREE.BufferGeometry(), pos = [], seed = [], i;
    for (i = 0; i < COUNT; i++) { pos.push(rnd(i, 1), rnd(i, 2), rnd(i, 3)); seed.push(rnd(i, 4), rnd(i, 5), rnd(i, 6)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
    function each(f) { var out = []; for (var n = 0; n < MAX; n++) out.push(f(AIR[lands[Math.min(n, lands.length - 1)]], n)); return { value: out }; }
    var mat = material(world, VERT, {
      uDrift: world.uDrift, uSeal: { value: world._atlasSeal ? new THREE.Vector3(world._atlasSeal[0], world._atlasSeal[1], 1) : new THREE.Vector3() }, uN: { value: lands.length }, uPad: { value: new THREE.Vector2(wild ? wild.x : 0, wild ? wild.z : 0) },
      uAt: { value: new THREE.Vector3(0, BOX[1] / 2, 0) }, uBox: { value: new THREE.Vector3().fromArray(BOX) },
      uMove: each(function (a) { return new THREE.Vector4(a.move[0], a.move[1], a.move[2], a.sway); }),
      uForm: each(function (a) { return new THREE.Vector4(a.size, a.shape, a.turn, a.glow); }),
      uA: each(function (a) { return new THREE.Color(a.a); }), uB: each(function (a) { return new THREE.Color(a.b); }),
      uLand: each(function (a, n) { var r = wild && G && G.REGIONS[n]; return r ? new THREE.Vector3(r.x / PX, r.y / PX, r.reach / PX) : new THREE.Vector3(0, 0, 1); })
    });
    var m = new THREE.Points(g, mat); m.name = 'element-weather'; m.frustumCulled = false; m.renderOrder = 3; m.userData.noInk = true;
    world.scene.add(m);
    world.weather = { mesh: m, at: mat.uniforms.uAt.value, next: 6 };
    return m;
  }

  /** From frame(): carry the box with the camera, and let a surge through now and then. */
  function step(world, x, z, now, dt) {
    var w = world.weather, s = world.uSurge;
    world.uPx.value = world.renderer.getDrawingBufferSize(step.v || (step.v = new THREE.Vector2())).y * 0.5 * world.camera.projectionMatrix.elements[5];
    if (w) w.at.set(x, BOX[1] / 2 - 0.1, z - 3.5);
    if (world._still) return;
    if (w) {
      w.next -= dt;
      if (w.next < -2.2) w.next = 8 + rnd(Math.floor(now), 9) * 7;
      s.value = w.next < 0 ? Math.sin(-w.next / 2.2 * Math.PI) : 0;
    }
    world.uDrift.value += dt * (1 + 2.6 * s.value);   // a clock of its own: quickening it never makes a point jump
  }

  // A well's element rising out of its basin (campaign-spots.js); a sleeping one lets out a bead now and then.
  var RISE = [
    'attribute vec3 seed; uniform float uTime, uSurge, uPx, uTop; uniform vec4 uFm; uniform vec3 uCa, uCb; varying vec4 vTint; varying vec3 vCell;',
    'void main() {',
    '  float t = fract(uTime * (.22 + .2 * seed.y) + seed.x), a = seed.z * 6.283 + t * 3.;',
    '  float r = (.12 + .34 * seed.y) * (1. - .5 * t) + .3 * t * t;',
    '  vec4 eye = modelViewMatrix * vec4(cos(a) * r, t * uTop, sin(a) * r, 1.);',
    '  gl_PointSize = clamp(uFm.x * (.7 + .6 * seed.z) * uPx / -eye.z, 2., 64.); gl_Position = projectionMatrix * eye;',
    '  vTint = vec4(mix(uCa, uCb, step(.5, seed.y)), smoothstep(0., .12, t) * (1. - smoothstep(.65, 1., t)));',
    '  vCell = vec3(uFm.y, uFm.z * (uTime + seed.z * 6.), uFm.w);',
    '}'
  ].join('\n');
  function fountain(world, x, y, z, land, awake) {
    var A = AIR[land] || AIR.home, n = awake ? 38 : 7, g = new THREE.BufferGeometry(), seed = [], i;
    for (i = 0; i < n; i++) seed.push(rnd(i, 7), rnd(i, 8), rnd(i, 9));
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2.4);
    var m = new THREE.Points(g, material(world, RISE, { uTop: { value: awake ? 3.1 : 1.1 }, uFm: { value: new THREE.Vector4(Math.max(0.26, Math.min(0.4, A.size * 1.1)), A.shape === 2 ? 4 : A.shape, A.turn * 0.4, A.glow) },
      uCa: { value: new THREE.Color(A.a) }, uCb: { value: new THREE.Color(A.b) } }));
    m.position.set(x, y, z); m.name = 'well-spring'; m.renderOrder = 3; m.userData.noInk = true;
    world.scene.add(m); return m;
  }

  // A gate's fires and the stream of power that runs down to its emblem from the landmark behind it: one cloud, one draw.
  // aFrom.w picks which: above 0 a bowl's flame of that size, below 0 a mote on the arc.
  var GATE = [
    'attribute vec4 aFrom; attribute vec3 seed; uniform float uTime, uSurge, uPx; uniform vec4 uFm; uniform vec3 uCa, uCb, uTo; varying vec4 vTint; varying vec3 vCell;',
    'void main() {',
    '  vec3 p = aFrom.xyz; float size, a;',
    '  if (aFrom.w > 0.) {',
    '    float t = fract(uTime * (.55 + .4 * seed.y) + seed.x), turn = seed.z * 6.283 + t * 2.;',
    '    p += vec3(cos(turn) * (.17 - .1 * t), t * (.95 + .35 * uSurge), sin(turn) * (.17 - .1 * t)) * aFrom.w;',
    '    size = uFm.x * aFrom.w * (1.35 - .8 * t); a = smoothstep(0., .1, t) * (1. - t * t);',
    '  } else {',
    '    float t = fract(uTime * .16 + seed.x), k = t * t * (3. - 2. * t);',
    '    p = mix(p, uTo, k); p.y += sin(t * 3.1416) * 1.5 + sin(t * 19. - uTime * 2.) * .1; p.x += sin(t * 9. + uTime * 1.3) * .5 * sin(t * 3.1416) + (seed.y - .5) * .22;',
    '    size = uFm.x * (1. + .6 * seed.z) * (1. + .5 * uSurge); a = smoothstep(0., .08, t) * (1. - smoothstep(.9, 1., t)) * .95;',
    '  }',
    '  vec4 eye = modelViewMatrix * vec4(p, 1.);',
    '  gl_PointSize = clamp(size * uPx / -eye.z, 2., 64.); gl_Position = projectionMatrix * eye;',
    '  vTint = vec4(mix(uCa, uCb, step(.5, seed.y)), a); vCell = vec3(uFm.y, uFm.z * (uTime + seed.z * 6.), uFm.w);',
    '}'
  ].join('\n');
  /** bowls: [x, y, z, size]; from, to: the arc's ends. All about the gate's own middle, so it unfolds with the city. */
  function gate(world, on, land, bowls, from, to) {
    var A = AIR[land], g = new THREE.BufferGeometry(), at = [], seed = [], i, n = 13, S = 64;
    if (!A) return;
    bowls.forEach(function (b, k) { for (i = 0; i < n; i++) { at.push(b[0], b[1], b[2], b[3]); seed.push((i + k * 0.37) / n, rnd(i, k + 20), rnd(i, k + 40)); } });
    for (i = 0; i < S; i++) { at.push(from[0], from[1], from[2], -1); seed.push(i / S, rnd(i, 61), rnd(i, 62)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(at.length / 4 * 3), 3));
    g.setAttribute('aFrom', new THREE.Float32BufferAttribute(at, 4)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 1), 9.5);
    var print = PRINT[land];
    var m = new THREE.Points(g, material(world, GATE, { uTo: { value: new THREE.Vector3().fromArray(to) }, uFm: { value: new THREE.Vector4(A.shape === 1 ? 0.3 : A.shape === 3 ? 0.32 : 0.46, A.shape === 2 ? 4 : A.shape, A.turn * 0.4, Math.min(0.5, A.glow)) },
      uCa: { value: new THREE.Color(print[0]) }, uCb: { value: new THREE.Color(print[1]) } }));
    m.name = 'gate-fires'; m.renderOrder = 3; m.userData.noInk = true; on.add(m);
  }

  /*
   * The marks Bob and his Siegeling leave: a print of the land's own element every 0.6 tile, gone in a second and a half,
   * and a burst of them when he steps on a seal, up to a well or in through a gate. One instanced sheet of flat paper; it
   * is hidden, and costs nothing, whenever no mark is alive.
   */
  var STEPS = 24, FLY = 16, POOL = STEPS + FLY, LIFE = 1.5;
  var MARK = [
    'attribute vec4 aAt; attribute vec4 aHow; attribute vec4 aInk; uniform float uClock; varying vec2 vUv2; varying vec4 vInk; varying float vShape;',   // aAt: x, z, born, turn; aHow: dx, dz, size, shape; aInk: colour, how much it grows
    'void main() {',
    '  float t = clamp((uClock - aAt.z) / ' + LIFE.toFixed(1) + ', 0., 1.), out1 = 1. - (1. - t) * (1. - t);',
    '  float s = aHow.z * (1. + aInk.w * out1) * step(t, .999), c = cos(aAt.w), n = sin(aAt.w);',
    '  vec2 p = mat2(c, n, -n, c) * (position.xz * s) + aAt.xy + aHow.xy * out1;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, .05 + aHow.w * .001, p.y, 1.);',
    '  vUv2 = position.xz + .5; vShape = aHow.w; vInk = vec4(aInk.rgb, smoothstep(0., .06, t) * (1. - t * t));',
    '}'
  ].join('\n'), MARK_FRAG = [
    'uniform sampler2D uSheet; varying vec2 vUv2; varying vec4 vInk; varying float vShape;',
    'void main() {',
    '  vec2 cell = vec2(mod(vShape + .1, 4.), floor((vShape + .1) / 4.)); cell.x = floor(cell.x);',
    '  vec4 t = texture2D(uSheet, vec2((cell.x + vUv2.x) / 4., 1. - (cell.y + vUv2.y) / 2.));',
    '  float a = t.a * vInk.a; if (a < .01) discard;',
    '  gl_FragColor = vec4(t.rgb * vInk.rgb, a);',
    '  #include <encodings_fragment>',
    '}'
  ].join('\n');
  function landAt(world, x, z) {
    var G = root.CampaignWorldGround;
    if (!world._wild || !G) return world._markLand;
    var w = G.weights((x - world._markPad.x) * PX, (z - world._markPad.z) * PX), best = 0;
    for (var i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
    return G.REGIONS[best] ? G.REGIONS[best].id : 'home';
  }
  function marks(world, land, pad) {
    world._markLand = AIR[land] ? land : 'home'; world._markPad = pad || { x: 0, z: 0 }; world.marks = null;
    if (world._still) return;
    var g = new THREE.InstancedBufferGeometry(), at = {};
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ['aAt', 'aHow', 'aInk'].forEach(function (n) { at[n] = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4); at[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at[n]); });
    for (var i = 0; i < POOL; i++) at.aAt.setZ(i, -9);
    g.instanceCount = POOL;
    var clock = { value: 0 }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uSheet: { value: sprites() }, uClock: clock }, vertexShader: MARK, fragmentShader: MARK_FRAG, transparent: true, depthWrite: false }));
    m.name = 'element-marks'; m.frustumCulled = false; m.visible = false; m.renderOrder = 2; m.userData.noInk = true; world.scene.add(m);
    world.marks = { mesh: m, at: at, clock: clock, step: 0, fly: 0, born: -9, feet: {}, on: null, ring: 0 };
  }
  // On pale paving the air's own colours wash out, so a mark is printed in a deeper ink.
  var PRINT = { fire: ['#ff5a12', '#ff9320'], ice: ['#ffffff', '#a6d8ff'], wind: ['#5fd0bb', '#ffffff'], earth: ['#5fa01f', '#e0a51e'], home: ['#ffffff', '#ffe98a'], sanctuary: ['#f0a81e', '#ffd76a'], metal: ['#e87a20', '#ffb060'],
    electric: ['#ffd21a', '#fff27a'], poison: ['#74bf1c', '#a7de3a'], light: ['#ffab1e', '#ffd95e'], shadow: ['#7a4ae0', '#b58cff'], psychic: ['#e268cf', '#a678f2'], undead: ['#17b09c', '#5fdccb'], water: ['#3fb4e6', '#9be4ff'] };
  var tint = {};
  function put(world, slot, x, z, land, o) {
    var M = world.marks, A = AIR[land] || AIR.home, c = tint[land + (o.b ? 'b' : 'a')] || (tint[land + (o.b ? 'b' : 'a')] = new THREE.Color((PRINT[land] || PRINT.home)[o.b ? 1 : 0]));
    M.at.aAt.setXYZW(slot, x, z, M.clock.value, o.turn || 0);
    M.at.aHow.setXYZW(slot, o.dx || 0, o.dz || 0, o.size, o.shape === undefined ? A.shape : o.shape);
    M.at.aInk.setXYZW(slot, c.r, c.g, c.b, o.grow || 0);
    ['aAt', 'aHow', 'aInk'].forEach(function (n) { M.at[n].needsUpdate = true; });
    M.born = M.clock.value; M.mesh.visible = true;
  }
  function burst(world, x, z, land, from) {   // from: how far out it starts, so a seal's emblem is never covered
    var M = world.marks, A0 = (AIR[land] || AIR.home).shape === 0; if (!M) return;
    for (var i = 0; i < FLY - 2; i++) { var a = i / (FLY - 2) * 6.2832; put(world, STEPS + M.fly++ % FLY, x + Math.cos(a) * (from || 0), z + Math.sin(a) * (from || 0), land, { dx: Math.cos(a) * (1.5 + i % 3 * 0.4), dz: Math.sin(a) * (1.5 + i % 3 * 0.4), size: A0 ? 1.1 : 0.7, turn: a, b: i % 2 }); }
    if (!from) put(world, STEPS + M.fly++ % FLY, x, z, land, { size: 1.2, shape: 4, grow: 3 });
  }
  /** From frame(), once Bob and his Siegeling have been put in their places. own: the Siegeling's element. */
  function stepMarks(world, x, z, fx, fz, own, now) {
    var M = world.marks; if (!M) return;
    M.clock.value = now / 1000 % 3600;
    if (M.clock.value < M.born) { for (var i = 0; i < POOL; i++) M.at.aAt.setZ(i, -9); M.at.aAt.needsUpdate = true; M.born = -9; }   // the clock came round
    [['bob', x, z], ['pet', fx, fz]].forEach(function (w) {
      if (w[1] == null) return;
      var p = M.feet[w[0]] || (M.feet[w[0]] = { x: w[1], z: w[2], n: 0 }), dx = w[1] - p.x, dz = w[2] - p.z, d = Math.hypot(dx, dz);
      if (d < 0.6) return;
      p.x = w[1]; p.z = w[2]; p.n++;
      if (d > 3) return;   // put somewhere else, not walked there
      var land = w[0] === 'pet' && AIR[own] ? own : landAt(world, w[1], w[2]), A = AIR[land], side = (p.n % 2 ? 1 : -1) * 0.13;
      put(world, M.step++ % STEPS, w[1] - dz / d * side, w[2] + dx / d * side, land, { size: (w[0] === 'pet' ? 0.75 : 1) * ({ 0: 1.25, 2: 1.2, 6: 0.85, 7: 0.8 }[A.shape] || 0.66), turn: A.shape === 2 ? Math.atan2(dz, dx) : p.n * 2.4, grow: A.shape === 4 ? 0.9 : 0.2, b: p.n % 2 });
    });
    if (world.through) { world.through = false; burst(world, x, z, landAt(world, x, z)); }   // in by a gate (campaign-hd-map.js)
    // what he has just stepped on: the town's seal, or a well's edge
    var on = null, seal = world._atlasSeal;
    if (seal && Math.hypot(x - seal[0], z - seal[1]) < 1.5) on = { id: 'seal', x: seal[0], z: seal[1], land: world._markLand, from: 2.1 };
    else (world._wells || []).forEach(function (w) { if (Math.hypot(x - w.x, z - w.z) < 2) on = { id: w.x + ',' + w.z, x: w.x, z: w.z, land: w.land }; });
    if (on && M.on !== on.id) { burst(world, on.x, on.z, on.land, on.from); M.ring = now; }
    else if (on && on.id === 'seal' && now - M.ring > 1600) { burst(world, on.x, on.z, on.land, on.from); M.ring = now; }   // the seal stays lit while he stands on it
    M.on = on && on.id;
    if (M.mesh.visible && M.clock.value - M.born > LIFE) M.mesh.visible = false;
  }

  root.CampaignWeather = { AIR: AIR, CAVES: CAVES, BOX: BOX, COUNT: COUNT, build: build, step: step, fountain: fountain, gate: gate, marks: marks, stepMarks: stepMarks, burst: burst };
})(window);
