/**
 * Soft paper ground for the walkable world (campaign-world3d.js).
 *
 * The tile grid (`kinds`) still decides what every tile is: collision, planting and the minimap read it and never see
 * this file. Only the drawing changes. Road, sand and grass tiles used to be one card each, so every edge was a
 * staircase; here they are one sheet per 12x12 cell whose shader reads the grid as a small mask, bends its edges and
 * gives each layer a pale cut edge and a soft shadow, like sheets of card laid on one another.
 *
 * In the Wildlands the sheets change colour with the land: each road's realm tints the ground, trees and light around
 * its gate. Ley lines run under it all, in the element's colour, and carry pulses of light toward the nearest gate (in a
 * realm city toward its seal, round an awake well toward the well): the land is charged, and shows Bob the way.
 * If the shader cannot be compiled, build() returns null and the caller lays the old tiles.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;

  var CELL = 12;   // the renderer's culling cell (CHUNK in campaign-world3d.js)
  var PX = 40;     // map pixels per tile

  // Regions of the Wildlands: centre and reach in map px, then colours. `ground`, `light` follow the paper map's stock
  // for the same realm (STOCK in campaign-paper-map-art.js), so the page and the land agree.
  var HOME = { ground: '#94b75e', light: '#b9cf80', road: '#d3a870', leaf: ['#5f8f45', '#739f4c', '#4e7b3d', '#93ad58'],
    sun: '#ffe6bd', fog: '#e6cfa2', sky: '#e9d3a8', hemi: '#fff2d8' };
  var REGIONS = [
    { id: 'ice', x: 2500, y: 320, reach: 1550, ground: '#dbe9f4', light: '#f6fbff', road: '#aebfda', leaf: ['#e6f1f9', '#c9dcec', '#a9c4da', '#8fb2cf'],
      sun: '#eef3ff', fog: '#cfdff0', sky: '#c3d8ee', hemi: '#e8f2ff', fir: true },
    { id: 'wind', x: 330, y: 2100, reach: 1500, ground: '#b7d190', light: '#dcebb6', road: '#e3cc98', leaf: ['#a9cb74', '#cfe08e', '#86b46c', '#dfe6a0'],
      sun: '#fff8e0', fog: '#dbe8cf', sky: '#c9e2e0', hemi: '#f6fbe6' },
    { id: 'fire', x: 4670, y: 2100, reach: 1500, ground: '#d98149', light: '#eda75c', road: '#7f4a42', leaf: ['#d9672a', '#ec9438', '#b6442a', '#f2b24a'],
      sun: '#ffd2a2', fog: '#eab083', sky: '#eea574', hemi: '#ffe3c6' },
    { id: 'earth', x: 4200, y: 3520, reach: 1300, ground: '#739f53', light: '#9cc26a', road: '#97704a', leaf: ['#4f8234', '#659a40', '#3f6d2e', '#8bab50'],
      sun: '#ffeab8', fog: '#d4c894', sky: '#d8cf9c', hemi: '#f3f6d4' },
    { id: 'sanctuary', x: 2500, y: 4126, reach: 1000, ground: '#b0c56c', light: '#d3d48c', road: '#e6c48a', leaf: ['#83ab45', '#a2c156', '#6d9a3e', '#c3c65e'],
      sun: '#fff0d0', fog: '#efd6ab', sky: '#f2d3a6', hemi: '#fff6e2' }
  ];

  // The Wildlands' warm sun would push card green to lime and blow the pale roads out: print them a little cooler and darker.
  var WILD_TONE = [0.87, 0.93, 0.98];

  // Ley lines: a colour that shows on that realm's ground (snow needs a deep blue, ember soil a pale fire), and whether its
  // lines split like ice and crust (1) or wander like wind and roots (0).
  var LEY = {
    ice: ['#2f9df5', 1], wind: ['#12b5a4', 0], fire: ['#ffe35a', 1], earth: ['#ffe066', 0], sanctuary: ['#fff0a0', 0], water: ['#2fd0ff', 0], metal: ['#ff9a3d', 1],
    electric: ['#fff04a', 1], poison: ['#c4ff3a', 0], light: ['#ffffff', 0], shadow: ['#d9c8ff', 0], psychic: ['#ff7ad8', 0], undead: ['#5fffd8', 1]
  };

  function rgb(hex) { var c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
  function parse(o) {
    var out = {};
    ['ground', 'light', 'road', 'sun', 'fog', 'sky', 'hemi'].forEach(function (k) { if (o[k]) out[k] = rgb(o[k]); });
    return out;
  }
  var HOME_RGB = parse(HOME), REGION_RGB = REGIONS.map(parse);

  /** How much each region (then the open country last) colours a spot, map px. Weights add up to 1. */
  function weights(px, py) {
    var out = [], sum = 0, top = 0;
    REGIONS.forEach(function (r) {
      var t = 1 - Math.hypot(px - r.x, py - r.y) / r.reach;
      t = t <= 0 ? 0 : Math.min(1, t * 1.55);   // full strength well before the gate, so snow is snow when you arrive
      t = t * t * (3 - 2 * t);
      out.push(t); sum += t; top = Math.max(top, t);
    });
    out.push((1 - top) * (1 - top) + 1e-6);
    sum += out[out.length - 1];
    return out.map(function (v) { return v / sum; });
  }
  function blend(w, key) {
    var c = [0, 0, 0];
    w.forEach(function (v, i) { var s = (REGION_RGB[i] || HOME_RGB)[key]; c[0] += s[0] * v; c[1] += s[1] * v; c[2] += s[2] * v; });
    return c;
  }
  function near(px, py) { return REGIONS[weights(px, py).reduce(function (b, v, i, a) { return i < REGIONS.length && v > a[b] ? i : b; }, 0)]; }

  /** Leaf colours for a tree or bush at a spot (map px): its region's once the region has taken hold. r is 0..1. */
  function leaves(px, py, r) {
    var w = weights(px, py), sum = 0, i;
    for (i = 0; i < REGIONS.length; i++) { sum += w[i]; if (r < sum) return REGIONS[i].leaf; }
    return HOME.leaf;
  }

  /** The region a spot belongs to, by chance where two meet (r 0..1), or 'home'. */
  function region(px, py, r) {
    var w = weights(px, py), sum = 0, i;
    for (i = 0; i < REGIONS.length; i++) { sum += w[i]; if (r < sum) return REGIONS[i].id; }
    return 'home';
  }
  /** The ground's colour at a spot as it is printed (THREE.Color), so scraps laid on it can be mixed toward it. */
  function groundAt(px, py, key) { var c = blend(weights(px, py), key || 'ground'); return new THREE.Color(c[0] * WILD_TONE[0], c[1] * WILD_TONE[1], c[2] * WILD_TONE[2]); }

  var VERT = 'varying vec2 vGround;\n';
  var FRAG = [
    'varying vec2 vGround;',
    'uniform sampler2D gMask, gGround, gLight, gRoad, gKraft, gSheet;',
    'uniform vec2 gSize; uniform float gSheetOn, gPatch; uniform vec3 gTone;',
    // cheap, smooth, never repeating within a map: two crossed sine folds
    'float gFold(vec2 p) { return sin(p.x + 1.7 * sin(p.y * .83)) * .5 + sin(p.y * 1.13 + 1.9 * sin(p.x * .71)) * .5; }',
    'float gRnd(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }',
    // Printed tufts: three short strokes fanning from one foot, in about every third square, so open meadow is not a blank sheet.
    'float gTuft(vec2 p) {',
    '  vec2 c = floor(p), f = p - c - vec2(.3 + .4 * gRnd(c + 7.), .72); if (gRnd(c) > .36) return 0.;',
    '  float y = -f.y / .3; if (y < 0. || y > 1.) return 0.;',
    '  float s = min(abs(f.x), min(abs(f.x - .13 * y), abs(f.x + .13 * y)));',
    '  return (1. - smoothstep(.018 * (1.2 - y), .018 * (1.2 - y) + .02, s)) * step(y, 1. - .3 * step(.02, abs(f.x)));',
    '}',
    // Flagstones trodden into a road, in loose runs: x how much stone, y its shadowed rim, z its shade.
    'vec3 gStone(vec2 p) {',
    '  vec2 c = floor(p), f = p - c - .5 - (vec2(gRnd(c), gRnd(c + 3.)) - .5) * .3; float k = gRnd(c + 11.);',
    '  if (k > .3 + .34 * gFold(c * .23 + 4.)) return vec3(0.);',
    '  float a = k * 19., d; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f; f = abs(f) / vec2(.36, .25 + .09 * gRnd(c + 5.));',
    '  d = max(max(f.x, f.y), (f.x + f.y) * .72);',   // a square with its corners cut off
    '  return vec3(1. - smoothstep(.9, 1., d), (1. - smoothstep(1., 1.28, d)) * smoothstep(.72, 1., d), gRnd(c + 2.));',
    '}',
    // Printed flowers in drifts: x petals, y the eye, z which of two colours.
    'vec3 gBloom(vec2 p) {',
    '  vec2 c = floor(p), f = p - c - .25 - .5 * vec2(gRnd(c + 1.), gRnd(c + 9.)); float d = length(f), a;',
    '  if (d > .24 || gRnd(c + 4.) > .1 + .6 * gFold(c * .13 + 9.)) return vec3(0.);',
    '  a = atan(f.y, f.x); d /= .13 + .07 * cos(a * 5. + gRnd(c) * 6.);',
    '  return vec3(1. - smoothstep(.85, 1.1, d), 1. - smoothstep(.3, .42, d), gRnd(c + 6.));',
    '}',
    'uniform sampler2D gCharge, gFlow; uniform float uTime, gSurge;',
    'float gTri(float x) { return abs(fract(x) * 2. - 1.) * 2. - 1.; }',
    ''
  ].join('\n');
  var MAP = [
    // Bend the grid before reading it: a road that follows whole tiles comes out as a hand-cut strip. (roadAt repeats this bend.)
    'vec2 gw = vec2(gFold(vGround * .62), gFold(vGround.yx * .55 + 7.3)) * .42 + vec2(gFold(vGround.yx * 1.9 + 3.1), gFold(vGround * 2.1 + 5.7)) * .13;',
    'vec2 gp = (vGround + gw) / gSize;',
    'vec4 gm = texture2D(gMask, gp);',
    'vec2 gt = vGround * .5;',
    'vec3 gFelt = texture2D(map, gt).rgb, gFibre = texture2D(gKraft, gt).rgb;',
    'vec3 gBase = texture2D(gGround, vGround / gSize).rgb;',
    'float gA = max(fwidth(gm.g), .02), gB = max(fwidth(gm.r), .02);',
    'vec3 gc = gBase * gFelt * (1. + gFold(vGround * .21) * .035);',
    'if (gPatch < .5) gc *= 1. - .2 * gTuft(vGround * 1.15);',
    // the lighter sheet: meadow scraps in the Wildlands, sand in town
    'float gs = smoothstep(.5 - gA, .5 + gA, gm.g);',
    'gc *= 1. - .16 * smoothstep(.22, .5, gm.g) * (1. - gs);',
    'gc = mix(gc, texture2D(gLight, vGround / gSize).rgb * mix(gFelt, gFibre, gPatch), gs);',
    'if (gPatch < .5 && gm.r < .12) {',
    '  vec3 fl = gBloom(vGround * 2.3);',
    '  gc = mix(gc, mix(mix(vec3(1., .98, .93), mix(texture2D(gCharge, vGround / gSize).rgb, vec3(1.), .25), step(.5, fl.z)), vec3(.96, .74, .28), fl.y), fl.x * .9);',
    '}',
    // the painted sheet of a realm city, laid over both
    'if (gSheetOn > .5) {',
    '  vec4 sh = texture2D(gSheet, gp); float so = smoothstep(.42, .58, sh.a);',
    '  gc *= 1. - .2 * smoothstep(.05, .5, sh.a) * (1. - so);',
    '  gc = mix(gc, sh.rgb / max(sh.a, .02) * gFelt, so);',
    '  gc = mix(gc, vec3(.98, .94, .84), so * (1. - smoothstep(.62, .78, sh.a)) * .55);',
    '}',
    // the road, on top, with a cream cut edge
    'float gr = smoothstep(.47 - gB, .47 + gB, gm.r);',
    'gc *= 1. - .24 * smoothstep(.2, .47, gm.r) * (1. - gr);',
    'vec3 gRd = texture2D(gRoad, vGround / gSize).rgb;',
    'gc = mix(gc, gRd * gFibre * (1. + gFold(vGround * .5 + 2.) * .03), gr);',
    'if (gPatch < .5 && gm.r > .56) {',
    '  vec3 st = gStone(vGround * 1.25) * vec3(smoothstep(.56, .7, gm.r)); vec3 sc = mix(gRd, vec3(dot(gRd, vec3(.33))), .45) * (.98 + .2 * st.z) * gFibre;',
    '  gc = mix(gc * (1. - .3 * st.y), sc, st.x * .85);',
    '}',
    'gc = mix(gc, mix(gRd, vec3(1., .97, .89), .72), gr * (1. - smoothstep(.54 - gB, .54 + gB, gm.r)) * .8);',
    // Ley lines. gCharge: colour and strength; gFlow: r how far the light still has to go (64 tiles), g split or wandering.
    'vec4 gE = texture2D(gCharge, vGround / gSize), gW = texture2D(gFlow, vGround / gSize);',
    'vec2 gq = vGround + gw * 1.4;',
    'float gVs = gFold(gq * .52 + 11.), gVc = gTri(gq.x * .13 + .42 * gTri(gq.y * .17 + .2)) * .55 + gTri(gq.y * .15 + .4 * gTri(gq.x * .19)) * .45;',
    'float gV = abs(mix(gVs, gVc, gW.g)), gAa = max(fwidth(gV), .004);',
    'float gLine = 1. - smoothstep(.035 - gAa, .035 + gAa, gV), gHalo = exp(-gV * 6.5);',
    // a bright head moving down the distance, its tail behind it; the slow swell is the land breathing
    // (its front is bent and eased in: cut off sharp it drew straight seams across the land)
    'float gHead = 1. - fract(gW.r * 13. + gFold(vGround * .45 + 5.) * .09 + uTime * .33); gHead = gHead * gHead * gHead * (1. - smoothstep(.72, 1., gHead)) * 1.9;',
    'float gSwell = .5 + .5 * sin(uTime * 1.1 + gFold(vGround * .13) * 3.);',
    'float gEdge = smoothstep(.14, .42, gm.r) * (1. - gr);',
    'float gLit = gE.a * ((gLine * (.42 + .9 * gHead) + gHalo * (.07 + .16 * gSwell + .42 * gHead)) * (1. - gr) * (1. - .6 * gEdge) + gEdge * (.12 + 1.1 * gHead));',
    'gLit = min(gLit * (1. + .55 * gSurge) + gE.a * gHalo * .18 * gSurge, 1.);',
    'gc = mix(gc, gE.rgb, min(gLit * .9, .86));',
    'vec3 gGlow = gE.rgb * gLit * .3;',
    'diffuseColor.rgb *= gc * gTone;'
  ].join('\n');

  function material(felt, uniforms) {
    var mat = new THREE.MeshLambertMaterial({ map: felt });
    mat.onBeforeCompile = function (sh) {
      Object.keys(uniforms).forEach(function (k) { sh.uniforms[k] = uniforms[k]; });
      sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
      sh.fragmentShader = FRAG + (root.CampaignWorldGround.breakShader || '') + sh.fragmentShader.replace('#include <map_fragment>', MAP)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;');
    };
    mat.customProgramCacheKey = function () { return 'sg-soft-ground' + (root.CampaignWorldGround.breakShader || ''); };
    mat.extensions = { derivatives: true };   // fwidth on WebGL1 phones
    mat.userData.uniforms = uniforms;   // so textures can be freed with the scene (free, below)
    return mat;
  }

  /**
   * Where the drawn road of a sheet really lies: returns (x, z) => 0..1, drawn as road above .47. It must stay the same sum
   * as the first lines of MAP and gFold in the shader, and the blur in build(), or loose stones end up on the grass.
   */
  function roadAt(kinds, W, H) {
    function fold(x, y) { return 0.5 * (Math.sin(x + 1.7 * Math.sin(y * 0.83)) + Math.sin(y * 1.13 + 1.9 * Math.sin(x * 0.71))); }
    function is(x, z) { return kinds[Math.max(0, Math.min(H - 1, z)) * W + Math.max(0, Math.min(W - 1, x))] === 'road' ? 1 : 0; }
    function soft(x, z) {
      x = Math.max(0, Math.min(W - 1, x)); z = Math.max(0, Math.min(H - 1, z));
      return (4 * is(x, z) + is(x - 1, z) + is(x + 1, z) + is(x, z - 1) + is(x, z + 1)) / 8;
    }
    return function (x, z) {
      var u = x + fold(x * 0.62, z * 0.62) * 0.42 + fold(z * 1.9 + 3.1, x * 1.9 + 3.1) * 0.13 - 0.5;
      var v = z + fold(z * 0.55 + 7.3, x * 0.55 + 7.3) * 0.42 + fold(x * 2.1 + 5.7, z * 2.1 + 5.7) * 0.13 - 0.5;
      var i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;   // between four tiles, as the card reads its mask
      return (soft(i, j) * (1 - s) + soft(i + 1, j) * s) * (1 - t) + (soft(i, j + 1) * (1 - s) + soft(i + 1, j + 1) * s) * t;
    };
  }

  /** Compile the patched shader once, off to the side: a phone whose driver refuses it must get the old tiles, not a black world. */
  function compiles(renderer, mat) {
    var key = root.CampaignWorldGround.breakShader || '';
    if (renderer._sgSoftGround && renderer._sgSoftGround.key === key) return renderer._sgSoftGround.ok;
    var ok = true, scene = new THREE.Scene(), geo = new THREE.PlaneGeometry(1, 1), asked = renderer.debug.checkShaderErrors;
    renderer.debug.checkShaderErrors = true;   // off elsewhere, as it makes the browser wait; here the answer is the point
    try {
      scene.add(new THREE.HemisphereLight(), new THREE.DirectionalLight(), new THREE.Mesh(geo, mat));
      renderer.compile(scene, new THREE.PerspectiveCamera());
      renderer.info.programs.forEach(function (p) {
        if (String(p.cacheKey).indexOf('sg-soft-ground') >= 0 && p.diagnostics && p.diagnostics.runnable === false) ok = false;
      });
    } catch (e) { ok = false; }
    renderer.debug.checkShaderErrors = asked;
    geo.dispose();
    renderer._sgSoftGround = { key: key, ok: ok };
    return ok;
  }

  function dataTex(W, H, fill) {
    var a = new Uint8Array(W * H * 4), i;
    for (i = 0; i < W * H; i++) fill(a, i * 4, i % W, Math.floor(i / W));
    var t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }

  /**
   * Draw the road, sand and grass tiles of a built grid. o: { tiles: [[x,z]...], kinds, W, H, felt, kraft, look, wild }.
   * felt and kraft are grey card textures that tile every two tiles; look is the scene's palette; wild is the padding
   * of the Wildlands map in tiles, or null. Returns the material, or null when the caller should lay tiles instead.
   */
  function build(world, o) {
    if (root.CampaignWorldGround.forceTiles || !o.tiles.length) return null;
    var W = o.W, H = o.H, kinds = o.kinds, wild = o.wild, L = o.look;
    function is(x, z, test) {
      x = Math.max(0, Math.min(W - 1, x)); z = Math.max(0, Math.min(H - 1, z));
      return test(kinds[z * W + x]) ? 1 : 0;
    }
    // Blurred a little (centre 4, sides 1 each): the shader then finds round corners instead of tile corners.
    function soft(x, z, test) { return (4 * is(x, z, test) + is(x - 1, z, test) + is(x + 1, z, test) + is(x, z - 1, test) + is(x, z + 1, test)) / 8 * 255; }
    function road(k) { return k === 'road'; }
    function light(k) { return k === 'sand' || k === 'water'; }   // a pond's shore shows the light sheet
    var mask = dataTex(W, H, function (a, i, x, z) { a[i] = soft(x, z, road); a[i + 1] = soft(x, z, light); a[i + 3] = 255; });
    // Colour changes slowly, so one texel covers four tiles.
    var cw = wild ? Math.ceil(W / 4) : 1, ch = wild ? Math.ceil(H / 4) : 1;
    var flat = { ground: rgb(L.grass[0]), light: rgb(L.sand[0]), road: rgb(L.dirt[0]) };
    function tint(key) {
      return dataTex(cw, ch, function (a, i, x, z) {
        var c = wild ? blend(weights(((x + 0.5) / cw * W - wild.x) * PX, ((z + 0.5) / ch * H - wild.z) * PX), key) : flat[key];
        a[i] = Math.min(255, c[0] * 255); a[i + 1] = Math.min(255, c[1] * 255); a[i + 2] = Math.min(255, c[2] * 255); a[i + 3] = 255;
      });
    }
    // The land's charge, at half the tile grid: fine enough for a well's circle.
    var ew = Math.ceil(W / 2), eh = Math.ceil(H / 2), town = !wild && LEY[L.cityId], seal = world._atlasSeal, wells = o.wells || [];
    function charge(x, z) {
      var tx = (x + 0.5) / ew * W, tz = (z + 0.5) / eh * H, c, d, s, cut;
      if (!wild) {
        if (!town && !world._circus) return null;   // a hamlet is only as charged as its own trade
        c = town || LEY.sanctuary; d = seal ? Math.hypot(tx - seal[0], tz - seal[1]) : Math.hypot(tx - W / 2, tz - H / 2);
        return { c: rgb(c[0]), a: town ? 0.85 : 0.5, d: d, cut: c[1] };
      }
      var px = (tx - wild.x) * PX, py = (tz - wild.z) * PX, sum = 0, first = 1e9, second = 1e9;
      c = [0, 0, 0]; cut = 0;
      REGIONS.forEach(function (r) {
        var q = Math.hypot(px - r.x, py - r.y), k = Math.pow(600 / (q + 200), 4), l = LEY[r.id], e = rgb(l[0]);
        c[0] += e[0] * k; c[1] += e[1] * k; c[2] += e[2] * k; cut += l[1] * k; sum += k;
        if (q < first) { second = first; first = q; } else if (q < second) second = q;
      });
      c = c.map(function (v) { return v / sum; }); cut /= sum; d = first / PX;
      // full by the gates, still there in the open country, and quiet along the line where one gate's pull meets another's
      s = (0.42 + 0.5 * Math.max(0, Math.min(1, 1.5 - first / 1100))) * Math.max(0.25, Math.min(1, (second - first) / 260));
      wells.forEach(function (w) {
        var q = Math.hypot(tx - w.x, tz - w.z), reach = w.awake ? 8 : 3.4, k = Math.max(0, 1 - q / reach), e;
        if (!k) return;
        k = Math.min(1, k * 1.8); e = rgb(LEY[w.land][0]);
        c = c.map(function (v, i) { return v + (e[i] - v) * k; }); s += ((w.awake ? 1 : 0.7) - s) * k; d += (q - d) * k; cut += (LEY[w.land][1] - cut) * k;
      });
      return { c: c, a: s, d: d, cut: cut };
    }
    var land = [];
    for (var ci = 0; ci < ew * eh; ci++) land.push(charge(ci % ew, Math.floor(ci / ew)));
    var uniforms = {
      gCharge: { value: dataTex(ew, eh, function (a, i, x, z) { var e = land[z * ew + x]; if (!e) return; a[i] = e.c[0] * 255; a[i + 1] = e.c[1] * 255; a[i + 2] = e.c[2] * 255; a[i + 3] = e.a * 255; }) },
      gFlow: { value: dataTex(ew, eh, function (a, i, x, z) { var e = land[z * ew + x]; if (!e) return; a[i] = Math.min(255, e.d * 4); a[i + 1] = e.cut * 255; a[i + 3] = 255; }) },
      uTime: world.uTime || { value: 0 }, gSurge: world.uSurge || { value: 0 },
      gMask: { value: mask }, gGround: { value: tint('ground') }, gLight: { value: tint('light') }, gRoad: { value: tint('road') },
      gKraft: { value: o.kraft }, gSheet: { value: mask }, gSheetOn: { value: 0 }, gPatch: { value: wild ? 0 : 1 },
      gTone: { value: wild ? new THREE.Vector3().fromArray(WILD_TONE) : new THREE.Vector3(0.93, 0.95, 1) },
      gSize: { value: new THREE.Vector2(W, H) }
    };
    var mat = material(o.felt, uniforms);
    if (!compiles(world.renderer, mat)) { free(mat); mat.dispose(); return null; }
    var cells = {};
    o.tiles.forEach(function (p) { var k = Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL); (cells[k] = cells[k] || []).push(p); });
    Object.keys(cells).forEach(function (k) {
      // rows of touching tiles share one quad: most of a cell is a handful of long strips
      var list = cells[k].sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; }), pos = [], nor = [], uv = [], runs = [];
      list.forEach(function (p) {
        var r = runs[runs.length - 1];
        if (r && r[2] === p[1] && r[1] === p[0]) r[1]++; else runs.push([p[0], p[0] + 1, p[1]]);
      });
      runs.forEach(function (r) {
        [[r[0], r[2]], [r[0], r[2] + 1], [r[1], r[2] + 1], [r[0], r[2]], [r[1], r[2] + 1], [r[1], r[2]]].forEach(function (v) { pos.push(v[0], 0, v[1]); nor.push(0, 1, 0); uv.push(v[0], v[1]); });
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      var m = new THREE.Mesh(g, mat);
      m.name = 'soft-ground'; m.receiveShadow = true; m.userData.noInk = true;
      world.scene.add(m);
    });
    return mat;
  }

  function free(mat) {
    var u = mat.userData && mat.userData.uniforms;
    if (!u) return;
    Object.keys(u).forEach(function (k) { if (u[k].value && u[k].value.isTexture) u[k].value.dispose(); });
  }

  /** Lay a realm city's painted sheet (transparent where streets run) into the ground instead of floating it above. */
  function sheet(mat, tex) {
    var u = mat.userData.uniforms;
    u.gSheet.value = tex; u.gSheetOn.value = 1;
  }

  /** Mix the Wildlands' sun, sky, fog and fill light for where the camera looks (tiles). ease 1 sets them at once. */
  function light(world, x, z, wild, ease) {
    var w = weights((x - wild.x) * PX, (z - wild.z) * PX);
    function to(color, key) { var c = blend(w, key); color.r += (c[0] - color.r) * ease; color.g += (c[1] - color.g) * ease; color.b += (c[2] - color.b) * ease; }
    to(world.sun.color, 'sun'); to(world.hemi.color, 'hemi'); to(world.scene.fog.color, 'fog'); to(world.scene.background, 'sky');
  }

  root.CampaignWorldGround = { LEY: LEY, REGIONS: REGIONS, HOME: HOME, weights: weights, near: near, leaves: leaves, region: region, groundAt: groundAt, roadAt: roadAt, build: build, free: free, sheet: sheet, light: light, forceTiles: false, breakShader: '' };
})(window);
