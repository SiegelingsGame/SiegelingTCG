/**
 * Campaign HD-2D world renderer — a port of AnimeVsPlus2/js/world3d.js (three.js r149).
 * Real 3D town: procedural pixel-textured ground (sandstone flagstones, sand, grass, dirt), sandstone
 * houses with pitched shingle roofs and lit windows, a stepped pyramid shrine, a colosseum, obelisk
 * waystones, 3D palms and leaf trees, lamp posts that are real point lights, a fountain and an oasis pool.
 * Squire Bob, the starter follower and ambient Siegelings are upright cut-outs that cast real shadows.
 * The scene renders ~330px tall and is upscaled with nearest-neighbour, then a post pass adds
 * tilt-shift depth of field, glow, warm grading and a vignette — the AnimeVs look.
 * Movement, collision queries and interaction prompts stay in campaign-overworld.js.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) return;

  var BOB = '/img/sprites/squire-bob/';
  var BOB_ASSET_VERSION = '3';
  var KNIGHT_ASSET_VERSION = '3';
  var SANC = '/img/campaign/sanctuary/';
  var PX = 32;
  var BOB_DIRS = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];
  var BOB_POSES = ['idle', 'walk-a', 'walk-b'];
  var ATLAS_DIRS = ['down', 'down-right', 'right', 'up-right', 'up', 'up-left', 'left', 'down-left']; // atlas columns
  var ATLAS_POSES = BOB_POSES;                                                                       // atlas rows
  // Bob's plane is 1.7 tall and his figure fills 128 of the frame's 200px rows,
  // so this is his standing height in world units. Siegelings are sized from it
  // by rarity (Common 0.72 of Bob, up to 2x that for Legendary).
  var BOB_PLANE_H = 1.7;
  var BOB_BODY_H = BOB_PLANE_H * 128 / 200;
  function siegelingBodyH(cardId, rarity) {
    var f = root.SiegeSprites && root.SiegeSprites.heightVsSquire;
    return BOB_BODY_H * (f ? root.SiegeSprites.heightVsSquire(cardId, rarity) : 0.72);
  }
  // Named SiegeKnights you meet in Sanctuary and their home realms.
  var KNIGHT_NPCS = {
    pyla: {
      id: 'pyla', name: 'Lady Pyla', element: 'fire', landId: 'fire',
      dir: '/img/sprites/pyla/',
      hello: 'Lady Pyla grins. “Emberfall answers to fire — find me there when you are ready.”',
      rallied: 'Lady Pyla clasps your forearm. “Emberfall stands with the Charter.”'
    },
    'ser-airek': {
      id: 'ser-airek', name: 'Ser Airek', element: 'wind', landId: 'wind',
      dir: '/img/sprites/ser-airek/',
      hello: 'Ser Airek nods. “The winds of Zephyr Reach keep watch. Challenge me at the keep.”',
      rallied: 'Ser Airek salutes. “Zephyr Reach flies the Charter’s colours.”'
    },
    tweeg: {
      id: 'tweeg', name: 'Tweeg', element: 'earth', landId: 'earth',
      dir: '/img/sprites/tweeg/',
      hello: 'Tweeg tips his goggles up with a grin. “Rootwild grows on those who dig in. Ready to test your roots?”',
      rallied: 'Tweeg thumps his mossy shield. “Rootwild stands with the Charter, solid as stone.”'
    },
    glacia: {
      id: 'glacia', name: 'Glacia', element: 'ice', landId: 'ice',
      dir: '/img/sprites/glacia/',
      hello: 'Glacia’s staff glints. “Frostveil’s quiet holds. Meet me when the ice calls.”',
      rallied: 'Glacia bows. “Frostveil is rallied. The cold remembers your name.”'
    }
  };

  // The rival squires (CampaignStory.RIVALS) guard the Wildlands roads to their Knights' realms. Same atlas layout as the
  // Knights; `lazy` atlases load the first time an area needs them rather than with the Knights at start-up.
  ['tessa', 'kellan', 'milo', 'nia'].forEach(function (id) {
    KNIGHT_NPCS[id] = { id: id, name: id.charAt(0).toUpperCase() + id.slice(1), element: '', dir: '/img/sprites/' + id + '/', lazy: true, v: 1 };
  });

  // The camera draws only to just past where the fog turns solid (Fog far is 60 in _newScene): from the HD-2D pose the
  // farthest ground in view is ~35 deep, so nothing visible lies beyond it. The post pass linearises depth with these.
  var CAM_NEAR = 0.5, CAM_FAR = 64;

  // Chunk culling. three.js r149 frustum-tests an InstancedMesh against its one source shape at the mesh origin, so it
  // turns culling off for every batch (InstancedMesh.frustumCulled = false) and a whole area's trees, rocks and bushes
  // were drawn, and drawn again into the shadow map, every frame. r151 fixed this with a bounding sphere over all the
  // instances; this backports just that test (a batch that carries .boundingSphere is tested with it), and
  // World3D#_chunkScenery splits the big batches into grid cells that each carry their own sphere.
  (function () {
    var F = THREE.Frustum && THREE.Frustum.prototype, base = F && F.intersectsObject, sphere = new THREE.Sphere();
    if (!base || F._sgInstancedBounds) return;
    F.intersectsObject = function (o) {
      if (o.isInstancedMesh && o.boundingSphere) return this.intersectsSphere(sphere.copy(o.boundingSphere).applyMatrix4(o.matrixWorld));
      return base.call(this, o);
    };
    F._sgInstancedBounds = true;
  })();
  /** Grid cell side, in tiles. Big enough that a phone screen spans only a few cells per batch (each cell is a draw call). */
  var CHUNK = 12;
  /** Batches lighter than this (triangles across all instances) are cheaper to draw whole than to split; they only get bounds. */
  var CHUNK_MIN_TRIS = 8000;

  function V3(x, y, z) { return new THREE.Vector3(x, y, z); }
  function col(c) { return new THREE.Color(c); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(x, a, b) { return THREE.MathUtils.smoothstep(x, a, b); }
  function rng(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) {
    var h = 2166136261, str = String(s), i;
    for (i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function srgb(t) {
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding != null) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function nearest(t) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  }
  /**
   * Prop textures (walls, roofs, trunks, signs) are painted in the old pixel units but rasterised at up to 3x and
   * filtered smoothly, so their flat shapes read as clean printed card rather than pixel art.
   */
  function canvasTex(w, h, paint, scale) {
    var k = scale || Math.max(1, Math.min(3, Math.floor(2048 / Math.max(w, h)))), c = document.createElement('canvas');
    c.width = w * k; c.height = h * k;
    var g = c.getContext('2d');
    g.scale(k, k);
    paint(g, w, h);
    var t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    return t;
  }

  // ------------------------------------------------------------------ looks (golden-hour oasis + one per element)
  var LOOK = {
    room: null, // filled below from the oasis palette
    oasis: {
      grass: ['#7fae4b', '#6fa043', '#8cbc55', '#5e9038'], sand: ['#d9bb88', '#cfae7a', '#e2c696', '#c29e6c'],
      stone: ['#ecd3a2', '#dfc18e', '#f4dfb4', '#d0b07c'], mortar: '#9a7444', dirt: ['#c9945a', '#b8844c', '#d6a46a'],
      sky: '#f4ad78', fog: '#eeb183', sun: '#ffd29a', sunI: 0.82, hemiS: '#ffe6c8', hemiG: '#6a4a5a', hemiI: 0.5,
      lampI: 0.5, leaf: ['#5e8f3a', '#6fa043', '#4f7d31', '#82b04f'], trunk: '#8a6238',
      frond: ['#4f8a34', '#5e9a3c', '#6fae46', '#3f7a2c'], water: ['#3fa6c8', '#2f8fb8', '#5cc0dc', '#2a7aa6'],
      grade: [1.03, 0.99, 0.93], night: 0.25, edge: 'palm'
    },
    ember: {
      grass: ['#c9a05a', '#bb924e', '#d6b06a', '#a9824a'], sand: ['#d9a46a', '#cc965c', '#e6b47c', '#bf884f'],
      stone: ['#c9a080', '#b88e70', '#d6b08e', '#a87e62'], mortar: '#6a4434', dirt: ['#a86a44', '#985c3a', '#b87a50'],
      sky: '#ff9a62', fog: '#f0946a', sun: '#ffc890', sunI: 0.85, hemiS: '#ffd8b4', hemiG: '#7a3a2a', hemiI: 0.48,
      lampI: 0.45, leaf: ['#9aa040', '#aab04a', '#88903a', '#bac058'], trunk: '#6a4028',
      frond: ['#7a8a30', '#8a9a3a', '#9aaa46', '#6a7a2a'], water: ['#e0602a', '#ff8e3c', '#ffb050', '#c04a1e'],
      grade: [1.05, 0.98, 0.9], night: 0.25, edge: 'palm'
    },
    frost: {
      grass: ['#c8d6e8', '#b8c8dc', '#d4e2f0', '#a8bad0'], sand: ['#b8c8dc', '#a8b8d0', '#c4d2e4', '#98a8c0'],
      stone: ['#a9b6c6', '#9daabb', '#b9c4d2', '#8e9aac'], mortar: '#5f6f84', dirt: ['#8a9ab0', '#7a8aa0', '#9aaabe'],
      sky: '#b8d0ea', fog: '#c4d6ea', sun: '#ffe4c8', sunI: 0.52, hemiS: '#d8e8f8', hemiG: '#5a6a88', hemiI: 0.4,
      lampI: 0.28, leaf: ['#d4e4f2', '#c2d6ea', '#e8f2fa', '#b0c8de'], trunk: '#5a4636',
      frond: ['#4f7a6a', '#5a8a7a', '#6a9a8a', '#3f6a5a'], water: ['#7ab4dc', '#8fc8ec', '#a8d8f4', '#68a4cc'],
      grade: [1.0, 1.0, 1.02], night: 0.2, edge: 'pine'
    },
    verdant: {
      grass: ['#6fae4b', '#62a142', '#7dbb55', '#57923a'], sand: ['#c9b47e', '#bca670', '#d6c28c', '#ae9862'],
      stone: ['#b8a68a', '#a8967a', '#c6b498', '#9a8a70'], mortar: '#6a5c44', dirt: ['#b98a5a', '#a87a4c', '#c69866'],
      sky: '#f2c08a', fog: '#e8b888', sun: '#ffdca8', sunI: 0.9, hemiS: '#fff0d4', hemiG: '#4a5a4a', hemiI: 0.55,
      lampI: 0.5, leaf: ['#5e8f3a', '#6fa043', '#4f7d31', '#82b04f'], trunk: '#6b4a2b',
      frond: ['#4f8a34', '#5e9a3c', '#6fae46', '#3f7a2c'], water: ['#3f9ac8', '#2f86b4', '#5cb4dc', '#2a72a0'],
      grade: [1.03, 1.0, 0.92], night: 0.25, edge: 'tree'
    },
    tide: {
      grass: ['#78b878', '#6aa86a', '#88c488', '#5a985a'], sand: ['#e2d2aa', '#d6c49a', '#ead9b6', '#c8b488'],
      stone: ['#c8d6dc', '#b8c8d0', '#d6e2e8', '#a8b8c2'], mortar: '#5a7080', dirt: ['#c8b48a', '#b8a47a', '#d6c49a'],
      sky: '#9ad0ee', fog: '#a8d4ec', sun: '#fff0d0', sunI: 0.9, hemiS: '#e4f4ff', hemiG: '#3a5a6a', hemiI: 0.6,
      lampI: 0.45, leaf: ['#4f9a5a', '#5aaa66', '#3f8a4a', '#6aba76'], trunk: '#7a5a3a',
      frond: ['#3f8a4a', '#4f9a56', '#5aaa62', '#2f7a3a'], water: ['#2f9ad0', '#3fb0e0', '#6acaf0', '#2480b8'],
      grade: [0.98, 1.02, 1.06], night: 0.2, edge: 'palm'
    },
    storm: {
      grass: ['#4f5568', '#474c5e', '#585e72', '#40455a'], sand: ['#5a5e70', '#50546a', '#646878', '#484c60'],
      stone: ['#6a6e84', '#5e6278', '#767a90', '#55596e'], mortar: '#2e3142', dirt: ['#3a3e50', '#33374a', '#424658'],
      sky: '#1a1638', fog: '#2a2448', sun: '#8a7cff', sunI: 0.45, hemiS: '#6a6ac8', hemiG: '#201a30', hemiI: 0.6,
      lampI: 2.0, leaf: ['#3f6e46', '#4a7a50', '#35603c', '#58885a'], trunk: '#3a3044',
      frond: ['#3f6e46', '#4a7a50', '#35603c', '#58885a'], water: ['#3a4aa0', '#4a5ac0', '#6a7ae0', '#2a3a80'],
      grade: [0.95, 0.98, 1.12], night: 0.85, edge: 'tree'
    },
    abyss: {
      grass: ['#3b3348', '#342d40', '#433a52', '#2d2738'], sand: ['#443a50', '#3a3246', '#4e4458', '#322a3e'],
      stone: ['#4a4458', '#403b4d', '#55506a', '#3a3546'], mortar: '#1f1a28', dirt: ['#3a3040', '#322838', '#42384a'],
      sky: '#1a0f24', fog: '#2a1a34', sun: '#b38aff', sunI: 0.4, hemiS: '#7a5a9a', hemiG: '#1a1220', hemiI: 0.55,
      lampI: 2.0, leaf: ['#4a3a5a', '#5a466a', '#3a2e48', '#6a557a'], trunk: '#2a2230',
      frond: ['#4a3a5a', '#5a466a', '#3a2e48', '#6a557a'], water: ['#5a2a7a', '#7a3a9a', '#9a5aba', '#4a1a6a'],
      grade: [1.0, 0.94, 1.1], night: 0.9, edge: 'tree'
    },
    toxic: {
      grass: ['#5a7a3a', '#4e6e32', '#668644', '#44622a'], sand: ['#7a7a4a', '#6e6e40', '#868654', '#62623a'],
      stone: ['#6a6a5a', '#5e5e4e', '#767666', '#525244'], mortar: '#2a2a1e', dirt: ['#5a4a3a', '#4e4032', '#665644'],
      sky: '#3a2a4a', fog: '#4a3a4a', sun: '#c8ff8a', sunI: 0.55, hemiS: '#b8e08a', hemiG: '#2a1a30', hemiI: 0.6,
      lampI: 1.6, leaf: ['#6a8a3a', '#7a9a44', '#5a7a30', '#8aaa4e'], trunk: '#3a2a2a',
      frond: ['#5a7a30', '#6a8a3a', '#7a9a44', '#4a6a2a'], water: ['#7ad84a', '#9aee5a', '#b8ff7a', '#5ab83a'],
      grade: [1.0, 1.04, 0.94], night: 0.7, edge: 'tree'
    },
    rift: {
      grass: ['#3d3a7a', '#35326e', '#4a468f', '#2f2c63'], sand: ['#5a56a0', '#4e4a92', '#6662ae', '#46428a'],
      stone: ['#d8daf5', '#c8cbec', '#e6e8ff', '#b8bce0'], mortar: '#6a62b0', dirt: ['#5a56a0', '#4e4a92', '#6662ae'],
      sky: '#1a1648', fog: '#2a2460', sun: '#c9b6ff', sunI: 0.6, hemiS: '#9a8aff', hemiG: '#1a1640', hemiI: 0.7,
      lampI: 1.8, leaf: ['#5a8fd0', '#6a9fe0', '#4a7fc0', '#7ab0f0'], trunk: '#2a2660',
      frond: ['#5a8fd0', '#6a9fe0', '#4a7fc0', '#7ab0f0'], water: ['#8a7aff', '#aa9aff', '#ccc0ff', '#6a5ae0'],
      grade: [0.98, 0.98, 1.1], night: 0.7, edge: 'tree'
    }
  };
  var ELEMENT_LOOK = {
    fire: 'ember', earth: 'verdant', wind: 'verdant', ice: 'frost', water: 'tide', electric: 'storm',
    metal: 'storm', shadow: 'abyss', undead: 'abyss', poison: 'toxic', psychic: 'rift', light: 'oasis', neutral: 'verdant'
  };
  var ELEMENT_GLOW = {
    fire: '#ff7a3a', water: '#3aa8ff', ice: '#9ad8ff', wind: '#7ae0a0', earth: '#c8a050', electric: '#ffe04a',
    metal: '#c8d0dc', poison: '#b06aff', shadow: '#8a5aff', psychic: '#ff6ad0', light: '#fff0a0', undead: '#9affc8', neutral: '#e8e0c8'
  };

  // Sanctuary City (redesign phase 1): the oasis palette under a whiter, softer sun so the paper reads cream, not
  // yellow; fine sandstone setts, cool-grey side walks and layered card curbs.
  LOOK.sanctuary = Object.assign({}, LOOK.oasis, {
    stone: ['#ead9b8', '#dfcaa2', '#f2e4c6', '#d6bf96'], mortar: '#8f7656',
    sky: '#f3c7a0', fog: '#f0cba8', sun: '#fff0dc', sunI: 0.86, hemiS: '#fff3e2', hemiG: '#6a5a66', hemiI: 0.6,
    grade: [1.02, 1.0, 0.97], fineSetts: true, walkTint: '#b4a890',
    paperHouses: true   // redesign phase 2: houses from the modular card kit (_paperHouseKit) with layered shingle roofs
  });

  // Same cardstock construction as Sanctuary, with region-specific stone, trim and roof stock.
  var CITY_PALETTES = {
    fire: { base: 'ember', fountain: 'forge', stone: ['#ecd6b4', '#dfc39c', '#f6e6c8', '#d2b18a'], mortar: '#b58f70',
      walkTint: '#d8bd9c', banner: '#bc4e32', accent: '#ffc468', house: 'sandstone',
      roof: ['#a94530', '#86352d', '#c46240'], crest: 3 },
    ice: { base: 'frost', fountain: 'crystal', stone: ['#d3dfec', '#bccfe0', '#e8f0f7', '#a9c0d6'], mortar: '#86a2bf',
      walkTint: '#c4d3e2', banner: '#4c74a7', accent: '#aae3ff', house: 'stone',
      roof: ['#507fa8', '#3d6289', '#7aa4be'], crest: 6 },
    earth: { base: 'verdant', fountain: 'grove', stone: ['#e3cf9e', '#d2b983', '#efdfb6', '#c4a873'], mortar: '#9c8058',
      walkTint: '#cdb98c', banner: '#6c783c', accent: '#e0b670', house: 'timber',
      roof: ['#68814b', '#52663b', '#8d915a'], crest: 4 },
    wind: { base: 'verdant', fountain: 'sail', stone: ['#f0e8cc', '#e0d6b2', '#f8f3de', '#d3c89c'], mortar: '#aaa27a',
      walkTint: '#ddd6b4', banner: '#45877c', accent: '#b0eed4', house: 'timber',
      roof: ['#518577', '#3d6b65', '#72a396'], crest: 5 },
    // The Outer Knight towns (OUTER_REGION_PAPER_POPOUT.md palettes). `look` adjusts the base scene; `outer` turns
    // every gate barrier across an east-west lane, which is how all eight of their gate cells run.
    water: { base: 'tide', fountain: 'conch', stone: ['#f3e9d0', '#e6d8b6', '#fbf5e4', '#d8c9a4'], mortar: '#a9a288',
      walkTint: '#e0d6ba', banner: '#2f6f9a', accent: '#f08a6c', house: 'stone',
      roof: ['#3f86a8', '#2f6a8c', '#64a8bd'], crest: 7, outer: true,
      look: { sky: '#b7dfe4', fog: '#c4e2e0' } },
    metal: { base: 'verdant', fountain: 'gear', stone: ['#c6cac8', '#b3b9b8', '#d8dbd8', '#a2aaaa'], mortar: '#7a8486',
      walkTint: '#b4baba', banner: '#46525c', accent: '#c98a52', house: 'stone',
      roof: ['#5c7268', '#475a52', '#7d9488'], crest: 8, outer: true,
      look: { grass: ['#8d9a7a', '#808d6e', '#9aa787', '#72805f'], sand: ['#aaa594', '#9e9988', '#b7b2a2', '#908b7a'], dirt: ['#a08d74', '#94816a', '#ac9980'],
        sky: '#cfd0c4', fog: '#c9cbbf', sun: '#ffe6bf', edge: 'pine' } },
    electric: { base: 'frost', fountain: 'relay', stone: ['#dddcea', '#cac9dc', '#ecebf4', '#b9b9d0'], mortar: '#8a8fb8',
      walkTint: '#c6c7dc', banner: '#33487f', accent: '#e8c24c', house: 'stone',
      roof: ['#3f62a0', '#2f4d84', '#5a7fba'], crest: 9, outer: true,
      look: { grass: ['#8f97b8', '#848dae', '#9ca3c4', '#7880a2'], sand: ['#a7a5c2', '#9c9ab8', '#b3b1cc', '#908eae'],
        sky: '#a4abd4', fog: '#b3b6d8', sun: '#fff2d6', leaf: ['#5f7d8a', '#6b8a96', '#536f7c', '#7a99a4'] } },
    poison: { base: 'verdant', fountain: 'fen', stone: ['#e0d0a6', '#cfbc8e', '#ede0bd', '#bfab7c'], mortar: '#8d7a56',
      walkTint: '#cdbd94', banner: '#6c3c69', accent: '#7cc8a4', house: 'timber',
      roof: ['#6c3c69', '#572f55', '#8a5686'], crest: 10, outer: true,
      look: { grass: ['#7b8848', '#6f7c3e', '#889554', '#627036'], sand: ['#b0a67a', '#a49a6e', '#bcb286', '#968c62'],
        sky: '#cdcaa6', fog: '#bec6a0', leaf: ['#5f7a34', '#6e8a3e', '#506a2c', '#7f9a4a'] } },
    // The Elder towns. Their stock is the paper map's: honey sunrise, violet dusk (never night), folded pink, kind mist.
    light: { base: 'oasis', fountain: 'sunrise', stone: ['#f6ecd2', '#ebdcb8', '#fdf7e6', '#dccb9f'], mortar: '#bfa471',
      walkTint: '#e8dcb8', banner: '#b9762a', accent: '#f6cf62', house: 'sandstone',
      roof: ['#d2933a', '#b97a2c', '#e6b456'], crest: 12, outer: true,
      look: { grass: ['#c6cb86', '#b6bd74', '#d6d99c', '#a6ae66'], sand: ['#ecdcaa', '#e0cb92', '#f4e4b8', '#d3bd82'], dirt: ['#c79a58', '#b98c4c', '#d4a968'],
        sky: '#fbdca2', fog: '#f8dfae', sun: '#fff0cc', sunI: 0.78, hemiS: '#fff4da', hemiG: '#9c7c56', hemiI: 0.6, lampI: 0.25,
        leaf: ['#dcb548', '#ebca6a', '#c79c3c', '#a9b35a'], trunk: '#8f6a3e', water: ['#8cc4da', '#a4d3e4', '#c0e2ec', '#74b2cc'], grade: [1.02, 1, 0.96], night: 0.15, edge: 'tree' } },
    shadow: { base: 'abyss', fountain: 'lantern', stone: ['#d6cbe2', '#c6bad6', '#e6ddec', '#b7aaca'], mortar: '#7d6e98',
      walkTint: '#cfc4da', banner: '#5a3488', accent: '#ffb24e', house: 'timber',
      roof: ['#5d4688', '#4c3872', '#735a9e'], crest: 5, outer: true,
      look: { grass: ['#5d836a', '#4b6f5c', '#7a9e80', '#426252'], sand: ['#92ac90', '#7f9a80', '#a6be9e', '#6f8a72'], dirt: ['#8a7898', '#7c6b8a', '#988aa6'],
        sky: '#51427a', fog: '#62528c', sun: '#f2e4f4', sunI: 0.66, hemiS: '#cdbcf2', hemiG: '#5c4886', hemiI: 0.72, lampI: 1.1,
        leaf: ['#6d549a', '#8468b2', '#5a4484', '#9c80c6'], trunk: '#46345e', water: ['#4a4a92', '#5a5aa6', '#7a78c2', '#3c3c7c'], grade: [1, 0.98, 1.03], night: 0.45, edge: 'tree' } },
    psychic: { base: 'rift', fountain: 'folds', stone: ['#f3e4f1', '#e6d2e8', '#fbf2f9', '#d6c0de'], mortar: '#ab8dba',
      walkTint: '#dfcbe4', banner: '#9a4fb0', accent: '#ffc9ea', house: 'stone',
      roof: ['#b98ae0', '#e29ac8', '#9aa0e6'], crest: 4, outer: true,
      look: { grass: ['#e0bcd8', '#ca97c1', '#e0b3d7', '#be8bb6'], sand: ['#f4dcec', '#e0bbd7', '#f4d8ec', '#d3adca'], dirt: ['#b98cc0', '#ac7fb4', '#c69bcb'],
        sky: '#e6c8ee', fog: '#ecd2ec', sun: '#fff0f4', sunI: 0.72, hemiS: '#fbe8ff', hemiG: '#9a7cb6', hemiI: 0.56, lampI: 0.35,
        leaf: ['#d583c4', '#b08fe0', '#8fa0e8', '#f0b0d8'], trunk: '#8a6a9c', water: ['#a4aef0', '#b6bef6', '#d0d4fb', '#8f9ae0'], grade: [1, 0.99, 1.02], night: 0.2, edge: 'tree' } },
    undead: { base: 'abyss', fountain: 'bell', stone: ['#d8d1c6', '#c8c0b6', '#e6e0d6', '#b8b0a8'], mortar: '#8a8288',
      walkTint: '#c4bdb8', banner: '#3f6f6c', accent: '#d8c27a', house: 'timber',
      roof: ['#5f6f78', '#4f5e68', '#7a8890'], crest: 6, outer: true,
      look: { grass: ['#a3b0a0', '#90a090', '#b4bfae', '#7f9082'], sand: ['#cec8d0', '#b9b0c0', '#d2cad8', '#aca3b4'], dirt: ['#8f8696', '#827a8a', '#9c93a2'],
        sky: '#c3bfd0', fog: '#cdc9d8', sun: '#f6f0ff', sunI: 0.66, hemiS: '#ebe9f6', hemiG: '#706880', hemiI: 0.62, lampI: 0.6,
        leaf: ['#8f9a88', '#a5ae9a', '#76826f', '#b5b3a6'], trunk: '#6b6470', water: ['#8fa4ac', '#a2b5bb', '#bccacd', '#7c929b'], grade: [1, 1, 1.02], night: 0.35, edge: 'tree' } }
  };
  // An ice hamlet lies in the same bright snow as the road outside it, not in the dusk of the frozen caves.
  LOOK.snowbound = Object.assign({}, LOOK.frost, { grass: ['#eaf2fa', '#dfeaf5', '#f4f9fd', '#d3e1ef'], sand: ['#d9e5f1', '#cddcea', '#e4edf6', '#c2d3e4'], sunI: 0.85, hemiG: '#9fb4cf', hemiI: 0.72, lampI: 0.2, night: 0 });
  Object.keys(CITY_PALETTES).forEach(function (element) {
    var C = CITY_PALETTES[element];
    LOOK[element + 'City'] = Object.assign({}, LOOK[C.base], {
      stone: C.stone, mortar: C.mortar, walkTint: C.walkTint, fineSetts: true, paperHouses: true, cityStyle: C, cityId: element
    }, element === 'wind' ? { sky: '#c3e0df', fog: '#cfdfd3', sun: '#fff4d8' }
      // A whiter sun than the open ember land: teal cloth and cream paving have to keep their own colour here.
      : element === 'fire' ? { sky: '#e5ab7d', fog: '#e5b48d', edge: 'tree', sun: '#ffeed8', hemiS: '#fff0e0', hemiG: '#7a5a56', hemiI: 0.58,
        grass: ['#c08a5a', '#b07a4c', '#cf9c6c', '#9f6a42'], sand: ['#cfa273', '#c09264', '#dcb387', '#b08256'], grade: [1, 1, 1] }
      // Frostveil sits in the Wildlands' bright snow, so its own must not be grey
      : element === 'ice' ? { sunI: 0.72, hemiI: 0.58, sun: '#fff0dc', hemiG: '#7f92b4' } : C.look || {});
  });

  // Interiors: dusk-dim room, warm lamplight, no horizon. Shares the oasis palette for the shared builders.
  LOOK.room = Object.assign({}, LOOK.oasis, {
    sky: '#140e18', fog: '#1c1322', sun: '#ffcf9a', sunI: 0.3, hemiS: '#ffdcb0', hemiG: '#3a2a3a', hemiI: 0.78,
    lampI: 1.6, grade: [1.04, 0.98, 0.9], night: 0.55, edge: 'none'
  });

  var THEMES = {
    sandstone: { wall: ['#f0dcb2', '#e4cc9c'], beam: '#a8743e', roof: ['#d9823f', '#b86a2f', '#e8954f'], door: '#6b3d1e', window: '#8fd3ff', trim: '#8a5a2b' },
    timber: { wall: ['#efe3c6', '#d9c9a3'], beam: '#6b4a2b', roof: ['#b5473a', '#963629', '#c95a49'], door: '#5a3a20', window: '#8fd3ff', trim: '#4a3220' },
    stone: { wall: ['#b8b4a8', '#a8a498'], beam: '#7a766a', roof: ['#4a5fc9', '#3a4db0', '#6a7fe0'], door: '#3a2a1a', window: '#ffd27a', trim: '#5a564a' }
  };

  // ------------------------------------------------------------------ papercraft ground
  /*
   * The walkable ground reads as a craft diorama: plaza flagstones are cardstock pieces glued on a card backing, grass
   * is felt, sand is kraft paper and roads are corrugated card. Painted smooth at 3x the old pixel resolution and
   * filtered linearly. Godot: the same images as ImageTextures on the GridMap's tile materials.
   */
  var PAPER_RES = 3;
  function paperTex(paint) {
    var size = PX * 2 * PAPER_RES, c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d'), size, size);
    return new THREE.CanvasTexture(c);
  }
  /** Fine paper grain: tiny light and dark flecks, wrapped at the edges so tiles stay seamless. */
  function grain(g, w, h, r, n, dark, light) {
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = r() * h, d = r() < 0.5;
      g.fillStyle = d ? 'rgba(70,50,30,' + dark + ')' : 'rgba(255,255,255,' + light + ')';
      g.fillRect(x, y, 1 + r() * 1.5, 1);
    }
  }
  /** Felt / fibre strokes: short soft lines at random angles in the palette's shades. */
  function fibres(g, w, h, r, pal, n, len, alpha) {
    g.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = r() * h, a = r() * Math.PI * 2, l = len * (0.5 + r());
      g.strokeStyle = pal[1 + Math.floor(r() * (pal.length - 1))];
      g.globalAlpha = alpha * (0.5 + r() * 0.5);
      g.lineWidth = 1 + r() * 1.2;
      [-w, 0, w].forEach(function (ox) { [-h, 0, h].forEach(function (oy) {
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
      }); });
    }
    g.globalAlpha = 1;
  }
  /* How each realm cuts its paving, as stones across and down one 4x4-tile sheet. run: every other row steps half a stone
     (so ny must be even). shake: how far stones stray from their row. cut: 'box' squares them off, 'kite' turns them on a point. */
  var PAVING = {
    cobble: { nx: 12, ny: 12, shake: 0.9 }, slab: { nx: 7, ny: 7, shake: 0.9 },
    fire: { nx: 7, ny: 12, run: true, shake: 0.55 }, earth: { nx: 6, ny: 6, shake: 0.95 }, ice: { nx: 8, ny: 10, run: true, shake: 0.12 },
    wind: { nx: 12, ny: 7, shake: 0.6 }, water: { nx: 11, ny: 14, run: true, shake: 0.3 }, metal: { nx: 5, ny: 8, run: true, shake: 0, cut: 'box' },
    electric: { nx: 8, ny: 8, shake: 0, cut: 'box' }, poison: { nx: 3, ny: 16, run: true, shake: 0, cut: 'box' }, light: { nx: 7, ny: 12, run: true, shake: 0, cut: 'box' },
    shadow: { nx: 11, ny: 11, shake: 0.9 }, psychic: { nx: 6, ny: 12, run: true, shake: 0, cut: 'kite' }, undead: { nx: 5, ny: 7, shake: 0.85 }
  };
  /**
   * Cardstock setts: each stone is a cut piece with a pale cut edge on a shaded backing. One sheet covers 4x4 tiles and
   * its stones wrap round every edge, so tiles laid by their place in the world never show a seam.
   */
  function pavingTex(L, seed, cut, tint) {
    var N = PX * 4 * PAPER_RES, nx = cut.nx, ny = cut.ny, cw = N / nx, ch = N / ny, r = rng(seed), stones = [], i, j, x, y, k;
    var c = document.createElement('canvas'); c.width = c.height = N;
    var g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var sc = col(pick(r, L.stone)).lerp(col('#ffffff'), (r() - 0.5) * 0.12);
      if (tint) sc.lerp(col(tint), 0.28);
      stones.push([(i + (cut.run && j % 2 ? 1 : 0.5) + (r() - 0.5) * cut.shake) * cw, (j + 0.5 + (r() - 0.5) * cut.shake) * ch, sc, sc.clone().lerp(col('#fffaf0'), 0.55)]);
    }
    var back = col(L.mortar).lerp(col('#f4e6c8'), 0.25), shade = back.clone().multiplyScalar(0.78);
    var gap = (cut.cut ? 2 : 2.6) * PAPER_RES, rim = gap + 1.6 * PAPER_RES;
    for (var cy = 0; cy < ny; cy++) for (var cx = 0; cx < nx; cx++) {
      var near = [];   // only the 25 stones round a cell can be the two closest to a dot inside it
      for (j = cy - 2; j <= cy + 2; j++) for (i = cx - 2; i <= cx + 2; i++) {
        var s = stones[(j + ny) % ny * nx + (i + nx) % nx];
        near.push([s[0] + Math.floor(i / nx) * N, s[1] + Math.floor(j / ny) * N, s]);
      }
      for (y = Math.ceil(cy * ch); y < (cy + 1) * ch; y++) for (x = Math.ceil(cx * cw); x < (cx + 1) * cw; x++) {
        var a = 1e9, b = 1e9, top = null, span = 1;
        for (k = 0; k < 25; k++) {
          var dx = near[k][0] - x, dy = near[k][1] - y, dd, wide = 1;
          if (!cut.cut) dd = dx * dx + dy * dy;
          else {
            dx = Math.abs(dx) / cw; dy = Math.abs(dy) / ch;
            if (cut.cut === 'kite') { dd = dx + dy / 2; wide = cw * 0.7; } else { wide = dx > dy ? cw : ch; dd = dx > dy ? dx : dy; }
          }
          if (dd < a) { b = a; a = dd; top = near[k][2]; span = wide; } else if (dd < b) b = dd;
        }
        var edge = cut.cut ? (b - a) * span : Math.sqrt(b) - Math.sqrt(a), out = edge < gap * 0.55 ? shade : edge < gap ? back : edge < rim ? top[3] : top[2], o = (y * N + x) * 4;
        d[o] = out.r * 255; d[o + 1] = out.g * 255; d[o + 2] = out.b * 255; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    grain(g, N, N, r, N * N / 18, 0.08, 0.2);
    return new THREE.CanvasTexture(c);
  }
  /** Felt grass: a flat base, dense fibres in the palette's greens and a few stitched paper flowers. */
  function feltTex(pal, seed, flowers) {
    return paperTex(function (g, w, h) {
      var r = rng(seed), i;
      g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
      fibres(g, w, h, r, pal, 900, 3.2 * PAPER_RES, 0.55);
      grain(g, w, h, r, w * h / 30, 0.05, 0.12);
      for (i = 0; i < (flowers || 0); i++) {
        var x = 8 + r() * (w - 16), y = 8 + r() * (h - 16), c = pick(r, ['#fff6e6', '#ffd23f', '#ff9fb2']);
        g.fillStyle = 'rgba(40,60,20,.25)';
        for (var k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 1 + Math.cos(k * 1.257) * 3, y + 1.5 + Math.sin(k * 1.257) * 3, 2.6, 0, 6.3); g.fill(); }
        g.fillStyle = c;
        for (k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 3, y + Math.sin(k * 1.257) * 3, 2.6, 0, 6.3); g.fill(); }
        g.fillStyle = '#f5a623'; g.beginPath(); g.arc(x, y, 1.8, 0, 6.3); g.fill();
      }
    });
  }
  /** Kraft paper (sand): warm base, long faint fibres, darker flecks. */
  function kraftTex(pal, seed) {
    return paperTex(function (g, w, h) {
      var r = rng(seed);
      g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
      fibres(g, w, h, r, pal, 260, 7 * PAPER_RES, 0.35);
      grain(g, w, h, r, w * h / 14, 0.1, 0.16);
    });
  }
  /** Corrugated card (roads): kraft with soft ribs running along the tile. */
  function cardTex(pal, seed) {
    return paperTex(function (g, w, h) {
      var r = rng(seed), y, step = 4 * PAPER_RES;
      g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
      for (y = 0; y < h; y += step) {
        var gr = g.createLinearGradient(0, y, 0, y + step);
        gr.addColorStop(0, 'rgba(255,240,210,.16)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(70,40,20,.14)');
        g.fillStyle = gr; g.fillRect(0, y, w, step);
      }
      fibres(g, w, h, r, pal, 120, 6 * PAPER_RES, 0.25);
      grain(g, w, h, r, w * h / 16, 0.1, 0.14);
    });
  }
  /** Cellophane water: layered blue with soft white wave strokes. */
  function cellophaneTex(L) {
    var t = paperTex(function (g, w, h) {
      var r = rng(91), i;
      g.fillStyle = L.water[0]; g.fillRect(0, 0, w, h);
      g.lineCap = 'round';
      for (i = 0; i < 14; i++) {
        var x = r() * w, y = r() * h, l = (10 + r() * 14) * PAPER_RES / 2;
        g.strokeStyle = i % 3 ? L.water[1] : 'rgba(255,255,255,.55)'; g.lineWidth = PAPER_RES * (i % 3 ? 2.2 : 1.4);
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3 * PAPER_RES, x + l, y); g.stroke();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  // ------------------------------------------------------------------ procedural pixel textures
  /** Irregular flagstones (voronoi cells with mortar), like a hand-laid plaza. */
  function cobbleTex(L, seed) {
    return canvasTex(PX * 2, PX * 2, function (g, w, h) {
      var r = rng(seed), pts = [], P = [], i, x, y, dx, dy;
      for (i = 0; i < 14; i++) pts.push([r() * w, r() * h, pick(r, L.stone)]);
      pts.forEach(function (p) {
        [-w, 0, w].forEach(function (ox) { [-h, 0, h].forEach(function (oy) { P.push([p[0] + ox, p[1] + oy, p[2]]); }); });
      });
      for (y = 0; y < h; y++) {
        for (x = 0; x < w; x++) {
          var a = 1e9, b = 1e9, c = null;
          for (i = 0; i < P.length; i++) {
            dx = P[i][0] - x; dy = P[i][1] - y;
            var d = dx * dx + dy * dy;
            if (d < a) { b = a; a = d; c = P[i][2]; } else if (d < b) b = d;
          }
          var edge = Math.sqrt(b) - Math.sqrt(a);
          g.fillStyle = edge < 1.1 ? L.mortar : c;
          g.fillRect(x, y, 1, 1);
          if (edge >= 1.1 && edge < 2.2 && r() < 0.5) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y, 1, 1); }
          else if (edge > 3 && r() < 0.05) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, 1, 1); }
        }
      }
    });
  }
  /**
   * Clumped ground noise. Per-texel random noise gets foreshortened by the offset camera into
   * horizontal dashes, so colour is laid down in soft 2-3 texel blobs over a flat base instead.
   */
  function clumpPaint(g, w, h, pal, r, density) {
    var x, y, i, n, c;
    g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
    n = Math.round(w * h * density / 5);
    for (i = 0; i < n; i++) {
      x = Math.floor(r() * w); y = Math.floor(r() * h);
      c = r() < 0.6 ? pal[1] : r() < 0.7 ? pal[2] : pal[3];
      g.fillStyle = c;
      g.fillRect(x, y, 2, 2);
      if (r() < 0.5) g.fillRect((x + 2) % w, y, 1, 2);
      if (r() < 0.5) g.fillRect(x, (y + 2) % h, 2, 1);
      if (x > w - 2) g.fillRect(0, y, 2 - (w - x), 2);
      if (y > h - 2) g.fillRect(x, 0, 2, 2 - (h - y));
    }
  }
  function noiseTex(pal, seed, tufts) {
    return canvasTex(PX * 2, PX * 2, function (g, w, h) {
      var r = rng(seed), x, y, i;
      clumpPaint(g, w, h, pal, r, 0.55);
      for (i = 0; i < (tufts || 0); i++) {
        x = Math.floor(r() * w); y = Math.floor(r() * h);
        g.fillStyle = pal[2]; g.fillRect(x, y, 1, 2);
        g.fillStyle = pal[3]; g.fillRect(x + 1, y + 1, 1, 1);
      }
    });
  }
  /** Sand: soft clumps, a few wind ripples and the odd pebble. */
  function sandTex(L, seed) {
    return canvasTex(PX * 2, PX * 2, function (g, w, h) {
      var r = rng(seed), x, y, i;
      clumpPaint(g, w, h, L.sand, r, 0.4);
      for (i = 0; i < 3; i++) {
        x = Math.floor(r() * w); y = Math.floor(r() * h);
        g.fillStyle = 'rgba(120,80,40,.10)'; g.fillRect(x, y, 3, 1); g.fillRect(x + 3, y + 1, 3, 1);
      }
      for (i = 0; i < 3; i++) {
        x = Math.floor(r() * w); y = Math.floor(r() * h);
        g.fillStyle = L.mortar; g.fillRect(x, y, 1, 1);
      }
    });
  }
  function waterTex(L) {
    var t = canvasTex(PX * 2, PX * 2, function (g, w, h) {
      var r = rng(91), x, y, i;
      for (y = 0; y < h; y++) {
        for (x = 0; x < w; x++) {
          var v = r();
          g.fillStyle = v < 0.6 ? L.water[0] : v < 0.85 ? L.water[1] : L.water[3];
          g.fillRect(x, y, 1, 1);
        }
      }
      for (i = 0; i < 9; i++) {
        x = Math.floor(r() * w); y = Math.floor(r() * h);
        g.fillStyle = L.water[2]; g.fillRect(x, y, 3 + Math.floor(r() * 3), 1);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function shingleTex(theme, wpx, hpx, seed) {
    return canvasTex(wpx, hpx, function (g, w, h) {
      var r = rng(seed), x, y;
      for (y = 0; y < h; y += 4) {
        for (x = -((y / 4) % 2) * 4; x < w; x += 8) {
          g.fillStyle = pick(r, theme.roof); g.fillRect(x, y, 8, 4);
          g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y + 3, 8, 1); g.fillRect(x + 7, y, 1, 4);
          g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, 7, 1);
        }
      }
    });
  }
  /** Sandstone blocks with mortar lines and the occasional carved glyph. */
  function brickTex(L, wpx, hpx, seed, glyphs) {
    return canvasTex(wpx, hpx, function (g, w, h) {
      var r = rng(seed), x, y, row = 0;
      for (y = 0; y < h; y += 5, row++) {
        for (x = -(row % 2) * 5; x < w; x += 10) {
          g.fillStyle = pick(r, L.stone); g.fillRect(x, y, 10, 5);
          g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, y + 4, 10, 1); g.fillRect(x + 9, y, 1, 5);
          g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, y, 9, 1);
          if (glyphs && r() < 0.08) { g.fillStyle = 'rgba(90,50,20,.55)'; g.fillRect(x + 3, y + 1, 1, 3); g.fillRect(x + 5, y + 1, 2, 1); g.fillRect(x + 6, y + 2, 1, 2); }
        }
      }
    });
  }
  /** Wall face: plaster + beams + windows (+ door). Returns colour and emissive (lit windows) maps. */
  function wallTex(theme, wTiles, hUnits, opts) {
    var w = Math.round(wTiles * PX), h = Math.round(hUnits * PX);
    function paint(g, emissive) {
      var r = rng(opts.seed), x, y, i;
      if (!emissive) {
        // Flat cardstock with a faint grain (was per-pixel speckle).
        g.fillStyle = theme.wall[0]; g.fillRect(0, 0, w, h);
        for (i = 0; i < w * h / 24; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,60,30,.07)' : 'rgba(255,255,255,.12)'; g.fillRect(r() * w, r() * h, 0.6, 0.4); }
        g.fillStyle = theme.beam;
        g.fillRect(0, 0, w, 2); g.fillRect(0, h - 3, w, 3); g.fillRect(0, Math.round(h * 0.48), w, 2);
        for (x = 0; x <= w; x += PX * 2) g.fillRect(Math.min(w - 2, x), 0, 2, h);
        if (opts.braces !== false) {
          for (x = PX; x < w - PX; x += PX * 4) for (i = 0; i < PX; i++) g.fillRect(x + i, Math.round(h * 0.48) - Math.round(i * h * 0.46 / PX), 1, 2);
        }
      } else {
        g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      }
      var rows = hUnits > 2.4 ? (opts.big ? [0.14, 0.56] : [0.18, 0.6]) : (opts.big ? [0.34] : [0.42]);
      rows.forEach(function (ry) {
        for (var tx = 0.5; tx < wTiles - 0.4; tx += 2) {
          var cx = Math.round((tx + 0.5) * PX);
          if (opts.door != null && Math.abs(cx - (opts.door + 0.5) * PX) < PX) continue;
          var ww = opts.big ? 14 : 10, wh = opts.big ? 16 : 9, wx = cx - ww / 2, wy = Math.round(ry * h);
          if (!emissive) {
            g.fillStyle = theme.trim; g.fillRect(wx - 1, wy - 1, ww + 2, wh + 2);
            g.fillStyle = theme.window; g.fillRect(wx, wy, ww, wh);
            g.fillStyle = theme.trim; g.fillRect(wx + ww / 2 - 0.5, wy, 1, wh); g.fillRect(wx, wy + Math.floor(wh / 2), ww, 1);
            g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(wx + 1, wy + 1, 2, 2);
          } else {
            g.fillStyle = opts.glow; g.fillRect(wx, wy, ww, wh);
            g.fillStyle = '#000'; g.fillRect(wx + ww / 2 - 0.5, wy, 1, wh); g.fillRect(wx, wy + Math.floor(wh / 2), ww, 1);
          }
        }
      });
      if (opts.door != null) {
        var dx = Math.round(opts.door * PX + 2), dw = PX - 4, dh = Math.min(h - 4, 22);
        if (!emissive) {
          g.fillStyle = theme.trim; g.fillRect(dx - 1, h - dh - 1, dw + 2, dh + 1);
          g.fillStyle = theme.door; g.fillRect(dx, h - dh, dw, dh);
          g.fillStyle = 'rgba(0,0,0,.25)'; for (x = dx + 3; x < dx + dw; x += 4) g.fillRect(x, h - dh, 1, dh);
          g.fillStyle = '#e8c060'; g.fillRect(dx + dw - 3, h - dh / 2, 2, 2);
        } else {
          g.fillStyle = '#3a2410'; g.fillRect(dx, h - 3, dw, 3);
        }
      }
    }
    return {
      map: canvasTex(w, h, function (g) { paint(g, false); }),
      emissive: canvasTex(w, h, function (g) { paint(g, true); })
    };
  }
  /** Colosseum wall: sandstone with two tiers of dark arches. */
  function arenaWallTex(L, wpx, hpx) {
    return canvasTex(wpx, hpx, function (g, w, h) {
      var r = rng(404), x, y, row = 0;
      for (y = 0; y < h; y += 5, row++) {
        for (x = -(row % 2) * 5; x < w; x += 10) {
          g.fillStyle = pick(r, L.stone); g.fillRect(x, y, 10, 5);
          g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + 4, 10, 1);
        }
      }
      [[0.14, 0.4], [0.56, 0.36]].forEach(function (tier) {
        var ay = Math.round(tier[0] * h), ah = Math.round(tier[1] * h);
        for (x = 3; x < w - 8; x += 14) {
          g.fillStyle = 'rgba(70,40,20,.9)'; g.fillRect(x - 1, ay - 1, 10, ah + 1);
          g.fillStyle = '#2a1810'; g.fillRect(x, ay + 2, 8, ah - 2);
          g.fillRect(x + 1, ay + 1, 6, 1); g.fillRect(x + 2, ay, 4, 1);
          g.fillStyle = 'rgba(255,200,120,.25)'; g.fillRect(x, ay + ah - 2, 8, 1);
        }
      });
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, h - 3, w, 3);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, 0, w, 1);
    });
  }
  /** Palm frond: a cut-paper leaf, zig-zag snipped along both sides, with a folded crease (alpha-tested, tinted). */
  function frondTex() {
    return canvasTex(16, 48, function (g, w, h) {
      var y, n = 9;
      function side(dir, shade) {
        g.fillStyle = shade;
        g.beginPath(); g.moveTo(8, 1);
        for (y = 0; y <= n; y++) {
          var t = y / n, yy = 2 + t * (h - 4), span = Math.max(0.6, (1 - Math.abs(t - 0.42) * 1.55) * 7.2);
          g.lineTo(8 + dir * span, yy + 1.6);          // leaflet tip, angled down the rib
          if (y < n) g.lineTo(8 + dir * span * 0.35, yy + (h - 4) / n * 0.75);   // snip back toward the rib
        }
        g.lineTo(8, h - 1); g.closePath(); g.fill();
      }
      side(-1, '#ffffff');
      side(1, '#dcdcdc');                       // the far half sits in the fold's shade
      g.fillStyle = '#a8a8a8'; g.fillRect(7.6, 0, 0.8, h);
    });
  }
  function trunkTex() {
    return canvasTex(8, 16, function (g, w, h) {
      var y;
      for (y = 0; y < h; y++) { g.fillStyle = y % 4 === 0 ? '#5a3c22' : y % 4 === 1 ? '#a87a4c' : '#8a6238'; g.fillRect(0, y, w, 1); }
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(w - 2, 0, 2, h);
    });
  }
  function stripeTex(a, b) {
    return canvasTex(16, 8, function (g) {
      var x;
      for (x = 0; x < 16; x += 4) { g.fillStyle = (x / 4) % 2 ? b : a; g.fillRect(x, 0, 4, 8); }
      g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 7, 16, 1);
    });
  }

  // ------------------------------------------------------------------ geometry helpers
  /** Pitched roof (ridge along X): two slopes, UV'd for the shingle texture. */
  function roofGeo(w, d, rise, over) {
    var x0 = -w / 2 - over, x1 = w / 2 + over, zf = d / 2 + over, zb = -d / 2 - over;
    var v = [], uv = [], gi = [];
    function quad(a, b, c, e) {
      var i = v.length / 3;
      v.push.apply(v, a.concat(b, c, e));
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      gi.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    quad([x0, 0, zf], [x1, 0, zf], [x1, rise, 0], [x0, rise, 0]);
    quad([x1, 0, zb], [x0, 0, zb], [x0, rise, 0], [x1, rise, 0]);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(gi);
    g.computeVertexNormals();
    g.userData.slope = Math.hypot(d / 2 + over, rise);
    return g;
  }
  function gableGeo(w, d, rise) {
    var v = [], gi = [];
    [-1, 1].forEach(function (sx) {
      var x = sx * w / 2, i = v.length / 3;
      v.push(x, 0, d / 2, x, 0, -d / 2, x, rise, 0);
      if (sx > 0) gi.push(i, i + 1, i + 2); else gi.push(i, i + 2, i + 1);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(gi);
    g.computeVertexNormals();
    return g;
  }
  /**
   * Merges many small kit pieces into one vertex-coloured geometry, so a house's trim (frames, shutters, quoins,
   * fascia, flower boxes) is one draw call instead of dozens. uScale tiles a texture along a piece's length.
   */
  function KitMesh() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }
  KitMesh.prototype.box = function (sx, sy, sz, x, y, z, color, rotX, rotY, uScale, uOff) {
    var g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    var m = new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX || 0, rotY || 0, 0)), V3(1, 1, 1));
    g.applyMatrix4(m);
    var c = col(color), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, i;
    for (i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uv.push(u.getX(i) * (uScale || 1) + (uOff || 0), u.getY(i));
      this.col.push(c.r, c.g, c.b);
    }
    g.dispose();
  };
  KitMesh.prototype.geometry = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  };
  /** Tileable shingle tabs: white card with dark seams, tinted per row by vertex colour. */
  var _tabTex = null;
  function shingleTabTex() {
    if (_tabTex) return _tabTex;
    _tabTex = canvasTex(32, 16, function (g) {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 32, 16);
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(15, 0, 2, 16);           // seam between tabs
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 32, 2);            // shadow cast by the row above
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 13, 32, 3);     // pale cut edge at the tab foot
    });
    _tabTex.wrapS = THREE.RepeatWrapping;
    srgb(_tabTex);
    return _tabTex;
  }

  /** Drooping palm frond: a bent strip pointing along +X from the crown. */
  function frondGeo() {
    var g = new THREE.PlaneGeometry(0.5, 1.7, 1, 6);
    var p = g.attributes.position, i;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i) + 0.85;
      p.setXYZ(i, y * 0.92, 0.5 * y - 0.36 * y * y, x * (1 - y / 2.4));
    }
    g.computeVertexNormals();
    return g;
  }

  // A feathered viewport aperture around each party member. Dither coverage instead of blending
  // whole structures: foreground roofs/masonry and their fold lines still sort and write depth
  // normally outside the aperture, even when walls, eaves and gates overlap.
  var CUTAWAY_GLSL = [
    'uniform vec4 cutPlayer; uniform vec4 cutFollower;', // centre.xy, inverse radius.zw (UV)
    'uniform vec2 cutPlayerDepth; uniform vec2 cutFollowerDepth;', // depth at centre, slope per UV y
    'float cutCoverage(vec2 uv, float depth, vec4 lens, vec2 plane) {',
    '  if (lens.z == 0.0) return 0.0;',
    '  vec2 delta = uv - lens.xy;',
    '  if (depth >= plane.x + delta.y * plane.y - 0.00001) return 0.0;',
    '  vec2 q = delta * lens.zw;',
    '  q *= q;',
    // a soft-edged window (phase 6): coverage falls off gradually, so the reveal reads as a fade, not a punched hole
  '  return 0.9 * (1.0 - smoothstep(0.12, 1.0, dot(q, q)));',
    '}',
    'float partyCutCoverage(vec2 uv, float depth) {',
    '  return max(cutCoverage(uv, depth, cutPlayer, cutPlayerDepth),',
    '             cutCoverage(uv, depth, cutFollower, cutFollowerDepth));',
    '}'
  ].join('\n');

  World3D.prototype._cutawayMaterial = function (m) {
    if (m.userData.partyCutaway) return;
    m.userData.partyCutaway = true;
    var uniforms = this._cutaway;
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, uniforms);
      sh.fragmentShader = 'uniform vec2 cutResolution;\n' + CUTAWAY_GLSL + '\n' + sh.fragmentShader;
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', [
        '#include <clipping_planes_fragment>',
        'float cut = partyCutCoverage(gl_FragCoord.xy / cutResolution, gl_FragCoord.z);',
        'if (cut > 0.0) {',
        '  vec2 bq = floor(gl_FragCoord.xy); vec2 bh = floor(bq * 0.5);',
        '  float grain = fract(bq.x * 0.5 + bq.y * bq.y * 0.75) + 0.25 * fract(bh.x * 0.5 + bh.y * bh.y * 0.75);',
        '  if (grain < cut) discard;',
        '}'
      ].join('\n'));
    };
    m.customProgramCacheKey = function () { return 'campaign-party-cutaway'; };
  };

  World3D.prototype._cutawayPart = function (part) {
    part.userData.building = true;
    var self = this;
    [].concat(part.material).forEach(function (m) { self._cutawayMaterial(m); });
    part.children.forEach(function (line) { if (line.isLineSegments) self._cutawayMaterial(line.material); });
  };

  function cutawayProject(out, mesh, camera, x, y) {
    return out.set(x, y, 0).applyMatrix4(mesh.matrixWorld).project(camera).multiplyScalar(0.5).addScalar(0.5);
  }

  World3D.prototype._placeCutaway = function (actor, lens, plane, player) {
    if (!actor || !actor.mesh.visible) { lens.set(0, 0, 0, 0); return; }
    var mesh = actor.mesh, v = this._cutawayScratch, camera = this.camera;
    mesh.updateMatrixWorld();
    // The atlas has padding around Bob; strips and overlay sprites carry their own frames.
    var low = cutawayProject(v[0], mesh, camera, 0, player ? 0.025 : 0);
    var high = cutawayProject(v[1], mesh, camera, 0, player ? 0.69 : 1);
    var half = cutawayProject(v[2], mesh, camera, 0.5, 0.5);
    var h = high.y - low.y;
    if (h <= 0 || low.z < 0 || low.z > 1) { lens.set(0, 0, 0, 0); return; }
    var cx = (low.x + high.x) * 0.5, cy = (low.y + high.y) * 0.5;
    // Don't collapse the reveal while the cutout animates its paper flip edge-on.
    var flatWidth = actor.flipAt != null ? actor.flipW : mesh.scale.x;
    var rx = Math.abs(half.x - cx) * flatWidth / Math.max(0.001, mesh.scale.x) * (player ? 0.88 : 1.45);
    rx = Math.max(rx, h * this._h / this._w * 0.45);
    lens.set(cx, cy, 1 / rx, 1 / (0.82 * h));
    plane.set((low.z + high.z) * 0.5, (high.z - low.z) / h);
  };

  /**
   * Redesign phase 6: a building standing between the camera and Bob fades as a whole to a see-through paper ghost
   * (real transparency, depth off, so no speckled holes and no ink lines drawn through it), easing in and out; the
   * soft window round Bob stays on top. A building counts when Bob is behind its front face, within its width, and
   * his screen point falls inside its projected box. Godot: a per-building fade parameter on its materials.
   */
  World3D.prototype._fadeOccluders = function (px, pz, first) {
    var lens = this._cutaway.cutPlayer.value, cam = this.camera, v = this._fadeV || (this._fadeV = V3(0, 0, 0));
    var now = performance.now(), dt = Math.min(0.1, (now - (this._fadeT || now)) / 1000); this._fadeT = now;
    var ease = first ? 1 : 1 - Math.pow(0.0005, dt), mats = [];
    var climbing = this.rampAt(px, pz, 0.1), stairsOf = climbing && climbing.ramp.host;   // on its steps he is in front of it, whatever its footprint says
    (this.buildings.concat(this._popOnly || [])).forEach(function (b) {
      if (!b.parts || !b.parts.length || b.x0 == null) return;
      var want = 0;
      if (b !== stairsOf && lens.z !== 0 && pz < b.z1 - 0.05 && px > b.x0 - 0.4 && px < b.x1 + 0.4) {
        var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        [b.x0, b.x1].forEach(function (cx) { [0, b.top || 2].forEach(function (cy) { [b.z0, b.z1].forEach(function (cz) {
          v.set(cx, cy, cz).project(cam);
          var u = v.x * 0.5 + 0.5, w = v.y * 0.5 + 0.5;
          x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w);
        }); }); });
        if (lens.x > x0 && lens.x < x1 && lens.y > y0 && lens.y < y1) want = 0.6;
      }
      b.fade = b.fade || 0;
      if (b.fade === want) return;
      b.fade += (want - b.fade) * ease;
      if (Math.abs(want - b.fade) < 0.01) b.fade = want;
      if (!b._fadeMats || b._fadeN !== b.parts.length) {
        b._fadeMats = []; b._fadeN = b.parts.length;
        b.parts.forEach(function (part) {
          part.traverse(function (o) { if (o.material) [].concat(o.material).forEach(function (m) { if (b._fadeMats.indexOf(m) < 0) b._fadeMats.push(m); }); });
        });
      }
      b._fadeMats.forEach(function (m) { m.userData.fadeWant = Math.max(m.userData.fadeWant || 0, b.fade); mats.push(m); });
    });
    mats.forEach(function (m) {
      if (m.userData.fadeWant == null) return;
      var f = m.userData.fadeWant, on = f > 0.005;
      m.userData.fadeWant = null;
      if (m.userData.fadeBase == null) { m.userData.fadeBase = m.opacity; m.userData.fadeWasT = m.transparent; m.userData.fadeDepth = m.depthWrite; }
      if (on !== !!m.userData.fading) {
        m.userData.fading = on;
        m.transparent = on || m.userData.fadeWasT;
        m.depthWrite = on ? false : m.userData.fadeDepth;
        m.needsUpdate = true;
      }
      m.opacity = m.userData.fadeBase * (1 - f);
    });
  };

  // ------------------------------------------------------------------ post (grade + soft vignette; no tilt-shift — clarity first)
  var POST_FS = [
    'uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float ink; uniform vec2 res; uniform vec3 grade; uniform float night; uniform vec2 camRange; varying vec2 vUv;',
    CUTAWAY_GLSL,
    'float linearDepth(float rawDepth) { float z = rawDepth * 2.0 - 1.0; return (2.0 * camRange.x * camRange.y) / (camRange.y + camRange.x - z * (camRange.y - camRange.x)); }',
    'float lin(vec2 uv) { return linearDepth(texture2D(tDepth, uv).x); }',
    'float ph(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main() {',
    '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
    '  // Papercraft ink: a dark outline wherever depth jumps (the silhouettes of props, trees and cut-outs).',
    '  if (ink > 0.0) {',
    '    float depth = texture2D(tDepth, vUv).x;',
    '    float d0 = linearDepth(depth), e = 0.0; vec2 px = ink / res;',
    '    e = max(e, lin(vUv + vec2(px.x, 0.0)) - d0); e = max(e, lin(vUv - vec2(px.x, 0.0)) - d0);',
    '    e = max(e, lin(vUv + vec2(0.0, px.y)) - d0); e = max(e, lin(vUv - vec2(0.0, px.y)) - d0);',
    // Dither pixels are not a physical fold. Keep ink on real edges outside the aperture.
    '    float cut = partyCutCoverage(vUv, depth);',
    '    float edge = smoothstep(0.05, 0.12, e / d0) * (1.0 - smoothstep(0.0, 0.12, cut));',
    '    c = mix(c, vec3(0.17, 0.13, 0.2), edge * 0.85);',
    '  }',
    '  // Night lamps alone keep a mild bloom; daytime stays sharp.',
    '  vec3 g2 = vec3(0.0);',
    '  for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; vec3 s = texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * 2.5 / res).rgb;',
    '    g2 += s * max(dot(s, vec3(0.299, 0.587, 0.114)) - 0.9, 0.0); }',
    '  c += g2 * (night * 0.28);',
    '  c *= mix(vec3(1.0), grade, 0.45);',
    '  // Papercraft print: a touch more colour, then a fixed paper grain and faint fibres over the whole frame.',
    '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
    '  c = mix(vec3(l), c, 1.08);',
    '  vec2 fp = floor(vUv * res / 1.5);',
    '  c *= 0.975 + 0.05 * ph(fp) + 0.02 * ph(floor(vec2(fp.x * 0.25, fp.y)));',
    '  vec2 q = (vUv - 0.5) * vec2(1.0, 1.08);',
    '  c *= 1.0 - dot(q, q) * 0.28;',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');
  var POST_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  function supported() {
    try {
      var c = document.createElement('canvas');
      return !!(root.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }

  // ================================================================== World3D
  function World3D(opts) {
    this.host = opts.host;
    this.ready = false;
    this.buildings = [];
    this.spawn = { x: 16, z: 20 };
    this.mapW = 32;
    this.mapH = 24;
    if (!supported()) return;
    try { this._init(); } catch (e) { this.ready = false; }
  }
  World3D.supported = supported;

  /*
   * Sprite sheets are decoded off the main thread where the browser can (createImageBitmap); as <img>, each stalls the walk
   * for its whole decode when it is first drawn. A bitmap must come already flipped and with its alpha left alone, which older
   * Safaris get wrong, so a two-pixel picture is tried first and <img> stays in use until that has passed.
   */
  var BITMAP = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, bitmaps = false;
  (function () {
    if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return;
    var c = document.createElement('canvas'), g; c.width = 1; c.height = 2; g = c.getContext('2d');
    g.fillStyle = '#f00'; g.fillRect(0, 0, 1, 1); g.fillStyle = '#00f'; g.fillRect(0, 1, 1, 1);
    c.toBlob(function (blob) {
      if (blob) createImageBitmap(blob, BITMAP).then(function (b) {
        g.clearRect(0, 0, 1, 2); g.drawImage(b, 0, 0);
        var d = g.getImageData(0, 0, 1, 2).data; bitmaps = d[2] > 200 && d[0] < 50 && d[4] > 200 && d[6] < 50;   // blue above red now
      }).catch(function () { /* <img> it is */ });
    });
  })();
  /** A picture as a texture, like TextureLoader.load. */
  World3D.prototype._picture = function (url, onload, onerror) {
    if (!bitmaps) return this.loader.load(url, onload, undefined, onerror);
    var t = new THREE.Texture(); t.flipY = false;
    fetch(url).then(function (q) { if (!q.ok) throw new Error(url + ' ' + q.status); return q.blob(); })
      .then(function (blob) { return createImageBitmap(blob, BITMAP); })
      .then(function (pic) { t.image = pic; t.needsUpdate = true; if (onload) onload(t); }).catch(function (e) { if (onerror) onerror(e); });
    return t;
  };

  /**
   * How much to draw, from how fast this device really is. `scale` is the picture's sharpness, `shade` how many frames share
   * one drawing of the shadows, `pace` the ms between frames. An even 30 looks better than an uneven 45, so when 60 cannot
   * be held at a lighter picture the full picture comes back at 30. Only walking is judged, by the middle frame of a stretch,
   * so one stall never costs sharpness. The answer is kept for a day; it never climbs again within a visit, which would flicker.
   * Godot: Viewport scaling_3d_scale and Engine.max_fps, set by the same table.
   */
  var LADDER = [
    { pace: 15, scale: 1, shade: 3, ok: 20.5 }, { pace: 15, scale: 0.8, shade: 4, ok: 20.5 },
    { pace: 31, scale: 1, shade: 2, ok: 39 }, { pace: 31, scale: 0.75, shade: 3, ok: 46 }, { pace: 31, scale: 0.6, shade: 4, ok: Infinity }
  ], QUALITY = 'sieglingsWorldQuality', LOOK_AT = 80, REST_UP = 40;
  function Quality(onChange) {
    var kept = null, day = 86400000;
    try { kept = JSON.parse(root.localStorage.getItem(QUALITY) || 'null'); } catch (e) { /* no storage: start at the top */ }
    this.level = kept && LADDER[kept.level] && Date.now() - kept.at < day ? kept.level : 0;
    this.seen = []; this.skip = REST_UP; this.onChange = onChange; this.take();
  }
  Quality.prototype.take = function () { var q = LADDER[this.level]; this.pace = q.pace; this.scale = q.scale; this.shade = q.shade; };
  /** A new scene: its first frames upload pictures and say nothing about the pace. */
  Quality.prototype.rest = function () { this.seen = []; this.skip = REST_UP; };
  /** `ms`: since the browser's last frame, drawn or not. */
  Quality.prototype.watch = function (ms, walking) {
    if (!walking || !(ms > 0) || ms > 250) return;
    if (this.skip > 0) { this.skip--; return; }
    this.seen.push(ms);
    if (this.seen.length < LOOK_AT) return;
    var middle = this.seen.sort(function (a, b) { return a - b; })[LOOK_AT >> 1];
    this.seen = [];
    if (middle <= LADDER[this.level].ok) return;
    this.level++; this.take(); this.skip = REST_UP;
    try { root.localStorage.setItem(QUALITY, JSON.stringify({ level: this.level, at: Date.now() })); } catch (e) { /* asked again next visit */ }
    this.onChange();
  };
  World3D.Quality = Quality; World3D.LADDER = LADDER;

  World3D.prototype._init = function () {
    var host = this.host;
    host.innerHTML = '';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cm-ow3-canvas';
    host.appendChild(this.canvas);
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'cm-w3-labels';
    host.appendChild(this.labelLayer);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    if (!this.renderer.getContext()) throw new Error('no gl');
    // Asking whether each program compiled makes the browser wait for it there and then: most of a scene's shader time on a phone.
    this.renderer.debug.checkShaderErrors = /[?&]debug=1/.test(root.location.search);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // frame() refreshes shadows only while something moves
    this.camera = new THREE.PerspectiveCamera(30, 1, CAM_NEAR, CAM_FAR);
    // Godot: Viewport msaa_3d. Desktop gets 4x so building and tree edges are smooth; phones skip it to keep fill cost low.
    this.mobile = Math.min(root.innerWidth, root.innerHeight) < 600;
    var world = this;
    this.quality = new Quality(function () { world._w = 0; world.resize(true); });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.NearestFilter, samples: this.mobile ? 0 : 4 });
    // Depth for the papercraft ink outline in the post pass. Godot: a screen-space edge shader reading DEPTH_TEXTURE.
    this.rt.depthTexture = new THREE.DepthTexture(4, 4);
    this.rt.depthTexture.type = THREE.UnsignedIntType;
    this._cutaway = {
      cutResolution: { value: new THREE.Vector2(4, 4) },
      cutPlayer: { value: new THREE.Vector4(0, 0, 0, 0) },
      cutFollower: { value: new THREE.Vector4(0, 0, 0, 0) },
      cutPlayerDepth: { value: new THREE.Vector2() },
      cutFollowerDepth: { value: new THREE.Vector2() }
    };
    this._cutawayScratch = [V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0)];
    this.post = new THREE.ShaderMaterial({
      uniforms: Object.assign({ tDiffuse: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, ink: { value: 0 }, res: { value: new THREE.Vector2(4, 4) }, grade: { value: V3(1, 1, 1) }, night: { value: 0 }, camRange: { value: new THREE.Vector2(CAM_NEAR, CAM_FAR) } }, this._cutaway),
      vertexShader: POST_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));

    this.loader = new THREE.TextureLoader();
    this.imgTex = {};
    this.bobTex = {};
    this.knightTex = {};
    this._preloadBob();
    this._preloadKnightNpcs();
    this.frondTexture = frondTex();
    this.trunkTexture = trunkTex();
    this.frondTexture.userData.shared = this.trunkTexture.userData.shared = true;

    this.ready = true;
    var self = this;
    this._onResize = function () { self.resize(true); };
    root.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(host);
    }
    this.resize();
  };

  /** Sprites stay nearest-neighbour at full resolution so Bob/cutouts stay crystal clear. */
  World3D.prototype._spriteTex = function (url, onload) {
    if (this.imgTex[url]) {
      if (onload && this.imgTex[url].image && this.imgTex[url].image.width) onload(this.imgTex[url]);
      else if (onload) (this.imgTex[url].userData.waiters = this.imgTex[url].userData.waiters || []).push(onload);
      return this.imgTex[url];
    }
    var pics = this.imgTex, t = this._picture(url, function (tex) {
      (tex.userData.waiters || []).forEach(function (f) { f(tex); });
      tex.userData.waiters = null;
    }, function () {
      // A picture that never comes must let go of the scenes that waited for it; the next place asks for it afresh.
      t.userData.waiters = null;
      if (pics[url] === t) delete pics[url];
    });
    srgb(t);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.userData.shared = true;
    t.userData.waiters = onload ? [onload] : [];
    this.imgTex[url] = t;
    return t;
  };

  /**
   * One atlas.webp per walking sprite (8 directions x idle/walk-a/walk-b, 160x200 cells; tools/sprites/build-sprite-atlas.py).
   * Returns { 'down-idle': texture, ... } where every texture is a clone sharing the atlas image, so there is one request and
   * one GPU upload, with mipmapped linear filtering (smooth when scaled). The renderer only moves the UV window per frame.
   */
  World3D.prototype._atlasBag = function (url) {
    this.atlasBags = this.atlasBags || {};
    if (this.atlasBags[url]) return this.atlasBags[url];
    var bag = {}, frames = [], base = this._picture(url, function () { frames.forEach(function (t) { t.version++; }); });   // version, not needsUpdate: all share the one picture, already on its way to the GPU
    srgb(base);
    base.magFilter = THREE.LinearFilter;
    base.minFilter = THREE.LinearMipmapLinearFilter;
    base.generateMipmaps = true;
    base.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    base.userData.shared = true;
    ATLAS_DIRS.forEach(function (d, c) {
      ATLAS_POSES.forEach(function (p, r) {
        var t = base.clone();
        t.offset.set(c / ATLAS_DIRS.length, 1 - (r + 1) / ATLAS_POSES.length);
        t.repeat.set(1 / ATLAS_DIRS.length, 1 / ATLAS_POSES.length);
        t.userData.shared = true;
        t.userData.atlas = url;
        bag[d + '-' + p] = t;
        frames.push(t);
      });
    });
    return (this.atlasBags[url] = bag);
  };

  World3D.prototype._preloadBob = function () {
    this.bobTex = this._atlasBag(BOB + 'atlas.webp?v=' + BOB_ASSET_VERSION);
    // The generic raider (tools/sprites/slice-campaign-knight-sheets.py): cave ambushes.
    this.raiderTex = this._atlasBag('/img/sprites/raider/atlas.webp?v=1');
  };

  World3D.prototype._preloadKnightNpcs = function () {
    var self = this;
    Object.keys(KNIGHT_NPCS).forEach(function (id) {
      if (KNIGHT_NPCS[id].lazy) return;
      self.knightTex[id] = self._atlasBag(KNIGHT_NPCS[id].dir + 'atlas.webp?v=' + KNIGHT_ASSET_VERSION);
    });
  };

  /** Asked for every frame, but measured only when something changed (`now`): reading a size makes the browser lay the page out. */
  World3D.prototype.resize = function (now) {
    if (!this.renderer || (this._w && !now && this._ro)) return;
    var w = this.host.clientWidth, h = this.host.clientHeight;
    if (w < 8 || h < 8) return;
    if (w === this._w && h === this._h) return;
    this._w = w; this._h = h;
    // Match CSS pixels (cap 2x DPR). The old ~330-row buffer made every texture mushy after upscale.
    var pr = Math.min(root.devicePixelRatio || 1, this.mobile ? 1.5 : 2); // phones: 1.5x is sharp enough and a third cheaper to fill
    if (pr > 1) pr = Math.max(1, pr * this.quality.scale);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    var bw = Math.max(1, Math.round(w * pr)), bh = Math.max(1, Math.round(h * pr));
    this.rt.setSize(bw, bh);
    this.post.uniforms.res.value.set(bw, bh);
    this._cutaway.cutResolution.value.set(bw, bh);
    this.post.uniforms.ink.value = Math.max(1.5, pr * 1.6);   // outline width in buffer pixels
    this.camera.aspect = w / h;
    this.camera.fov = this._fov();
    this.camera.updateProjectionMatrix();
  };
  World3D.prototype._fov = function () {
    var a = this.camera.aspect;
    return a < 0.8 ? 46 : a < 1.2 ? 38 : 30;
  };

  // ------------------------------------------------------------------ scene lifecycle
  World3D.prototype._newScene = function (lookKey, mapW, mapH, seed) {
    this._atlasSeal = null;
    this._disposeScene();
    this._room = this._roomArea = this._caveArea = this._roomStep = null;   // _roomStep: what moves in a room (campaign-elements.js)
    this._emblems = null;   // or a room, which draws no emblem, keeps the whole town outside it
    this.uTime = { value: 0 };   // seconds for everything a shader moves; stands still under reduced motion (frame)
    this.uSurge = { value: 0 }; this.uDrift = { value: 0 }; this.uPx = { value: 400 };   // campaign-world-weather.js
    this.weather = null; this._wells = null; this.marks = null;
    this._soft = null; this._wild = null;   // campaign-world-ground.js: the soft ground's material, and the Wildlands' padding in tiles
    this._pop = null; this._popPending = false; this._popOnly = [];   // scenery that pops up without registering an interaction
    this._still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this._chunked = false;   // frame() splits this scene's big instanced batches into culled grid cells once it is built
    var L = this.L = LOOK[lookKey] || LOOK.oasis;
    this.mapW = mapW; this.mapH = mapH;
    this.rnd = rng(seed);
    var S = this.scene = new THREE.Scene();
    S.background = col(L.sky);
    S.fog = new THREE.Fog(col(L.fog), 26, 60);
    this.post.uniforms.grade.value.set(L.grade[0], L.grade[1], L.grade[2]);
    this.post.uniforms.night.value = L.night;
    this.hemi = new THREE.HemisphereLight(col(L.hemiS), col(L.hemiG), L.hemiI);
    S.add(this.hemi);
    var sun = this.sun = new THREE.DirectionalLight(col(L.sun), L.sunI);
    sun.castShadow = true;
    var mobile = Math.min(root.innerWidth, root.innerHeight) < 600;
    sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
    var sc = sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    S.add(sun, sun.target);
    this.sunOff = V3(-8, 18, -6);

    this.solid = new Uint8Array(mapW * mapH); this.built = new Uint8Array(mapW * mapH);
    this._approaches = [];   // city and hamlet gates the camera draws back for
    this._hamlet = false;   // inside a hamlet, where the camera stands a little further back
    this.circles = [];
    this.ramps = [];   // steps Bob can climb: only a temple's so far (campaign-world-city.js landmark)
    this.buildings = [];
    this.npcHotspots = [];
    this.lampLights = [];
    this.lampSpots = [];
    this.lightPool = null;
    this.trees = [];
    this.crystals = [];
    this.popups = []; this._popups = false; this._warmTick = 0; this._cold = null; this.quality.rest();
    this.doors = [];
    this._loose = []; this._meadow = [];
    this._arenaAt = null;
    this._circus = null; this._circTile = {};   // only loadArea's walled city sets a round plaza   // paper doors that swing open as Bob comes near (_stepDoors)
    this.paperSpin = [];
    this.npcs = [];
    this._ambush = null; this.posts = null;
    this.cityMoves = []; this._sealView = null;   // campaign-world-city.js: the landmark's moving part, and where a phone looks from the seal
    this.spray = null;
    this.water = null;
    this.motes = null;
    this.actors = {};
    this.interiorKeeper = null;
    this.trail = [];
    this.camPos = null;
    this.labelLayer.innerHTML = '';
  };

  World3D.prototype._disposeScene = function () {
    if (!this.scene) return;
    var spare = this._spareTex = this._spareTex || {};
    this.scene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();   // its own buffers of places and colours
      [].concat(o.material || [], o.customDepthMaterial || []).forEach(function (m) {
        if (m.userData && m.userData.uniforms && root.CampaignWorldGround) root.CampaignWorldGround.free(m);
        ['map', 'emissiveMap'].forEach(function (k) {
          if (m[k] && !(m[k].userData && m[k].userData.shared)) m[k].dispose();
        });
        if (m.map && m.map.userData.lent) { var k = m.map.userData.atlas, q = spare[k] = spare[k] || []; if (q.indexOf(m.map) < 0) q.push(m.map); }
        m.dispose();
      });
    });
    if (this.sun && this.sun.shadow.map) this.sun.shadow.map.dispose();
    this.scene = null;
  };

  World3D.prototype.dispose = function () {
    this._disposeScene();
    if (this._ro) { try { this._ro.disconnect(); } catch (e) { /* already gone */ } this._ro = null; }
    root.removeEventListener('resize', this._onResize);
    if (this.rt) this.rt.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      // Browsers cap live WebGL contexts (~16); Sanctuary <-> realm swaps would exhaust them.
      this.renderer.forceContextLoss();
    }
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    if (this.labelLayer && this.labelLayer.parentNode) this.labelLayer.parentNode.removeChild(this.labelLayer);
    this.ready = false;
  };

  // ------------------------------------------------------------------ collision bookkeeping
  World3D.prototype._solidRect = function (x0, z0, x1, z1, land) {   // land: only ground nobody may walk on, not a thing that stands there
    var x, z;
    for (z = Math.max(0, Math.floor(z0)); z < Math.min(this.mapH, Math.ceil(z1)); z++) {
      for (x = Math.max(0, Math.floor(x0)); x < Math.min(this.mapW, Math.ceil(x1)); x++) { this.solid[z * this.mapW + x] = 1; if (!land) this.built[z * this.mapW + x] = 1; }
    }
  };
  /** True when a body of radius r centred at (x,z) would overlap scenery or leave the map. */
  /** Where a spot lies on a flight of steps: across from its middle and out from the building, in the landmark's own units. */
  function onRamp(r, x, z) { var dx = x - r.x, dz = z - r.z; return { u: (dx * r.cos - dz * r.sin) / r.k - r.mid, v: (dx * r.sin + dz * r.cos) / r.k }; }
  /** The flight Bob may stand on at (x, z), if any. `pad` widens it: he is drawn a little beyond where he may walk. */
  World3D.prototype.rampAt = function (x, z, pad) {
    pad = pad || 0;
    for (var i = 0; i < (this.ramps || []).length; i++) {
      var r = this.ramps[i], at = onRamp(r, x, z);
      if (Math.abs(at.u) < r.half + pad && at.v > r.top - pad && at.v < r.end) return { ramp: r, u: at.u, v: at.v };
    }
    return null;
  };
  /** A flight's own spot, back on the map. */
  World3D.prototype.rampSpot = function (r, u, v) { u = (u + r.mid) * r.k; v *= r.k; return [r.x + u * r.cos + v * r.sin, r.z - u * r.sin + v * r.cos]; };
  /** How high the ground is under (x, z). A foot is up before the next step's edge, so nobody wades through stone. */
  World3D.prototype.groundY = function (x, z) {
    var at = this.rampAt(x, z, 0.5), h = 0;
    if (at) at.ramp.steps.forEach(function (s) { h += (s[1] - h) * (1 - smooth(at.v, s[0] + 0.02, s[0] + 0.14)); });
    return at ? h * at.ramp.k : 0;
  };

  World3D.prototype.isBlocked = function (x, z, r) {
    if (this._roomArea) return root.CampaignRooms.blocked(this._roomArea, x * AREA_PX, z * AREA_PX);   // rooms share the flat view's rule
    if (this._caveArea) return root.CampaignCaves.blocked(this._caveArea, x * AREA_PX, z * AREA_PX, r == null ? undefined : r * AREA_PX);
    r = r == null ? 0.26 : r;
    if (x - r < 0.6 || z - r < 0.6 || x + r > this.mapW - 0.6 || z + r > this.mapH - 0.6) return true;
    var pts = [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r], [x, z]], i;
    for (i = 0; i < pts.length; i++) {
      var tx = Math.floor(pts[i][0]), tz = Math.floor(pts[i][1]);
      if (this.solid[tz * this.mapW + tx]) return true;
    }
    for (i = 0; i < this.circles.length; i++) {
      var c = this.circles[i], dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz < (c.r + r) * (c.r + r)) return true;
    }
    return false;
  };

  // ------------------------------------------------------------------ ground
  /** Tiles: kindAt(x,z) → 'plaza' | 'road' | 'sand' | 'grass' | 'water'. */
  World3D.prototype._ground = function (kindAt) {
    var S = this.scene, L = this.L;
    var W = this.mapW, H = this.mapH, x, z, k;
    var seal = this._atlasSeal;
    var lists = { plaza: [], walk: [], road: [], sand: [], grass: [], water: [] };
    var kinds = new Array(W * H);
    var circ = this._circus, circTile = {};
    for (z = 0; z < H; z++) for (x = 0; x < W; x++) {
      k = kindAt(x, z) || 'sand';
      // Tiles the round plaza touches count as paving (nothing grows or is dropped there) but draw as grass with no
      // curbs: the plaza disc lies over them, so its edge is a true circle, not a tile staircase.
      if (circ && Math.hypot(Math.max(Math.abs(x + 0.5 - circ.x) - 0.5, 0), Math.max(Math.abs(z + 0.5 - circ.z) - 0.5, 0)) < circ.r) {
        // streets run on under the disc (its square corners showed grass gaps where they met the circle)
        kinds[z * W + x] = 'plaza'; circTile[z * W + x] = k; lists[k === 'plaza' || k === 'walk' ? k : 'grass'].push([x, z]); continue;
      }
      kinds[z * W + x] = k;
      lists[k].push([x, z]);
      if (k === 'water') this.solid[z * W + x] = 1;
    }
    this.kinds = kinds; this._circTile = circTile;
    var plane = new THREE.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    var m4 = new THREE.Matrix4();
    var aniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    function half(t) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(0.5, 0.5);
      // Paper ground is painted smooth, so it filters linearly (trilinear mips keep shallow angles calm).
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = aniso;
      t.needsUpdate = true;
      return srgb(t);
    }
    function groundSet(list, texs, y) {
      texs.forEach(function (tex, vi) {
        var mine = list.filter(function (p) { return (hash(p[0] * 131 + p[1] * 7) % texs.length) === vi; });
        if (!mine.length) return;
        var mesh = new THREE.InstancedMesh(plane, new THREE.MeshLambertMaterial({ map: tex }), mine.length);
        mine.forEach(function (p, i) { m4.makeTranslation(p[0] + 0.5, y || 0, p[1] + 0.5); mesh.setMatrixAt(i, m4); });
        mesh.receiveShadow = true;
        S.add(mesh);
      });
    }
    // Paving: rows of touching tiles share one quad, and the sheet is placed by where the tile is in the world.
    function pave(list, tex) {
      if (!list.length) return;   // painting setts takes time, and the Wildlands has none
      tex = half(tex()); tex.repeat.set(0.25, 0.25);
      var runs = [], pos = [], nor = [], uv = [];
      list.slice().sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; }).forEach(function (p) {
        var r = runs[runs.length - 1];
        if (r && r[2] === p[1] && r[1] === p[0]) r[1]++; else runs.push([p[0], p[0] + 1, p[1]]);
      });
      runs.forEach(function (r) {
        [[r[0], r[2]], [r[0], r[2] + 1], [r[1], r[2] + 1], [r[0], r[2]], [r[1], r[2] + 1], [r[1], r[2]]].forEach(function (v) { pos.push(v[0], 0, v[1]); nor.push(0, 1, 0); uv.push(v[0], -v[1]); });
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex }));
      m.name = 'paving'; m.receiveShadow = true; m.userData.noInk = true; S.add(m);
    }
    var cut = PAVING[L.cityId] || (L.fineSetts ? PAVING.cobble : PAVING.slab);
    pave(lists.plaza, function () { return pavingTex(L, 11, cut); });
    pave(lists.walk, function () { return pavingTex(L, 71, cut === PAVING.slab ? PAVING.cobble : cut, L.walkTint || '#b9a58a'); });
    // Everything unpaved is one soft sheet (campaign-world-ground.js); a phone that refuses its shader gets the tiles.
    var card = ['#f6f6f6', '#ececec', '#fdfdfd', '#e2e2e2'];
    var stock = this._stock = { felt: half(feltTex(card, 31)), kraft: half(kraftTex(card, 21)) };
    this._soft = root.CampaignWorldGround ? root.CampaignWorldGround.build(this, { tiles: lists.road.concat(lists.sand, lists.grass), kinds: kinds, W: W, H: H,
      look: L, wild: this._wild, wells: this._wells, felt: stock.felt, kraft: stock.kraft }) : null;
    if (!this._soft) {
      groundSet(lists.road, [0, 1].map(function (i) { return half(cardTex(L.dirt.concat([L.mortar]), 51 + i)); }));
      groundSet(lists.sand, [0, 1, 2].map(function (i) { return half(kraftTex(L.sand, 21 + i)); }));
      groundSet(lists.grass, [0, 1, 2].map(function (i) { return half(feltTex(L.grass, 31 + i, i === 1 ? 3 : 1)); }));
    }

    // Water: sunken pool bed + animated surface + bank walls where it meets land.
    if (lists.water.length) {
      groundSet(lists.water, [half(kraftTex([L.dirt[1], L.dirt[0], L.mortar, L.dirt[2]], 61))], -0.32);
      var wt = cellophaneTex(L);
      wt.repeat.set(0.5, 0.5);
      wt.anisotropy = aniso;
      srgb(wt);
      var wmat = new THREE.MeshLambertMaterial({ map: wt, transparent: true, opacity: 0.88, emissive: col(L.water[1]), emissiveIntensity: 0.35 });
      var wm = new THREE.InstancedMesh(plane, wmat, lists.water.length);
      lists.water.forEach(function (p, i) { m4.makeTranslation(p[0] + 0.5, -0.12, p[1] + 0.5); wm.setMatrixAt(i, m4); });
      wm.receiveShadow = true;
      S.add(wm);
      this.water = wt;
      var bankG = new THREE.BoxGeometry(1, 0.34, 0.08), bankM = new THREE.MeshLambertMaterial({ color: col(L.dirt[1]) });
      var banks = [];
      lists.water.forEach(function (p) {
        [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]].forEach(function (n) {
          var nx = p[0] + n[0], nz = p[1] + n[1];
          if (nx < 0 || nz < 0 || nx >= W || nz >= H || kinds[nz * W + nx] === 'water') return;
          banks.push([p[0] + 0.5 + n[0] * 0.46, p[1] + 0.5 + n[1] * 0.46, n[2]]);
        });
      });
      if (banks.length && !(this._soft && root.CampaignGroundCover)) {   // otherwise the ground cover lays a shore over the steps
        var bm = new THREE.InstancedMesh(bankG, bankM, banks.length), q = new THREE.Quaternion();
        banks.forEach(function (b, i) {
          q.setFromAxisAngle(V3(0, 1, 0), b[2] ? Math.PI / 2 : 0);
          m4.compose(V3(b[0], -0.15, b[1]), q, V3(1, 1, 1));
          bm.setMatrixAt(i, m4);
        });
        S.add(bm);
      }
    }

    // Outer ground beyond the map edge.
    var outer = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshLambertMaterial({ color: col(L.edge === 'palm' ? L.sand[3] : L.grass[3]) }));
    outer.rotation.x = -Math.PI / 2;
    // Well below the tile floor (and the -0.32 pool bed): close coplanar layers z-fight on 16-bit depth buffers.
    outer.position.set(W / 2, -0.6, H / 2);
    outer.receiveShadow = true;
    S.add(outer);

    // Curb: layered cardstock where paving meets softer ground; the main streets add a gold-ink trim line.
    var curbs = [], trims = [];
    ['plaza', 'walk'].forEach(function (kind) {
      lists[kind].forEach(function (p) {
        [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]].forEach(function (n) {
          var nx = p[0] + n[0], nz = p[1] + n[1];
          var t = (nx < 0 || nz < 0 || nx >= W || nz >= H) ? 'sand' : kinds[nz * W + nx];
          var ccx = p[0] + 0.5 + n[0] * 0.45, ccz = p[1] + 0.5 + n[1] * 0.45;
          if (seal && Math.hypot(ccx - seal[0], ccz - seal[1]) < (root.CampaignCity ? root.CampaignCity.PLAZA_R + 0.05 : 1.53)) return;
          if (circ && Math.hypot(ccx - circ.x, ccz - circ.z) < circ.r + 0.1) return;   // the disc's own curb ring covers it
          if (t === 'sand' || t === 'grass') {
            curbs.push([p[0] + 0.5 + n[0] * 0.45, p[1] + 0.5 + n[1] * 0.45, n[2]]);
            if (kind === 'plaza' && L.fineSetts) trims.push([p[0] + 0.5 + n[0] * 0.36, p[1] + 0.5 + n[1] * 0.36, n[2]]);
          }
        });
      });
    });
    function edgeRun(list, geo, mat, y) {
      if (!list.length) return;
      var cm = new THREE.InstancedMesh(geo, mat, list.length), cq = new THREE.Quaternion();
      list.forEach(function (c, i) {
        cq.setFromAxisAngle(V3(0, 1, 0), c[2] ? Math.PI / 2 : 0);
        m4.compose(V3(c[0], y, c[1]), cq, V3(1, 1, 1));
        cm.setMatrixAt(i, m4);
      });
      cm.receiveShadow = true; cm.castShadow = !!L.fineSetts && geo.parameters.height > 0.05;   // the gilt line lies flat
      S.add(cm);
    }
    edgeRun(curbs, new THREE.BoxGeometry(1.02, L.fineSetts ? 0.1 : 0.06, L.fineSetts ? 0.11 : 0.08),
      new THREE.MeshLambertMaterial({ color: col(L.fineSetts ? '#f3e6c8' : L.mortar) }), L.fineSetts ? 0.05 : 0.03);
    edgeRun(trims, new THREE.BoxGeometry(1.0, 0.012, 0.07), new THREE.MeshLambertMaterial({ color: col('#c9a24a') }), 0.006);
  };

  // ------------------------------------------------------------------ buildings
  World3D.prototype._register = function (def, parts, bounds, approach) {
    parts.forEach(this._cutawayPart, this);
    // The prompt fires within reach of the approach point, so it must be standable.
    for (var nudge = 0; nudge < 8 && this.isBlocked(approach[0], approach[1]); nudge++) approach[1] += 0.25;
    var entry = {
      id: def.id, act: def.act, landId: def.landId, label: def.label, sub: def.sub, disabled: !!def.disabled,
      parts: parts, x0: bounds[0], z0: bounds[1], x1: bounds[2], z1: bounds[3], top: bounds[4],
      cx: (bounds[0] + bounds[2]) / 2, cz: (bounds[1] + bounds[3]) / 2,
      approachX: approach[0], approachZ: approach[1], labelY: bounds[4] + 0.5
    };
    if (def.label) {
      var el = document.createElement('div');
      el.className = 'cm-w3-tag' + (def.disabled ? ' is-done' : '');
      el.innerHTML = '<span class="cm-w3-bang" aria-hidden="true">!</span><b></b><small></small>';
      el.querySelector('b').textContent = def.label;
      el.querySelector('small').textContent = def.sub || '';
      this.labelLayer.appendChild(el);
      entry.el = el;
    }
    this.buildings.push(entry);
    return entry;
  };

  /** Sandstone/timber house: plaster walls, beams, lit windows, pitched shingle roof, chimney. */
  World3D.prototype._house = function (def) {
    if ((this.L.cityId || def.style) && root.CampaignCity) return root.CampaignCity.house(this, def);   // the twelve realm towns build in their own style
    var S = this.scene, L = this.L;
    var theme = THEMES[def.theme || 'sandstone'];
    var wallH = def.wallH || 2.4, w = def.w, d = def.d;
    var cx = def.x + w / 2, cz = def.z + d / 2;
    var seed = hash(def.id);
    var glow = L.night > 0.5 ? '#ffd27a' : '#ffcf7a';
    var doorOff = def.door != null ? def.door : Math.floor(w / 2);
    var kit = !!L.paperHouses;
    var front = wallTex(theme, w, wallH, { seed: seed, door: doorOff, glow: glow, braces: def.braces, big: kit });
    var side = wallTex(theme, d, wallH, { seed: seed + 1, glow: glow, braces: def.braces, big: kit });
    var back = wallTex(theme, w, wallH, { seed: seed + 2, glow: glow, braces: def.braces, big: kit });
    var em = L.night > 0.5 ? 1.0 : 0.55;
    function mat(t) { return new THREE.MeshLambertMaterial({ map: srgb(t.map), emissiveMap: t.emissive, emissive: col('#ffffff'), emissiveIntensity: em }); }
    var plain = new THREE.MeshLambertMaterial({ color: col(theme.wall[1]) });
    var body = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), [mat(side), mat(side), plain, plain, mat(front), mat(back)]);
    body.position.set(cx, wallH / 2, cz);
    body.castShadow = body.receiveShadow = true;
    S.add(body);
    var base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.28, d + 0.12), new THREE.MeshLambertMaterial({ color: col(L.mortar) }));
    base.position.set(cx, 0.14, cz);
    base.castShadow = base.receiveShadow = true;
    S.add(base);
    var rise = Math.min(1.9, d * 0.42 + 0.4), over = 0.35;
    if (kit) {
      var kp = this._paperHouseKit(def, theme, { w: w, d: d, wallH: wallH, rise: rise, over: over, cx: cx, cz: cz, seed: seed, doorOff: doorOff });
      var kitParts = [body, base].concat(kp);
      if (def.awning) {
        var aw2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.7), new THREE.MeshLambertMaterial({ map: srgb(stripeTex(def.awning[0], def.awning[1])) }));
        aw2.position.set(def.x + doorOff + 0.5, wallH * 0.62, def.z + d + 0.3);
        aw2.rotation.x = 0.32;
        aw2.castShadow = true;
        S.add(aw2);
        kitParts.push(aw2);
      }
      this._solidRect(def.x, def.z, def.x + w, def.z + d);
      return this._register(def, kitParts, [def.x, def.z, def.x + w, def.z + d, wallH + rise], [def.x + doorOff + 0.5, def.z + d + 0.45]);
    }
    var rg = roofGeo(w, d, rise, over);
    var rt = srgb(shingleTex(theme, Math.round((w + over * 2) * PX), Math.round(rg.userData.slope * PX), seed));
    var roof = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ map: rt, side: THREE.DoubleSide }));
    roof.position.set(cx, wallH, cz);
    roof.castShadow = roof.receiveShadow = true;
    S.add(roof);
    var gable = new THREE.Mesh(gableGeo(w, d, rise), new THREE.MeshLambertMaterial({ color: col(theme.wall[0]), side: THREE.DoubleSide }));
    gable.position.copy(roof.position);
    gable.castShadow = true;
    S.add(gable);
    var parts = [body, base, roof, gable];
    var ch = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.45), new THREE.MeshLambertMaterial({ color: col(theme.beam) }));
    ch.position.set(cx + w * 0.28, wallH + rise * 0.75, cz - d * 0.15);
    ch.castShadow = true;
    S.add(ch);
    parts.push(ch);
    if (def.awning) {
      var aw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.7), new THREE.MeshLambertMaterial({ map: srgb(stripeTex(def.awning[0], def.awning[1])) }));
      aw.position.set(def.x + doorOff + 0.5, wallH * 0.62, def.z + d + 0.3);
      aw.rotation.x = 0.32;
      aw.castShadow = true;
      S.add(aw);
      parts.push(aw);
    }
    this._solidRect(def.x, def.z, def.x + w, def.z + d);
    return this._register(def, parts, [def.x, def.z, def.x + w, def.z + d, wallH + rise], [def.x + doorOff + 0.5, def.z + d + 0.45]);
  };

  /**
   * Sanctuary redesign phase 2: the modular paper-craft house kit. One house is the textured wall box plus:
   *  - trim (one merged, vertex-coloured mesh): stacked corner quoins, a cream fascia under both eaves, raised card
   *    frames, sills and shutters round every front window (lined up with wallTex's big windows), flower boxes under
   *    the ground-floor ones, bargeboards up the gable ends, a ridge cap and a chimney with a cap;
   *  - the roof (one merged mesh): rows of card shingle strips laid up each slope, every row standing a card's
   *    thickness proud of the one above so the stepped edges read, tabs staggered row to row, tints alternating;
   *  - the gable triangles.
   * Footprint, height, door and collision are the plain house's, so IDs, doors and the pop-up fold are unchanged.
   */
  World3D.prototype._paperHouseKit = function (def, theme, o) {
    var S = this.scene, r = rng(o.seed + 91), w = o.w, d = o.d, wallH = o.wallH, rise = o.rise, over = o.over;
    var trim = new KitMesh(), roof = new KitMesh();
    var CREAM = '#f3e6c8', CREAM2 = '#e9d8b4', INK = '#5a4632';
    var SHUTTERS = ['#3f6f8f', '#6f8f4f', '#a5523a', '#2f5a6a', '#8a6a9a', '#c08a3a'];
    var shutter = SHUTTERS[Math.floor(r() * SHUTTERS.length)];
    var x0 = def.x, x1 = def.x + w, z0 = def.z, z1 = def.z + d, cx = o.cx, cz = o.cz;

    // Corner quoins: alternating long/short card blocks up each corner.
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(function (c, ci) {
      var sx = c[0] === x0 ? 1 : -1, sz = c[1] === z0 ? 1 : -1, k = 0;
      for (var y = 0.36; y < wallH - 0.05; y += 0.3, k++) {
        var lx = k % 2 ? 0.34 : 0.2, lz = k % 2 ? 0.2 : 0.34;
        trim.box(lx, 0.24, lz, c[0] + sx * (lx / 2 - 0.04), y + 0.12, c[1] + sz * (lz / 2 - 0.04), k % 2 ? CREAM : CREAM2);
      }
    });
    // Fascia boards under the front and back eaves.
    [1, -1].forEach(function (sd) {
      trim.box(w + over * 2 + 0.04, 0.1, 0.06, cx, wallH + 0.01, cz + sd * (d / 2 + over - 0.02), CREAM);
    });
    // Front windows, matching wallTex(big): centred on tiles 0.5, 2.5, ... skipping the door; rows by wall height.
    var hpx = Math.round(wallH * PX), rows = wallH > 2.4 ? [0.14, 0.56] : [0.34], fz = z1 + 0.02;
    var WW = 14 / PX, WH = 16 / PX;
    rows.forEach(function (ry, ri) {
      for (var tx = 0.5; tx < w - 0.4; tx += 2) {
        var cpx = Math.round((tx + 0.5) * PX);
        if (Math.abs(cpx - (o.doorOff + 0.5) * PX) < PX) continue;
        var wx = x0 + cpx / PX, wy = wallH - (Math.round(ry * hpx) + 8) / hpx * wallH;
        trim.box(WW + 0.1, 0.06, 0.07, wx, wy + WH / 2 + 0.03, fz, CREAM);            // head
        trim.box(WW + 0.18, 0.06, 0.12, wx, wy - WH / 2 - 0.03, fz + 0.02, CREAM);    // sill
        trim.box(0.05, WH, 0.06, wx - WW / 2 - 0.025, wy, fz, CREAM2);                // jambs
        trim.box(0.05, WH, 0.06, wx + WW / 2 + 0.025, wy, fz, CREAM2);
        [-1, 1].forEach(function (sd) {                                                 // shutters, slightly ajar
          trim.box(WW / 2 + 0.02, WH + 0.04, 0.03, wx + sd * (WW * 0.75 + 0.09), wy, fz + 0.03, shutter, 0, sd * 0.18);
          trim.box(WW / 2 - 0.02, 0.025, 0.035, wx + sd * (WW * 0.75 + 0.09), wy + WH * 0.18, fz + 0.04, INK, 0, sd * 0.18);
          trim.box(WW / 2 - 0.02, 0.025, 0.035, wx + sd * (WW * 0.75 + 0.09), wy - WH * 0.18, fz + 0.04, INK, 0, sd * 0.18);
        });
        if (ri === rows.length - 1) {                                                   // flower box under ground-floor windows
          var by = wy - WH / 2 - 0.15;
          trim.box(WW + 0.12, 0.13, 0.14, wx, by, fz + 0.08, '#8a5a32');
          for (var f = 0; f < 5; f++) {
            trim.box(0.06, 0.06, 0.06, wx - WW / 2 + 0.02 + f * (WW + 0.04) / 4.5, by + 0.1 + r() * 0.03, fz + 0.06 + r() * 0.05,
              ['#e8506a', '#ffd04a', '#f4f0ff', '#ff8a3a', '#c86ae8'][Math.floor(r() * 5)]);
            trim.box(0.07, 0.05, 0.07, wx - WW / 2 + 0.04 + f * (WW + 0.04) / 4.5, by + 0.07, fz + 0.1, '#5f8f3a');
          }
        }
      }
    });
    // Roof: shingle strips laid up each slope from the eave to the ridge.
    var half = d / 2 + over, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half), n = Math.max(4, Math.round(slope / 0.32));
    var step = slope / n, len = w + over * 2, tabs = len / 0.42;
    // Each house draws one of a few paper roof stocks (terracotta most often), so a street is not one red sheet.
    var ROOF_STOCKS = [theme.roof, theme.roof, ['#c4583c', '#b04a32', '#d06a48'], ['#4f6f8f', '#43607d', '#5d7f9f'],
      ['#6f8a4a', '#5f7a3e', '#7f9a58'], ['#c8923e', '#b88232', '#d6a24e']];
    var roofCols = this.L.cityStyle ? this.L.cityStyle.roof : ROOF_STOCKS[Math.floor(r() * ROOF_STOCKS.length)];
    function rowTint(i, sd) {
      var c = col(roofCols[(i + (sd > 0 ? 0 : 1)) % roofCols.length]), hsl = {};
      c.getHSL(hsl);
      return '#' + c.setHSL(hsl.h, hsl.s, clamp(hsl.l + (r() - 0.5) * 0.06 + (i % 2 ? 0.03 : -0.02), 0, 1)).getHexString();
    }
    [1, -1].forEach(function (sd) {
      for (var i = 0; i < n; i++) {
        var t = (i + 0.5) * step, lift = 0.04 + (n - i) * 0.03;   // eave rows sit proudest: each row laps the one below
        var hz = half - t * Math.cos(ang), hy = t * Math.sin(ang);
        var nx = Math.sin(ang), ny = Math.cos(ang);                  // outward normal of this slope (in z/y)
        roof.box(len + (i % 2 ? 0.04 : 0), 0.06, step + 0.1,
          cx, wallH + hy + ny * lift, cz + sd * (hz + nx * lift),
          rowTint(i, sd), sd * ang, 0, tabs, r());
        // a solid deck under each lifted row, so the eaves are not see-through from the gable ends
        var dt = lift - 0.025;
        trim.box(len - 0.04, dt, step + 0.06, cx, wallH + hy + ny * dt / 2, cz + sd * (hz + nx * dt / 2), theme.beam, sd * ang, 0);
      }
    });
    roof.box(len + 0.06, 0.12, 0.2, cx, wallH + rise + 0.08, cz, theme.beam);           // ridge cap
    [x0 - over + 0.02, x1 + over - 0.02].forEach(function (gx) {                          // bargeboards up the gables
      [1, -1].forEach(function (sd) {
        trim.box(0.08, 0.1, slope + 0.05, gx, wallH + rise / 2 + 0.07, cz + sd * half / 2, CREAM, sd * ang, 0);
      });
    });
    // Chimney with a card cap, set back on the rear slope.
    var chx = cx + w * 0.28, chz = cz - d * 0.18;
    trim.box(0.45, 1.25, 0.45, chx, wallH + rise * 0.62 + 0.3, chz, theme.beam);
    trim.box(0.58, 0.08, 0.58, chx, wallH + rise * 0.62 + 0.95, chz, CREAM);

    var trimMesh = new THREE.Mesh(trim.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    trimMesh.castShadow = trimMesh.receiveShadow = true;
    var roofMesh = new THREE.Mesh(roof.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, map: shingleTabTex() }));
    roofMesh.castShadow = roofMesh.receiveShadow = true;
    var gable = new THREE.Mesh(gableGeo(w, d, rise), new THREE.MeshLambertMaterial({ color: col(theme.wall[0]), side: THREE.DoubleSide }));
    gable.position.set(cx, wallH, cz);
    gable.castShadow = true;
    S.add(trimMesh); S.add(roofMesh); S.add(gable);
    return [roofMesh, gable, trimMesh];
  };

  /** A painted shop sign: cream card, inked border, an icon and the shop's name. */
  function shopSignTex(name, bg, ink, icon) {
    return srgb(canvasTex(160, 96, function (g, w, h) {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.lineWidth = 1.5; g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 3;
      icon(g, w / 2, 36);
      g.font = 'bold 15px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, w / 2, 74);
    }));
  }
  var SHOP_ICONS = {
    anvil: function (g, x, y) {
      g.beginPath(); g.moveTo(x - 26, y - 10); g.lineTo(x + 18, y - 10); g.lineTo(x + 30, y - 4); g.lineTo(x + 12, y - 2);
      g.lineTo(x + 8, y + 6); g.lineTo(x + 16, y + 14); g.lineTo(x - 16, y + 14); g.lineTo(x - 8, y + 6); g.lineTo(x - 12, y - 2); g.lineTo(x - 26, y - 4); g.closePath(); g.fill();
    },
    leaf: function (g, x, y) {
      g.beginPath(); g.moveTo(x - 18, y + 14); g.quadraticCurveTo(x - 20, y - 16, x + 20, y - 16); g.quadraticCurveTo(x + 18, y + 12, x - 18, y + 14); g.fill();
      g.strokeStyle = '#f3e6c8'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 16, y + 12); g.lineTo(x + 14, y - 12); g.stroke();
    },
    compass: function (g, x, y) {
      g.beginPath(); g.arc(x, y, 17, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x + 6, y); g.lineTo(x, y + 22); g.lineTo(x - 6, y); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x - 22, y); g.lineTo(x, y + 5); g.lineTo(x + 22, y); g.lineTo(x, y - 5); g.closePath(); g.fill();
    }
  };
  var SHOP_DRESS = {
    forge: { name: 'Ember & Anvil', sign: ['#f3e6c8', '#5a2a1a'], icon: 'anvil' },
    provisions: { name: 'Sunleaf Provisions', sign: ['#f3e6c8', '#2f5a2a'], icon: 'leaf' },
    lodge: { name: 'Scout Lodge', sign: ['#f3e6c8', '#243a7a'], icon: 'compass' }
  };

  /**
   * Sanctuary redesign phase 3: dresses a shop's house as that shop. Ember & Anvil gets a brick forge with a glowing
   * mouth and a stone stack on its free side, an anvil, a quench barrel and a weapon rack; Sunleaf Provisions a
   * striped, scalloped market awning across its front, produce crates and leafy planters; the Scout Lodge a timber
   * porch over the door, a notice board of pinned maps, a pennant, a lantern and a log pile. Each hangs a painted
   * sign beside its door. Pieces only go where the ground is free (no walkway, plaza or solid tile) and the clear
   * door side is used, so paths and the walk-in door stay open; they join the house's parts, so they fold with it.
   */
  World3D.prototype._shopDress = function (kind, dx, dz) {
    var spec = SHOP_DRESS[kind];
    if (!spec) return;
    var self = this, S = this.scene, all = (this._popOnly || []).concat(this.buildings), house = null, best = 3;
    all.forEach(function (b) {
      if (!b.parts || b.parts.length < 3 || dx < b.x0 - 0.2 || dx > b.x1 + 0.2) return;
      var d = Math.abs(b.z1 - dz);
      if (d < best) { best = d; house = b; }
    });
    if (!house) return;
    house.dressed = kind;
    var r = rng(hash(kind) + 5), kit = new KitMesh(), parts = [], fz = house.z1, W = this.mapW;
    function free(x, z) {
      var k = self.kinds[Math.floor(z) * W + Math.floor(x)];
      return k !== 'walk' && k !== 'plaza' && !self.solid[Math.floor(z) * W + Math.floor(x)] && Math.abs(x - dx) > 0.75;
    }
    function add(mesh) { S.add(mesh); parts.push(mesh); self._cutawayPart(mesh); house.parts.push(mesh); return mesh; }
    function glowBox(sx, sy, sz, x, y, z, c, e) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshLambertMaterial({ color: col(c), emissive: col(e || c), emissiveIntensity: 0.9 }));
      m.position.set(x, y, z); return add(m);
    }
    function light(x, y, z, c, i, d) { var l = new THREE.PointLight(col(c), i, d, 1.8); l.position.set(x, y, z); S.add(l); self.lampLights.push(l); }
    // the free side of the door: whichever way has more house front and no walkway in front of it
    var room = function (sd) { var n = 0; for (var q = 1; q <= 3; q++) if (free(dx + sd * (0.6 + q * 0.6), fz + 0.6)) n++; return n + (sd > 0 ? house.x1 - dx : dx - house.x0) * 0.3; };
    var sd = room(1) >= room(-1) ? 1 : -1;

    // hanging sign on a bracket, on the other side of the door from the dressing (or beside it if that side is busy)
    var signX = dx - sd * 0.95;
    kit.box(0.06, 0.06, 0.62, signX, 2.05, fz + 0.29, '#3a2a1e');                 // bracket arm off the wall
    kit.box(0.04, 0.2, 0.04, signX, 1.93, fz + 0.45, '#3a2a1e');
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.47, 0.04), [
      new THREE.MeshLambertMaterial({ color: col(spec.sign[1]) }), new THREE.MeshLambertMaterial({ color: col(spec.sign[1]) }),
      new THREE.MeshLambertMaterial({ color: col(spec.sign[1]) }), new THREE.MeshLambertMaterial({ color: col(spec.sign[1]) }),
      new THREE.MeshLambertMaterial({ map: shopSignTex(spec.name, spec.sign[0], spec.sign[1], SHOP_ICONS[spec.icon]) }),
      new THREE.MeshLambertMaterial({ color: col(spec.sign[0]) })]);
    sign.position.set(signX, 1.6, fz + 0.5); sign.castShadow = true;
    add(sign);

    if (kind === 'forge') {
      // brick forge against the house's free end, its mouth glowing toward the street
      var hx = sd > 0 ? house.x1 + 0.55 : house.x0 - 0.55, hz = fz - 0.9;
      if (free(hx, hz) || self.kinds[Math.floor(hz) * W + Math.floor(hx)] === 'grass') {
        kit.box(1.1, 1.0, 1.5, hx, 0.5, hz, '#9a4a32');
        kit.box(1.2, 0.12, 1.6, hx, 1.06, hz, '#6a5a4a');
        kit.box(0.55, 2.4, 0.55, hx, 2.2, hz - 0.35, '#7a6a5a');                     // stone stack
        kit.box(0.68, 0.1, 0.68, hx, 3.42, hz - 0.35, '#f3e6c8');
        glowBox(0.5, 0.36, 0.06, hx, 0.52, hz + 0.76, '#ff7a2a', '#ff5a10');        // the fire's mouth
        glowBox(0.3, 0.12, 0.3, hx, 3.52, hz - 0.35, '#ff9a4a', '#ff6a20');         // embers at the top of the stack
        light(hx, 0.8, hz + 1.2, '#ff8a3a', 1.1, 5);
        this.circles.push({ x: hx, z: hz, r: 0.75 });
      }
      var ax = dx + sd * 1.55, az = fz + 0.95;
      if (free(ax, az)) {                                                            // anvil on a stump
        kit.box(0.42, 0.42, 0.42, ax, 0.21, az, '#7a5232');
        kit.box(0.22, 0.16, 0.18, ax, 0.5, az, '#3e4148');
        kit.box(0.5, 0.14, 0.24, ax, 0.64, az, '#4c5058');
        kit.box(0.18, 0.08, 0.14, ax + 0.33, 0.66, az, '#4c5058');
        this.circles.push({ x: ax, z: az, r: 0.36 });
      }
      var bx = dx + sd * 2.35, bz = fz + 0.55;
      if (free(bx, bz)) {                                                            // quench barrel
        kit.box(0.42, 0.55, 0.42, bx, 0.28, bz, '#8a5a32'); kit.box(0.46, 0.05, 0.46, bx, 0.4, bz, '#3a3a3a'); kit.box(0.46, 0.05, 0.46, bx, 0.15, bz, '#3a3a3a');
        kit.box(0.34, 0.02, 0.34, bx, 0.56, bz, '#3a6a8a');
        this.circles.push({ x: bx, z: bz, r: 0.3 });
      }
      var wx = dx - sd * 1.7, wz = fz + 0.35;
      if (free(wx, wz)) {                                                            // weapon rack against the wall
        kit.box(0.9, 0.08, 0.12, wx, 0.95, wz, '#6b4a2b'); kit.box(0.9, 0.08, 0.12, wx, 0.35, wz, '#6b4a2b');
        [-0.3, 0, 0.3].forEach(function (o, i) {
          kit.box(0.05, 1.2, 0.05, wx + o, 0.75, wz + 0.04, '#b8bcc4');
          kit.box(i === 1 ? 0.2 : 0.12, 0.08, 0.06, wx + o, 1.38, wz + 0.04, i === 1 ? '#b8bcc4' : '#8a5a2b');
        });
      }
    } else if (kind === 'provisions') {
      // striped market awning across the whole front, with a scalloped card edge
      var aw = house.x1 - house.x0 + 0.3, stripes = Math.round(aw / 0.32);
      for (var i = 0; i < stripes; i++) {
        var sx0 = house.x0 - 0.15 + (i + 0.5) * aw / stripes;
        kit.box(aw / stripes + 0.005, 0.05, 1.0, sx0, 1.98, fz + 0.45, i % 2 ? '#f3ecd8' : '#4f8a4a', -0.38, 0);
        kit.box(aw / stripes * 0.8, 0.14, 0.03, sx0, 1.74, fz + 0.93, i % 2 ? '#f3ecd8' : '#4f8a4a');
      }
      [house.x0 - 0.05, house.x1 + 0.05].forEach(function (px) { if (free(px, fz + 0.9)) kit.box(0.07, 1.8, 0.07, px, 0.9, fz + 0.9, '#6b4a2b'); });
      var crates = [[dx + sd * 1.35, fz + 0.75], [dx + sd * 2.05, fz + 0.7], [dx + sd * 1.7, fz + 1.35]];
      var FRUIT = [['#e8506a', '#d8405a'], ['#ffb03a', '#f0a030'], ['#9ad04a', '#7ab03a'], ['#a05ad0', '#8a4ab8']];
      crates.forEach(function (c, ci) {
        if (!free(c[0], c[1])) return;
        kit.box(0.55, 0.34, 0.42, c[0], 0.17, c[1], '#b8874e');
        kit.box(0.57, 0.05, 0.44, c[0], 0.3, c[1], '#8a5a32');
        var fr = FRUIT[ci % FRUIT.length];
        for (var f = 0; f < 6; f++) kit.box(0.12, 0.12, 0.12, c[0] - 0.18 + (f % 3) * 0.18, 0.38 + r() * 0.03, c[1] - 0.08 + Math.floor(f / 3) * 0.16, fr[f % 2]);
        self.circles.push({ x: c[0], z: c[1], r: 0.32 });
      });
      [[dx - sd * 1.6, fz + 0.45], [house.x0 - 0.5, fz - 0.4]].forEach(function (p2) {   // leafy planters
        if (!free(p2[0], p2[1])) return;
        kit.box(0.5, 0.36, 0.5, p2[0], 0.18, p2[1], '#a8643a');
        kit.box(0.56, 0.06, 0.56, p2[0], 0.36, p2[1], '#f3e6c8');
        var bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), new THREE.MeshLambertMaterial({ color: col('#5f9a3e'), flatShading: true }));
        bush.position.set(p2[0], 0.66, p2[1]); bush.castShadow = true; add(bush);
        self.circles.push({ x: p2[0], z: p2[1], r: 0.3 });
      });
    } else if (kind === 'lodge') {
      // timber porch roof over the door on two posts
      kit.box(1.9, 0.08, 1.0, dx, 2.0, fz + 0.48, '#7a5232', -0.22, 0);
      kit.box(1.94, 0.06, 0.06, dx, 1.9, fz + 0.97, '#f3e6c8');
      [-0.85, 0.85].forEach(function (o) { kit.box(0.12, 1.92, 0.12, dx + o, 0.96, fz + 0.9, '#6b4a2b'); });
      var nx = dx + sd * 1.7, nz = fz + 0.6;
      if (free(nx, nz)) {                                                            // notice board with pinned maps
        kit.box(0.08, 1.3, 0.08, nx - 0.42, 0.65, nz, '#6b4a2b'); kit.box(0.08, 1.3, 0.08, nx + 0.42, 0.65, nz, '#6b4a2b');
        kit.box(1.0, 0.7, 0.06, nx, 1.05, nz, '#8a6a42');
        kit.box(1.08, 0.08, 0.14, nx, 1.44, nz, '#5a3a22');
        [['#f3ecd8', -0.26, 1.12], ['#e8dcb4', 0.06, 0.98], ['#f8f0dc', 0.3, 1.14], ['#dfe8f0', -0.1, 0.86]].forEach(function (pp) {
          kit.box(0.26 + r() * 0.06, 0.22, 0.02, nx + pp[1], pp[2], nz + 0.04, pp[0]);
          kit.box(0.03, 0.03, 0.02, nx + pp[1], pp[2] + 0.08, nz + 0.06, '#c0392b');
        });
        this.circles.push({ x: nx, z: nz, r: 0.45 });
      }
      var fx = dx + sd * 2.6, fz2 = fz + 0.4;
      if (free(fx, fz2)) {                                                           // pennant pole
        kit.box(0.06, 2.6, 0.06, fx, 1.3, fz2, '#5a3a22');
        var pen = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V3(0, 0, 0), V3(0, -0.36, 0), V3(sd * 0.7, -0.18, 0)]),
          new THREE.MeshLambertMaterial({ color: col('#243a7a'), side: THREE.DoubleSide }));
        pen.geometry.computeVertexNormals(); pen.position.set(fx, 2.55, fz2); add(pen);
      }
      var lx = dx - sd * 0.62;                                                       // lantern by the door
      kit.box(0.14, 0.2, 0.14, lx, 1.62, fz + 0.14, '#3a2a1e');
      glowBox(0.1, 0.14, 0.1, lx, 1.62, fz + 0.2, '#ffd27a', '#ffb84a');
      light(lx, 1.6, fz + 0.5, '#ffcf7a', 0.6, 3.5);
      var gx2 = sd > 0 ? house.x1 + 0.45 : house.x0 - 0.45, gz2 = fz - 0.8;
      if (self.kinds[Math.floor(gz2) * W + Math.floor(gx2)] === 'grass' && !self.solid[Math.floor(gz2) * W + Math.floor(gx2)]) {
        [[-0.27, 0.13], [0, 0.13], [0.27, 0.13], [-0.135, 0.36], [0.135, 0.36]].forEach(function (lp, lg) {   // log pile
          var log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 8), new THREE.MeshLambertMaterial({ color: col(lg % 2 ? '#8a5a32' : '#7a4e2a') }));
          log.rotation.x = Math.PI / 2; log.position.set(gx2 + lp[0], lp[1], gz2); log.castShadow = true; add(log);
        });
        this.circles.push({ x: gx2, z: gz2, r: 0.45 });
      }
    }
    var kitMesh = new THREE.Mesh(kit.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    kitMesh.castShadow = kitMesh.receiveShadow = true;
    add(kitMesh);
  };

  /** Stepped sandstone pyramid with a glowing doorway and a gilded capstone. */
  World3D.prototype._pyramid = function (def) {
    var S = this.scene, L = this.L, parts = [];
    var w = def.w, d = def.d, cx = def.x + w / 2, cz = def.z + d / 2;
    var tiers = 5, step = 0.62, y = 0, i;
    for (i = 0; i < tiers; i++) {
      var tw = w - i * (w / (tiers + 1)), td = d - i * (d / (tiers + 1));
      var tex = srgb(brickTex(L, Math.round(Math.max(tw, td) * PX), Math.round(step * PX), hash(def.id) + i, true));
      var tier = new THREE.Mesh(new THREE.BoxGeometry(tw, step, td), new THREE.MeshLambertMaterial({ map: tex }));
      tier.position.set(cx, y + step / 2, cz);
      tier.castShadow = tier.receiveShadow = true;
      S.add(tier);
      parts.push(tier);
      y += step;
    }
    var style = L.cityStyle, crown = style ? style.accent : '#e8c060';
    if (style && def.atlasTemple) this._emblemDisc(cx, 2.28, def.z + d + 0.12, 0.46, parts);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(w / (tiers + 1) * 0.72, 0.9, style ? style.crest : 4), new THREE.MeshLambertMaterial({ color: col(crown), emissive: col(style ? style.banner : '#a87a20'), emissiveIntensity: 0.45 }));
    if (style) {
      // Crown fins sit entirely on the existing temple; no new solid or interaction geometry.
      var fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshLambertMaterial({ color: col(crown), flatShading: true }));
      fin.scale.set(0.7, 1.1, 0.65);
      [-1, 1].forEach(function (side) {
        var piece = fin.clone();
        piece.position.set(cx + side * 0.55, y + 0.15, cz);
        piece.rotation.z = side * -0.28;
        piece.castShadow = true; S.add(piece); parts.push(piece);
      });
    }
    cap.rotation.y = Math.PI / 4;
    cap.position.set(cx, y + 0.45, cz);
    cap.castShadow = true;
    S.add(cap);
    parts.push(cap);
    // Doorway cut into the front face: dark recess, gilded lintel, glyph glow.
    var fz = def.z + d;
    var door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.12), new THREE.MeshBasicMaterial({ color: col('#1a0f08') }));
    door.position.set(cx, 0.75, fz + 0.01);
    S.add(door);
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 0.3), new THREE.MeshLambertMaterial({ color: col('#e8c060'), emissive: col('#ffb040'), emissiveIntensity: 0.35 }));
    lintel.position.set(cx, 1.58, fz + 0.05);
    lintel.castShadow = true;
    S.add(lintel);
    parts.push(door, lintel);
    if (def.atlasTemple && style) {
      var self = this;
      function trim(geo, color, x, yy, z, tilt) {
        var m = self._paperPiece(geo, color);
        m.position.set(x, yy, z); m.rotation.z = tilt || 0;
        m.castShadow = true; S.add(m); parts.push(m);
      }
      [-1,1].forEach(function (sign) {
        var x = cx + sign * 1.10;
        trim(new THREE.BoxGeometry(.23,2.31,.38), style.banner, x,1.20,fz+.05);
        trim(new THREE.BoxGeometry(.36,.12,.46), style.accent, x,2.34,fz+.05);
        if (style.fountain === 'crystal') trim(new THREE.ConeGeometry(.48,2.9,4),style.accent,x,3.16,cz,-sign*.08);
        else if (style.fountain === 'sail') trim(new THREE.BoxGeometry(.44,3.2,.14),style.accent,x,3.32,cz,sign*.33);
        else if (style.fountain === 'grove') trim(new THREE.BoxGeometry(.36,2.7,.48),'#916644',x,2.40,cz,sign*.42);
        else if (style.fountain === 'conch') trim(new THREE.ConeGeometry(.40,2.5,7),style.accent,x,3.00,cz,-sign*.16);
        else if (style.fountain === 'gear') {
          trim(new THREE.BoxGeometry(.44,2.9,.44),'#5d6466',x,2.45,cz,0);
          trim(new THREE.BoxGeometry(.56,.16,.56),style.accent,x,3.95,cz,0);
        } else if (style.fountain === 'relay') trim(new THREE.CylinderGeometry(.06,.11,3.7,6),style.accent,x,3.30,cz,sign*.05);
        else if (style.fountain === 'fen') {
          trim(new THREE.BoxGeometry(.26,2.5,.26),style.stone[2],x,2.25,cz,0);
          trim(new THREE.ConeGeometry(.52,.36,10),style.banner,x,3.62,cz,0);
        } else if (style.fountain === 'sunrise') {   // Dawnhaven: a half sun rising off each pillar
          trim(new THREE.BoxGeometry(.38,2.4,.4),style.stone[2],x,2.2,cz,0);
          trim(new THREE.CylinderGeometry(.62,.62,.16,14,1,false,Math.PI/2,Math.PI),style.accent,x,3.4,cz,0);
          var sun=parts[parts.length-1]; sun.rotation.set(Math.PI/2,0,0,'YXZ');
        } else if (style.fountain === 'lantern') {   // Gloamwood: lantern posts under flat leaf crowns
          trim(new THREE.CylinderGeometry(.09,.13,3.2,6),'#46345e',x,2.6,cz,0);
          trim(new THREE.CylinderGeometry(.24,.24,.5,6),style.accent,x,3.5,cz,0);
          trim(new THREE.CylinderGeometry(.85,.7,.14,8),style.roof[2],x,4.1,cz,0);
        } else if (style.fountain === 'folds') {   // Dreamfold: a kite of card, one half each colour, that shouldn't balance
          trim(new THREE.OctahedronGeometry(.6),sign<0?style.roof[0]:style.roof[1],x,2.9,cz,sign*.2);
          trim(new THREE.OctahedronGeometry(.3),sign<0?style.roof[1]:style.roof[2],x+sign*.15,3.95,cz,-sign*.2);
        } else if (style.fountain === 'bell') {   // Hollow March: a small bell under each gable
          trim(new THREE.BoxGeometry(.16,2.5,.2),style.roof[1],x,2.2,cz,0);
          trim(new THREE.ConeGeometry(.5,.55,4),style.roof[0],x,3.95,cz,0);
          trim(new THREE.CylinderGeometry(.14,.32,.5,8),style.accent,x,3.45,cz,0);
        } else trim(new THREE.BoxGeometry(.38,2.52,.56),style.banner,x,2.22,cz,0);
      });
    }
    var glowL = new THREE.PointLight(col('#ffb860'), 0.9, 4.5, 1.8);
    glowL.position.set(cx, 0.9, fz + 0.5);
    S.add(glowL);
    this.lampLights.push(glowL);
    this._solidRect(def.x, def.z, def.x + w, def.z + d);
    return this._register(def, parts, [def.x, def.z, def.x + w, def.z + d, y + 0.9], [cx, fz + 0.5]);
  };

  /** Round colosseum opening toward the camera, with arched tiers, crenellations and banners. */
  World3D.prototype._arena = function (def) {
    var S = this.scene, L = this.L, parts = [], self = this;
    var R = def.r || 3, H = 2.3, cx = def.x, cz = def.z, gap = 0.62;
    this._arenaAt = { x0: cx - R, x1: cx + R, z1: cz + R };   // the city's props set up a training yard beside it
    var circ = 2 * Math.PI * R;
    var wtex = srgb(arenaWallTex(L, Math.round(circ * PX), Math.round(H * PX)));
    var wall = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R * 1.04, H, 28, 1, true, gap / 2, Math.PI * 2 - gap),
      new THREE.MeshLambertMaterial({ map: wtex, side: THREE.DoubleSide })
    );
    wall.position.set(cx, H / 2, cz);
    wall.castShadow = wall.receiveShadow = true;
    S.add(wall);
    parts.push(wall);
    var floor = new THREE.Mesh(new THREE.CircleGeometry(R - 0.05, 28), new THREE.MeshLambertMaterial({ map: srgb(sandTex(L, 404)) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.02, cz);
    floor.receiveShadow = true;
    S.add(floor);
    var ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.45, R * 0.5, 28), new THREE.MeshBasicMaterial({ color: col('#f0d79a'), transparent: true, opacity: 0.55 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, 0.03, cz);
    S.add(ring);
    // Crenellations around the rim.
    var merlonG = new THREE.BoxGeometry(0.3, 0.32, 0.24), merlonM = new THREE.MeshLambertMaterial({ color: col(L.stone[1]) });
    var n = 26, merlons = new THREE.InstancedMesh(merlonG, merlonM, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), i, k = 0;
    for (i = 0; i < n; i++) {
      var a = gap / 2 + (i + 0.5) * (Math.PI * 2 - gap) / n;
      q.setFromAxisAngle(V3(0, 1, 0), a);
      m4.compose(V3(cx + Math.sin(a) * R, H + 0.16, cz + Math.cos(a) * R), q, V3(1, 1, 1));
      merlons.setMatrixAt(k++, m4);
    }
    merlons.castShadow = true;
    S.add(merlons);
    parts.push(merlons);
    // Gate pillars flanking the opening + banners on poles.
    [-1, 1].forEach(function (s) {
      var a = s * gap / 2;
      var px = cx + Math.sin(a) * R, pz = cz + Math.cos(a) * R;
      var pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, H + 0.6, 0.5), new THREE.MeshLambertMaterial({ map: srgb(brickTex(L, 8, 40, 7 + s, false)) }));
      pillar.position.set(px, (H + 0.6) / 2, pz);
      pillar.castShadow = true;
      S.add(pillar);
      parts.push(pillar);
      var pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 0.06), new THREE.MeshLambertMaterial({ color: col('#3a2a1a') }));
      pole.position.set(px, H + 1.3, pz);
      S.add(pole);
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshLambertMaterial({ color: col(def.banner || '#c0392b'), side: THREE.DoubleSide, emissive: col(def.banner || '#c0392b'), emissiveIntensity: 0.2 }));
      flag.position.set(px + s * 0.36, H + 1.75, pz);
      flag.castShadow = true;
      S.add(flag);
      parts.push(pole, flag);
    });
    // The gate: paper double doors between the pillars that swing open as Bob walks up (_stepDoors), under a card
    // beam carrying the Siegelings crest. The arena's collision circle stops him just short of the leaves.
    var span = 2 * R * Math.sin(gap / 2), gw = Math.max(1.1, span - 0.5), gz = cz + R * Math.cos(gap / 2);
    var adoor = this._paperDoor(cx, gz, gw, H - 0.35, '#ffd56a', { double: true, from: 1, color: '#9a6434', reach: 2.6 });
    this._arenaAt.gate = { x: cx, z: gz, w: gw, h: H, door: adoor };
    var gbeam = this._paperPiece(new THREE.BoxGeometry(span + 0.7, 0.36, 0.56), L.stone[1]);
    gbeam.position.set(cx, H + 0.12, gz); S.add(gbeam); parts.push(gbeam);
    if (L.cityStyle) this._emblemDisc(cx, H + 0.62, gz + 0.34, 0.6, parts);
    else {
    var crestBack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 24), new THREE.MeshLambertMaterial({ color: col('#e8c060'), emissive: col('#a87a20'), emissiveIntensity: 0.3 }));
    crestBack.rotation.x = Math.PI / 2; crestBack.position.set(cx, H + 0.5, gz + 0.3); S.add(crestBack); parts.push(crestBack);
    var crestFace = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 24), new THREE.MeshLambertMaterial({ color: col('#243a7a') }));
    crestFace.rotation.x = Math.PI / 2; crestFace.position.set(cx, H + 0.5, gz + 0.32); S.add(crestFace); parts.push(crestFace);
    var star = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 4), new THREE.MeshBasicMaterial({ color: col('#ffd56a') }));
    star.rotation.x = Math.PI / 2; star.position.set(cx, H + 0.5, gz + 0.34); S.add(star); parts.push(star);
    }
    if (L.paperHouses) {
      // Redesign phase 3: Sanctuary's arena dresses up as the city's showpiece. Element-coloured pennants stand round
      // the rim, braziers burn either side of the gate and a red carpet with gold edging runs out of it.
      var cityStyle = L.cityStyle;
      var ELS = cityStyle ? [cityStyle.banner, cityStyle.accent] : ['#ff7a3a', '#3aa8ff', '#9ad8ff', '#7ae0a0', '#c8a050', '#ffe04a', '#b06aff', '#fff0a0'];
      var np = 12, kitA = new KitMesh();
      for (var pi = 0; pi < np; pi++) {
        var pa = gap / 2 + (pi + 0.5) * (Math.PI * 2 - gap) / np, ppx = cx + Math.sin(pa) * (R + 0.05), ppz = cz + Math.cos(pa) * (R + 0.05);
        kitA.box(0.05, 1.3, 0.05, ppx, H + 0.6, ppz, '#5a3a22');
        var pg = new THREE.BufferGeometry().setFromPoints([V3(0, 0, 0), V3(0, -0.34, 0), V3(0.6, -0.17, 0)]);
        pg.computeVertexNormals();
        var pn = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: col(ELS[pi % ELS.length]), side: THREE.DoubleSide, emissive: col(ELS[pi % ELS.length]), emissiveIntensity: 0.18 }));
        pn.position.set(ppx, H + 1.22, ppz); pn.rotation.y = pa + Math.PI / 2; S.add(pn); parts.push(pn);
      }
      var bzx = span / 2 + 0.05;   // in front of the gate pillars, beside the carpet (street palms grow just outside)
      [-1, 1].forEach(function (sd) {                                              // braziers flanking the gate
        var bxp = cx + sd * bzx, bzp = gz + 0.8;
        kitA.box(0.16, 0.9, 0.16, bxp, 0.45, bzp, '#4c4038');
        kitA.box(0.5, 0.2, 0.5, bxp, 0.98, bzp, '#6a5848');
        kitA.box(0.56, 0.05, 0.56, bxp, 1.09, bzp, '#c9a24a');
        var flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 6), new THREE.MeshBasicMaterial({ color: col('#ffb24a') }));
        flame.position.set(bxp, 1.36, bzp); S.add(flame); parts.push(flame);
        var core = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 6), new THREE.MeshBasicMaterial({ color: col('#fff0b0') }));
        core.position.set(bxp, 1.28, bzp); S.add(core); parts.push(core);
        var fl = new THREE.PointLight(col('#ffa040'), 0.9, 5, 1.8); fl.position.set(bxp, 1.6, bzp); S.add(fl); self.lampLights.push(fl);
        self.circles.push({ x: bxp, z: bzp, r: 0.32 });
      });
      var carpetLength = def.atlas ? 1.35 : 3.2;
      var carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.2, carpetLength), new THREE.MeshLambertMaterial({ map: srgb(canvasTex(24, 64, function (g) {
        g.fillStyle = '#c9a24a'; g.fillRect(0, 0, 24, 64);
        g.fillStyle = cityStyle ? cityStyle.banner : '#a8322a'; g.fillRect(3, 0, 18, 64);
        g.fillStyle = 'rgba(255,220,150,.25)'; for (var cy2 = 4; cy2 < 64; cy2 += 8) g.fillRect(11, cy2, 2, 3);
      })) }));
      carpet.rotation.x = -Math.PI / 2; carpet.position.set(cx, 0.03, gz + carpetLength / 2 + .05); carpet.receiveShadow = true; S.add(carpet); parts.push(carpet);
      var am = new THREE.Mesh(kitA.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
      am.castShadow = am.receiveShadow = true; S.add(am); parts.push(am);
    }
    var torch = new THREE.PointLight(col('#ffb060'), 0.8, 6, 1.8);
    torch.position.set(cx, 1.2, cz + R + 0.4);
    S.add(torch);
    this.lampLights.push(torch);
    this.circles.push({ x: cx, z: cz, r: R + 0.1 });
    return this._register(def, parts, [cx - R, cz - R, cx + R, cz + R, H + 2], [cx, cz + R + 0.55]);
  };

  /** Stone keep: walls, four round towers with coloured cone roofs, battlements and a banner. */
  World3D.prototype._keep = function (def) {
    var S = this.scene, parts = [];
    var w = def.w, d = def.d, cx = def.x + w / 2, cz = def.z + d / 2, H = 3;
    var entry = this._house({ id: def.id + '-hall', x: def.x, z: def.z, w: w, d: d, wallH: H, theme: 'stone', braces: false });
    this.buildings.pop();
    parts = parts.concat(entry.parts);
    var roofCol = def.banner || '#4a5fc9';
    var towerTex = srgb(brickTex({ stone: THEMES.stone.wall.concat(['#9a9688', '#c4c0b4']) }, 24, 64, hash(def.id), false));
    [[def.x, def.z], [def.x + w, def.z], [def.x, def.z + d], [def.x + w, def.z + d]].forEach(function (c) {
      var tower = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, H + 1.1, 12), new THREE.MeshLambertMaterial({ map: towerTex }));
      tower.position.set(c[0], (H + 1.1) / 2, c[1]);
      tower.castShadow = tower.receiveShadow = true;
      S.add(tower);
      var cone = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.3, 12), new THREE.MeshLambertMaterial({ color: col(roofCol) }));
      cone.position.set(c[0], H + 1.1 + 0.65, c[1]);
      cone.castShadow = true;
      S.add(cone);
      parts.push(tower, cone);
    });
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), new THREE.MeshLambertMaterial({ color: col(roofCol), side: THREE.DoubleSide, emissive: col(roofCol), emissiveIntensity: 0.25 }));
    flag.position.set(cx, H * 0.62, def.z + d + 0.04);
    S.add(flag);
    parts.push(flag);
    var gate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 0.1), new THREE.MeshLambertMaterial({ color: col('#2a1a10') }));
    gate.position.set(cx, 0.8, def.z + d + 0.03);
    S.add(gate);
    parts.push(gate);
    this._solidRect(def.x - 0.6, def.z - 0.6, def.x + w + 0.6, def.z + d);
    return this._register(def, parts, [def.x - 0.6, def.z - 0.6, def.x + w + 0.6, def.z + d + 0.6, H + 2.4], [cx, def.z + d + 0.75]);
  };

  /** Stone archway at the map edge leading into the trees (Palm Woods / Wild Grove). */
  World3D.prototype._gate = function (def) {
    var S = this.scene, L = this.L, parts = [];
    var cx = def.x, z = def.z, span = def.span || 2.6, H = 2.5;
    var tex = srgb(brickTex(L, 10, 40, hash(def.id), true));
    [-1, 1].forEach(function (s) {
      var p = new THREE.Mesh(new THREE.BoxGeometry(0.55, H, 0.55), new THREE.MeshLambertMaterial({ map: tex }));
      p.position.set(cx + s * span / 2, H / 2, z);
      p.castShadow = p.receiveShadow = true;
      S.add(p);
      parts.push(p);
    });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1, 0.42, 0.7), new THREE.MeshLambertMaterial({ map: srgb(brickTex(L, 56, 8, hash(def.id) + 3, true)) }));
    beam.position.set(cx, H + 0.21, z);
    beam.castShadow = true;
    S.add(beam);
    parts.push(beam);
    var vine = new THREE.Mesh(new THREE.BoxGeometry(span + 0.7, 0.2, 0.74), new THREE.MeshLambertMaterial({ color: col(L.leaf[0]) }));
    vine.position.set(cx, H + 0.5, z);
    S.add(vine);
    parts.push(vine);
    var lantern = new THREE.PointLight(col('#ffd890'), 0.7, 5, 1.8);
    lantern.position.set(cx, H - 0.3, z + 0.6);
    S.add(lantern);
    this.lampLights.push(lantern);
    this.circles.push({ x: cx - span / 2, z: z, r: 0.42 }, { x: cx + span / 2, z: z, r: 0.42 });
    return this._register(def, parts, [cx - span / 2 - 0.4, z - 0.4, cx + span / 2 + 0.4, z + 0.4, H + 0.6], [cx, z + 1.1]);
  };

  /*
   * City walls: papercraft ramparts from the gate posts, round the sides and across the back, with
   * crenellations and paper towers at the corners and beside the gate. Each run is cut into short pieces
   * registered like buildings, so the piece between the camera and Bob fades and he stays in view.
   * `w` is the area's walls in map px (already shifted by the outskirts): { x0, y0, x1, y1, gate: [x, half] }.
   * Godot: a wall scene (MeshInstance3D pieces + StaticBody3D) placed along the same tile rectangle, with the
   * same see-through fade for occluders.
   */
  var WALL_PAPER = {
    city: ['#efe4c8', '#b0563c'], fire: ['#f0c79c', '#9c3b22'], ice: ['#e6eef6', '#4f6f9c'],
    earth: ['#dcc89e', '#5d7a3a'], wind: ['#e7f0d8', '#3f8a7a'],
    water: ['#e4eee8', '#2f6f9a'], metal: ['#d6d8d2', '#46525c'], electric: ['#e2e1ec', '#33487f'], poison: ['#ebe3c8', '#6c3c69'],
    light: ['#f4e8c8', '#b9762a'], shadow: ['#a596c2', '#5d4688'], psychic: ['#f2e0ee', '#9a4fb0'], undead: ['#d2ccc2', '#5f6f78']
  };
  World3D.prototype._cityWalls = function (w, S, palette) {
    var self = this, look = WALL_PAPER[palette] || WALL_PAPER.city, T = 0.5, H = 2.1, M = 0.36, CHUNK = 6;
    var x0 = w.x0 / S, z0 = w.y0 / S, x1 = w.x1 / S, z1 = w.y1 / S, gx = w.gate[0] / S, gh = w.gate[1] / S, n = 0;
    function piece(ax, az, bx, bz) {
      var flat = az === bz, len = flat ? bx - ax : bz - az;
      if (len < 0.2) return;
      // Side profile with merlons along the top, extruded to the wall's thickness.
      var top = [], c = 0, up = true, mw = 0.44, gw = 0.36;
      while (c < len - 1e-6) { var e = Math.min(c + (up ? mw : gw), len), y = up ? H + M : H; top.push([c, y], [e, y]); c = e; up = !up; }
      var sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(len, 0);
      for (var i = top.length - 1; i >= 0; i--) sh.lineTo(top[i][0], top[i][1]);
      sh.closePath();
      var geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false });
      geo.translate(0, 0, -T / 2);
      var mesh = self._paperPiece(geo, look[0], self.L.paperHouses ? 'stones' : 'rampart');
      // The faces towards the camera are in the sun's shade; a little self-light keeps them reading as paper.
      mesh.material.emissive = col(look[0]).multiplyScalar(0.28);
      if (flat) mesh.position.set(ax, 0, az);
      else { mesh.rotation.y = -Math.PI / 2; mesh.position.set(ax, 0, az); }
      self.scene.add(mesh);
      var b = flat ? [ax, az - T / 2, bx, az + T / 2] : [ax - T / 2, az, ax + T / 2, bz];
      self._solidRect(b[0], b[1], b[2], b[3]);
      self._register({ id: 'wall-' + (n++) }, [mesh], [b[0], b[1], b[2], b[3], H + M], [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
    }
    function run(ax, az, bx, bz) {
      var len = Math.max(Math.abs(bx - ax), Math.abs(bz - az)), k = Math.max(1, Math.ceil(len / CHUNK));
      for (var i = 0; i < k; i++) piece(ax + (bx - ax) * i / k, az + (bz - az) * i / k, ax + (bx - ax) * (i + 1) / k, az + (bz - az) * (i + 1) / k);
    }
    var towers = [];
    function tower(x, z, r) {
      towers.push([x, z, r]);
      var body = self._paperPiece(new THREE.CylinderGeometry(r, r * 1.08, H + 1.0, 8), look[0]);
      body.material.emissive = col(look[0]).multiplyScalar(0.22);
      body.position.set(x, (H + 1.0) / 2, z);
      var roof = self._paperPiece(new THREE.ConeGeometry(r * 1.3, 1.3, 8), look[1]);
      roof.position.set(x, H + 1.0 + 0.65, z);
      self.scene.add(body, roof);
      self.circles.push({ x: x, z: z, r: r });
      self._register({ id: 'tower-' + (n++) }, [body, roof], [x - r, z - r, x + r, z + r, H + 2.3], [x, z + r + 0.6]);
    }
    run(x0, z0, x1, z0);              // the back
    run(x0, z0, x0, z1);              // west side
    run(x1, z0, x1, z1);              // east side
    run(x0, z1, gx - gh, z1);         // front, west of the gate
    run(gx + gh, z1, x1, z1);         // front, east of the gate
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(function (c) { tower(c[0], c[1], 0.85); });
    tower(gx - gh - 0.9, z1, 0.6);
    tower(gx + gh + 0.9, z1, 0.6);
    if (this.L.paperHouses) this._wallDress({ x0: x0, z0: z0, x1: x1, z1: z1, gx: gx, gh: gh, T: T, H: H, M: M, towers: towers }, look);
  };

  /**
   * Redesign phase 5: Sanctuary's walls dressed as a fortified settlement. On the faces the camera sees (the back
   * wall's and side walls' inner faces, the front wall's outer face) a darker plinth course, a gold trim band under
   * the merlons, buttress pillars with caps every few tiles and element banners in alternate bays; square watchtowers
   * stand on the back and side walls; every round tower flies a pennant; the gatehouse gains merlons on its beam and
   * two lit sconces. All trim is one merged mesh. Godot: a wall-dressing MultiMesh per piece kind.
   */
  World3D.prototype._wallDress = function (w, look) {
    var self = this, S = this.scene, kit = new KitMesh(), T = w.T, H = w.H, extra = [];
    var BAN = this.L.cityStyle ? [this.L.cityStyle.banner, this.L.cityStyle.accent] : ['#1f3b6e', '#c0392b', '#2e7d4f', '#d08a1e', '#5b3f8a'], bi = 0;
    function nearTower(x, z, pad) { return w.towers.some(function (t) { return Math.hypot(t[0] - x, t[1] - z) < t[2] + pad; }); }
    function nearGate(x, z) { return Math.abs(z - w.z1) < 0.3 && Math.abs(x - w.gx) < w.gh + 1.6; }
    // box on a wall face: u along the wall, the face normal (nx, nz) pointing at the viewer
    function faceBox(alongX, u, out, y, len, h, dep, c, nx, nz, faceAt) {
      if (alongX) kit.box(len, h, dep, u, y, faceAt + nz * (dep / 2 + out), c);
      else kit.box(dep, h, len, faceAt + nx * (dep / 2 + out), y, u, c);
    }
    function dress(alongX, a, b, line, nx, nz) {
      var faceAt = line + (alongX ? nz : nx) * T / 2, len = b - a, mid = (a + b) / 2;
      var pos = function (u) { return alongX ? [u, line] : [line, u]; };
      // plinth and trim run the length between towers and the gate
      var segs = [], u0 = a;
      for (var u = a; u <= b + 1e-6; u += 0.25) {
        var q = pos(u), skip = nearTower(q[0], q[1], 0.1) || nearGate(q[0], q[1]);
        if (skip) { if (u - u0 > 0.3) segs.push([u0, u]); u0 = u + 0.25; }
      }
      if (b - u0 > 0.3) segs.push([u0, b]);
      segs.forEach(function (sg) {
        var sl = sg[1] - sg[0], sm = (sg[0] + sg[1]) / 2;
        faceBox(alongX, sm, -0.02, 0.16, sl, 0.32, 0.14, '#cbbd98', nx, nz, faceAt);
        faceBox(alongX, sm, -0.02, H - 0.14, sl, 0.09, 0.08, '#c9a24a', nx, nz, faceAt);
        // buttress pillars at a steady spacing, banners in every other bay
        var n = Math.floor(sl / 3.2);
        for (var i = 0; i <= n; i++) {
          var pu = sg[0] + 0.4 + (sl - 0.8) * (n ? i / n : 0.5), pq = pos(pu);
          if (nearTower(pq[0], pq[1], 0.5)) continue;
          faceBox(alongX, pu, -0.02, (H + 0.1) / 2, 0.4, H + 0.1, 0.2, '#e3d6b6', nx, nz, faceAt);
          faceBox(alongX, pu, -0.02, H + 0.12, 0.5, 0.1, 0.27, '#cbbd98', nx, nz, faceAt);
          if (i < n && i % 2 === 0) {
            var bu = pu + (sl - 0.8) / (n || 1) / 2, c = BAN[bi++ % BAN.length], bq = pos(bu);
            if (nearTower(bq[0], bq[1], 0.6)) continue;
            faceBox(alongX, bu, 0.0, H - 0.26, 0.6, 0.05, 0.05, '#d8b04a', nx, nz, faceAt);    // rod
            faceBox(alongX, bu, 0.02, H - 0.78, 0.48, 0.98, 0.03, c, nx, nz, faceAt);       // cloth
            faceBox(alongX, bu, 0.05, H - 1.2, 0.48, 0.07, 0.02, '#d8b04a', nx, nz, faceAt); // hem
            faceBox(alongX, bu, 0.05, H - 0.7, 0.16, 0.16, 0.02, '#f3e6c8', nx, nz, faceAt); // emblem
          }
        }
      });
    }
    dress(true, w.x0, w.x1, w.z0, 0, 1);      // back wall, inner face
    dress(false, w.z0, w.z1, w.x0, 1, 0);     // west wall, inner face
    dress(false, w.z0, w.z1, w.x1, -1, 0);    // east wall, inner face
    dress(true, w.x0, w.x1, w.z1, 0, 1);      // front wall, outer face (the one the camera sees)
    // square watchtowers on the back wall's quarters and each side wall's middle
    var wt = [[w.x0 + (w.x1 - w.x0) * 0.25, w.z0], [w.x0 + (w.x1 - w.x0) * 0.75, w.z0], [w.x0, (w.z0 + w.z1) / 2], [w.x1, (w.z0 + w.z1) / 2]];
    var roofM = new THREE.MeshLambertMaterial({ color: col(look[1]), flatShading: true });
    wt.forEach(function (t) {
      var x = t[0], z = t[1], TH = H + 1.5;
      kit.box(1.5, TH, 1.5, x, TH / 2, z, look[0]);
      kit.box(1.62, 0.3, 1.62, x, 0.15, z, '#cbbd98');
      kit.box(1.62, 0.1, 1.62, x, TH - 0.05, z, '#c9a24a');
      kit.box(0.12, 0.42, 0.03, x, TH - 0.65, z + 0.765, '#2b2233');       // arrow slits
      kit.box(0.03, 0.42, 0.12, x + 0.765, TH - 0.65, z, '#2b2233');
      kit.box(0.03, 0.42, 0.12, x - 0.765, TH - 0.65, z, '#2b2233');
      [-0.6, 0, 0.6].forEach(function (o) {                               // merlons round the top
        kit.box(0.3, 0.3, 0.3, x + o, TH + 0.15, z + 0.6, look[0]); kit.box(0.3, 0.3, 0.3, x + o, TH + 0.15, z - 0.6, look[0]);
        if (o) { kit.box(0.3, 0.3, 0.3, x + 0.6, TH + 0.15, z + o, look[0]); kit.box(0.3, 0.3, 0.3, x - 0.6, TH + 0.15, z + o, look[0]); }
      });
      var roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.1, 4), roofM);
      roof.rotation.y = Math.PI / 4; roof.position.set(x, TH + 0.85, z); roof.castShadow = true; S.add(roof); extra.push(roof);
      w.towers.push([x, z, 0.9, TH + 1.4]);
      self._solidRect(x - 0.75, z - 0.75, x + 0.75, z + 0.75);
    });
    // a pennant on every tower: pole, flag and a gold finial
    w.towers.forEach(function (t, k) {
      var top = t[3] || (H + 1.0 + 1.3), c = BAN[k % BAN.length];
      kit.box(0.05, 0.9, 0.05, t[0], top + 0.4, t[1], '#5a4632');
      kit.box(0.5, 0.3, 0.02, t[0] + 0.27, top + 0.68, t[1], c);
      kit.box(0.09, 0.09, 0.09, t[0], top + 0.88, t[1], '#d8b04a');
    });
    // gatehouse: an upper storey over the gate beam with arrow slits and merlons, sconces either side of the doors
    var gw = Math.min(w.gh * 2, 3.2) + 0.9, gy = H + 0.55, gz = w.z1;
    // kept low (a gold band and a row of merlons on the beam): a full upper storey hid Bob at the doors
    kit.box(gw + 0.1, 0.08, 0.68, w.gx, gy + 0.04, gz, '#c9a24a');
    for (var m = -2; m <= 2; m++) kit.box(0.3, 0.28, 0.6, w.gx + m * gw / 5, gy + 0.22, gz, look[0]);
    [-1, 1].forEach(function (sd) {
      var sx = w.gx + sd * (gw / 2 + 0.05), sz = gz + 0.32;
      kit.box(0.14, 0.08, 0.3, sx, 1.45, sz, '#3a2a1e');
      kit.box(0.18, 0.14, 0.18, sx, 1.53, sz + 0.12, '#3a2a1e');
      var fl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.12), new THREE.MeshLambertMaterial({ color: col('#ffb347'), emissive: col('#ff8a1e'), emissiveIntensity: 1 }));
      fl.position.set(sx, 1.68, sz + 0.12); S.add(fl); extra.push(fl);
      var l = new THREE.PointLight(col('#ffb347'), 0.8, 4, 1.8); l.position.set(sx, 1.8, sz + 0.4); S.add(l); self.lampLights.push(l);
    });
    var km = new THREE.Mesh(kit.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    km.castShadow = km.receiveShadow = true; S.add(km);
  };

  /**
   * The gatehouse doors in a walled city's front wall: a crenellated beam over the opening with the Siegelings crest
   * and navy-and-gold banners, and two paper leaves that swing outward as Bob walks up from inside. Walking through
   * them leaves the city. Godot: a gatehouse scene with two hinged door Node3Ds and an Area3D trigger.
   */
  World3D.prototype._wallGate = function (def, w, S, palette) {
    if (this.L.cityId && root.CampaignCity) return root.CampaignCity.gate(this, def, w.gate[0] / S, w.y1 / S, w.gate[1] / S);
    var look = WALL_PAPER[palette] || WALL_PAPER.city, gx = w.gate[0] / S, gh = w.gate[1] / S, z1 = w.y1 / S, H = 2.1, self = this;
    var cloth = this.L.cityStyle ? this.L.cityStyle.banner : '#1f3b6e';
    var trimColor = this.L.cityStyle ? this.L.cityStyle.accent : '#d8b04a';
    var gw = Math.min(gh * 2, 3.2), parts = [];   // the doors fill the middle; the wall closes up to them
    var beam = this._paperPiece(new THREE.BoxGeometry(gw + 0.9, 0.55, 0.62), look[0], 'rampart');
    beam.material.emissive = col(look[0]).multiplyScalar(0.25);
    beam.position.set(gx, H + 0.27, z1); this.scene.add(beam); parts.push(beam);
    var crest = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), new THREE.MeshLambertMaterial(this.L.cityId ? { map: this._emblemTex(this.L.cityId) } : { color: col(cloth) }));
    crest.position.set(gx, H + 0.3, z1 + 0.32);
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.37, 20), new THREE.MeshBasicMaterial({ color: col(trimColor) }));
    crest.add(ring); this.scene.add(crest); parts.push(crest);
    [-1, 1].forEach(function (sd) {
      var bn = self._paperPiece(new THREE.BoxGeometry(0.46, 1.0, 0.03), cloth);
      bn.position.set(gx + sd * (gw / 2 + 0.25), H - 0.45, z1 + 0.33); self.scene.add(bn); parts.push(bn);
      var trim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.035), new THREE.MeshBasicMaterial({ color: col(trimColor) }));
      trim.position.y = -0.42; bn.add(trim);
      // wall the gap shut beside the doors
      var fill = gh - gw / 2;
      if (fill > 0.05) {
        var f = self._paperPiece(new THREE.BoxGeometry(fill, H, 0.5), look[0], 'rampart');
        f.material.emissive = col(look[0]).multiplyScalar(0.28);
        f.position.set(gx + sd * (gw / 2 + fill / 2), H / 2, z1); self.scene.add(f); parts.push(f);
        self._solidRect(gx + Math.min(sd * gw / 2, sd * gh), z1 - 0.25, gx + Math.max(sd * gw / 2, sd * gh), z1 + 0.25);
      }
    });
    this._solidRect(gx - gw / 2, z1 + 0.1, gx + gw / 2, z1 + 0.5);   // Bob reaches the doors, never round them
    var door = this._paperDoor(gx, z1, gw, H - 0.1, '#ffd56a', { double: true, from: -1, color: '#9a6434', reach: 2.4 });
    // Collision is whole tiles, so the wall's tile row is solid: the trigger sits on the last free row inside.
    var inZ = Math.floor(z1) - 0.35;
    door.z = inZ;
    var entry = this._register(def, parts, [gx - gh, z1 - 0.3, gx + gh, z1 + 0.3, H + 0.6], [gx, inZ]);
    entry.walkIn = true; entry.door = door;
    return entry;
  };

  /**
   * Redesign phase 5: props that say who lives and works nearby, only on open ground (never a street, walk or door):
   * training dummies and a target beside the arena, a mailbox and a barrel or pot at each home, café tables at the
   * plaza's edge, a merchant cart and supply crates inside the gate, and flag bunting over the boulevard. Trim is one
   * merged mesh; round parts are a few shared-material meshes. Each prop gets a small collision circle.
   */
  World3D.prototype._cityProps = function (gate, actorPts) {
    var self = this, S = this.scene, W = this.mapW, kit = new KitMesh(), used = [], c = this._circus;
    var approaches = this.buildings.filter(function (b) { return b.approachX != null; }).map(function (b) { return [b.approachX, b.approachZ]; });
    function free(x, z, r) {
      if (x < 1 || z < 1 || x > W - 1 || z > self.mapH - 1) return false;
      for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++) {
        var tx = Math.floor(x + dx * r), tz = Math.floor(z + dz * r), i = tz * W + tx, k = self._circTile[i] ? 'plaza' : self.kinds[i];
        if ((k !== 'grass' && k !== 'sand') || self.solid[i]) return false;
      }
      if (self.isBlocked(x, z, r)) return false;
      if (c && Math.hypot(x - c.x, z - c.z) < c.r + r + 0.2) return false;
      var near = function (list, d) { return list.some(function (p) { return Math.hypot(p[0] - x, p[1] - z) < d; }); };
      if (near(approaches, 1.6 + r) || near(actorPts, 1.4 + r) || near(used, 0.9 + r)) return false;
      return !self.trees.some(function (t) { return Math.hypot(t.x - x, t.z - z) < 0.8 + r; });
    }
    function place(cands, r, build, max) {
      var n = 0;
      for (var i = 0; i < cands.length && n < (max || 1); i++) {
        if (!free(cands[i][0], cands[i][1], r)) continue;
        build(cands[i][0], cands[i][1]); used.push(cands[i]); self.circles.push({ x: cands[i][0], z: cands[i][1], r: r }); n++;
      }
      return n;
    }
    var wood = new THREE.MeshLambertMaterial({ color: col('#9a6434'), flatShading: true });
    function cyl(r, h, x, y, z, mat, rotZ) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat);
      if (rotZ) m.rotation.z = Math.PI / 2;
      m.position.set(x, y, z); m.castShadow = true; S.add(m); return m;
    }
    function dummy(x, z) {
      kit.box(0.44, 0.06, 0.44, x, 0.03, z, '#7a5a3a');
      kit.box(0.1, 1.3, 0.1, x, 0.65, z, '#7a5a3a');
      kit.box(0.84, 0.08, 0.08, x, 1.0, z, '#7a5a3a');
      kit.box(0.36, 0.5, 0.3, x, 0.82, z, '#d9b25a');
      kit.box(0.4, 0.06, 0.34, x, 0.62, z, '#8a5a2b');
      kit.box(0.26, 0.26, 0.24, x, 1.27, z, '#e8c97a');
      kit.box(0.2, 0.2, 0.02, x, 0.86, z + 0.16, '#c0392b');
    }
    function target(x, z) {
      kit.box(0.06, 1.1, 0.06, x - 0.3, 0.55, z - 0.1, '#7a5a3a'); kit.box(0.06, 1.1, 0.06, x + 0.3, 0.55, z - 0.1, '#7a5a3a');
      [['#f3e6c8', 0.72], ['#c0392b', 0.56], ['#f3e6c8', 0.38], ['#d8b04a', 0.2]].forEach(function (q, i) { kit.box(q[1], q[1], 0.04, x, 0.95, z + i * 0.012, q[0]); });
    }
    function mailbox(x, z) {
      kit.box(0.08, 0.8, 0.08, x, 0.4, z, '#5a4632');
      kit.box(0.28, 0.24, 0.42, x, 0.9, z, '#1f3b6e');
      kit.box(0.3, 0.05, 0.44, x, 1.04, z, '#d8b04a');
      kit.box(0.03, 0.2, 0.06, x + 0.16, 1.0, z - 0.1, '#c0392b');
    }
    function barrel(x, z) { cyl(0.24, 0.55, x, 0.28, z, wood); kit.box(0.5, 0.04, 0.5, x, 0.45, z, '#3a2a1e'); kit.box(0.5, 0.04, 0.5, x, 0.12, z, '#3a2a1e'); }
    function pot(x, z) {
      cyl(0.22, 0.32, x, 0.16, z, new THREE.MeshLambertMaterial({ color: col('#c98a5a'), flatShading: true }));
      kit.box(0.3, 0.2, 0.3, x, 0.42, z, '#5f9a3e'); kit.box(0.08, 0.08, 0.08, x + 0.08, 0.55, z, '#e8506a'); kit.box(0.08, 0.08, 0.08, x - 0.08, 0.53, z + 0.05, '#ffd04a');
    }
    function cafe(x, z) {
      kit.box(0.08, 0.7, 0.08, x, 0.35, z, '#3a2a1e');
      var top = cyl(0.36, 0.05, x, 0.72, z, new THREE.MeshLambertMaterial({ color: col('#f3e6c8') }));
      kit.box(0.05, 1.7, 0.05, x, 0.85, z, '#5a4632');
      var um = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.4, 8, 1, true), new THREE.MeshLambertMaterial({ color: col('#c0392b'), side: THREE.DoubleSide, flatShading: true }));
      um.position.set(x, 1.85, z); um.castShadow = true; S.add(um);
      [-1, 1].forEach(function (sd) { kit.box(0.28, 0.06, 0.28, x + sd * 0.6, 0.42, z, '#9a6434'); kit.box(0.06, 0.42, 0.06, x + sd * 0.6, 0.21, z, '#3a2a1e'); });
      kit.box(0.1, 0.12, 0.1, x + 0.1, 0.81, z, '#ffffff'); kit.box(0.1, 0.1, 0.1, x - 0.12, 0.8, z + 0.05, '#ffffff');
    }
    function cart(x, z) {
      kit.box(1.3, 0.12, 0.8, x, 0.55, z, '#9a6434');
      kit.box(1.3, 0.25, 0.05, x, 0.72, z + 0.38, '#7a5a3a'); kit.box(1.3, 0.25, 0.05, x, 0.72, z - 0.38, '#7a5a3a');
      kit.box(0.5, 0.35, 0.5, x - 0.3, 0.8, z, '#c49a5a'); kit.box(0.4, 0.3, 0.4, x + 0.3, 0.78, z, '#b5824a');
      kit.box(0.08, 0.08, 0.9, x + 0.95, 0.5, z - 0.2, '#7a5a3a'); kit.box(0.08, 0.08, 0.9, x + 0.95, 0.5, z + 0.2, '#7a5a3a');
      [-0.45, 0.45].forEach(function (o) {
        var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), wood);
        wh.rotation.x = Math.PI / 2; wh.position.set(x - 0.2, 0.32, z + o); wh.castShadow = true; S.add(wh);
      });
    }
    function crates(x, z) {
      kit.box(0.5, 0.5, 0.5, x, 0.25, z, '#c49a5a'); kit.box(0.44, 0.44, 0.44, x + 0.5, 0.22, z + 0.05, '#b5824a');
      kit.box(0.4, 0.4, 0.4, x + 0.15, 0.7, z, '#c49a5a'); kit.box(0.52, 0.04, 0.52, x, 0.5, z, '#8a5a2b');
    }
    function around(x, z, rs, n) { var out = []; rs.forEach(function (r) { for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } }); return out; }

    // training yard beside the arena
    var arena = this._arenaAt;
    if (arena) {
      [-1, 1].forEach(function (sd) {
        var ex = sd < 0 ? arena.x0 - 1.0 : arena.x1 + 1.0, cands = [];
        for (var dz = 0; dz < 6; dz++) for (var dx = 0; dx < 3; dx++) cands.push([ex + sd * dx * 0.7, arena.z1 - 0.5 - dz * 0.8]);
        place(cands, 0.4, dummy, 2);
        place(cands, 0.45, target, sd > 0 ? 1 : 0);
      });
    }
    // homes: a mailbox by the door, and a barrel or a flower pot on the other side
    (this._popOnly || []).concat(this.buildings).forEach(function (b, k) {
      if (!b.parts || b.parts.length < 3 || b.dressed || b.id === 'arena' || b.x0 == null || /^(wall|tower)-/.test(b.id || '')) return;
      if (b.x1 - b.x0 > 7) return;
      var dx = b.approachX != null ? b.approachX : (b.x0 + b.x1) / 2, fz = b.z1;
      [-1, 1].some(function (sd) { return place([[dx + sd * 1.15, fz + 0.45], [dx + sd * 1.6, fz + 0.45]], 0.22, mailbox); });
      place([[b.x0 + 0.4, fz + 0.45], [b.x1 - 0.4, fz + 0.45]], 0.3, k % 2 ? barrel : pot);
    });
    // café tables on the grass at the plaza's edge
    if (c) place(around(c.x, c.z, [c.r + 1.4, c.r + 2.2], 16), 0.75, cafe, 3);
    // a merchant cart and supply crates just inside the gate
    if (gate) {
      var near = [];
      for (var gz = 1.8; gz < 5; gz += 0.6) for (var gxo = 2.4; gxo < 6; gxo += 0.6) near.push([gate.gx - gxo, gate.z1 - gz], [gate.gx + gxo, gate.z1 - gz]);
      place(near, 0.75, cart, 1);
      place(near.slice().reverse(), 0.5, crates, 2);
      place(near, 0.3, barrel, 2);
    }
    // bunting over the boulevard between the plaza and the arena: two poles and a sagging string of paper flags
    if (c) {
      var bz = c.z - c.r - 1.3, xs = [c.x - 2.3, c.x + 2.3];
      for (var t = 0; t < 4 && !(free(xs[0], bz, 0.12) && free(xs[1], bz, 0.12)); t++) bz -= 0.5;
      if (free(xs[0], bz, 0.12) && free(xs[1], bz, 0.12)) {
        xs.forEach(function (x) { kit.box(0.08, 2.9, 0.08, x, 1.45, bz, '#5a4632'); kit.box(0.12, 0.12, 0.12, x, 2.95, bz, '#d8b04a'); self.circles.push({ x: x, z: bz, r: 0.12 }); });
        var cols = ['#c0392b', '#d8b04a', '#1f3b6e', '#2e7d4f', '#f3e6c8'];
        for (var f = 0; f <= 16; f++) {
          var u = f / 16, fx = xs[0] + (xs[1] - xs[0]) * u, fy = 2.8 - Math.sin(u * Math.PI) * 0.35;
          kit.box(0.28, 0.02, 0.02, fx, fy, bz, '#3a2a1e');
          if (f % 2 && f < 16) kit.box(0.16, 0.2, 0.015, fx, fy - 0.12, bz, cols[(f >> 1) % cols.length]);
        }
      }
    }
    var km = new THREE.Mesh(kit.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    km.castShadow = km.receiveShadow = true; S.add(km);
    this._propCount = used.length;
  };

  /** Concentric rings of small sandstone setts for the round plaza. */
  function circusTex(L, rTiles) {
    var N = 1024, c = N / 2, perTile = c / rTiles;
    return srgb(canvasTex(N, N, function (g) {
      var r = rng(404);
      g.fillStyle = L.mortar; g.fillRect(0, 0, N, N);
      for (var rr = perTile * 0.12; rr < c; rr += perTile * 0.2) {
        var w = perTile * 0.17, n = Math.max(6, Math.floor(Math.PI * 2 * rr / (perTile * 0.22))), off = r() * Math.PI;
        for (var i = 0; i < n; i++) {
          var a0 = off + i / n * Math.PI * 2 + 0.012, a1 = off + (i + 1) / n * Math.PI * 2 - 0.012;
          g.fillStyle = pick(r, L.stone);
          g.beginPath(); g.arc(c, c, rr + w / 2, a0, a1); g.arc(c, c, rr - w / 2, a1, a0, true); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.2;
          g.beginPath(); g.arc(c, c, rr + w / 2 - 1, a0, a1); g.stroke();
        }
      }
    }, rTiles > 3 ? 1.5 : 1));   // sized to the biggest it is ever drawn on a phone; at 2x this one sheet cost 21 MB
  }

  /** Flat paper ground; collision remains in the atlas mask and is independent of its art. */
  World3D.prototype._atlasTerrain = function (area, S) {
    var self = this, data = area.atlas, kit = new KitMesh(), pitch = 200 / S;
    var cloth = area.id, rail = this.L.mortar;
    data.grid.forEach(function (row, r) {
      row.split('').forEach(function (code, c) {
        if (code === '#' || code === 'K' || code === 'S') self._solidRect(c*pitch,r*pitch,(c+1)*pitch,(r+1)*pitch,true);
      });
    });
    var sheet = document.createElement('canvas'); sheet.width = sheet.height = 1024;   // broad washes only: no need for the 1920 it used to be
    root.CampaignAdventureMap.paintAtlasGround(sheet.getContext('2d'),data,cloth,1024);
    var paint = new THREE.CanvasTexture(sheet);
    if (this._soft) {
      // The soft ground reads the sheet with the same bent grid as its other layers, so painted land has no ruled edge.
      paint.flipY = false; paint.premultiplyAlpha = true;
      root.CampaignWorldGround.sheet(this._soft, paint);
    } else {
      var ground = new THREE.Mesh(new THREE.PlaneGeometry(area.width/S,area.height/S),
        new THREE.MeshLambertMaterial({map:srgb(paint),alphaTest:.4}));
      ground.name='atlas-flat-ground'; ground.rotation.x=-Math.PI/2;
      ground.position.set(area.width/S/2,.007,area.height/S/2);
      ground.receiveShadow=true; this.scene.add(ground);
    }
    data.bridges.forEach(function (p) {
      var r=p[0], c=p[1], x=(c+.5)*pitch,z=(r+.5)*pitch;
      var east=data.grid[r][c+1]&&!/[#KS]/.test(data.grid[r][c+1]);
      var west=data.grid[r][c-1]&&!/[#KS]/.test(data.grid[r][c-1]);
      var cross=!!(east&&west), wood=cloth==='ice'?'#a28365':'#bc985d';
      for (var b=-5;b<=5;b++) {
        kit.box(cross?.17:2.35,.065,cross?2.35:.17,x+(cross?b*.19:0),.035,z+(cross?0:b*.19),b%3?wood:'#d5b487');
      }
      [-1,1].forEach(function (d) {
        if (cross) kit.box(2.3,.22,.10,x,.13,z+d*1.22,rail);
        else kit.box(.10,.22,2.3,x+d*1.22,.13,z,rail);
      });
    });
    var mesh = new THREE.Mesh(kit.geometry(),new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true}));
    mesh.name='atlas-bridge-props';
    mesh.castShadow=mesh.receiveShadow=true; this.scene.add(mesh);
  };

  /**
   * Last of all, the ground between a town's streets opens. Everything above was laid out against the shut plan (stalls,
   * planting and lamps look for ground no street needs), so what they stand on is known by now and only that stays solid.
   */
  World3D.prototype._openTown = function (area, S) {
    var self = this, W = this.mapW, pitch = 200 / S, scape = root.CampaignCityScape;
    area.atlas.open.forEach(function (key) {
      var rc = key.split(','), r = +rc[0] * pitch, c = +rc[1] * pitch;
      for (var z = r; z < r + pitch; z++) for (var x = c; x < c + pitch; x++) self.solid[z * W + x] = self.built[z * W + x];
    });
    (this._cityUsed || []).forEach(function (u) { self.circles.push({ x: u[0], z: u[1], r: u[2] * 0.85 }); });
    scape.hedges(this, area.atlas.edges, S, area.id); scape.decks(this, area.atlas.decks, S);
    // Two more about the high street besides the passers-by Bob can talk to (CampaignSpots.townLife). They only stroll.
    var way = area.atlas.avenue, folk = [];
    for (var i = 1; i < way.length && folk.length < 2; i++) {
      var x = (way[i - 1][0] + way[i][0]) / 2 / S + (i % 2 ? 1.3 : -1.3), z = (way[i - 1][1] + way[i][1]) / 2 / S;
      if (!this.isBlocked(x, z)) folk.push({ id: 'stroller-' + i, x: x, z: z, quiet: true });
    }
    if (folk.length) this._travelers(folk);
  };

  /** The whole of the place an actor's door belongs to: its building where it has one, else its own footprint. */
  World3D.prototype.placeOf = function (id) {
    var door = this.buildings.filter(function (b) { return b.id === id; })[0];
    if (!door || door.host !== undefined) return door && (door.host || door);
    var x = door.cx, z = door.z0 - 0.4;
    door.host = (this._popOnly || []).filter(function (b) { return b.parts.length && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 + 0.3; })[0] || null;
    return door.host || door;
  };

  /** Visual landmarks reuse the existing house / cut-paper mesh kit without promising unbuilt quest interactions. */
  World3D.prototype._atlasSetpiece = function (p, S, theme) {
    var x=p.x/S, z=p.y/S, token=p.token, self=this, style=this.L.cityStyle;
    if ('TUMX'.indexOf(token)>=0 || (token==='B'&&style.fountain==='forge')) {
      // Build in the corners of the marker cell; keep all four possible road exits open.
      var n=token==='T'||token==='U'?2:1;
      for (var i=0;i<n;i++) {
        // Collision is by whole tiles and the cell is five across: a pair of small houses on its two corner tiles leaves
        // the three between them, and the cross street below them, to walk (two wide ones left a single tile, on the avenue itself in most towns).
        var dx=i===0?-2.47:1.52;
        this._house({id:'atlas-'+token+'-'+i,x:x+dx,z:z-2.47,w:.95,d:.95,wallH:1.6,theme:theme});
        this._popOnly.push(this.buildings.pop());
      }
      return;
    }
    var C=root.CampaignCity, id=this.L.cityId;
    if (C && token!=='K' && token!=='S') {
      var P=new C.Card();
      if (token==='B') { C.burrow(P,id,x+1.63,z-1.4); this._solidRect(x+1.0,z-2,x+2.5,z-.89); } else C.waypoint(P,id,x+1.45,z-1.72);   // on the tile row clear of the street through the cell
      P.mesh(this.scene).name='town-stop'; return;
    }
    var kit=new KitMesh();
    if (token==='K'||token==='S') {
      [-1,1].forEach(function (side) {
        var isSide=style.outer||style.fountain==='forge'||style.fountain==='sail'||token==='S';
        kit.box(.34,1.77,.34,x+(isSide?0:side*1.12),.89,z+(isSide?side*1.12:0),style.banner);
        kit.box(.45,.10,.45,x+(isSide?0:side*1.12),1.8,z+(isSide?side*1.12:0),style.accent);
      });
      var along=style.outer||style.fountain==='forge'||style.fountain==='sail'||token==='S';
      kit.box(along?.22:2.45,.14,along?2.45:.22,x,1.03,z,style.accent);
      kit.box(along?.30:2.45,.18,along?2.45:.30,x,.40,z,style.banner);
    } else if (token==='B') {
      // Small cliff entrance tucked off the trail; build no collision on the centerline.
      var dx=1.63,dz=-1.4;
      kit.box(1.60,1.54,1.28,x+dx,.77,z+dz,'#665d54');
      kit.box(.83,1.09,.05,x+dx,.55,z+dz+.66,'#17171a');
      kit.box(1.65,.26,1.46,x+dx,1.61,z+dz,style.accent);
      this._solidRect(x+1.0,z-2,x+2.5,z-.89);
    } else {
      // The local skill, replay trial and side-quest pins have a visual waypoint; no shop or battle is invented.
      kit.box(.46,.68,.39,x+1.45,.34,z-1.30,style.banner);
      kit.box(.64,.12,.55,x+1.45,.70,z-1.30,style.accent);
    }
    var m=new THREE.Mesh(kit.geometry(),new THREE.MeshLambertMaterial({vertexColors:true}));
    m.castShadow=m.receiveShadow=true; self.scene.add(m);
  };

  /** A realm's emblem as a texture (campaign-emblems.js), shared by everything in the scene that carries it. */
  World3D.prototype._emblemTex = function (id) {
    var held = this._emblems && this._emblems.scene === this.scene ? this._emblems : (this._emblems = { scene: this.scene, tex: {} });
    return held.tex[id] || (held.tex[id] = srgb(canvasTex(128, 128, function (g) { root.CampaignEmblems.paint(g, 64, 64, 63, id); })));
  };

  /** The realm's emblem standing up on a thick card disc: over the arena gate and the temple door. */
  World3D.prototype._emblemDisc = function (x, y, z, r, parts) {
    var rim = this._paperPiece(new THREE.CylinderGeometry(r * 1.1, r * 1.1, 0.12, 28), '#f3e6c8'), face = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshLambertMaterial({ map: this._emblemTex(this.L.cityId) }));
    rim.rotation.x = Math.PI / 2; rim.position.set(x, y, z - 0.07); face.position.set(x, y, z);
    rim.castShadow = true; face.name = 'emblem-disc'; this.scene.add(rim, face); parts.push(rim, face);
  };

  World3D.prototype._atlasCrest = function (x, z, id) {
    var tex=this._emblemTex(id);
    var m=new THREE.Mesh(new THREE.CircleGeometry(1.40,48),new THREE.MeshLambertMaterial({map:tex}));
    m.name='atlas-crest-'+id; m.rotation.x=-Math.PI/2; m.position.set(x,.039,z); m.receiveShadow=true;
    this.scene.add(m);
  };

  /** A low, walkable paper inlay around a core city's existing fountain. */
  World3D.prototype._cityMedallion = function (x, z) {
    var L = this.L, S = this.scene, style = L.cityStyle, r = 1.84;
    var disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshLambertMaterial({ map: circusTex(L, r) }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.018, z); disc.receiveShadow = true; S.add(disc);
    [0.77, 0.94].forEach(function (f, i) {
      var outer = r * f, ring = new THREE.Mesh(new THREE.RingGeometry(outer - 0.055, outer, i ? 48 : style.crest, 1),
        new THREE.MeshLambertMaterial({ color: col(i ? style.banner : style.accent) }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.024, z); ring.receiveShadow = true; S.add(ring);
    });
  };

  /**
   * Sanctuary's round plaza (redesign phase 4): a paved disc of concentric setts with a layered card curb and a gold
   * trim ring (both broken where streets run in), the crest laid large around the central fountain, planters with
   * flowers on its southern diagonals and two benches facing the fountain. Godot: a CSG disc + a curb Path3D.
   */
  World3D.prototype._roundPlaza = function () {
    var c = this._circus, S = this.scene, L = this.L, self = this, W = this.mapW;
    var disc = new THREE.Mesh(new THREE.CircleGeometry(c.r, 72), new THREE.MeshLambertMaterial({ map: circusTex(L, c.r) }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(c.x, 0.018, c.z); disc.receiveShadow = true; S.add(disc);
    // the curb and trim run only where the plaza meets grass, not across the streets that enter it
    // what the ground is under the disc's edge (the street or grass it was before the plaza claimed it)
    function paved(a, d) {
      var tx = Math.floor(c.x + Math.cos(a) * d), tz = Math.floor(c.z + Math.sin(a) * d), i = tz * W + tx;
      var k = self._circTile[i] || self.kinds[i];
      return k === 'plaza' || k === 'walk';
    }
    function street(a, d) { return paved(a, d); }
    var n = 160, seg = Math.PI * 2 * c.r / n * 1.04, curbs = [], trims = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (var i = 0; i < n; i++) {
      var a = (i + 0.5) / n * Math.PI * 2;
      if (street(a, c.r + 0.4) || street(a, c.r + 0.9)) continue;
      curbs.push(a);
      trims.push(a);
    }
    function ring(list, rad, geo, mat, y) {
      if (!list.length) return;
      var im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(function (a, k) {
        q.setFromAxisAngle(V3(0, 1, 0), -a + Math.PI / 2);
        m4.compose(V3(c.x + Math.cos(a) * rad, y, c.z + Math.sin(a) * rad), q, V3(1, 1, 1));
        im.setMatrixAt(k, m4);
      });
      im.receiveShadow = true; im.castShadow = true; S.add(im);
    }
    ring(curbs, c.r - 0.05, new THREE.BoxGeometry(seg, 0.1, 0.12), new THREE.MeshLambertMaterial({ color: col('#f3e6c8') }), 0.05);
    ring(trims, c.r - 0.3, new THREE.BoxGeometry(seg * 0.94, 0.012, 0.08), new THREE.MeshLambertMaterial({ color: col('#c9a24a') }), 0.026);
    // the city crest, laid large around the fountain (its basin covers the centre boss)
    this._crest(c.x, c.z, 2);
    // planters on the southern diagonals, benches east and west facing the fountain
    var kit = new KitMesh(), rr = rng(909);
    [[-2.4, 2.4], [2.4, 2.4]].forEach(function (o) {
      var px = c.x + o[0], pz = c.z + o[1];
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.44, 0.42, 16), new THREE.MeshLambertMaterial({ color: col('#c98a5a'), flatShading: true }));
      pot.position.set(px, 0.21, pz); pot.castShadow = pot.receiveShadow = true; S.add(pot);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 20), new THREE.MeshLambertMaterial({ color: col('#f3e6c8') }));
      rim.rotation.x = Math.PI / 2; rim.position.set(px, 0.43, pz); S.add(rim);
      var shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), new THREE.MeshLambertMaterial({ color: col('#5f9a3e'), flatShading: true }));
      shrub.position.set(px, 0.68, pz); shrub.castShadow = true; S.add(shrub);
      for (var f = 0; f < 9; f++) {
        var fa = f / 9 * Math.PI * 2;
        kit.box(0.08, 0.08, 0.08, px + Math.cos(fa) * 0.36, 0.48, pz + Math.sin(fa) * 0.36, ['#e8506a', '#ffd04a', '#f4f0ff', '#ff8a3a', '#c86ae8'][Math.floor(rr() * 5)]);
      }
      self.circles.push({ x: px, z: pz, r: 0.5 });
    });
    [-1, 1].forEach(function (sd) {
      // where a street crosses the circus east to west, the benches stand on the northern diagonals, out of its way
      var bx = c.x + sd * (c.cross ? 2.75 : 3.35), bz = c.z + (c.cross ? -2.6 : 0.3);
      kit.box(0.42, 0.07, 1.3, bx, 0.42, bz, '#a8743e');                    // seat
      kit.box(0.07, 0.42, 1.3, bx + sd * 0.2, 0.68, bz, '#a8743e');         // back, away from the fountain
      [-0.5, 0.5].forEach(function (o) { kit.box(0.36, 0.4, 0.07, bx, 0.2, bz + o, '#5a4632'); });
      self.circles.push({ x: bx, z: bz - 0.4, r: 0.3 }, { x: bx, z: bz + 0.4, r: 0.3 });
    });
    var km = new THREE.Mesh(kit.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    km.castShadow = km.receiveShadow = true; S.add(km);
  };

  /** The Siegelings compass crest inlaid in the boulevard: a navy disc, gold rings and an eight-point star of card. */
  World3D.prototype._crest = function (x, z, scale) {
    var g = new THREE.Group(), self = this;
    g.position.set(x, scale ? 0.03 : 0, z); if (scale) g.scale.set(scale, 1, scale); this.scene.add(g);
    function flat(geo, color, y) {
      var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col(color) }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; g.add(m); return m;
    }
    flat(new THREE.CircleGeometry(1.55, 40), '#f3e6c8', 0.012);
    flat(new THREE.CircleGeometry(1.4, 40), '#1f3b6e', 0.016);
    flat(new THREE.RingGeometry(1.18, 1.3, 40), '#d8b04a', 0.02);
    var star = new THREE.Shape();
    for (var i = 0; i < 16; i++) {
      var a = i / 16 * Math.PI * 2, r = i % 4 === 0 ? 1.12 : i % 2 === 0 ? 0.62 : 0.22;
      if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r); else star.moveTo(0, r);
    }
    star.closePath();
    flat(new THREE.ShapeGeometry(star), '#e8c766', 0.024);
    flat(new THREE.CircleGeometry(0.16, 16), '#fff3cf', 0.028);
  };

  /** Obelisk waystone with a floating element crystal and a glowing rune ring. */
  World3D.prototype._obelisk = function (def) {
    var S = this.scene, L = this.L, parts = [];
    var x = def.x, z = def.z, glow = def.glow || '#9ad8ff', H = def.h || 2.2;
    var base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 1), new THREE.MeshLambertMaterial({ color: col(L.mortar) }));
    base.position.set(x, 0.15, z);
    base.castShadow = base.receiveShadow = true;
    S.add(base);
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, H, 4), new THREE.MeshLambertMaterial({ map: srgb(brickTex(L, 8, Math.round(H * PX), hash(def.id), true)) }));
    shaft.rotation.y = Math.PI / 4;
    shaft.position.set(x, 0.3 + H / 2, z);
    shaft.castShadow = true;
    S.add(shaft);
    var tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 4), new THREE.MeshLambertMaterial({ color: col('#e8c060'), emissive: col('#a87a20'), emissiveIntensity: 0.4 }));
    tip.rotation.y = Math.PI / 4;
    tip.position.set(x, 0.3 + H + 0.17, z);
    S.add(tip);
    var crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), new THREE.MeshLambertMaterial({ color: col(glow), emissive: col(glow), emissiveIntensity: 0.4 }));
    crystal.position.set(x, 0.3 + H + 0.75, z);
    crystal.castShadow = true;
    S.add(crystal);
    var rune = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.76, 24), new THREE.MeshBasicMaterial({ color: col(glow), transparent: true, opacity: 0.7, depthWrite: false }));
    rune.rotation.x = -Math.PI / 2;
    rune.position.set(x, 0.035, z);
    S.add(rune);
    var light = new THREE.PointLight(col(glow), 0.9, 5, 1.8);
    light.position.set(x, 0.3 + H + 0.6, z);
    S.add(light);
    this.crystals.push({ mesh: crystal, y: crystal.position.y, rune: rune, phase: this.rnd() * 6.28 });
    parts.push(base, shaft, tip, crystal);
    this.circles.push({ x: x, z: z, r: 0.55 });
    return this._register(def, parts, [x - 0.5, z - 0.5, x + 0.5, z + 0.5, H + 1.2], [x, z + 1.0]);
  };

  // ------------------------------------------------------------------ paper pop-up towns
  /*
   * Pop-up-book towns for the open world's locations: a cut-out cardstock mat with flat paper houses, a landmark tower,
   * paper trees and a flag, inked at every fold. They lie flat until the player comes near, then spring up one piece at
   * a time. Godot: Node3D scenes with a toon/unshaded paper material + outline shader; the pop is a Tween on scale.y.
   */
  var PAPER_INK = '#2b2233';
  var PAPER_THEMES = {
    ice:    { wall: '#eef6fa', roof: '#6fa8d0', mat: '#d3e9f0', leaf: '#cfe8ee', land: 'spire', glow: '#9ad8ff' },
    wind:   { wall: '#f6f0de', roof: '#5faa84', mat: '#cfe4b6', leaf: '#7dbd62', land: 'mill', glow: '#a8f0c8' },
    fire:   { wall: '#f3d6b4', roof: '#d9552e', mat: '#ebc78e', leaf: '#e0803a', land: 'ziggurat', glow: '#ffb06a' },
    earth:  { wall: '#e8d9ac', roof: '#5f9a3a', mat: '#bddb8c', leaf: '#4f9a36', land: 'dome', glow: '#9cff9c' },
    city:   { wall: '#f4e8cc', roof: '#c0563a', mat: '#e8d8aa', leaf: '#6aa84f', land: 'dome', glow: '#a8b4ff' },
    caravan:{ wall: '#f4e8cc', roof: '#d9a23a', mat: '#e8d3a0', leaf: '#6aa84f', land: 'tents', glow: '#ffe08a' }
  };

  World3D.prototype._paperTex = function (kind) {
    this._paperTexes = this._paperTexes || {};
    if (this._paperTexes[kind]) return this._paperTexes[kind];
    var t = canvasTex(64, 64, function (g, w, h) {
      var r = rng(hash('paper-' + kind)), i;
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      for (i = 0; i < 240; i++) { g.fillStyle = 'rgba(110,90,60,' + (0.04 + r() * 0.07).toFixed(2) + ')'; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 2), 1); }
      if (kind === 'wall') {
        [[10, 20], [40, 20]].forEach(function (q) {
          g.fillStyle = '#2b2233'; g.fillRect(q[0] - 1, q[1] - 1, 14, 18);
          g.fillStyle = '#ffd98a'; g.fillRect(q[0], q[1], 12, 16);
          g.fillStyle = '#2b2233'; g.fillRect(q[0] + 5, q[1], 2, 16); g.fillRect(q[0], q[1] + 7, 12, 2);
        });
      } else if (kind === 'rampart') {
        // Paper stone courses: two staggered rows of blocks per tile, pencilled in.
        g.fillStyle = 'rgba(60,45,40,.22)';
        g.fillRect(0, 0, w, 1); g.fillRect(0, h / 2, w, 1);
        g.fillRect(w / 2, 0, 1, h / 2); g.fillRect(0, h / 2, 1, h / 2);
      } else if (kind === 'stones') {
        // Redesign phase 5: three courses of staggered, slightly varied cut stones per tile, mortar pencilled in.
        var ch = h / 3;
        for (var row = 0; row < 3; row++) {
          var xs = row % 2 ? -10 : 0;
          while (xs < w) {
            var bw = 14 + Math.floor(r() * 10), sh = 0.86 + r() * 0.14;
            g.fillStyle = 'rgb(' + Math.round(255 * sh) + ',' + Math.round(250 * sh) + ',' + Math.round(240 * sh) + ')';
            g.fillRect(xs + 1, row * ch + 1, bw - 1, ch - 1);
            g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(xs + 1, row * ch + 1, bw - 1, 1);
            g.fillStyle = 'rgba(60,45,40,.35)'; g.fillRect(xs, row * ch, 1, ch);
            xs += bw;
          }
          g.fillStyle = 'rgba(60,45,40,.35)'; g.fillRect(0, Math.floor(row * ch), w, 1);
        }
      } else if (kind === 'roof') {
        g.fillStyle = 'rgba(0,0,0,.14)';
        for (i = 6; i < h; i += 8) g.fillRect(0, i, w, 1);
        for (i = 0; i < 8; i++) for (var j = 0; j < 8; j++) if ((i + j) % 2) g.fillRect(i * 8, j * 8 - 7, 1, 7);
      }
    });
    t.userData.shared = true;
    if (kind === 'rampart' || kind === 'stones') { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    this._paperTexes[kind] = t;
    return t;
  };

  /** One inked paper piece: flat-shaded cardstock with dark fold lines. */
  World3D.prototype._paperPiece = function (geo, color, texKind) {
    var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col(color), map: texKind ? this._paperTex(texKind) : null, flatShading: true }));
    m.castShadow = m.receiveShadow = true;
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), new THREE.LineBasicMaterial({ color: col(PAPER_INK) })));
    return m;
  };

  World3D.prototype._challengerTex = function (id) {
    return this._atlasBag('/img/sprites/challengers/' + id + '/atlas.webp?v=1');
  };

  // The unnamed townsfolk sprite sets (challengers/<id>/atlas.webp), for anyone who is not a named character.
  var TOWNSFOLK = ['road-courier', 'hill-shepherd', 'orchard-keeper', 'trail-scout', 'retired-ferryman', 'lantern-squire',
    'ferry-captain', 'gale-squire', 'forge-squire', 'veteran-duelist'];
  // Shopkeepers by name: the townsfolk set that suits each trade.
  var KEEPER_SPRITE = { Mira: 'orchard-keeper', 'Smith Rowan': 'forge-squire', 'Scout Iona': 'trail-scout' };

  /** Road villagers use the same reusable atlas catalog, while keeping their dialogue and wander paths. */
  World3D.prototype._travelers = function (list) {
    var self = this;
    if (!this.bubbleTex) {
      this.bubbleTex = canvasTex(32, 32, function (g) {
        g.fillStyle = '#2b2233'; g.beginPath(); g.arc(16, 13, 12, 0, 6.3); g.fill(); g.fillRect(10, 20, 6, 8);
        g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(16, 13, 10, 0, 6.3); g.fill(); g.fillRect(11, 19, 5, 8);
        g.fillStyle = '#2b2233'; [10, 16, 22].forEach(function (dx) { g.fillRect(dx - 1, 12, 3, 3); });
      });
      this.bubbleTex.userData.shared = true;
    }
    list.forEach(function (v, i) {
      var a = self._actorMesh(1.28, 1.6, true);
      // Every traveller wears one of the townsfolk atlases (never a recoloured Bob); v.tex supplies another set (raiders).
      var tex = v.tex || self._challengerTex(v.sprite || TOWNSFOLK[i % TOWNSFOLK.length]);
      self._setActorTex(a, tex['down-idle']);
      a.mesh.position.set(v.x, 0, v.z); a.shadow.position.set(v.x, 0.012, v.z);
      var bubble = null;
      if (!v.quiet) {
        bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: self.bubbleTex, transparent: true, depthWrite: false }));
        bubble.scale.set(0.55, 0.55, 1); bubble.position.set(v.x, 1.95, v.z); self.scene.add(bubble);
      }
      self.npcs.push({
        kind: 'knight', knightId: v.id, a: a, tex: tex, bubble: bubble,
        hx: v.x, hz: v.z, x: v.x, z: v.z, tx: v.x, tz: v.z,
        wait: 0.5 + self.rnd() * 3, dir: 'down', moving: false, phase: self.rnd() * 1000, r: v.stationary ? 0 : 2.2
      });
    });
  };

  World3D.prototype._tint = function (c, amt) { return '#' + col(c).lerp(col('#ffffff'), amt).getHexString(); };

  /** Per frame: springs folded pieces up when the player is near; spins sails and ripples flags. */
  World3D.prototype._paperUpdate = function (px, pz, now) {
    var see = root.CampaignCityScape && root.CampaignCityScape.SEE, soon = see && root.CampaignCityScape.SOON, slice = performance.now() + 3, first = !this._popups;   // the scene's first frame shows whatever stands there at once
    this._popups = true;
    // Cut a few milliseconds a frame on the way there, nearest first, so it is ready when it comes into sight and Bob never waits for it.
    var next = null, gap = soon;
    if (!first) this.popups.forEach(function (pu) { var far = pu.make && !pu.ready ? Math.hypot(px - pu.x, pz - pu.z) : Infinity; if (far < gap) { gap = far; next = pu; } });
    if (next) next.ready = next.make.prepare(slice);
    this.popups.forEach(function (pu) {
      if (pu.done) return;
      if (pu.make) {
        var far = Math.hypot(px - pu.x, pz - pu.z);
        if (far < see && (pu.ready || first || far < pu.reach + 4)) { pu.make.build(); pu.make = null; }
      }
      if (pu.t0 < 0 && Math.hypot(px - pu.x, pz - pu.z) < pu.reach) pu.t0 = now;
      if (pu.t0 < 0) return;
      var fin = true;
      pu.pieces.forEach(function (pc) {
        var k = Math.max(0, Math.min(1, (now - pu.t0 - pc.delay) / 520));
        // springy overshoot, like a pop-up page unfolding
        var e = k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 9);
        pc.g.scale.y = Math.max(0.02, e);
        if (k < 1) fin = false;
      });
      if (fin) pu.done = true;
    });
    if (this._still) return;   // reduced motion
    this.paperSpin.forEach(function (sp) {
      if (sp.axis === 'z') sp.mesh.rotation.z = now * sp.speed;
      else sp.mesh.rotation.y = Math.sin(now / 420 + sp.mesh.id) * sp.sway;
    });
  };

  // ------------------------------------------------------------------ props
  World3D.prototype._lamp = function (x, z, color) {
    var S = this.scene, L = this.L;
    color = color || '#ffc46a';
    var pole = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.9, 0.09), new THREE.MeshLambertMaterial({ color: col('#2c2622') }));
    pole.position.set(x, 0.95, z);
    pole.castShadow = true;
    S.add(pole);
    var lan = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), new THREE.MeshBasicMaterial({ color: col(color).lerp(col('#ffffff'), 0.12) }));
    lan.position.set(x, 2.05, z);
    S.add(lan);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 4), new THREE.MeshLambertMaterial({ color: col('#2c2622') }));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(x, 2.28, z);
    S.add(cap);
    if (!this.haloTex) {
      this.haloTex = canvasTex(32, 32, function (g) {
        var r = g.createRadialGradient(16, 16, 1, 16, 16, 16);
        r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, 32, 32);
      });
      this.haloTex.minFilter = this.haloTex.magFilter = THREE.LinearFilter;
      this.haloTex.userData.shared = true;
    }
    var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.haloTex, color: col(color), transparent: true, opacity: 0.12 + L.night * 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(x, 2.05, z);
    halo.scale.set(1.05, 1.05, 1);
    S.add(halo);
    // Lights are pooled (see _lightPool): dozens of real point lights would make every lit pixel pay for all of them.
    this.lampSpots.push({ x: x, y: 1.95, z: z, color: color, i: L.lampI, d: 6 });
    this.circles.push({ x: x, z: z, r: 0.12 });
  };

  /** Landmark variants fit inside the existing fountain's collision circle. Nothing obstructs the street. */
  World3D.prototype._cityFountain = function (x, z) {
    var self = this, style = this.L.cityStyle, S = this.scene, accent = style.accent, banner = style.banner, parts = [];
    function piece(geo, color, dx, y, dz) {
      var m = self._paperPiece(geo, color);
      m.position.set(x + dx, y, z + dz); m.castShadow = m.receiveShadow = true;
      S.add(m); parts.push(m); return m;
    }
    piece(new THREE.CylinderGeometry(1.23, 1.35, 0.42, 16), this.L.stone[1], 0, 0.21, 0);
    piece(new THREE.CylinderGeometry(1.25, 1.25, 0.065, 16), accent, 0, 0.44, 0);
    piece(new THREE.CylinderGeometry(1.06, 1.06, 0.04, 16), banner, 0, 0.49, 0);
    if (style.fountain === 'forge') {
      // Emberfall: layered hearth with a stylized folded flame.
      piece(new THREE.CylinderGeometry(0.64, 0.35, 0.58, 8), '#513534', 0, 0.79, 0);
      for (var i = -1; i <= 1; i++) {
        var flame = piece(new THREE.OctahedronGeometry(0.36), i ? '#e46c36' : accent, i * 0.27, i ? 1.12 : 1.34, 0);
        flame.scale.set(0.72, i ? 1.55 : 2.15, 0.62); flame.rotation.z = -i * 0.33;
      }
    } else if (style.fountain === 'crystal') {
      // Frostveil: three pale, faceted paper shards over a frozen basin.
      [-1, 0, 1].forEach(function (i) {
        var crystal = piece(new THREE.OctahedronGeometry(0.43), i ? '#79b9d8' : '#d4f1fa', i * 0.41, i ? 0.93 : 1.25, 0);
        crystal.scale.set(0.93, i ? 1.52 : 2.36, 0.93); crystal.rotation.z = -i * 0.26;
      });
    } else if (style.fountain === 'grove') {
      // Rootwild: an inset planter with a card-cut sapling and layered roots.
      piece(new THREE.CylinderGeometry(0.92, 0.72, 0.12, 10), '#7a5e40', 0, 0.53, 0);
      piece(new THREE.CylinderGeometry(0.14, 0.25, 0.95, 7), '#765433', 0, 0.99, 0);
      for (var j = 0; j < 4; j++) {
        var a = j * Math.PI / 2;
        var rootPart = piece(new THREE.BoxGeometry(0.13, 0.14, 0.7), '#96704a', Math.cos(a) * 0.39, 0.57, Math.sin(a) * 0.39);
        rootPart.rotation.y = Math.PI / 2 - a;
      }
      piece(new THREE.IcosahedronGeometry(0.64, 0), '#87a653', 0, 1.65, 0);
    } else if (style.fountain === 'conch') {
      // Tideglass: a coral-lipped conch lying on a shallow tide basin, with two curls of folded spray.
      var shell = piece(new THREE.ConeGeometry(0.5, 1.45, 9), '#f4dfc9', 0.12, 0.95, 0);
      shell.rotation.z = -1.2;
      var lip = piece(new THREE.SphereGeometry(0.42, 10, 8), accent, -0.42, 0.86, 0);
      lip.scale.set(0.55, 0.95, 0.9);
      [-1, 1].forEach(function (sd) {
        var spray = piece(new THREE.OctahedronGeometry(0.22), '#cfeff2', -0.5, 1.32 + (sd + 1) * 0.12, sd * 0.28);
        spray.scale.set(0.6, 1.5, 0.6); spray.rotation.x = sd * 0.4;
      });
    } else if (style.fountain === 'gear') {
      // Ironhold: an upright gunmetal gear on a copper axle stand.
      piece(new THREE.BoxGeometry(0.34, 0.9, 0.34), '#5d6466', 0, 0.9, 0);
      var wheel = piece(new THREE.CylinderGeometry(0.58, 0.58, 0.2, 16), banner, 0, 1.55, 0);
      wheel.rotation.x = Math.PI / 2;
      for (var t = 0; t < 8; t++) {
        var ta = t * Math.PI / 4, tooth = piece(new THREE.BoxGeometry(0.2, 0.24, 0.2), banner, Math.cos(ta) * 0.68, 1.55 + Math.sin(ta) * 0.68, 0);
        tooth.rotation.z = ta;
      }
      var hub = piece(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10), accent, 0, 1.55, 0);
      hub.rotation.x = Math.PI / 2;
    } else if (style.fountain === 'relay') {
      // Stormspire: a brass relay mast with three collector rings and a folded bolt on top.
      piece(new THREE.CylinderGeometry(0.08, 0.15, 1.9, 8), '#6f6f86', 0, 1.4, 0);
      [0.34, 0.27, 0.2].forEach(function (rr, ri) {
        piece(new THREE.CylinderGeometry(rr, rr, 0.06, 14), accent, 0, 1.05 + ri * 0.42, 0);
      });
      var bolt = piece(new THREE.OctahedronGeometry(0.3), accent, 0, 2.55, 0);
      bolt.scale.set(0.5, 1.4, 0.35); bolt.rotation.z = 0.3;
    } else if (style.fountain === 'fen') {
      // Venomfen: a cluster of plum fen caps with jade spots over the basin.
      [[0, 0, 1.1, 0.5], [-0.42, 0.18, 0.78, 0.36], [0.4, -0.12, 0.86, 0.38]].forEach(function (m) {
        piece(new THREE.CylinderGeometry(0.09, 0.13, m[2] - 0.5, 7), '#efe6ce', m[0], 0.5 + (m[2] - 0.5) / 2, m[1]);
        piece(new THREE.ConeGeometry(m[3], m[3] * 0.62, 10), banner, m[0], m[2] + 0.05, m[1]);
        piece(new THREE.SphereGeometry(m[3] * 0.18, 6, 5), accent, m[0] + m[3] * 0.35, m[2] + 0.02, m[1] + m[3] * 0.2);
      });
    } else if (style.fountain === 'sunrise') {
      // Dawnhaven: a sun of folded card rising out of the basin.
      var disc = piece(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 20), accent, 0, 1.12, 0); disc.rotation.x = Math.PI / 2;
      var core = piece(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 20), '#fff3c8', 0, 1.12, 0); core.rotation.x = Math.PI / 2;
      disc.material.emissive = col(accent); disc.material.emissiveIntensity = 0.55; core.material.emissive = col('#ffe9a8'); core.material.emissiveIntensity = 0.6;   // its face is turned from the sun
      for (var ry = 0; ry < 9; ry++) {
        var ra = ry / 8 * Math.PI, ray = piece(new THREE.ConeGeometry(0.13, ry % 2 ? 0.38 : 0.62, 4), ry % 2 ? '#e7a63c' : accent, Math.cos(ra) * 0.92, 1.12 + Math.sin(ra) * 0.92, 0);
        ray.rotation.z = ra - Math.PI / 2;
      }
    } else if (style.fountain === 'lantern') {
      // Gloamwood: a flat-crowned lantern tree, always lit.
      piece(new THREE.CylinderGeometry(0.12, 0.26, 1.7, 7), '#46345e', 0, 1.3, 0);
      piece(new THREE.CylinderGeometry(1.05, 0.9, 0.14, 9), style.roof[0], 0, 2.1, 0);
      piece(new THREE.CylinderGeometry(0.72, 0.6, 0.14, 9), style.roof[2], 0.1, 2.36, 0);
      [[-0.68, 0.3], [0.7, 0.2], [0.05, 0.75]].forEach(function (l) {
        var lan = piece(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 6), accent, l[0], 1.62, l[1]);
        lan.material.emissive = col(accent); lan.material.emissiveIntensity = 0.7;
        piece(new THREE.BoxGeometry(0.02, 0.3, 0.02), '#46345e', l[0], 1.9, l[1]);
      });
    } else if (style.fountain === 'folds') {
      // Dreamfold: three nested arches of card, each a quarter turn wrong.
      [[0.9, style.roof[1], 0], [0.62, style.roof[0], 0.8], [0.36, style.roof[2], 1.6]].forEach(function (f) {
        var arch = piece(new THREE.TorusGeometry(f[0], 0.12, 4, 4), f[1], 0, 1.42, 0); arch.rotation.y = f[2];
      });
      piece(new THREE.OctahedronGeometry(0.2), '#fff0c8', 0, 1.42, 0);
    } else if (style.fountain === 'bell') {
      // Hollow March: the watch bell in its frame, with candles kept lit round the rim.
      [-0.62, 0.62].forEach(function (bx) { piece(new THREE.BoxGeometry(0.16, 1.7, 0.2), '#5f5866', bx, 1.32, 0); });
      piece(new THREE.BoxGeometry(1.6, 0.16, 0.3), '#7b7380', 0, 2.2, 0); piece(new THREE.ConeGeometry(0.95, 0.5, 4), style.roof[0], 0, 2.52, 0).rotation.y = Math.PI / 4;
      piece(new THREE.CylinderGeometry(0.17, 0.42, 0.72, 10), accent, 0, 1.68, 0); piece(new THREE.SphereGeometry(0.1, 6, 5), '#8b7842', 0, 1.28, 0);
      for (var cn = 0; cn < 5; cn++) {
        var ca = 0.45 + cn * 0.56, cnd = piece(new THREE.CylinderGeometry(0.055, 0.06, 0.26, 6), '#fff0cc', Math.cos(ca) * 0.86, 0.63, Math.sin(ca) * 0.86);
        cnd.material.emissive = col('#ffd98a'); cnd.material.emissiveIntensity = 0.5;
      }
    } else {
      // Zephyr Reach: a four-sail wind sculpture, static in reduced-motion mode as well.
      piece(new THREE.CylinderGeometry(0.12, 0.28, 1.18, 8), '#8f835f', 0, 1.07, 0);
      piece(new THREE.SphereGeometry(0.17, 10, 8), accent, 0, 1.68, 0.05);
      for (var k = 0; k < 4; k++) {
        var r = k * Math.PI / 2 + Math.PI / 4;
        var sail = piece(new THREE.BoxGeometry(0.38, 0.78, 0.055), k % 2 ? accent : '#f3e6c8', Math.sin(r) * 0.39, 1.68 + Math.cos(r) * 0.39, 0.07);
        sail.rotation.z = -r + 0.2;
      }
    }
    this.circles.push({ x: x, z: z, r: 1.35 });
    this._register({ id: 'city-fountain-' + style.fountain }, parts, [x - 1.35, z - 1.35, x + 1.35, z + 1.35, 2.45], [x, z + 1.62]);
    this._popOnly.push(this.buildings.pop());
  };

  World3D.prototype._fountain = function (x, z) {
    var S = this.scene;
    var stone = new THREE.MeshLambertMaterial({ map: srgb(cobbleTex({ stone: ['#efe0c4', '#e2d0b0', '#f6ead4', '#d4c09c'], mortar: '#9a8a70' }, 77)) });
    var basin = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.45, 18), stone);
    basin.position.set(x, 0.22, z);
    basin.castShadow = basin.receiveShadow = true;
    S.add(basin);
    var water = new THREE.Mesh(new THREE.CircleGeometry(1.08, 18), new THREE.MeshLambertMaterial({ color: col('#4ab0e8'), emissive: col('#1a6a9a'), emissiveIntensity: 0.6 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, 0.47, z);
    S.add(water);
    var col1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.1, 10), stone);
    col1.position.set(x, 0.85, z);
    col1.castShadow = true;
    S.add(col1);
    var bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.25, 0.22, 14), stone);
    bowl.position.set(x, 1.42, z);
    bowl.castShadow = true;
    S.add(bowl);
    var g = new THREE.BufferGeometry(), p = [], i, seeds = [];
    for (i = 0; i < 60; i++) { p.push(x, 1.5, z); seeds.push([Math.random() * 6.28, Math.random()]); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col('#cfeaff'), size: 0.06, transparent: true, opacity: 0.85, depthWrite: false }));
    S.add(pts);
    this.spray = { pts: pts, x: x, z: z, seeds: seeds };
    this.circles.push({ x: x, z: z, r: 1.35 });
  };

  /** Market stall: counter, posts and a striped awning. Decorative + solid. */
  World3D.prototype._stall = function (x, z, a, b) {
    var S = this.scene, L = this.L;
    var counter = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 0.8), new THREE.MeshLambertMaterial({ map: srgb(brickTex({ stone: ['#9a6a3e', '#8a5a32', '#aa7a4a'] }, 28, 12, hash(x * 7 + z), false)) }));
    counter.position.set(x, 0.4, z);
    counter.castShadow = counter.receiveShadow = true;
    S.add(counter);
    [[-0.85, -0.35], [0.85, -0.35], [-0.85, 0.35], [0.85, 0.35]].forEach(function (o) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.8, 0.07), new THREE.MeshLambertMaterial({ color: col('#5a3a20') }));
      post.position.set(x + o[0], 0.9, z + o[1]);
      post.castShadow = true;
      S.add(post);
    });
    var awning = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 1.2), new THREE.MeshLambertMaterial({ map: srgb(stripeTex(a, b)) }));
    awning.position.set(x, 1.86, z + 0.1);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    S.add(awning);
    var goods = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 4), new THREE.MeshLambertMaterial({ color: col('#ffffff') }), 6);
    var m4 = new THREE.Matrix4(), i, gcols = ['#e8a040', '#c0392b', '#f0d060', L.leaf[1], '#e86a3a', '#f0c070'];
    for (i = 0; i < 6; i++) {
      m4.makeTranslation(x - 0.6 + i * 0.24, 0.88, z + (i % 2 ? 0.1 : -0.1));
      goods.setMatrixAt(i, m4);
      goods.setColorAt(i, col(gcols[i]));
    }
    goods.castShadow = true;
    S.add(goods);
    this._solidRect(x - 0.9, z - 0.4, x + 0.9, z + 0.4);
  };

  /** Pixel-art image as an upright cut-out that casts a real shadow (Egypt pack props). */
  World3D.prototype._cutout = function (url, x, z, height, aspect) {
    var S = this.scene;
    var tex = this._spriteTex(url);
    var mat = paperCutout(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, emissive: col('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.12 }));
    var geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    mesh.visible = false;
    var self = this;
    this._spriteTex(url, function (t) { mesh.visible = true; self._paperEdge(mat, t); });
    mesh.scale.set(height * aspect, height, 1);
    mesh.position.set(x, 0, z);
    mesh.rotation.x = -0.12;
    mesh.castShadow = true;
    S.add(mesh);
    return mesh;
  };

  // ------------------------------------------------------------------ trees (instanced, camera-aware)
  /** Palms: curved ringed trunks, drooping fronds, coconuts. spots: [x, z, scale, solid?]. */
  World3D.prototype._palms = function (spots) {
    if (!spots.length) return;
    var S = this.scene, L = this.L, rnd = this.rnd, self = this;
    var SEG = 6;
    var segG = new THREE.CylinderGeometry(0.09, 0.12, 0.42, 6, 1, true);
    var trunks = new THREE.InstancedMesh(segG, new THREE.MeshLambertMaterial({ map: this.trunkTexture }), spots.length * SEG);
    var fronds = new THREE.InstancedMesh(frondGeo(), new THREE.MeshLambertMaterial({ map: this.frondTexture, alphaTest: 0.5, side: THREE.DoubleSide }), spots.length * 8);
    fronds.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.frondTexture, alphaTest: 0.5 });
    var nuts = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshLambertMaterial({ color: col('#6a4a2a'), flatShading: true }), spots.length * 3);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
    var ti = 0, fi = 0, ni = 0;
    spots.forEach(function (s) {
      var x = s[0], z = s[1], sc = s[2] || 1;
      var lean = rnd() * 6.28, leanAmt = 0.35 + rnd() * 0.45;
      var lx = Math.cos(lean) * leanAmt, lz = Math.sin(lean) * leanAmt;
      var tree = { x: x, z: z, size: sc, scale: 1, inst: [] };
      var prev = V3(x, 0, z), k, top;
      for (k = 1; k <= SEG; k++) {
        var t = k / SEG;
        var p = V3(x + lx * t * t * sc, t * 2.5 * sc, z + lz * t * t * sc);
        var mid = prev.clone().add(p).multiplyScalar(0.5);
        var dir = p.clone().sub(prev);
        var len = dir.length();
        q.setFromUnitVectors(up, dir.normalize());
        m4.compose(mid, q, V3(sc * (1.1 - t * 0.3), len / 0.42, sc * (1.1 - t * 0.3)));
        trunks.setMatrixAt(ti, m4);
        tree.inst.push({ mesh: trunks, i: ti, base: m4.clone() });
        ti++;
        prev = p;
      }
      top = prev;
      for (k = 0; k < 8; k++) {
        var a = k / 8 * 6.28 + rnd() * 0.4;
        q.setFromEuler(new THREE.Euler(0, a, (rnd() - 0.4) * 0.35));
        var fs = sc * (0.85 + rnd() * 0.3);
        m4.compose(top, q, V3(fs, fs, fs));
        fronds.setMatrixAt(fi, m4);
        fronds.setColorAt(fi, col(pick(rnd, L.frond)));
        tree.inst.push({ mesh: fronds, i: fi, base: m4.clone() });
        fi++;
      }
      for (k = 0; k < 3; k++) {
        var na = k * 2.1 + rnd();
        m4.makeTranslation(top.x + Math.cos(na) * 0.14, top.y - 0.12, top.z + Math.sin(na) * 0.14);
        nuts.setMatrixAt(ni, m4);
        tree.inst.push({ mesh: nuts, i: ni, base: m4.clone() });
        ni++;
      }
      self.trees.push(tree);
      if (s[3] !== false) self.circles.push({ x: x, z: z, r: 0.22 });
    });
    trunks.castShadow = fronds.castShadow = true;   // the nuts hang inside the fronds' shadow
    trunks.receiveShadow = fronds.receiveShadow = true;
    S.add(trunks, fronds, nuts);
  };

  /** Leaf colours at a spot: the scene's own, or in the Wildlands those of the region it stands in. */
  World3D.prototype._leafAt = function (x, z) {
    var o = this._wild, G = root.CampaignWorldGround;
    return o && G ? G.leaves((x - o.x) * AREA_PX, (z - o.z) * AREA_PX, (hash(Math.round(x * 31) + ',' + Math.round(z * 17)) % 1000) / 1000) : this.L.leaf;
  };

  /** Chunky leaf trees (AnimeVs addTrees) or stacked pines for frost. */
  World3D.prototype._leafTrees = function (spots, pine, far) {   // far: the wood past the map's edge, cut with fewer folds
    if (!spots.length) return;
    var S = this.scene, L = this.L, rnd = this.rnd, self = this;
    // Folded-paper canopies: a felt-grey texture (tinted per tree) on 12-faced balls, flat-shaded so every fold shows.
    var leafTex = this._leafTex || (this._leafTex = canvasTex(16, 16, function (g, w, h) {
      var r = rng(5);
      g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
      fibres(g, w, h, r, ['#f2f2f2', '#d8d8d8', '#ffffff', '#cccccc'], 40, 2.2, 0.6);
    }));
    leafTex.userData.shared = true;   // the same felt in every place; disposed with a scene, the shadow pass uploaded it once more and nothing freed it
    var trunkG = new THREE.CylinderGeometry(0.14, 0.22, 1.4, 6, 1, true);   // open ends: both are hidden, and a forest has hundreds
    trunkG.translate(0, 0.7, 0);
    var blobG = pine ? new THREE.ConeGeometry(1, 1.2, 6, 1, true) : far ? new THREE.IcosahedronGeometry(1.06, 0) : new THREE.DodecahedronGeometry(1, 0);
    var per = pine ? 3 : 4;
    var trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: col(L.trunk) }), spots.length);
    var blobs = new THREE.InstancedMesh(blobG, new THREE.MeshLambertMaterial({ map: leafTex, flatShading: true }), spots.length * per);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), bi = 0;
    spots.forEach(function (sp, i) {
      var x = sp[0], z = sp[1], s = 0.75 + ((sp[2] || 2) - 1) * 0.35 + rnd() * 0.25;
      var tree = { x: x, z: z, size: s, scale: 1, inst: [] }, leaf = self._leafAt(x, z);
      q.identity();
      m4.compose(V3(x, 0, z), q, V3(s, s, s));
      trunks.setMatrixAt(i, m4);
      tree.inst.push({ mesh: trunks, i: i, base: m4.clone() });
      for (var k = 0; k < per; k++) {
        if (pine) {
          var ps = (1.1 - k * 0.28) * s;
          m4.compose(V3(x, (1.2 + k * 0.62) * s, z), q, V3(ps * 0.8, ps, ps * 0.8));
        } else {
          var a = rnd() * 6.28, r = k === 0 ? 0 : 0.42 * s;
          var bs = (k === 0 ? 0.85 : 0.55 + rnd() * 0.2) * s;
          var bq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
          m4.compose(V3(x + Math.cos(a) * r, (1.55 + (k === 0 ? 0.45 : rnd() * 0.5)) * s, z + Math.sin(a) * r), bq, V3(bs, bs * 0.85, bs));
        }
        blobs.setMatrixAt(bi, m4);
        blobs.setColorAt(bi, col(pick(rnd, leaf)));
        tree.inst.push({ mesh: blobs, i: bi, base: m4.clone() });
        bi++;
      }
      self.trees.push(tree);
      if (sp[3] !== false) self.circles.push({ x: x, z: z, r: 0.3 });
    });
    trunks.castShadow = blobs.castShadow = !far;   // the wood past the map's edge shades only itself
    trunks.receiveShadow = blobs.receiveShadow = true;
    S.add(trunks, blobs);
  };

  /** Dense trees beyond the map edge so the world never ends in a void. */
  World3D.prototype._forestEdge = function (kind, southPathX, roadX) {   // roadX(z): the road outside a gate, z tiles past the map
    var rnd = this.rnd, W = this.mapW, H = this.mapH, x, z, spots = [];
    for (z = -6; z < H + 7; z++) {
      for (x = -7; x < W + 7; x++) {
        if (x >= 0 && x < W && z >= 0 && z < H) continue;
        if (z >= H && Math.abs(x + 0.5 - (roadX ? roadX(z - H + 0.5) : southPathX)) < (roadX ? 3.1 : 2.2)) continue;
        if (rnd() < (kind === 'palm' ? 0.42 : 0.6)) spots.push([x + 0.5 + (rnd() - 0.5) * 0.5, z + 0.5 + (rnd() - 0.5) * 0.5, kind === 'palm' ? 0.9 + rnd() * 0.35 : 2 + rnd() * 0.6, false]);
      }
    }
    if (kind === 'palm') {
      this._palms(spots.filter(function (s, i) { return i % 3 !== 0; }));
      this._leafTrees(spots.filter(function (s, i) { return i % 3 === 0; }).map(function (s) { return [s[0], s[1], 2.2, false]; }), false);
    } else {
      this._leafTrees(spots, kind === 'pine', true);
    }
  };

  /** What drifts in the air: the land's element (campaign-world-weather.js), or plain dust where that file is not loaded. */
  World3D.prototype._motes = function (land) {
    if (land && root.CampaignWeather) { root.CampaignWeather.build(this, land, this._wild); root.CampaignWeather.marks(this, land, this._wild); return; }
    var g = new THREE.BufferGeometry(), p = [], i, rnd = this.rnd, L = this.L;
    for (i = 0; i < 160; i++) p.push(rnd() * this.mapW, 0.3 + rnd() * 3.5, rnd() * this.mapH);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: col(L.night > 0.5 ? '#ffe08a' : '#fff0c8'), size: 0.06, transparent: true, opacity: 0.75, depthWrite: false }));
    this.scene.add(this.motes);
  };

  // ------------------------------------------------------------------ characters
  /**
   * Paper cutout look for sprite materials: a white card border around the figure's silhouette (the ring of texels
   * just outside its alpha edge), like Paper Mario cutouts. paperEdge is the border width in texture UV units, set per
   * texture in _paperEdge. Godot: a canvas_item/spatial shader that samples alpha neighbours (or an outline pass).
   */
  function paperCutout(mat) {
    mat.userData.paperEdge = { value: new THREE.Vector2(0.002, 0.002) };
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.paperEdge = mat.userData.paperEdge;
      sh.fragmentShader = 'uniform vec2 paperEdge;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
        '#ifdef USE_MAP',
        '  vec4 sampledDiffuseColor = texture2D( map, vUv );',
        '  if (sampledDiffuseColor.a < 0.5) {',
        '    float ring = 0.0;',
        '    for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; ring = max(ring, texture2D(map, vUv + vec2(cos(a), sin(a)) * paperEdge).a); }',
        '    if (ring > 0.5) sampledDiffuseColor = vec4(0.99, 0.98, 0.95, 1.0);',
        '  }',
        '  diffuseColor *= sampledDiffuseColor;',
        '#endif'
      ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'paper-cutout'; };
    return mat;
  }
  /** Border width: about 2.4% of one frame's width, so it is the same thickness on every sprite. */
  World3D.prototype._paperEdge = function (mat, tex) {
    var e = mat && mat.userData.paperEdge, im = tex && tex.image;
    if (!e || !im || !im.width) return;
    var frameW = im.width * Math.abs(tex.repeat.x || 1), px = Math.max(2, frameW * 0.024);
    e.value.set(px / im.width, px / im.height);
  };

  World3D.prototype._actorMesh = function (w, h, unlit) {
    // Bob's authored colours should survive the low-resolution post pass; world actors still receive scene light.
    var mat = unlit
      ? paperCutout(new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, transparent: true }))
      : paperCutout(new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, emissive: col('#ffffff'), emissiveIntensity: 0.2, transparent: true }));
    var geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
    mesh.scale.set(w, h, 1);
    mesh.rotation.x = -0.12;
    mesh.castShadow = true;
    this.scene.add(mesh);
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);
    return { mesh: mesh, shadow: shadow, texKey: null };
  };
  World3D.prototype._setActorTex = function (a, tex) {
    var ready = !!(tex && tex.image && tex.image.width);
    a.mesh.visible = a.shadow.visible = ready;
    if (a.tex === tex || !ready) return;
    a.tex = tex;
    if (tex.userData.atlas) {
      // Atlas frame: one texture per actor, only its UV window changes (no material rebuild, no extra GPU upload).
      var own = a.own;
      if (!own || own.userData.atlas !== tex.userData.atlas) {
        // Windows are lent from one scene to the next: a new clone per actor per load was never let go.
        var spare = (this._spareTex = this._spareTex || {})[tex.userData.atlas];
        own = a.own = (spare && spare.pop()) || tex.clone();
        own.userData.lent = true;
        own.userData.shared = true;
        if (!own.version) own.needsUpdate = true;
        a.mesh.material.map = own;
        if ('emissiveMap' in a.mesh.material) a.mesh.material.emissiveMap = own;
        a.mesh.material.needsUpdate = true;
        a.mesh.customDepthMaterial.map = own;
        a.mesh.customDepthMaterial.needsUpdate = true;
      }
      own.offset.copy(tex.offset);
      own.repeat.copy(tex.repeat);
      this._paperEdge(a.mesh.material, own);
      return;
    }
    a.own = null;
    this._paperEdge(a.mesh.material, tex);
    a.mesh.material.map = tex;
    if ('emissiveMap' in a.mesh.material) a.mesh.material.emissiveMap = tex;
    a.mesh.material.needsUpdate = true;
    a.mesh.customDepthMaterial.map = tex;
    a.mesh.customDepthMaterial.needsUpdate = true;
  };

  /**
   * Animated SiegeSprites strip (idle/walk) as a cut-out. Each actor gets its own texture clones
   * so frame offsets and left/right flips stay independent.
   */
  World3D.prototype._siegeling = function (cardId, bodyH) {
    var sheet = root.SiegeSprites && root.SiegeSprites.forCard(cardId);
    if (!sheet) return null;
    var planeH = bodyH / (sheet.fit || 0.8), planeW = planeH * sheet.w / sheet.h;
    var a = this._actorMesh(planeW, planeH);
    a.sheet = sheet;
    a.sink = (sheet.base || 0) * planeH;
    a.shadow.scale.setScalar(Math.min(1.6, planeW * 0.5));
    a.tex = null;
    a.strips = {};
    var self = this;
    ['idle', 'walk'].forEach(function (pose) {
      var base = self._spriteTex(sheet.dir + pose + '.webp');
      var t = base.clone();
      t.userData = {};
      base.userData.waiters = base.userData.waiters || [];
      // version, not needsUpdate, which would send the whole sheet to the GPU again for every Siegeling that uses it
      if (base.image && base.image.width) t.version++;
      else base.userData.waiters.push(function () { t.version++; });
      t.repeat.set(1 / (sheet.frames[pose] || 1), 1);
      a.strips[pose] = { tex: t, n: sheet.frames[pose] || 1 };
    });
    this._setActorTex(a, a.strips.idle.tex);
    return a;
  };
  /** A Siegeling with no sheet stands as its card's overlay cutout: one painted
      frame (linear filtering, unlike the pixel sheets), sized once its alpha
      bounds are measured so the creature's body, not the file, is bodyH tall. */
  World3D.prototype._cutoutActor = function (card, bodyH) {
    var S = root.SiegeSprites;
    var url = S && S.overlayUrl && S.overlayUrl(card);
    if (!url) return null;
    var a = this._actorMesh(bodyH, bodyH);
    a.sink = 0;
    a.tex = null;
    var t = this.loader.load(S.cutoutSrc(url, 480));
    srgb(t);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    a.strips = { idle: { tex: t, n: 1 } };
    S.measureCutout(url, 480, function (b) {
      var planeH = bodyH / Math.max(0.05, b.bottom - b.top);
      var planeW = planeH * (b.aspect || 1);
      a.mesh.scale.set(planeW, planeH, 1);
      a.sink = (1 - b.bottom) * planeH;
      a.shadow.scale.setScalar(Math.min(1.6, planeW * (b.right - b.left) * 0.5));
    });
    this._setActorTex(a, t);
    return a;
  };
  /**
   * Paper Mario-style turn: when a cutout's facing flips between left and right, it spins edge-on (scale.x through 0)
   * over FLIP_MS and shows the new side from the midpoint. Returns the side to draw now. Godot: a Tween on scale.x.
   */
  var FLIP_MS = 200;
  World3D.prototype._paperFlip = function (a, left, now) {
    if (a.flipSide == null) { a.flipSide = left; a.shownSide = left; }
    if (left !== a.flipSide) {
      a.flipSide = left;
      if (a.flipAt == null) a.flipW = Math.abs(a.mesh.scale.x);
      a.flipAt = now;
    }
    if (a.flipAt == null) return a.shownSide;
    var k = (now - a.flipAt) / FLIP_MS;
    if (k >= 1) { a.flipAt = null; a.shownSide = a.flipSide; a.mesh.scale.x = a.flipW; return a.shownSide; }
    a.mesh.scale.x = a.flipW * Math.max(0.04, Math.abs(Math.cos(k * Math.PI)));
    if (k >= 0.5) a.shownSide = a.flipSide;
    return a.shownSide;
  };

  World3D.prototype._animSiegeling = function (a, moving, faceLeft, t) {
    faceLeft = this._paperFlip(a, faceLeft, t);
    var strip = moving && a.strips.walk ? a.strips.walk : a.strips.idle;
    this._setActorTex(a, strip.tex);
    var f = Math.floor(t / (moving ? 90 : 130)) % strip.n;
    if (faceLeft) { strip.tex.repeat.x = -1 / strip.n; strip.tex.offset.x = (f + 1) / strip.n; }
    else { strip.tex.repeat.x = 1 / strip.n; strip.tex.offset.x = f / strip.n; }
  };

  World3D.prototype.setFollower = function (cardId, card) {
    if (!this.scene) return;
    if (this.actors.follower && this.followerId === cardId) return;
    if (this.actors.follower) {
      var gone = this.actors.follower;
      this.scene.remove(gone.mesh, gone.shadow);
      [gone.mesh, gone.shadow].forEach(function (m) { m.geometry.dispose(); m.material.dispose(); });
      gone.mesh.customDepthMaterial.dispose();
      Object.keys(gone.strips || {}).forEach(function (k) { gone.strips[k].tex.dispose(); });   // its own copies, never the shared picture
      this.actors.follower = null;
    }
    this.followerId = cardId || null;
    this.followerLand = String(card && card.element || '').toLowerCase();
    if (cardId) {
      var bodyH = siegelingBodyH(cardId, card && card.rarity);
      this.actors.follower = this._siegeling(cardId, bodyH) || this._cutoutActor(card, bodyH);
    }
  };

  /** Ambient Siegelings wandering near a home point (life in the plaza, like AnimeVs NPCs). */
  World3D.prototype._wanderers = function (list) {
    var self = this;
    list.forEach(function (n) {
      var bodyH = siegelingBodyH(n.id, n.rarity);
      var a = self._siegeling(n.id, bodyH) || self._cutoutActor(n, bodyH);
      if (!a) return;
      self.npcs.push({ a: a, hx: n.x, hz: n.z, x: n.x, z: n.z, tx: n.x, tz: n.z, wait: 1 + self.rnd() * 3, left: false, moving: false, phase: self.rnd() * 1000, r: n.r || 1.6 });
    });
  };

  /**
   * Roaming wild Siegelings you can battle: wanderers that carry a live hotspot
   * (like the knight NPCs), so walking up to one and pressing A starts a fight.
   * `list` rows are campaign card rows ({id, name, rarity, artUrl, cardArtMode, caught}).
   */
  World3D.prototype._wildRoamers = function (list, spots) {
    var self = this;
    (list || []).forEach(function (card, i) {
      var spot = spots[i % spots.length];
      var bodyH = siegelingBodyH(card.id, card.rarity);
      var a = self._siegeling(card.id, bodyH) || self._cutoutActor(card, bodyH);
      if (!a) return;
      var hot = {
        id: 'wild-' + card.id + '-' + i, act: 'wild-foe', cardId: card.id,
        label: card.name || card.id,
        sub: (card.caught ? 'Caught · ' : 'Wild · ') + String(card.rarity || 'COMMON').toLowerCase() + ' · Battle',
        x: spot[0], z: spot[1], cx: spot[0], cz: spot[1],
        approachX: spot[0], approachZ: spot[1] + 0.9, labelY: Math.max(1.3, bodyH + 0.5)
      };
      self.npcHotspots.push(hot);
      self.npcs.push({
        kind: 'wild', hot: hot, a: a, hx: spot[0], hz: spot[1], x: spot[0], z: spot[1], tx: spot[0], tz: spot[1],
        wait: 0.5 + self.rnd() * 2, left: false, moving: false, phase: self.rnd() * 1000, r: spot[2] || 2.2
      });
    });
  };

  /** Face an 8-dir sheet from a movement delta (same vocabulary as Bob). */
  World3D.prototype._dirFromDelta = function (dx, dz) {
    if (Math.abs(dx) < 0.001 && Math.abs(dz) < 0.001) return null;
    var ang = Math.atan2(dx, -dz); // 0 = up (−z)
    var step = Math.PI / 4;
    var i = Math.round(ang / step) & 7;
    return BOB_DIRS[i];
  };

  /**
   * Named SiegeKnight NPCs — Bob-style 8-dir cut-outs with an interact hotspot.
   * `act` is meet-knight (Sanctuary chat) or knight (realm duel) when still open.
   */
  World3D.prototype._knightNpcs = function (list) {
    var self = this;
    list.forEach(function (n) {
      var def = n.def || KNIGHT_NPCS[n.id];
      var tex = n.tex || self.knightTex[n.id];
      if (!def || !tex) return;
      var a = self._actorMesh(1.28, 1.6, true);
      self._setActorTex(a, tex['down-idle']);
      a.mesh.position.set(n.x, 0, n.z);
      a.shadow.position.set(n.x, 0.012, n.z);
      var act = n.act || 'meet-knight';
      var sub = n.sub || def.element;
      self.npcs.push({
        kind: 'knight', knightId: def.id, a: a, tex: tex,
        hx: n.x, hz: n.z, x: n.x, z: n.z, tx: n.x, tz: n.z,
        wait: 1.2 + self.rnd() * 2.5, dir: 'down', moving: false,
        phase: self.rnd() * 1000, r: n.r || 1.1
      });
      // Hotspot lives outside `buildings` so the camera fade loop (needs parts) skips it.
      self.npcHotspots.push({
        id: 'npc-' + def.id,
        act: act,
        knightId: def.id,
        label: def.name,
        sub: sub,
        disabled: !!n.disabled,
        // x/z + approach* are what CampaignOverworld scans; keep them live as the NPC walks.
        x: n.x, z: n.z, cx: n.x, cz: n.z,
        approachX: n.x, approachZ: n.z + 1.1,
        labelY: 2.1
      });
      self.circles.push({ x: n.x, z: n.z, r: 0.35 });
    });
  };

  // ------------------------------------------------------------------ maps
  World3D.prototype.loadSanctuary = function (cfg) {
    if (!this.ready) return;
    cfg = cfg || {};
    var W = 34, H = 28;
    this._newScene('oasis', W, H, 7);
    var poolC = { x: 6.5, z: 21.5 };
    this._ground(function (x, z) {
      var pdx = (x + 0.5 - poolC.x) / 3.6, pdz = (z + 0.5 - poolC.z) / 2.6;
      if (pdx * pdx + pdz * pdz < 1) return 'water';
      if (pdx * pdx + pdz * pdz < 1.9) return 'grass';
      if (x >= 10 && x <= 23 && z >= 10 && z <= 19) return 'plaza';
      if ((x === 16 || x === 17) && z >= 9) return 'plaza';
      if ((z === 14 || z === 15) && x >= 2 && x <= 31) return 'road';
      if ((x === 9 || x === 10) && z < 14) return 'road';
      if (z <= 3 && (x + z * 3) % 7 < 3) return 'grass';
      return 'sand';
    });

    this._pyramid({ id: 'pyramid', act: 'flavor', label: 'Relic Shrine', sub: 'Sanctuary', x: 14, z: 3.5, w: 6, d: 5 });
    this._house({ id: 'house', act: 'flavor', label: 'Squire Lodge', sub: 'Rest · story', x: 2, z: 9, w: 5, d: 4, door: 2, theme: 'sandstone', awning: ['#c0392b', '#f4e4c4'] });
    this._arena({ id: 'arena', act: 'preset', label: 'Arena Gate', sub: 'Preset deck', x: 27.5, z: 9.5, r: 3, banner: '#c0392b' });
    this._gate({ id: 'woods', act: 'woods', label: 'Wildlands', sub: 'Open world · battles', x: 10, z: 1.2, span: 2.6 });
    this._obelisk({ id: 'realms', act: 'realms', label: 'Realm Map', sub: 'Travel', x: 17, z: 24.5, glow: '#a8b4ff', h: 2.8 });
    var lands = (cfg.lands || []).filter(function (l) { return l.unlocked || l.rallied; }).slice(0, 6);
    var self = this;
    lands.forEach(function (land, i) {
      var el = String((land.elements && land.elements[0]) || 'neutral').toLowerCase();
      self._obelisk({
        id: 'way-' + land.id, act: 'travel', landId: land.id, label: land.name,
        sub: (land.elements && land.elements[0] || '') + (land.rallied ? ' · rallied' : ''),
        x: 23.5 + (i % 3) * 3, z: 19.5 + Math.floor(i / 3) * 3.4, glow: ELEMENT_GLOW[el] || '#e8e0c8', h: 1.9
      });
    });

    this._fountain(17, 14.5);
    this._stall(12, 11.2, '#2a7ab8', '#f4e4c4');
    this._stall(21.8, 11.2, '#2f8a4a', '#f4e4c4');
    [[11, 10], [23, 10], [11, 19], [23, 19], [15.4, 22.5], [18.6, 22.5], [8.4, 13.2], [8.4, 16.8]].forEach(function (p) { self._lamp(p[0], p[1]); });

    // Egypt pixel-pack props as shadow-casting cut-outs.
    var pillarA = 35 / 83, vaseA = 1, bushA = 1;
    [[15.3, 9.1], [18.7, 9.1]].forEach(function (p) { self._cutout(SANC + 'props/pillar.webp', p[0], p[1], 1.7, pillarA); self.circles.push({ x: p[0], z: p[1], r: 0.25 }); });
    [[10.6, 18.4], [23.4, 18.4], [7.8, 13.4], [1.4, 12.2]].forEach(function (p) { self._cutout(SANC + 'props/vase.webp', p[0], p[1], 0.62, vaseA); });
    [[1.4, 13.6], [12.2, 7.6], [30.5, 17.8], [13.4, 25.6], [20.6, 25.6], [26.5, 25.8]].forEach(function (p) { self._cutout(SANC + 'decor/bush.webp', p[0], p[1], 0.8, bushA); });

    // Oasis ring + plaza palms (real 3D), then the Palm Woods belt and the edge forest.
    var palms = [[2.6, 18.6, 1.05], [10.4, 19.6, 0.95], [3.2, 24.8, 1.0], [9.8, 24.6, 1.1], [6.4, 25.6, 0.9], [1.6, 21.8, 0.95],
      [24.6, 5.4, 1.0], [31.2, 4.2, 1.1], [30.6, 17.2, 0.95], [31.4, 24.8, 1.0], [12.2, 21.4, 0.85], [21.8, 21.6, 0.85],
      [1.8, 5.2, 1.0], [12.6, 1.8, 1.05], [12.4, 5.6, 0.95], [3.6, 3.0, 0.9], [7.4, 4.6, 1.0], [22.4, 2.2, 1.0], [27.6, 2.8, 1.1], [32.2, 8.8, 0.95]];
    this._palms(palms);
    this._forestEdge('palm');
    this._motes();
    this._wanderers([
      { id: 'cacty', x: 13.2, z: 17.6 },
      { id: 'fawny', x: 21.2, z: 16.8 },
      { id: 'raydile', x: 6.2, z: 17.4, r: 1.2 },
      { id: 'chilldoe', x: 28.4, z: 17.2, r: 1.4 }
    ]);
    // SiegeKnight NPCs linger by the plaza stalls — talk to learn their realms.
    this._knightNpcs([
      { id: 'pyla', x: 12.6, z: 12.4, r: 0.9, sub: 'Fire · Emberfall' },
      { id: 'ser-airek', x: 21.2, z: 12.6, r: 0.9, sub: 'Wind · Zephyr Reach' },
      { id: 'glacia', x: 17.0, z: 10.6, r: 0.9, sub: 'Ice · Frostveil' },
      { id: 'tweeg', x: 9.4, z: 12.2, r: 0.9, sub: 'Earth · Rootwild' }
    ]);

    this.spawn = { x: 17, z: 19.2 };
    this.setFollower(cfg.followerId, cfg.follower);
  };

  World3D.prototype.loadRealm = function (cfg) {
    if (!this.ready) return;
    cfg = cfg || {};
    var el = String(cfg.element || 'neutral').toLowerCase();
    var lookKey = ELEMENT_LOOK[el] || 'verdant';
    var glow = ELEMENT_GLOW[el] || '#e8e0c8';
    var W = 30, H = 24;
    this._newScene(lookKey, W, H, hash(cfg.landId || cfg.name || el));
    var L = this.L;
    this._ground(function (x, z) {
      if (x >= 9 && x <= 20 && z >= 8 && z <= 16) return 'plaza';
      if ((x === 14 || x === 15) && z >= 6) return 'plaza';
      if ((z === 12 || z === 13) && x >= 2 && x <= 27) return 'road';
      return (x * 7 + z * 13) % 11 < 3 ? 'sand' : 'grass';
    });
    var rivalDone = !!cfg.rivalDone, rallied = !!cfg.rallied;
    this._keep({ id: 'knight', act: 'knight', label: 'Knight Keep', sub: rallied ? 'Rallied' : 'SiegeKnight', x: 11.5, z: 1.8, w: 7, d: 3.6, banner: glow, disabled: rallied });
    this._arena({ id: 'rival', act: 'rival', label: 'Rival Arena', sub: rivalDone ? 'Cleared' : 'Arena duel', x: 24.5, z: 7.5, r: 2.6, banner: glow, disabled: rivalDone });
    this._gate({ id: 'wildlands', act: 'woods', label: 'Wildlands', sub: 'Open world', x: 4.5, z: 1.2, span: 2.6 });
    this._obelisk({ id: 'exit', act: 'exit', label: 'Sanctuary', sub: 'Return home', x: 14.95, z: 20.6, glow: '#a8b4ff', h: 2.4 });
    this._obelisk({ id: 'monument', x: 14.95, z: 12.5, glow: glow, h: 2.8 });
    this.buildings.pop();
    var self = this;
    [[9, 8], [21, 8], [9, 17], [21, 17]].forEach(function (p) { self._lamp(p[0], p[1], glow); });
    this._stall(11, 9.2, '#5a4a8a', '#f4e4c4');
    var inner = [[2.4, 6.4], [7.6, 3.6], [2.2, 17.6], [6.4, 21.4], [23.6, 20.6], [27.4, 15.6], [21.2, 2.6], [27.6, 2.4], [5.8, 15.6], [24.4, 17.4]];
    if (L.edge === 'palm') this._palms(inner.map(function (p) { return [p[0], p[1], 1.0]; }));
    else this._leafTrees(inner.map(function (p) { return [p[0], p[1], 2.2]; }), L.edge === 'pine');
    this._forestEdge(L.edge);
    this._motes();
    // The Land's roaming wilds: walk up and press A to battle (and catch) them.
    this._wildRoamers(cfg.wilds || [], [[5.2, 16.4, 2.4], [24.6, 15.2, 2.4], [6.0, 8.8, 2.0], [23.2, 21.0, 2.0]]);
    // The Legendary shrine opens once this Land's rival falls; beating it earns the Sigil.
    var legend = cfg.legendary || null;
    this._obelisk({
      id: 'legendary', act: 'legendary', x: 4.5, z: 20.4, glow: glow, h: 3.1,
      label: 'Legendary Shrine',
      sub: cfg.sigilEarned ? 'Sigil earned' : (cfg.shrineOpen ? (legend ? legend.name : 'Legendary') + ' · Battle' : 'Beat the rival first'),
      disabled: !!cfg.sigilEarned || !cfg.shrineOpen
    });
    // Home-realm SiegeKnight stands near the keep; challenge them before they are rallied.
    var realmKnight = { fire: 'pyla', wind: 'ser-airek', ice: 'glacia', earth: 'tweeg' }[el];
    if (realmKnight) {
      this._knightNpcs([{
        id: realmKnight, x: 14.6, z: 5.4, r: 0.7,
        act: rallied ? 'meet-knight' : 'knight',
        sub: rallied ? 'Rallied' : 'Challenge',
        disabled: false
      }]);
    }
    this.spawn = { x: 14.95, z: 15.8 };
    this.setFollower(cfg.followerId, cfg.follower);
  };

  /**
   * The Wildlands: an open meadow north of the Sanctuary. No buildings to visit, just
   * room to roam, ponds and groves, and wild Siegelings from every opened Land walking
   * about. Walk into one and press A to battle it; tall grass also rolls encounters.
   */
  World3D.prototype.loadWildlands = function (cfg) {
    if (!this.ready) return;
    cfg = cfg || {};
    var W = 40, H = 34;
    this._newScene('verdant', W, H, 41);
    var ponds = [{ x: 9, z: 9, rx: 3.4, rz: 2.4 }, { x: 31, z: 22, rx: 3.0, rz: 2.2 }];
    this._ground(function (x, z) {
      for (var i = 0; i < ponds.length; i++) {
        var p = ponds[i], dx = (x + 0.5 - p.x) / p.rx, dz = (z + 0.5 - p.z) / p.rz;
        if (dx * dx + dz * dz < 1) return 'water';
        if (dx * dx + dz * dz < 1.6) return 'sand';
      }
      // A winding dirt road north from the Sanctuary gate.
      var roadX = 20 + Math.round(Math.sin(z / 4.2) * 3);
      if (Math.abs(x - roadX) <= 0 || (x === roadX + 1 && z > 20)) return 'road';
      if (x >= 16 && x <= 24 && z >= 13 && z <= 17) return 'plaza';
      return (x * 5 + z * 11) % 13 < 2 ? 'sand' : 'grass';
    });
    this._obelisk({ id: 'exit', act: 'exit', label: 'Sanctuary', sub: 'Return home', x: 20.5, z: 31.2, glow: '#a8b4ff', h: 2.4 });
    this._obelisk({ id: 'menhir', x: 20.5, z: 15, glow: '#9cff9c', h: 3.2 });
    this.buildings.pop();
    var self = this;
    var groves = [[3, 3, 2.4], [6.4, 19, 2.2], [3.2, 27.4, 2.3], [13.2, 24.4, 2.0], [28.6, 4.2, 2.3], [35.6, 9.8, 2.2],
      [36.4, 28.6, 2.4], [26.8, 29.6, 2.1], [14.6, 5.2, 2.0], [33.4, 15.4, 2.2], [9.2, 31.0, 2.1], [24.8, 9.4, 2.0]];
    this._leafTrees(groves, false);
    this._leafTrees([[2.4, 14.4, 2.6], [37.4, 20.0, 2.5], [17.2, 1.8, 2.4], [30.4, 32.0, 2.3]], true);
    var bush = (SANC || '/img/campaign/sanctuary/') + 'decor/bush.webp';
    [[11.6, 14.2], [12.6, 15.0], [27.6, 13.6], [28.4, 14.6], [15.2, 21.8], [25.6, 22.4], [8.4, 23.2], [31.4, 7.6], [6.8, 12.6], [34.2, 25.4]]
      .forEach(function (p) { self._cutout(bush, p[0], p[1], 0.7, 1); });
    this._forestEdge('leaf');
    this._motes();
    this._wildRoamers(cfg.wilds || [], [[11.0, 17.6, 3.0], [28.8, 17.2, 3.0], [14.2, 9.6, 2.6], [27.2, 26.0, 2.8],
      [7.4, 25.6, 2.4], [33.0, 12.0, 2.6], [20.2, 6.4, 2.4], [12.4, 28.6, 2.2]]);
    this.spawn = { x: 20.5, z: 29.4 };
    this.setFollower(cfg.followerId, cfg.follower);
  };

  /** Instanced bushes, flower dots and rocks (cosmetic, no collision except rocks over 0.3). */
  World3D.prototype._clutter = function (bushes, flowers, rocks) {
    var S = this.scene, rnd = this.rnd, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), i, self = this;
    if (bushes.length) {
      var bm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), bushes.length);   // folded paper bushes
      bushes.forEach(function (b, k) { m4.compose(V3(b[0], b[2] * 0.55, b[1]), q, V3(b[2], b[2] * 0.7, b[2])); bm.setMatrixAt(k, m4); bm.setColorAt(k, col(pick(rnd, self._leafAt(b[0], b[1])))); });
      bm.castShadow = bm.receiveShadow = true; S.add(bm);
    }
    if (flowers.length) {
      var cover = root.CampaignGroundCover, fm = new THREE.InstancedMesh(cover ? cover.flowerGeometry() : new THREE.SphereGeometry(0.07, 5, 4), new THREE.MeshLambertMaterial({ vertexColors: !!cover }), flowers.length);
      var fc = ['#ffffff', '#ffd84a', '#ff8fb8', '#b48cff', '#ff7a5a'];
      flowers.forEach(function (f, k) { m4.makeTranslation(f[0], cover ? 0 : 0.08, f[1]); fm.setMatrixAt(k, m4); fm.setColorAt(k, col(fc[k % fc.length])); });
      S.add(fm);
    }
    if (rocks.length) {
      var rm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), rocks.length);
      var self = this;
      rocks.forEach(function (r, k) {
        var rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
        m4.compose(V3(r[0], r[2] * 0.42, r[1]), rq, V3(r[2] * 1.2, r[2] * 0.8, r[2]));
        rm.setMatrixAt(k, m4); rm.setColorAt(k, col(pick(rnd, ['#9a948a', '#8a847a', '#aaa498'])));
        if (r[2] > 0.3) self.circles.push({ x: r[0], z: r[1], r: r[2] });
      });
      rm.castShadow = !root.CampaignGroundCover; rm.receiveShadow = true; S.add(rm); this._loose = rocks;   // the ground cover lays a dark foot under each, which is all the shadow a stone needs
    }
  };

  /** Farm rows, orchards, tree groves and landmarks (camp, ruin, standing stones) from the area's outskirts data. */
  World3D.prototype._outskirts = function (ex, S, area) {
    var self = this, rnd = rng(hash(area.id) + 51), scene = this.scene, m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    // crops: instanced rows inside each farm rectangle, with fence posts
    var crops = [], posts = [];
    ex.farms.forEach(function (f) {
      var x0 = f[0] / S, z0 = f[1] / S, x1 = (f[0] + f[2]) / S, z1 = (f[1] + f[3]) / S, x, z;
      for (z = z0 + 0.7; z < z1 - 0.5; z += 0.9) for (x = x0 + 0.5; x < x1 - 0.4; x += 0.5) if (((Math.floor(z * 1.1)) % 3) !== 2) crops.push([x, z]);
      for (x = x0; x <= x1; x += 1.2) { posts.push([x, z0]); posts.push([x, z1]); }
      for (z = z0 + 1.2; z < z1; z += 1.2) { posts.push([x0, z]); posts.push([x1, z]); }
    });
    if (crops.length) {
      var cm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.34, 0.3), new THREE.MeshLambertMaterial({ color: col('#ffffff') }), crops.length);
      var cc = ['#6fae3a', '#86c04a', '#5e9a34', '#d7b83c'];
      crops.forEach(function (c, i) { m4.makeTranslation(c[0], 0.17, c[1]); cm.setMatrixAt(i, m4); cm.setColorAt(i, col(cc[i % 3 === 0 && i % 7 === 0 ? 3 : i % 3])); });
      scene.add(cm);   // knee-high rows in rows: their shadows only darkened each other
    }
    if (posts.length) {
      var pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), new THREE.MeshLambertMaterial({ color: col('#7a5a36') }), posts.length);
      posts.forEach(function (c, i) { m4.makeTranslation(c[0], 0.35, c[1]); pm.setMatrixAt(i, m4); });
      scene.add(pm);
    }
    // orchards: tidy rows of small leaf trees; groves: loose clusters
    var spots = [];
    ex.orchards.forEach(function (o) { for (var r = 0; r < o[3]; r++) for (var c = 0; c < o[2]; c++) spots.push([(o[0] + 40 + c * 70 + (rnd() - 0.5) * 12) / S, (o[1] + 40 + r * 70 + (rnd() - 0.5) * 12) / S, 1.7 + rnd() * 0.3]); });
    ex.groves.forEach(function (g) { for (var i = 0; i < g[2]; i++) { var a = rnd() * 6.28, d = Math.sqrt(rnd()) * g[3]; spots.push([(g[0] + Math.cos(a) * d) / S, (g[1] + Math.sin(a) * d) / S, 2 + rnd() * 0.8]); } });
    spots = spots.filter(function (sp) { return !self.isBlocked(sp[0], sp[1], 0.3); });
    if (spots.length) this._leafTrees(spots, this.L.edge === 'pine');
    // Siegeling meadows: dense wildflowers and tall-grass tufts, kept clear of anything built
    var mb = [], mf = [];
    (ex.meadows || []).forEach(function (m) {
      for (var i = 0, n = 190; i < n; i++) {
        var a = rnd() * 6.28, d = Math.sqrt(rnd()) * (m[2] - 20), fx = (m[0] + Math.cos(a) * d) / S, fz = (m[1] + Math.sin(a) * d) / S;
        if (self.isBlocked(fx, fz, 0.2) || self.kinds[Math.floor(fz) * self.mapW + Math.floor(fx)] !== 'grass') continue;
        if (i % 10 === 0) mb.push([fx, fz, 0.15 + rnd() * 0.15]); else mf.push([fx, fz]);
      }
    });
    this._meadow = mf;   // openLand prints them with the rest of the ground cover
    if (mb.length || (mf.length && !this._wild)) this._clutter(mb, this._wild && this._soft && root.CampaignGroundCover ? [] : mf, []);
    ex.pois.forEach(function (o) {
      var x = o.x / S, z = o.y / S;
      if (o.kind === 'camp') self._camp(x, z);
      else if (o.kind === 'ruin') self._ruins(x, z, rnd);
      else if (o.kind === 'stones') self._stones(x, z);
    });
  };

  World3D.prototype._camp = function (x, z, village) {
    var scene = this.scene, tents = village ? [] : [[-1.9, -0.6, '#c9a15a', 0.2], [1.8, -0.9, '#a8453a', -0.4], [0.2, -2.1, '#6f8fa8', 0.9]];
    tents.forEach(function (t) {
      var tent = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.6, 4), new THREE.MeshLambertMaterial({ color: col(t[2]), flatShading: true }));
      tent.position.set(x + t[0], 0.8, z + t[1]); tent.rotation.y = Math.PI / 4 + t[3]; tent.castShadow = tent.receiveShadow = true; scene.add(tent);
    });
    this._box(x - 0.45, z + 0.55, x + 0.45, z + 0.7, 0.14, '#5a3a20');
    this._box(x - 0.2, z + 0.25, x + 0.2, z + 0.9, 0.12, '#4a2f1a');
    var flame = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 5), new THREE.MeshBasicMaterial({ color: col('#ff9a3a') }));
    flame.position.set(x, 0.45, z + 0.6); scene.add(flame);
    this.lampSpots.push({ x: x, y: 1.1, z: z + 0.6, color: '#ff9a4a', i: 1.5, d: 8 });
    this._solidRect(x - 0.4, z + 0.3, x + 0.4, z + 0.9);
    tents.forEach(function (t) { this.circles.push({ x: x + t[0], z: z + t[1], r: 0.75 }); }, this);
    if (village) {
      this._box(x - 1.8, z - 0.2, x - 1.45, z + 1.2, 0.38, '#79563c');
      this._solidRect(x - 1.8, z - 0.2, x - 1.45, z + 1.2);
    }
    this._box(x + 1.4, z + 0.6, x + 2.0, z + 1.2, 0.5, '#a8743e'); this._solidRect(x + 1.4, z + 0.6, x + 2.0, z + 1.2);
  };

  World3D.prototype._ruins = function (x, z, rnd) {
    var self = this, col0 = '#a8a498';
    [[-2.4, 0, 2.6], [2.4, 0, 2.2], [-4.2, 1.2, 1.1], [3.9, 1.4, 0.8], [0.9, 2.6, 0.5]].forEach(function (p) {
      self._box(x + p[0] - 0.3, z + p[1] - 0.3, x + p[0] + 0.3, z + p[1] + 0.3, p[2], col0);
      self._solidRect(x + p[0] - 0.4, z + p[1] - 0.4, x + p[0] + 0.4, z + p[1] + 0.4);
    });
    this._box(x - 2.7, z - 0.3, x - 0.2, z + 0.3, 0.45, '#9a9488', 2.6); // lintel resting on the left pillar and a gap
    for (var i = 0; i < 7; i++) self._box(x - 3 + rnd() * 6, z + 0.8 + rnd() * 2.5, x - 2.7 + rnd() * 6, z + 1.1 + rnd() * 2.5, 0.15 + rnd() * 0.25, '#8a847a');
  };

  World3D.prototype._stones = function (x, z) {
    var scene = this.scene, n = 8, i;
    for (i = 0; i < n; i++) {
      var a = i / n * 6.283, h = 1.5 + (i % 3) * 0.3;
      var st = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.4), new THREE.MeshLambertMaterial({ color: col('#9a948a') }));
      st.position.set(x + Math.cos(a) * 2.2, h / 2, z + Math.sin(a) * 2.2); st.rotation.y = -a + 0.3; st.rotation.z = (i % 2 ? 0.05 : -0.06);
      st.castShadow = st.receiveShadow = true; scene.add(st);
      this.circles.push({ x: x + Math.cos(a) * 2.2, z: z + Math.sin(a) * 2.2, r: 0.4 });
    }
    var glow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 24), new THREE.MeshBasicMaterial({ color: col('#9cd8ff'), transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(x, 0.04, z); scene.add(glow);
  };

  // ------------------------------------------------------------------ generic areas (same description as the 2D map)
  var AREA_LOOK = { city: 'sanctuary', wild: 'verdant', fire: 'ember', ice: 'frost', wind: 'verdant', water: 'tide', earth: 'verdant', electric: 'storm' };
  var LAND_THEME = { ice: 'ice', wind: 'wind', fire: 'fire', earth: 'earth' };
  var AREA_PX = 40; // map pixels per 3D tile
  /** Smooth value noise (0..1) so sand and grass form natural patches instead of a checkerboard. */
  function patchNoise(x, z) {
    function n(i, j) { return (hash(i * 92821 + j * 68917) % 1000) / 1000; }
    var fx = x / 4, fz = z / 4, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    tx = tx * tx * (3 - 2 * tx); tz = tz * tz * (3 - 2 * tz);
    return (n(ix, iz) * (1 - tx) + n(ix + 1, iz) * tx) * (1 - tz) + (n(ix, iz + 1) * (1 - tx) + n(ix + 1, iz + 1) * tx) * tz;
  }
  function segDist(x, y, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    dx = x - a[0] - f * dx; dy = y - a[1] - f * dy;
    return Math.sqrt(dx * dx + dy * dy);   // asked a hundred thousand times a scene; hypot is several times slower
  }
  /** The caves and hovels of the Wildlands as named places, from the doors table (CampaignRooms). A cave's hill stands behind its door. */
  function wildDoors() {
    var doors = root.CampaignRooms ? root.CampaignRooms.doors : {};
    return Object.keys(doors).filter(function (id) { return doors[id].cave || doors[id].hovel; }).map(function (id) {
      var d = doors[id]; return { kind: d.cave ? 'cave' : 'hovel', id: id, x: d.x, y: d.y - (d.cave ? 70 : 24), name: d.name };
    });
  }

  /**
   * Outskirts the HD-2D world adds around every outdoor area (map pixels, may be negative). The original area stays where
   * it is for gameplay; the 3D world is just larger, so the player can walk out of town along the roads. Plain data.
   */
  function exploreFor(area) {
    if (area.indoor) return null;
    if (area.village || area.atlas) return { pad: { l: 0, t: 0, r: 0, b: 0 } };
    var W = area.width || 1120, H = area.height || 820;
    if (area.id === 'wildlands') {
      // A long route, not a town square: cities are 30-40 tiles apart with caves, Siegeling meadows and hamlets between.
      return {
        pad: { l: 240, t: 240, r: 240, b: 200 },
        trails: [],
        ponds: [[3950, 900, 170], [700, 2800, 150]],
        meadows: [[1500, 3320, 270], [3300, 2560, 270], [1400, 1010, 270]],
        pois: [
          { kind: 'ruin', x: 1150, y: 450, name: 'Fallen Arch' },
          { kind: 'camp', x: 4430, y: 3960, name: 'Drifters’ Camp' },
          { kind: 'stones', x: 1650, y: 250, name: 'Standing Stones' },
          { kind: 'pond', x: 3950, y: 900, name: 'Mirror Lake' },
          { kind: 'pond', x: 700, y: 2800, name: 'Hidden Pool' },
          { kind: 'meadow', x: 1500, y: 3320, name: 'Sunpetal Meadow' },
          { kind: 'meadow', x: 3300, y: 2560, name: 'Breezeway Meadow' },
          { kind: 'meadow', x: 1400, y: 1010, name: 'Frostmoss Meadow' }
        ].concat(wildDoors(), root.CampaignRooms ? root.CampaignRooms.villages : []),
        groves: [[4000, 300, 14, 190], [300, 600, 12, 170], [4700, 1600, 10, 160], [2000, 2800, 12, 200], [700, 3900, 12, 190]]
      };
    }
    return {
      pad: { l: 360, t: 320, r: 360, b: 320 },
      trails: [],
      ponds: [[-230, H + 160, 120]],
      farms: [[-330, H * 0.22, 230, 270]],
      orchards: [[W + 60, 120, 4, 5]],
      pois: [
        { kind: 'farm', x: -215, y: H * 0.22 + 135, name: 'Farmstead' },
        { kind: 'orchard', x: W + 170, y: 260, name: 'Orchard' },
        { kind: 'pond', x: -230, y: H + 160, name: 'Lily Pond' }
      ]
    };
  }

  /** Copy of an area moved by the outskirts' padding, with its roads continued to the new edge plus the extra trails. */
  function shiftArea(area, ex) {
    var l = ex.pad.l, t = ex.pad.t, W = area.width || 1120, H = area.height || 820;
    var pw = W + l + ex.pad.r, ph = H + t + ex.pad.b;
    function mv(p) { return [p[0] + l, p[1] + t]; }
    function out(a, b, edgeX, edgeY) { // continue a road from its end `a` (towards `b`) to the padded boundary, with a gentle bend
      var q = [a[0], a[1]];
      if (a[0] <= 8) q[0] = -l; else if (a[0] >= W - 8) q[0] = W + ex.pad.r;
      if (a[1] <= 8) q[1] = -t; else if (a[1] >= H - 8) q[1] = H + ex.pad.b;
      if (q[0] === a[0] && q[1] === a[1]) return [];
      var mid = [(a[0] + q[0]) / 2 + (q[1] !== a[1] ? 38 : 0), (a[1] + q[1]) / 2 + (q[0] !== a[0] ? -34 : 0)];
      return [mid, q];
    }
    var roads = (area.roads || []).map(function (pts) {
      var head = out(pts[0], pts[1]).reverse(), tail = out(pts[pts.length - 1], pts[pts.length - 2]);
      return head.concat(pts, tail).map(mv);
    });
    function pt(o) { return Object.assign({}, o, { x: o.x + l, y: o.y + t }); }
    var res = Object.assign({}, area, {
      width: pw, height: ph, roads: roads,
      actors: (area.actors || []).map(pt), props: (area.props || []).map(pt),
      trees: (area.trees || []).map(function (q) { return [q[0] + l, q[1] + t, q[2]]; }),
      spawn: area.spawn ? mv(area.spawn) : null,
      plaza: area.plaza ? { x: area.plaza.x + l, y: area.plaza.y + t, r: area.plaza.r } : null,
      homes: area.homes ? area.homes.map(pt) : area.homes,
      walls: area.walls ? { x0: area.walls.x0 + l, y0: area.walls.y0 + t, x1: area.walls.x1 + l, y1: area.walls.y1 + t,
        gate: [area.walls.gate[0] + l, area.walls.gate[1]] } : null
    });
    var own = area.land || {};   // what a planned town or hamlet lays out inside itself
    ['ponds', 'farms', 'orchards', 'meadows'].forEach(function (k) { if (own[k]) ex = Object.assign({}, ex, (function (o) { o[k] = (ex[k] || []).concat(own[k]); return o; })({})); });
    res.ex = {
      ponds: (ex.ponds || []).map(function (q) { return [q[0] + l, q[1] + t, q[2]]; }),
      farms: (ex.farms || []).map(function (q) { return [q[0] + l, q[1] + t, q[2], q[3]]; }),
      orchards: (ex.orchards || []).map(function (q) { return [q[0] + l, q[1] + t, q[2], q[3]]; }),
      groves: (ex.groves || []).map(function (q) { return [q[0] + l, q[1] + t, q[2], q[3]]; }),
      meadows: (ex.meadows || []).map(function (q) { return [q[0] + l, q[1] + t, q[2]]; }),
      trails: (ex.trails || []).map(function (pts) { return pts.map(mv); }),
      pois: (ex.pois || []).map(pt)
    };
    return res;
  }

  /**
   * The ground of an area from plain data: streets, doorstep walks, Sanctuary's round plaza and the houses that fill its
   * blocks, with one rule for what each tile is. loadArea builds it and the paper maps draw it (campaign-local-plan.js),
   * so a map cannot show a street Bob does not find. `area` already carries its outskirts (shiftArea).
   */
  function groundPlan(area, plaza) {
    var S = AREA_PX, ex = area.ex || {}, W = Math.ceil((area.width || 1120) / S), H = Math.ceil((area.height || 820) / S);
    ['ponds', 'farms', 'orchards', 'groves', 'trails', 'pois', 'meadows'].forEach(function (k) { ex[k] = ex[k] || []; });
    var roads = area.roads || [], city = area.palette !== 'wild';
    var aprops = (area.props || []).filter(function (p) { return !p.flatOnly; }), aactors = area.actors || [], fillers = [], paths = [], PW = W * S, PH = H * S, maxFill = Math.max(9, Math.round(PW * PH / 90000));
    var circus = null;
    if (plaza && area.plaza) circus = { x: area.plaza.x, y: area.plaza.y, r: area.plaza.r, cross: true };   // a planned town says where its circus is
    else if (plaza && city && !area.coreCity) {
      // the loop road: four or more points that start and end on the same east-west line (the boulevard also has
      // four points now it runs on outside the gate, but it starts and ends on one north-south line)
      var loop = roads.filter(function (pts) { var a = pts[0], b = pts[pts.length - 1]; return pts.length >= 4 && a[1] === b[1] && a[0] !== b[0]; })[0];
      if (loop) {
        var lx0 = Math.min.apply(null, loop.map(function (q) { return q[0]; })), lx1 = Math.max.apply(null, loop.map(function (q) { return q[0]; }));
        var ly0 = Math.min.apply(null, loop.map(function (q) { return q[1]; })), ly1 = Math.max.apply(null, loop.map(function (q) { return q[1]; }));
        circus = { x: (lx0 + lx1) / 2, y: (ly0 + ly1) / 2, r: 4.4 * S };
      }
    }
    function nearOnSeg(x, y, a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return [a[0] + f * dx, a[1] + f * dy];
    }
    function roadD(x, y) {
      var best = 1e9;
      roads.forEach(function (pts) { for (var i = 1; i < pts.length; i++) best = Math.min(best, segDist(x, y, pts[i - 1], pts[i])); });
      return best;
    }
    function roadNear(x, y, below) {
      var best = 1e9, at = null, wl = city && area.walls;
      // Inside a walled city a walkway joins a street inside the walls, never the road running past outside them.
      // below: only street points level with or in front of (south of) y, so a walk never runs back behind its building.
      function inside(q) { return (!below || q[1] >= y - 20) && (!wl || (q[0] > wl.x0 + 40 && q[0] < wl.x1 - 40 && q[1] > wl.y0 + 40 && q[1] < wl.y1 - 50)); }
      roads.forEach(function (pts) {
        for (var i = 1; i < pts.length; i++) {
          var q = nearOnSeg(x, y, pts[i - 1], pts[i]), cands = inside(q) ? [q] : [];
          if (!cands.length) for (var f = 0; f <= 1.0001; f += 0.04) {   // the nearest part of the street still inside
            var c = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
            if (inside(c)) cands.push(c);
          }
          cands.forEach(function (c) { var dd = Math.hypot(c[0] - x, c[1] - y); if (dd < best) { best = dd; at = c; } });
        }
      });
      return at;
    }
    function hit(r, q, pad) { return r[0] < q[2] + pad && r[2] > q[0] - pad && r[1] < q[3] + pad && r[3] > q[1] - pad; }
    ex.trails.forEach(function (pts) { for (var ti = 1; ti < pts.length; ti++) paths.push([pts[ti - 1], pts[ti]]); });
    // Story doorways and city gates get a dirt path to the nearest road; doorways start at the wall their door stands on.
    aactors.forEach(function (a) {
      if (a.villageGate) return;
      var front = a.doorway ? [a.x, a.y - S * 1.2] : a.act === 'travel' ? [a.x, a.y + S * 0.4] : a.act === 'realms' ? [a.x, a.y + S * 3.6] : null;
      if (!front) return;
      // Straight out of the door, then square turns only (never a diagonal), so the walk is whole tiles with a full
      // corner piece where it turns instead of a stair-stepped edge.
      var step = [a.x, Math.max(front[1], a.y) + S * 0.6], to = roadNear(step[0], step[1], true) || roadNear(step[0], step[1]);
      if (!to) return;
      // Along first, then down to the street: the street is level with or in front of the door, so no leg crosses the house.
      var bend = [to[0], step[1]];
      paths.push([front, step], [step, bend], [bend, to]);
    });
    // every hamlet gets a dirt spur from its front door to the nearest road
    var spurs = [];   // these run slantwise, so they need a second tile's width or the soft ground breaks them into scraps
    ex.pois.forEach(function (o) {
      if (o.kind !== 'hamlet') return;
      for (var li = 1; li < o.lane.length; li++) spurs.push([o.lane[li - 1], o.lane[li]].map(function (q) { return [o.x + q[0], o.y + q[1]]; }));
    });
    spurs.forEach(function (s) { paths.push(s); });
    if (city && !area.village && !area.atlas && !area.planned) {
      // Filler houses scattered along the roads (jittered grid), each with a dirt path from its door to the nearest road.
      var fr = rng(hash(area.id) + 21), themes = ['timber', 'sandstone', 'stone'];
      var blockers = aprops.map(function (q) { return [q.x - q.w / 2, q.y - q.h, q.x + q.w / 2, q.y]; });
      if (circus) blockers.push([circus.x - circus.r, circus.y - circus.r, circus.x + circus.r, circus.y + circus.r]);
      // Inside the city wall only: houses never straddle it or stand outside it.
      var wl = area.walls;
      if (wl) {
        blockers.push([0, 0, PW, wl.y0 + 40], [0, wl.y1 - 50, PW, PH], [0, 0, wl.x0 + 40, PH], [wl.x1 - 40, 0, PW, PH]);
      }
      ex.ponds.forEach(function (q) { blockers.push([q[0] - q[2], q[1] - q[2], q[0] + q[2], q[1] + q[2]]); });
      ex.farms.forEach(function (q) { blockers.push([q[0], q[1], q[0] + q[2], q[1] + q[3]]); });
      ex.orchards.forEach(function (q) { blockers.push([q[0], q[1], q[0] + q[2] * 70, q[1] + q[3] * 70]); });
      for (var gy = 140; gy < PH - 110 && fillers.length < maxFill; gy += 130) {
        for (var gx = 110; gx < PW - 100 && fillers.length < maxFill; gx += 160) {
          var fx = gx + (fr() - 0.5) * 70, fy = gy + (fr() - 0.5) * 50, fw = fr() < 0.4 ? 4 : 3, fd = 3;
          var rect = [fx - fw * S / 2, fy - fd * S, fx + fw * S / 2, fy];
          var ok = rect[0] > 80 && rect[2] < PW - 80 && rect[1] > 80 && rect[3] < PH - 110;
          ok = ok && roadD(fx, fy - fd * S / 2) < 280;
          [[rect[0], rect[1]], [rect[2], rect[1]], [rect[0], rect[3]], [rect[2], rect[3]], [fx, fy - fd * S / 2]].forEach(function (c) { if (roadD(c[0], c[1]) < 66) ok = false; });
          blockers.forEach(function (q) { if (hit(rect, q, 46)) ok = false; });
          aactors.forEach(function (a) { if (hit(rect, [a.x - 30, a.y - 30, a.x + 30, a.y + 30], 55)) ok = false; });
          if (area.spawn && hit(rect, [area.spawn[0] - 30, area.spawn[1] - 30, area.spawn[0] + 30, area.spawn[1] + 30], 60)) ok = false;
          if (!ok) continue;
          var door = [Math.round(fx / S) * S, fy + 14], to = roadNear(door[0], door[1]);
          blockers.push(rect);
          fillers.push({ x: fx, y: fy, w: fw, d: fd, theme: pick(fr, themes), wallH: 2.2 + fr() * 0.7, rect: rect, door: door });
          if (to) { var fb = Math.abs(to[0] - door[0]) > Math.abs(to[1] - door[1]) ? [to[0], door[1] + S] : [door[0], to[1]]; paths.push([door, [door[0], door[1] + S]], [[door[0], door[1] + S], fb], [fb, to]); }
        }
      }
    }
    function kind(x, z) {
      var px = (x + 0.5) * S, py = (z + 0.5) * S, wob = (hash(x * 73 + z * 151) % 17 - 8) * 1.4;
      // City streets are exact (no edge wobble): a wobbled tile on the street's half-width line left holes in the paving.
      var best = roadD(px, py) + (city ? 0 : wob), pbest = 1e9;
      paths.forEach(function (pt) { pbest = Math.min(pbest, segDist(px, py, pt[0], pt[1])); });
      for (var qi = 0; qi < ex.ponds.length; qi++) if (Math.hypot(px - ex.ponds[qi][0], py - ex.ponds[qi][1] ) < ex.ponds[qi][2] + wob * 0.5) return 'water';
      if (area.atlas && area.atlas.avenue) for (var ai = 1; ai < area.atlas.avenue.length; ai++) if (segDist(px, py, area.atlas.avenue[ai - 1], area.atlas.avenue[ai]) <= 85) return 'plaza';
      if (best <= (area.atlas ? 45 : area.planned ? area.planned.paving : 30)) return city ? 'plaza' : 'road';
      if (city) { if (pbest <= 22) return 'walk'; }
      else if (best <= 52 || pbest <= 24 || spurs.some(function (s) { return segDist(px, py, s[0], s[1]) <= 34; })) return 'road';
      for (qi = 0; qi < ex.farms.length; qi++) { var fm = ex.farms[qi]; if (px > fm[0] && px < fm[0] + fm[2] && py > fm[1] && py < fm[1] + fm[3]) return 'sand'; }
      for (qi = 0; qi < ex.meadows.length; qi++) if (Math.hypot(px - ex.meadows[qi][0], py - ex.meadows[qi][1]) < ex.meadows[qi][2] + wob) return 'grass';
      if (area.village && z > H - 3) return 'grass';   // the land outside starts as lawn: sand up to the sill would end in a ruled line
      return patchNoise(x, z) > 0.64 ? 'sand' : 'grass';
    }
    return { W: W, H: H, roads: roads, city: city, props: aprops, circus: circus, paths: paths, fillers: fillers, roadD: roadD, kind: kind };
  }
  /** An area with its outskirts on, as the 3D view walks it: { area, pad, plan }. For the maps; no scene is needed. */
  function planFor(area) {
    var ex = exploreFor(area) || { pad: { l: 0, t: 0, r: 0, b: 0 } }, out = shiftArea(area, ex);
    return { area: out, pad: ex.pad, plan: groundPlan(out, !area.coreCity && !area.village) };
  }

  /**
   * Builds the 3D scene for an area description from campaign-adventure-map.js (describeArea): ground from roads,
   * houses/arenas/shrines from props, trees, portal obelisks and rivals from actors, knights and wild roamers as sprites.
   * Map pixels become tiles at AREA_PX px per tile, so the same data drives the 2D and the HD-2D views.
   */
  World3D.prototype.loadArea = function (area, cfg) {
    if (!this.ready) return;
    cfg = cfg || {};
    var S = AREA_PX, self = this;
    var explore = cfg.outskirts === false ? null : exploreFor(area);
    this.origin = explore ? { x: explore.pad.l / S, z: explore.pad.t / S } : { x: 0, z: 0 };
    if (explore) area = shiftArea(area, explore);
    var ex = area.ex || { ponds: [], farms: [], orchards: [], groves: [], trails: [], pois: [] };
    ex.meadows = ex.meadows || [];
    var W = Math.ceil((area.width || 1120) / S), H = Math.ceil((area.height || 820) / S);
    this._newScene(!area.village && CITY_PALETTES[area.palette] ? area.palette + 'City' : (area.village && area.palette === 'ice' ? 'snowbound' : AREA_LOOK[area.palette] || 'verdant'), W, H, hash(area.id));
    this.pois = ex.pois.map(function (o) { return { kind: o.kind, name: o.name, x: o.x / S, z: o.y / S }; });
    if (area.atlas) {
      var atlas = area.atlas;
      ['T','U','B','D','M','Q','R'].forEach(function (k) {
        var pos = atlas.pins[k];
        self.pois.push({ kind:'landmark', name:atlas.names[k], x:pos[0]/S, z:pos[1]/S });
      });
    }
    var L = this.L, aactors = area.actors || [], plan = groundPlan(area, !!L.paperHouses);
    this.homes = area.homes || [];   // the front doors that open, where this scene has them (campaign-city-scape.js lays a mat at each)
    var roads = plan.roads, city = plan.city, aprops = plan.props, circus = plan.circus, paths = plan.paths, fillers = plan.fillers, roadD = plan.roadD;
    // Redesign phase 4: Sanctuary's centre is a round plaza (the circus) inside the loop road, with the fountain and
    // the city crest at its heart. Map px here; _ground and _roundPlaza get it in tiles.
    this._circus = circus ? { x: circus.x / S, z: circus.y / S, r: circus.r / S, cross: !!circus.cross } : null;
    this._atlasSeal = area.atlas ? area.atlas.pins.C.map(function (p) { return p / S; }) : null;
    this._wild = area.id === 'wildlands' ? this.origin : null;
    this._wells = aprops.filter(function (p) { return p.kind === 'spring'; }).map(function (p) { var b = p.to.split('-'); return { x: p.x / S, z: p.y / S, land: b[0], awake: b[1] === 'awake' }; });
    this._ground(plan.kind);
    if (area.atlas) this._atlasTerrain(area, S);
    // Build the roadside villages before scattering trees.
    ex.pois.forEach(function (o) {
      if (o.kind === 'hamlet') root.CampaignWayside.hamlet(self, { village: o.id, seed: hash('hamlet-' + o.name) + 5, x: o.x / S, z: o.y / S });
      else if (o.kind === 'cave') root.CampaignWayside.caveFront(self, o.id, o.x / S, o.y / S);
    });
    var theme = L.cityStyle ? L.cityStyle.house : area.palette === 'fire' ? 'sandstone' : area.palette === 'ice' ? 'stone' : 'timber';
    aprops.forEach(function (p, i) {
      var id = area.id + '-' + p.art + i, cx = p.x / S, bz = p.y / S, tw = p.w / S, th = p.h / S;
      if (p.art === 'wayside') {
        root.CampaignWayside.build(self, p, cx, bz);
      } else if (p.art === 'gate-landmark') {
        self._solidRect(cx + p.rect[0] / S, bz + p.rect[1] / S, cx + p.rect[2] / S, bz + 0.12);   // drawn with its gate (_cityGate)
      } else if (p.art === 'block') {
        root.CampaignCityScape.block(self, p, S, area.id);
      } else if (p.art === 'cave-front' || p.art === 'hamlet-front') {
        return;   // built with the other places above
      } else if (p.art === 'atlas-setpiece') {
        self._atlasSetpiece(p, S, theme);
      } else if (p.art === 'house') {
        var w = Math.max(3, Math.min(6, Math.round(tw * 0.85))), d = Math.max(3, Math.min(5, Math.round(th * 0.6)));
        self._house({ id: id, x: Math.round(cx - w / 2), z: Math.round(bz - d), w: w, d: d, wallH: 2.4, theme: theme, style: area.village && root.CampaignWayside ? root.CampaignWayside.hamletStyle(area.id) : null,
          service: p.service, awning: p.market ? ['#426c57', '#f4e8d0'] : p.service === 'broker' ? ['#54447a','#efcc82']
            : p.service === 'trader' ? ['#a24434','#ffdfb4'] : null });
        self._popOnly.push(self.buildings.pop());   // scenery, not an interaction
      } else if (p.art === 'campfire') {
        self._camp(cx, bz - 0.6, true);
      } else if (p.art === 'arena' && area.atlas && root.CampaignCity) {
        // The realm's landmark is its Legendary Temple. It stands where its arena did, pulled to the near edge of its lot and
        // turned to the seal, and Bob walks in at its own doors (landmarkStand has the numbers, for this view and the flat one).
        var C = area.atlas.pins.C, stand = root.CampaignAdventureMap.landmarkStand(area.id), side = stand.side, step = aactors.filter(function (a) { return a.landmark; })[0];
        self._sealView = { x: C[0] / S, z: C[1] / S, dx: side * (aactors.some(function (a) { return (a.act === 'knight' || a.act === 'talk') && (a.x - C[0]) * side < 0; }) ? 1.75 : 2) * (stand.level ? 1.2 : 1) };   // less when a Knight stands on the far side
        var mark = root.CampaignCity.landmark(self, area.id, cx - side * 0.3, bz - th * 0.35, stand.yaw, id,
          step && { id: 'a-' + step.act + '-' + Math.round(step.x) + '-' + Math.round(step.y), act: step.act, label: step.label, sub: step.sub, roomId: step.roomId, shut: step.act === 'temple-shut' });
        self._popOnly.push(self.buildings.splice(self.buildings.indexOf(mark), 1)[0]);
      } else if (p.art === 'element-garden') {
        root.CampaignCity.garden(self, area.id, cx, bz - 0.9);
      } else if (p.art === 'won-sign') {
        return;   // the square puts it up (campaign-world-city.js)
      } else if (p.art === 'arena') {
        self._arena({ id: id, x: cx, z: bz - th * 0.35, r: Math.max(2.4, tw * 0.4), banner: L.cityStyle ? L.cityStyle.banner : area.palette === 'ice' ? '#9ad8ff' : '#ff7a3a', atlas: !!area.atlas });
        self._popOnly.push(self.buildings.pop());   // scenery, not an interaction
      } else if (p.art === 'shrine') {
        self._pyramid({ id: id, x: cx - 2, z: bz - 4, w: 4, d: 4 });
        self._popOnly.push(self.buildings.pop());   // scenery, not an interaction
      } else if (p.art === 'fountain') {
        if (circus) self._fountain(circus.x / S, circus.y / S);
        else {
          var fz = bz - th * 0.3;
          if (L.cityStyle) {
            self._cityMedallion(cx, fz);
            self._cityFountain(cx, fz);
          } else self._fountain(cx, fz);
        }
      } else if (p.art === 'waystone' && !city && aactors.some(function (a) { return a.act === 'realms'; })) {
        return; // the Caravan post's paper camp stands here instead
      } else if (p.art === 'pillar' || p.art === 'waystone') {
        self._obelisk({ id: id, x: cx, z: bz - 0.4, glow: '#9cff9c', h: p.art === 'pillar' ? 1.8 : 2.6 });
        self._popOnly.push(self.buildings.pop());   // scenery, not an interaction
      } else if (p.art === 'sanctuary-gate' && !(area.walls && city) && !aactors.some(function (a) { return a.act === 'exit'; })) {
        // walled cities use the gatehouse doors (_wallGate); the Wildlands show Sanctuary's own wall and gate (_cityGate)
        self._gate({ id: id, x: cx, z: bz - 0.6, span: Math.max(2.4, tw * 0.6) });
      }
    });
    this._hamlet = !!area.village;
    if (area.village && root.CampaignWayside) root.CampaignWayside.green(this, area.id, area.green[0] / S, area.green[1] / S);
    if (area.walls) this._cityWalls(area.walls, S, area.palette);
    if (area.atlas) {
      var seal = area.atlas.pins.C;
      this._atlasCrest(seal[0] / S, seal[1] / S, area.id);
      if (root.CampaignCity) {
        var won = aprops.filter(function (p) { return p.art === 'won-sign'; })[0];
        root.CampaignCity.square(this, area.id, seal[0] / S, seal[1] / S, won && { x: won.x / S, z: won.y / S });
      }
      var El = root.CampaignElements, ringR = root.CampaignCity ? root.CampaignCity.PLAZA_R + 0.3 : 1.9;
      if (El && El.FLOW[area.id] && root.CampaignRoomsKit && area.atlas.avenue.length > 1) El.run(this, [El.gutters(this, area.id, root.CampaignRoomsKit,
        area.atlas.avenue.map(function (p) { return [p[0] / S, p[1] / S]; }), 1.72, [seal[0] / S, seal[1] / S, ringR])]);
    } else if (circus) this._roundPlaza();
    else if (area.walls && L.fineSetts && L.cityId) this._atlasCrest(area.walls.gate[0] / S, area.walls.y1 / S - 4.2, L.cityId);
    else if (area.walls && L.fineSetts) this._crest(area.walls.gate[0] / S, area.walls.y1 / S - 4.2);
    fillers.forEach(function (f, i) {
      var x0 = Math.round(f.rect[0] / S), z0 = Math.round(f.rect[1] / S);
      self._house({ id: area.id + '-home' + i, x: x0, z: z0, w: f.w, d: f.d, wallH: f.wallH, theme: f.theme, awning: i % 3 === 0 ? ['#c0392b', '#f4e8d0'] : null });
      self._popOnly.push(self.buildings.pop());   // scenery, not an interaction
    });
    /** On or beside an atlas town's paved square, where nothing grows (map px; pad in tiles). */
    function onSquare(px, py, pad) { return !!(area.atlas && root.CampaignCity && Math.hypot(px - area.atlas.pins.C[0], py - area.atlas.pins.C[1]) < (root.CampaignCity.PLAZA_R + pad) * S); }
    // Natural clutter: bushes beside houses, flower patches, rocks, crates and barrels near doors.
    (function () {
      var dr = rng(hash(area.id) + 33), bushes = [], flowers = [], rocks = [];
      function free(x, z) {
        var k = self.kinds[Math.floor(z) * W + Math.floor(x)];
        if (self.isBlocked(x, z, 0.35) || k === 'plaza' || k === 'road' || k === 'walk' || onSquare(x * S, z * S, 0.4)) return false;
        // In a town laid out by hand nothing is dropped beside a street: its verges are part of the way through.
        if ((area.village || area.planned) && roadD(x * S, z * S) < 62) return false;
        // rocks and bushes keep a step clear of every walkway and doorway, so nothing sits in a path
        for (var pi = 0; pi < paths.length; pi++) if (segDist(x * S, z * S, paths[pi][0], paths[pi][1]) < S * 1.3) return false;
        return !aactors.some(function (a) { return a.doorway && Math.hypot(a.x - x * S, a.y - z * S) < S * 2; });
      }
      fillers.forEach(function (f) {
        var x0 = f.rect[0] / S, x1 = f.rect[2] / S, zf = f.rect[3] / S;
        [[x0 - 0.35, zf - 0.5], [x1 + 0.35, zf - 0.6], [x0 + 0.5, zf + 0.35], [x1 - 0.5, zf + 0.35]].forEach(function (b, k) {
          if (k > 1 && dr() < 0.4) return;
          if (free(b[0], b[1])) bushes.push([b[0], b[1], 0.5 + dr() * 0.3]);
        });
        for (var k = 0; k < 4; k++) { var fx = x0 + dr() * (x1 - x0), fz = zf + 0.4 + dr() * 0.9; if (free(fx, fz)) flowers.push([fx, fz]); }
        if (dr() < 0.6) {
          var cx = (dr() < 0.5 ? x0 - 0.7 : x1 + 0.7), cz = zf - 0.4;
          if (free(cx, cz)) { self._box(cx - 0.25, cz - 0.25, cx + 0.25, cz + 0.25, 0.5, '#a8743e'); self._box(cx - 0.2, cz - 0.2 + 0.55, cx + 0.2, cz + 0.2 + 0.55, 0.4, '#8a5a2b'); self._solidRect(cx - 0.4, cz - 0.4, cx + 0.4, cz + 0.9); }
        }
      });
      for (var k = 0, kn = Math.round(W * H / 22); k < kn; k++) {
        var x = 1 + dr() * (W - 2), z = 1 + dr() * (H - 2);
        if (!free(x, z)) continue;
        if (dr() < 0.45) rocks.push([x, z, 0.18 + dr() * 0.22]); else if (dr() < 0.6) bushes.push([x, z, 0.35 + dr() * 0.3]); else if (!self._wild) for (var j = 0; j < 4; j++) flowers.push([x + (dr() - 0.5) * 0.9, z + (dr() - 0.5) * 0.9]);
      }
      self._clutter(bushes, flowers, rocks);
    })();
    var trees = (area.trees || []).filter(function (t) {
      // Inside the redesigned walls the avenues and the plaza ring replace the hand-scattered trees, which stood on
      // paths and in front of doors; the ones outside the walls stay.
      var wl = area.walls;
      return !(circus && wl && t[0] > wl.x0 && t[0] < wl.x1 && t[1] > wl.y0 && t[1] < wl.y1);
    }).map(function (t) { return [t[0] / S, t[1] / S, 2.2 * (t[2] || 1)]; });
    if (!trees.length) {
      var rnd = rng(hash(area.id) + 7);
      for (var k = 0; k < 14; k++) { var tx = rnd() < 0.5 ? 1.5 + rnd() * 3 : W - 1.5 - rnd() * 3; trees.push([tx, 2 + rnd() * (H - 4), 2.2]); }
    }
    // Open country: woods thicken in noise-shaped patches away from the roads and trails
    if (!city) {
      var wr = rng(hash(area.id) + 61);
      for (var wk = 0, wn = Math.round(W * H / (W * H > 4000 ? 9 : 5)); wk < wn; wk++) {
        var wx = 1 + wr() * (W - 2), wz = 1 + wr() * (H - 2), wpx = wx * S, wpy = wz * S;
        if (patchNoise(wx * 0.8, wz * 0.8) < 0.56 || wr() < 0.35) continue;
        if (roadD(wpx, wpy) < 92 || self.isBlocked(wx, wz, 0.4)) continue;
        // A hamlet's woods stand round it, not in it: its streets, plots and back lanes are open ground.
        if (area.village && wpx > 170 && wpx < area.width - 170 && wpy > 150 && wpy < area.height - 190) continue;
        if (ex.meadows.some(function (m) { return Math.hypot(wpx - m[0], wpy - m[1]) < m[2] + 20; })) continue;
        var near = false;
        for (var pi = 0; pi < paths.length && !near; pi++) if (segDist(wpx, wpy, paths[pi][0], paths[pi][1]) < 70) near = true;
        for (pi = 0; pi < aactors.length && !near; pi++) if (Math.hypot(wpx - aactors[pi].x, wpy - aactors[pi].y) < 110) near = true;
        if (!near) trees.push([wx, wz, 1.9 + wr() * 0.8]);
      }
    }
    // Nothing hides a wonder by the road, a gate or a hamlet.
    var sights = aprops.filter(function (p) { return p.art === 'wayside' || p.art === 'gate-landmark' || p.art === 'hamlet-front'; }).concat(aactors.filter(function (q) { return !city && !area.village && q.act === 'realms'; }).map(function (q) { return { x: q.x, y: q.y - 60 }; }));
    if (sights.length) trees = trees.filter(function (t) { return !sights.some(function (p) { var dx = t[0] - p.x / S, dz = t[1] - p.y / S, big = p.art !== 'wayside'; if (p.art === 'hamlet-front') return Math.abs(dx) < 5.4 && dz > -5.2 && dz < 9; if (p.art === 'gate-landmark') return dz < 2 ? Math.abs(dx) < p.w / 2 / S + 1.8 && dz > -9.5 : Math.abs(dx) < 4.6 && dz < 11; return Math.abs(dx) < (big ? 4 : 1.9) && dz > (big ? -2 : -1.2) && dz < (big ? 9 : 4.8); }); });
    // Emberfall wears autumn leaves instead of palms; the same colours feed the forest edge below
    var autumn = area.palette === 'fire';
    if (L.cityId && root.CampaignCity) this.L = Object.assign({}, L, { leaf: root.CampaignCity.STYLE[L.cityId].leaf }, autumn ? { edge: 'tree' } : null);
    else if (autumn) this.L = Object.assign({}, L, { leaf: ['#d9742a', '#e8923a', '#c4561e', '#f0b04a', '#a8401c'], edge: 'tree' });
    // street trees and lamps along the roads of towns, kept clear of buildings and doorways
    var props = area.props || [], actors = area.actors || [], placed = [];
    function clear(px, py, pad) {
      if (area.village && roadD(px, py) < 60) return false;   // a hamlet's lanes are narrow enough without a trunk in them
      if ((area.homes || []).some(function (h) { return Math.abs(h.x - px) < 34 && py > h.y - 10 && py < h.y + 62; })) return false;   // a home's front step
      var i, p;
      var way = area.atlas && area.atlas.avenue;   // the high street stays clear from kerb to kerb
      for (i = 1; way && i < way.length; i++) if (segDist(px, py, way[i - 1], way[i]) < 92) return false;
      if (area.village && Math.hypot(px - area.green[0], py - area.green[1] + 35) < 170) return false;   // the hamlet's green and the house behind it
      if (area.atlas && root.CampaignCity && (pad > 20 ? root.CampaignCity.coversSquare((px - area.atlas.pins.C[0]) / S, (py - area.atlas.pins.C[1]) / S) : onSquare(px, py, 0.6))) return false;
      for (i = 0; i < props.length; i++) { p = props[i]; if (px > p.x - p.w / 2 - pad && px < p.x + p.w / 2 + pad && py > p.y - p.h - pad && py < p.y + pad) return false; }
      for (i = 0; i < fillers.length; i++) { p = fillers[i].rect; if (px > p[0] - pad && px < p[2] + pad && py > p[1] - pad && py < p[3] + pad + 30) return false; }
      for (i = 0; i < paths.length; i++) if (segDist(px, py, paths[i][0], paths[i][1]) < 34) return false;
      for (i = 0; i < actors.length; i++) if (Math.hypot(px - actors[i].x, py - actors[i].y) < 70) return false;
      for (i = 0; i < placed.length; i++) if (Math.hypot(px - placed[i][0], py - placed[i][1]) < 90) return false;
      if (circus && Math.hypot(px - circus.x, py - circus.y) < circus.r + 20) return false;
      var wl = area.walls;
      if (wl && px > wl.x0 - pad - 40 && px < wl.x1 + pad + 40 && py > wl.y0 - pad - 40 && py < wl.y1 + pad + 40 &&
        !(px > wl.x0 + pad + 40 && px < wl.x1 - pad - 40 && py > wl.y0 + pad + 40 && py < wl.y1 - pad - 40)) return false;
      return px > 50 && py > 50 && px < area.width - 50 && py < area.height - 50;
    }
    var onGround = function (px, py) {
      var k = self.kinds[Math.floor(py / S) * W + Math.floor(px / S)];
      return (k === 'grass' || k === 'sand') && !self.solid[Math.floor(py / S) * W + Math.floor(px / S)];
    };
    if (city && circus) {
      // Redesign phase 4: avenues, not scatter. Street trees stand in matched pairs either side of each street at a
      // steady spacing, lamps between them, and a ring of palms frames the round plaza; all on open ground only.
      var lamps2 = [], k2 = 0;
      roads.forEach(function (pts) {
        for (var i = 1; i < pts.length; i++) {
          var a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
          for (var d = 80; d < len - 40; d += 130, k2++) {
            var cx = a[0] + (b[0] - a[0]) * d / len, cy = a[1] + (b[1] - a[1]) * d / len;
            if (Math.hypot(cx - circus.x, cy - circus.y) < circus.r + 70) continue;
            if (k2 % 2) {
              var wide = area.planned ? area.planned.paving - 30 : 0;   // a planned town's wider paving pushes its kerbside trees and lamps out with it
              var ls = (k2 >> 1) % 2 ? 1 : -1, lx = cx + nx * (50 + wide) * ls, ly = cy + ny * (50 + wide) * ls;
              if (clear(lx, ly, 10) && onGround(lx, ly)) { lamps2.push([lx / S, ly / S]); placed.push([lx, ly]); }
              continue;
            }
            [-1, 1].forEach(function (side) {
              var tx = cx + nx * (66 + (area.planned ? area.planned.paving - 30 : 0)) * side, ty = cy + ny * (66 + (area.planned ? area.planned.paving - 30 : 0)) * side;
              if (clear(tx, ty, 24) && onGround(tx, ty)) { trees.push([tx / S, ty / S, 1.9]); placed.push([tx, ty]); }
            });
          }
        }
      });
      for (var pa = 0; pa < 12; pa++) {
        var ang = (pa + 0.5) / 12 * Math.PI * 2, rx = circus.x + Math.cos(ang) * (circus.r + 34), ry = circus.y + Math.sin(ang) * (circus.r + 34);
        if (onGround(rx, ry) && clear(rx, ry, 10)) { trees.push([rx / S, ry / S, 1.8]); placed.push([rx, ry]); }
      }
      lamps2.slice(0, 12).forEach(function (l) { self._lamp(l[0], l[1]); });
    } else if (city) {
      var lamps = [], rr = rng(hash(area.id) + 11), step = 0;
      roads.forEach(function (pts) {
        for (var i = 1; i < pts.length; i++) {
          var a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
          for (var d = 60; d < len - 30; d += 110, step++) {
            var side = step % 2 ? 1 : -1, off = 62 + rr() * 14, cx = a[0] + (b[0] - a[0]) * d / len, cy = a[1] + (b[1] - a[1]) * d / len;
            var tx = cx + nx * off * side, ty = cy + ny * off * side;
            if (step % 3 === 0) { if (clear(cx - nx * 44 * side, cy - ny * 44 * side, 10)) { lamps.push([(cx - nx * 44 * side) / S, (cy - ny * 44 * side) / S]); placed.push([cx - nx * 44 * side, cy - ny * 44 * side]); } }
            else if (clear(tx, ty, 24)) { trees.push([tx / S, ty / S, 1.7 + rr() * 0.5]); placed.push([tx, ty]); }
          }
        }
      });
      lamps.slice(0, 10).forEach(function (l) { self._lamp(l[0], l[1]); });
    }
    if (L.edge === 'palm' && !autumn) this._palms(trees.map(function (t) { return [t[0], t[1], 1.0]; }));
    else if (this._wild && root.CampaignWorldGround) {
      // firs take over from leaf trees as the land turns to snow
      var isFir = function (t) { var r = root.CampaignWorldGround, o = self._wild, px = (t[0] - o.x) * S, py = (t[1] - o.z) * S; return r.near(px, py).fir && r.weights(px, py)[0] > 0.35 + (hash(t[0] * 53) % 100) / 400; };
      this._leafTrees(trees.filter(function (t) { return !isFir(t); }), false);
      this._leafTrees(trees.filter(isFir), true);
    } else this._leafTrees(trees, L.edge === 'pine');
    if (circus) this._cityProps(area.walls ? { gx: area.walls.gate[0] / S, z1: area.walls.y1 / S } : null, aactors.map(function (a) { return [a.x / S, a.y / S]; }));
    var villagers = [];
    (area.actors || []).forEach(function (a) {
      var x = a.x / S, z = a.y / S;
      if (a.act === 'villager') { villagers.push({ id: a.person, x: x, z: z, label: a.label, sprite: a.sprite, stationary: !!a.roomId }); return; }
      var actorId = 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y);
      if (a.villageGate) {
        // outside, the name lies on the threshold: higher up it would cover the square behind the gate
        var gate = self._register({ id: actorId, act: a.act, label: a.label, sub: 'Walk through' },
          [], [x - 0.7, z - 0.4, x + 0.7, z + 0.4, area.village ? 0.7 : -0.4], [x, z]);
        gate.walkIn = true;
        return;
      }
      if (a.act === 'village-save') {
        self._obelisk({ id: actorId, act: a.act, label: a.label, x: x, z: z - 0.9, h: 0.95, glow: '#9cffcf' });
        return;
      }
      if (a.act === 'village-rest') {
        // The bounds are the tiles the camp blocks (_camp's bench, fire and crate, each filling whole tiles), so the map
        // can offer the rest from whichever side Bob walks up to. The point itself lies below the fire, out of reach from above.
        self._register({ id: actorId, act: a.act, label: a.label }, [],
          [Math.floor(x - 1.8), Math.floor(z - 1.575), Math.ceil(x + 2), Math.ceil(z - 0.175), 0.7], [x, z]);
        return;
      }
      if (a.objective === 'crate') {
        root.CampaignWayside.build(self, { kind: 'parcel', r: 0.36 * S }, x, z);   // with the circle it blocks
        self._register({ id: actorId, act: a.act, label: a.label, sub: 'Inspect' },
          [], [x - 0.38, z - 0.33, x + 0.38, z + 0.33, 1.2], [x, z + 0.7]);
        return;
      }
      if (a.act === 'challenger') {
        self._knightNpcs([{ id: a.person, x: x, z: z, act: a.act, sub: a.sub, r: 0.45,
          def: { id: a.person, name: a.label }, tex: self._challengerTex(a.person) }]);
        return;
      }
      if (a.act === 'well' || a.act === 'look') {   // the well's card and the town's own corner already stand there
        self._register({ id: actorId, act: a.act, label: a.label, sub: a.sub }, [], [x - 0.8, z - 1.6, x + 0.8, z - 0.6, a.act === 'well' ? 2.4 : 1.4], [x, z]);
        return;
      }
      if (a.act === 'wild-foe' || a.act === 'wild-ambush') return; // roamers are added below
      // Rival squires: guarding a road, waiting at the Sanctuary gate (the foil), or newly knighted beside a Knight.
      if ((a.act === 'road-rival' || a.act === 'spar-rival' || a.act === 'knighted') && KNIGHT_NPCS[a.person] && KNIGHT_NPCS[a.person].lazy && self.knightTex) {
        var def = KNIGHT_NPCS[a.person];
        if (!self.knightTex[a.person]) self.knightTex[a.person] = self._atlasBag(def.dir + 'atlas.webp?v=' + def.v);
        self._knightNpcs([{ id: a.person, x: x, z: z, act: a.act, sub: a.sub || 'Rival' }]);
        return;
      }
      if (a.act === 'knight' || a.act === 'talk' || a.act === 'city-knight') {
        if (KNIGHT_NPCS[a.person] && self.knightTex && self.knightTex[a.person]) {
          self._knightNpcs([{ id: a.person, x: x, z: z, act: a.act, sub: a.label }]);
          return;
        }
      }
      if ((a.act === 'knight' || a.act === 'talk') && L.cityId && root.CampaignCity) {
        root.CampaignCity.knight(self, { id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, landId: a.landId, label: a.label, sub: a.sub, x: x, z: z }, L.cityId);
        return;
      }
      // Bob's Outer Knight (Quest 2): a marker in their element's colour, with their card stood up beside it like a paper
      // standee until they get a walking sprite. The card only shows once its art loads.
      if (a.act === 'outer-knight') {
        var OUTER_GLOW = { WATER: '#7cc8ff', METAL: '#d8dde6', ELECTRIC: '#ffe45a', POISON: '#c48aff' };
        if (a.artUrl && root.SiegeSprites) self._cutout(root.SiegeSprites.cutoutSrc(a.artUrl, 360), x - 0.95, z - 0.1, 1.9, 0.72);
        self._obelisk({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, label: a.label, sub: a.sub, x: x, z: z,
          glow: OUTER_GLOW[String(a.element || '').toUpperCase()] || '#ffe08a', h: 1.9 });
        return;
      }
      if (a.landmark) return;   // built into the landmark itself, above
      if (a.doorway) {
        var hole = root.CampaignRooms && root.CampaignRooms.doors[a.roomId], caveDoor = !!(hole && (hole.cave || hole.hovel));
        if (L.paperHouses && !caveDoor) self._shopDress(a.roomId, x, z);   // redesign phase 3: each shop dressed as itself
        self._doorMark({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, label: a.label, sub: a.sub || 'Enter', x: x, z: z, snap: true, noDoor: caveDoor,
          glow: a.act === 'temple' || a.act === 'ceremony' || a.act === 'act2-arena' ? '#ffe08a' : undefined });
        return;
      }
      if (a.atlasExit) {
        self._wallGate({id:actorId,act:a.act,label:a.label,sub:'Leave the region'},
          { gate:[a.x,60],y1:a.y+20 }, S, area.palette);
        root.CampaignCityScape.walls(self, area.id, x, (a.y + 20) / S, 60 / S);
        self._approaches.push({ x: x, z: z - 3, reach: 9, back: 0.2, north: 1.6 });
        return;
      }
      if (a.act === 'woods' && area.walls && city) {
        self._wallGate({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, label: a.label, sub: a.sub || 'Leave the city' }, area.walls, S, area.palette);
        return;
      }
      if (a.act === 'exit' && !city) {   // Sanctuary City seen from the Wildlands: its north wall and gate
        self._cityGate({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, label: a.label, sub: a.sub || 'Enter city', x: x, z: z - 0.3, theme: 'city', face: -1, wings: 9, sides: true });
        root.CampaignCityScape.homeRoofs(self, root.CampaignWayside.hamletStyle(''), x, z - 0.3, 12);
        return;
      }
      if (a.act === 'travel') {
        self._cityGate({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, landId: a.landId, label: a.label, sub: a.sub || 'Enter city', x: x, z: z, theme: LAND_THEME[a.landId] || 'city' });
        return;
      }
      if (a.act === 'realms') {
        var post = { id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, landId: a.landId, label: a.label, sub: a.sub || 'Travel', x: x, z: z };
        root.CampaignWayside.caravan(self, post, hash(post.id) + 5);
        return;
      }
      // The city arena's own gate is its way in: walking through it opens the arena menu, with no marker spire.
      if (a.act === 'preset' && city && self._arenaAt && self._arenaAt.gate) {
        var ag = self._arenaAt.gate;
        var aentry = self._register({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, label: a.label, sub: a.sub || 'Enter the arena' },
          [], [ag.x - ag.w / 2, ag.z - 0.3, ag.x + ag.w / 2, ag.z + 0.3, ag.h + 0.6], [ag.x, ag.z + 0.55]);
        aentry.walkIn = true; aentry.door = ag.door;
        return;
      }
      // Unnamed rivals are a townsfolk duelist on foot (they used to be a Bob look-alike / a marker spire).
      if ((a.act === 'rival' || a.act === 'road-rival') && a.sprite) {
        self._knightNpcs([{ id: a.person, x: x, z: z, act: a.act, sub: a.sub || 'Rival', r: 0.6,
          def: { id: a.person, name: a.label }, tex: self._challengerTex(a.sprite) }]);
        return;
      }
      var glow = a.act === 'rival' || a.act === 'road-rival' ? '#ff6a6a' : a.act === 'legendary' ? '#ffe08a' : '#a8b4ff';
      self._obelisk({ id: 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y), act: a.act, landId: a.landId, label: a.label, sub: a.sub, x: x, z: z, glow: glow, h: a.portal ? 2.4 : 1.6 });
    });
    if (villagers.length) this._travelers(villagers);
    this._raiderPosts(area);
    var wilds = (area.actors || []).filter(function (a) { return a.card && (a.act === 'wild-foe' || a.act === 'wild-ambush'); });
    if (wilds.length) this._wildRoamers(wilds.map(function (a) { return a.card; }), wilds.map(function (a) { return [a.x / S, a.y / S, 2.6]; }));
    this._outskirts(ex, S, area);
    var villageExit = area.village && aactors.find(function (a) { return a.act === 'leave-room'; });
    var gateX = villageExit ? villageExit.x / S : area.atlas ? area.atlas.pins.G[0] / S : undefined, Cover = this._soft && root.CampaignGroundCover;
    var ahead = Cover && gateX != null ? function (z) { return Cover.roadX(gateX, z, area.id); } : null;
    this._forestEdge(autumn ? 'leaf' : L.edge === 'palm' ? 'palm' : L.edge === 'pine' ? 'pine' : 'leaf', gateX, ahead);
    if (Cover) {
      // what must stay easy to see, with how much clear ground it gets (tiles); a wild Siegeling keeps its whole round
      var keep = aactors.map(function (a) { return [a.x / S, a.y / S, a.act === 'wild-foe' || a.act === 'wild-ambush' ? 4.7 : a.portal ? 3.4 : 2.8]; }).concat(aprops.map(function (p) { return [p.x / S, p.y / S - 0.3, 1.9 + (p.r || 0) / S]; }));
      if (area.spawn) keep.push([area.spawn[0] / S, area.spawn[1] / S, 1.6]);
      if (this._wild) {
        var post = aactors.filter(function (a) { return a.act === 'realms'; })[0];
        Cover.openLand(this, keep.concat(this.pois.map(function (o) { return [o.x, o.z, o.kind === 'hamlet' ? 5.6 : 4.4]; })), post ? [post.x / S, post.y / S] : null, this._meadow, ex.ponds.map(function (q) { return [q[0] / S, q[1] / S, q[2] / S]; }));
      } else if (gateX != null) {
        var realm = L.cityId || (root.CampaignWayside.HAMLETS[area.id] || {}).style, style = L.cityId ? root.CampaignCity.STYLE[L.cityId] : root.CampaignWayside.hamletStyle(area.id);
        var lawn = area.atlas ? root.CampaignAdventureMap.ATLAS_GROUND[area.id][0] : L.grass[0];
        if (area.atlas) Cover.lawns(this, area.id, style, L, lawn, keep);
        Cover.apron(this, { id: area.id, realm: realm, style: style, look: L, ground: lawn, gate: gateX, felt: this._stock.felt, kraft: this._stock.kraft, paving: L.stone[0] });
      } else Cover.edges(this, L, ex.ponds.map(function (q) { return [q[0] / S, q[1] / S, q[2] / S]; }));
    }
    if (area.atlas) this._openTown(area, S);
    this._motes(this._wild ? 'home' : L.cityId || (area.village && (root.CampaignWayside.HAMLETS[area.id] || {}).style) || 'sanctuary');
    this.spawn = { x: (area.spawn ? area.spawn[0] : area.width / 2) / S, z: (area.spawn ? area.spawn[1] : area.height / 2) / S };
    this.setFollower(cfg.followerId, cfg.follower);
    // Cities open like a pop-up book: every building, wall piece and tower lies flat and folds up on the first frame.
    this._keepStanding = !!cfg.fromIndoors;
    this._popPending = city && !cfg.noPopUp && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  // ------------------------------------------------------------------ pop-up book
  /**
   * Fold every registered building up from the page, rippling out from Bob. Each one swings on a hinge at its edge
   * farthest from the city's middle (wide pieces on their north or south edge, long side walls on their outer edge),
   * from flat to upright with a small overshoot. When all are up the parts go back to their own parents unchanged.
   * Godot: a Tween per building on a hinge Node3D (rotation from -90 deg to 0, TRANS_BACK / EASE_OUT), staggered by distance.
   */
  World3D.prototype._startPopUp = function (px, pz) {
    var S = this.scene, list = [], mx = 0, mz = 0, n = 0, rnd = this.rnd, all = this.buildings.concat(this._popOnly || []);
    all.forEach(function (bd) { if (bd.parts.length) { mx += bd.cx; mz += bd.cz; n++; } });
    if (!n) return;
    mx /= n; mz /= n;
    // Coming back out of a building: that building was standing all along (Bob was inside), so it skips the fold.
    var inside = null;
    if (this._keepStanding) {
      var bestD = 2.5;
      all.forEach(function (bd) {
        var dx = Math.max(bd.x0 - px, 0, px - bd.x1), dz = Math.max(bd.z0 - pz, 0, pz - bd.z1), d = Math.hypot(dx, dz);
        if (bd.parts.length && d < bestD) { bestD = d; inside = bd; }
      });
    }
    all.forEach(function (bd) {
      if (bd === inside) return;
      var parts = bd.parts.filter(function (p) { return p.parent; });
      if (!parts.length) return;
      var wide = bd.x1 - bd.x0 >= bd.z1 - bd.z0, hinge = new THREE.Group(), axis, from;
      if (wide) {
        var south = bd.cz > mz;
        hinge.position.set(bd.cx, 0, south ? bd.z1 : bd.z0);
        axis = 'x'; from = south ? Math.PI / 2 : -Math.PI / 2;
      } else {
        var east = bd.cx > mx;
        hinge.position.set(east ? bd.x1 : bd.x0, 0, bd.cz);
        axis = 'z'; from = east ? -Math.PI / 2 : Math.PI / 2;
      }
      S.add(hinge);
      hinge.updateMatrixWorld(true);
      var homes = parts.map(function (p) { return p.parent; });
      parts.forEach(function (p) { hinge.attach(p); });
      hinge.rotation[axis] = from;
      var delay = Math.min(1.3, Math.hypot(bd.cx - px, bd.cz - pz) * 0.055) + rnd() * 0.08;
      list.push({ hinge: hinge, parts: parts, homes: homes, axis: axis, from: from, delay: delay });
    });
    // Timed by frame time (capped per frame) so a first-frame hitch (shader compile, textures) cannot skip the show.
    this._pop = { t: -0.25, list: list };
  };

  World3D.prototype._stepPopUp = function (dt) {
    var pop = this._pop, S = this.scene, DUR = 0.65, left = 0;
    if (!pop) return;
    pop.t += Math.min(dt, 1 / 30);
    function backOut(t) { var c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
    pop.list.forEach(function (e) {
      if (e.done) return;
      var t = Math.max(0, Math.min(1, (pop.t - e.delay) / DUR));
      e.hinge.rotation[e.axis] = e.from * (1 - backOut(t));
      if (t < 1) { left++; return; }
      e.hinge.rotation[e.axis] = 0;
      e.hinge.updateMatrixWorld(true);
      e.parts.forEach(function (p, i) { e.homes[i].attach(p); });
      S.remove(e.hinge);
      e.done = true;
    });
    if (!left) this._pop = null;
  };

  // ------------------------------------------------------------------ interiors (rooms from campaign-rooms.js)
  /** A glowing ring on the ground with a floating tag: doors and exits. */
  World3D.prototype._doorMark = function (def) {
    var dz = def.z;
    // Outdoors the door stands against its building's front wall, so walking up to the house is walking through it.
    if (def.snap) for (var s = 0.1; s <= 1.8; s += 0.1) if (this.isBlocked(def.x, def.z - s)) { dz = def.z - s + 0.1; break; }
    // Exits (def.out): the door stands in the room's front edge, the first solid tile row south of the mark, and
    // swings outward; Bob walks out through it from inside, where the trigger sits on the last free spot.
    if (def.out) {
      var tx = Math.floor(def.x), row = -1;
      for (var tz = Math.floor(def.z); tz < Math.min(this.mapH, Math.floor(def.z) + 4); tz++) if (this.solid[tz * this.mapW + tx]) { row = tz; break; }
      // A cave mouth has no wall: its edge is the bottom of the map, where isBlocked stops Bob.
      if (row < 0 && this.mapH - 0.6 - def.z < 3) row = this.mapH - 0.6;
      if (row >= 0) {
        var inZ = row - 0.35;
        while (inZ > def.z - 1 && this.isBlocked(def.x, inZ)) inZ -= 0.05;   // the trigger must be standable
        // A cave has no door: the passage just runs out into the daylight at its mouth.
        var odoor = def.noDoor ? null : this._paperDoor(def.x, row + 0.06, 0.9, 1.5, def.glow, { from: -1, back: false });
        if (odoor) odoor.z = inZ;
        if (def.noDoor) this._caveMouthFade(def.x, row);
        var oentry = this._register(def, [], [def.x - 0.5, row - 0.4, def.x + 0.5, row + 0.3, 1.6], [def.x, inZ]);
        oentry.walkIn = true; if (odoor) oentry.door = odoor;
        return oentry;
      }
    }
    var door = def.noDoor ? null : this._paperDoor(def.x, dz, 0.9, 1.5, def.glow);   // cave mouths stay open and dark
    var entry = this._register(def, [], [def.x - 0.5, dz - 0.2, def.x + 0.5, dz + 0.4, 1.6], [def.x, dz + 0.35]);
    entry.walkIn = true; if (door) entry.door = door;
    return entry;
  };

  /** A cave's way out: daylight lies along the floor toward the mouth, so the exit reads as the way outside. */
  World3D.prototype._caveMouthFade = function (x, edge) {
    var t = canvasTex(8, 64, function (g) {
      var gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(255,238,196,0)'); gr.addColorStop(0.6, 'rgba(255,238,196,0.62)'); gr.addColorStop(1, 'rgba(255,248,226,1)');
      g.fillStyle = gr; g.fillRect(0, 0, 8, 64);
    });
    var m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.02, edge - 0.6);
    this.scene.add(m);
  };

  /**
   * A paper door in an inked card frame: a dark doorway behind one leaf hinged on its left edge. _stepDoors swings it
   * open while Bob is near. Godot: a Node3D hinge tweened on rotation.y by an Area3D around the doorway.
   */
  World3D.prototype._paperDoor = function (x, z, w, h, glow, opts) {
    opts = opts || {};
    var g = new THREE.Group(), t = 0.12, from = opts.from || 1;   // from: +1 Bob comes from the south, -1 the north
    g.position.set(x, 0, z); this.scene.add(g);
    // One mesh for the frame and one for each leaf, planks and knobs included: thirty draws fewer at a double gate.
    function piece(kit, on) {
      var geo = kit.geometry(), m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      m.castShadow = m.receiveShadow = true; m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), new THREE.LineBasicMaterial({ color: col(PAPER_INK) }))); on.add(m);
    }
    var frame = new KitMesh();
    [-1, 1].forEach(function (sd) { frame.box(t, h + t, t, sd * (w / 2 + t / 2), (h + t) / 2, 0, '#f4e8cc'); });
    frame.box(w + t * 3, t * 1.4, t * 1.3, 0, h + t * 0.7, 0, '#f4e8cc');
    piece(frame, g);
    var dark = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col('#1a120c'), side: THREE.DoubleSide }));
    dark.position.set(0, h / 2, -0.04 * from); if (!opts.double && opts.back !== false) g.add(dark);
    var leaves = opts.double ? [[-1, w / 2], [1, w / 2]] : [[-1, w]];
    var hinges = leaves.map(function (lf) {
      var side = lf[0], lw = lf[1], hinge = new THREE.Group();
      hinge.position.set(side * w / 2, 0, 0); g.add(hinge);
      var cx = -side * lw / 2;   // the leaf hangs inward from its hinge
      var leaf = new KitMesh();
      leaf.box(lw, h, 0.05, cx, h / 2, 0, opts.color || '#a8743e');
      // planks (so the leaf reads as a door) and the knob on both faces: an exit door is seen from outside by the camera and from inside by Bob
      [1, -1].forEach(function (face) {
        [0.3, 0.62].forEach(function (f) { leaf.box(lw * 0.86, 0.08, 0.03, cx, h * f, 0.04 * face, '#8a5a2b'); });
        leaf.box(0.09, 0.09, 0.05, -side * lw * 0.84, h * 0.48, 0.06 * face, glow || '#ffd56a');
      });
      piece(leaf, hinge);
      // Leaves swing away from Bob: which way that turns depends on the hinge side and the side he comes from.
      return { g: hinge, sign: side * from * -1 };
    });
    var door = { hinges: hinges, x: x, z: z + 0.35 * from, open: 0, reach: opts.reach || 1.9 };
    this.doors.push(door);
    return door;
  };

  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  World3D.prototype._stepDoors = function (px, pz, dt) {
    (this.doors || []).forEach(function (d) {
      var want = Math.hypot(px - d.x, pz - d.z) < d.reach ? 1 : 0;
      d.open += (want - d.open) * Math.min(1, dt * 7);
      d.hinges.forEach(function (h) { h.g.rotation.y = d.open * (d.swing || 1.7) * h.sign; });
    });
  };

  /**
   * A city on the world map: a flat paper cutout of its skyline (spires and roofs behind a crenellated wall) with a
   * Bob-sized gate in the middle. Walking through the gate enters the city. Godot: two thin extruded Polygon meshes
   * plus the gate's door Node3D.
   */
  World3D.prototype._cityGate = function (def) {
    if (root.CampaignWayside && root.CampaignCity.STYLE[def.theme]) return this._realmGate(def);
    var th = PAPER_THEMES[def.theme] || PAPER_THEMES.city, x = def.x, z = def.z, r = rng(hash(def.id) + 9), self = this;
    var face = def.face || 1;   // -1: the gate faces north (the city lies south of Bob, toward the camera)
    var town = new THREE.Group(); town.position.set(x, 0, z); if (face < 0) town.rotation.y = Math.PI; this.scene.add(town);
    var pieces = [];
    function piece(obj) { var h = new THREE.Group(); h.add(obj); town.add(h); pieces.push({ g: h, delay: pieces.length * 90 }); return obj; }
    // back: the larger city's skyline, roofs and spires as one card
    var sky = new THREE.Shape(), X = 2.7, sx = -X;
    sky.moveTo(-X, 0);
    while (sx < X - 0.3) {
      var bw = 0.45 + r() * 0.5, bh = 2.4 + r() * 1.0, nx = Math.min(X, sx + bw);
      sky.lineTo(sx, bh);
      if (r() < 0.45) sky.lineTo((sx + nx) / 2, bh + 0.9 + r() * 0.9); else sky.lineTo((sx + nx) / 2, bh + 0.35);
      sky.lineTo(nx, bh); sx = nx;
    }
    sky.lineTo(X, 0); sky.closePath();
    // Facing north, the skyline would stand between the camera and the gate, so only the wall shows.
    var back = face > 0 ? piece(this._paperPiece(new THREE.ExtrudeGeometry(sky, { depth: 0.08, bevelEnabled: false }), th.roof)) : null;
    if (back) back.position.z = -0.7;
    // front: crenellated wall and two towers, the gate arch cut out of the middle
    var G = 0.6, GH = 1.5, WH = 1.9, TW = 0.75, TH = 2.7, wall = new THREE.Shape();
    wall.moveTo(-3, 0); wall.lineTo(-G, 0); wall.lineTo(-G, GH); wall.absarc(0, GH, G, Math.PI, 0, true); wall.lineTo(G, 0); wall.lineTo(3, 0);
    wall.lineTo(3, TH); wall.lineTo(3 - TW, TH); wall.lineTo(3 - TW, WH);
    for (var cx = 3 - TW, k = 0; cx > -3 + TW + 0.05; k++) {
      var nx2 = Math.max(-3 + TW, cx - 0.32);
      wall.lineTo(cx, k % 2 ? WH : WH + 0.28); wall.lineTo(nx2, k % 2 ? WH : WH + 0.28); cx = nx2;
    }
    wall.lineTo(-3 + TW, WH); wall.lineTo(-3 + TW, TH); wall.lineTo(-3, TH); wall.closePath();
    var front = piece(this._paperPiece(new THREE.ExtrudeGeometry(wall, { depth: 0.16, bevelEnabled: false }), th.wall, 'rampart'));
    front.position.z = -0.08;
    if (root.CampaignEmblems && root.CampaignEmblems.has(def.theme)) {   // the realm's emblem over its gate, as on its own floor
      var badge = piece(new THREE.Mesh(new THREE.CircleGeometry(0.44, 28), new THREE.MeshLambertMaterial({ map: this._emblemTex(def.theme) })));
      badge.position.set(0, WH + 0.42, 0.14);
    }
    [-1, 1].forEach(function (sd) {
      var cap = piece(self._paperPiece(new THREE.ConeGeometry(0.55, 0.8, 4), th.roof));
      cap.rotation.y = Math.PI / 4; cap.position.set(sd * (3 - TW / 2), TH + 0.4, 0);
    });
    var pole = piece(this._paperPiece(new THREE.BoxGeometry(0.05, 1.0, 0.05), '#5a4a3a')); pole.position.set(0, GH + G + 0.75, 0);
    var fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.6, 0.2); fs.lineTo(0, 0.4); fs.closePath();
    var flag = new THREE.Mesh(new THREE.ShapeGeometry(fs), new THREE.MeshBasicMaterial({ color: col(th.glow), side: THREE.DoubleSide }));
    flag.position.set(0.03, 0.1, 0); pole.add(flag); this.paperSpin.push({ mesh: flag, axis: 'y', sway: 0.35 });
    // The city's walls run on from the gate as crenellated paper wings with a watchtower at each end.
    var wing = def.wings || 0, cut = [front];
    if (wing) [-1, 1].forEach(function (sd) {
      var wl = new THREE.Shape(), k2 = 0;
      wl.moveTo(0, 0); wl.lineTo(wing, 0); wl.lineTo(wing, WH);
      for (var wx = wing; wx > 0.05; k2++) { var nw = Math.max(0, wx - 0.34); wl.lineTo(wx, k2 % 2 ? WH : WH + 0.28); wl.lineTo(nw, k2 % 2 ? WH : WH + 0.28); wx = nw; }
      wl.lineTo(0, WH); wl.closePath();
      var wm = piece(self._paperPiece(new THREE.ExtrudeGeometry(wl, { depth: 0.16, bevelEnabled: false }), th.wall, 'rampart'));
      wm.position.set(sd > 0 ? 3 : -3 - wing, 0, -0.08); cut.push(wm);
      var tw = piece(self._paperPiece(new THREE.CylinderGeometry(0.55, 0.6, 2.9, 8), th.wall, 'rampart'));
      tw.position.set(sd * (3 + wing), 1.45, 0); cut.push(tw);
      var tr = piece(self._paperPiece(new THREE.ConeGeometry(0.75, 1.0, 8), th.roof));
      tr.position.set(sd * (3 + wing), 3.4, 0); cut.push(tr);
      var bn = piece(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.9), new THREE.MeshLambertMaterial({ color: col('#1f3b6e'), side: THREE.DoubleSide })));
      bn.position.set(sd * (3 + wing * 0.5), WH - 0.55, 0.1);
      var bt = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.08), new THREE.MeshBasicMaterial({ color: col('#d8b04a'), side: THREE.DoubleSide }));
      bt.position.y = -0.4; bn.add(bt);
    });
    // def.sides: the walls turn at the end towers and run back (away from the gate) to the map edge, so nobody can
    // walk round the end of the wall and get behind the city.
    if (wing && def.sides) {
      var depth = face < 0 ? this.mapH - z : z;
      [-1, 1].forEach(function (sd) {
        var side = piece(self._paperPiece(new THREE.BoxGeometry(0.5, WH, depth), th.wall, 'rampart'));
        side.position.set(sd * (3 + wing), WH / 2, -depth / 2);
        for (var mz = 0.3; mz < depth - 0.2; mz += 0.8) {   // merlons along the top
          var mer = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.42), side.material);
          mer.position.set(0, WH / 2 + 0.14, depth / 2 - mz); side.add(mer);
        }
        cut.push(side);
        var wx = x + sd * (3 + wing);
        if (face < 0) self._solidRect(wx - 0.35, z - 0.2, wx + 0.35, self.mapH); else self._solidRect(wx - 0.35, 0, wx + 0.35, z + 0.2);
      });
    }
    this.popups.push({ pieces: pieces, x: x, z: z, t0: -1, reach: 12 + wing, done: false });
    pieces.forEach(function (pc) { pc.g.scale.y = 0.02; });
    function solid(ax, az0, bx, az1) { if (face > 0) self._solidRect(x + ax, z + az0, x + bx, z + az1); else self._solidRect(x - bx, z - az1, x - ax, z - az0); }
    solid(-3 - wing, -0.8, -G - 0.05, 0.12);
    solid(G + 0.05, -0.8, 3 + wing, 0.12);
    solid(-G, -0.8, G, -0.3);   // the gate is a doorway, not a way round the back
    this.lampSpots.push({ x: x, y: 2.2, z: z + 0.6 * face, color: th.glow, i: 0.5, d: 7 });
    var door = this._paperDoor(x, z + 0.02 * face, G * 2 - 0.2, GH - 0.05, th.glow, { from: face });
    var entry = this._register(def, face < 0 ? cut : [], [x - 3 - wing, z - 0.8, x + 3 + wing, z + 0.8, TH + 1.2], [x, z + 0.4 * face]);
    entry.walkIn = true; entry.door = door;
    return entry;
  };

  /** A realm's city by the road (campaign-city-scape.js): a gatehouse to walk into, with the city standing behind it. */
  World3D.prototype._realmGate = function (def) {
    var x = def.x, z = def.z, F = root.CampaignCityScape.FACE, G = F.gate, town = new THREE.Group(), glow = root.CampaignCity.STYLE[def.theme].glow;
    town.position.set(x, 0, z); this.scene.add(town);
    this.popups.push({ make: root.CampaignCityScape.exterior(this, def.theme, town, x, z), pieces: [{ g: town, delay: 0 }], x: x, z: z, t0: -1, reach: 20, done: false }); town.scale.y = 0.02;
    this._approaches.push({ x: x, z: z + 1, reach: 13, back: 0.5, north: 3.2 });
    this.lampSpots.push({ x: x, y: 2.2, z: z + 0.6, color: glow, i: 0.5, d: 7 });
    var door = this._paperDoor(x, z + 0.18, G * 2 - 0.1, F.gateH - 0.1, glow, { double: true, reach: 3.2 }), entry = this._register(def, [], [x - 3, z - 0.8, x + 3, z + 0.8, 5.2], [x, z + 0.4]);
    entry.walkIn = true; entry.door = door; entry.halfW = G - 0.3;
    return entry;
  };

  World3D.prototype._box = function (x0, z0, x1, z1, h, color, y0) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), new THREE.MeshLambertMaterial({ color: col(color) }));
    m.position.set((x0 + x1) / 2, (y0 || 0) + h / 2, (z0 + z1) / 2);
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    return m;
  };

  /**
   * Builds a walkable room from an area with `indoor: true` (campaign-rooms.js): plank floor and rug, panelled walls,
   * furniture from the same prop footprints the 2D room collides with, a hearth that lights the room, the keeper
   * behind the counter and an exit mat. Map pixels become tiles at AREA_PX px per tile.
   */
  World3D.prototype.loadInterior = function (area, cfg) {
    if (!this.ready) return;
    cfg = cfg || {};
    var S = AREA_PX, self = this, T = area.theme || {};
    var W = Math.ceil(area.width / S), H = Math.ceil(area.height / S);
    this._newScene('room', W, H, hash(area.id));
    this.origin = { x: 0, z: 0 };   // room map px are tiles straight (knightLeave adds the origin)
    this.interiorKeeper = null;
    var box = area.hall || { x0: 2, x1: 14, z0: 3, z1: 15 }, X0 = box.x0, X1 = box.x1, Z0 = box.z0, Z1 = box.z1;
    // solid rows are only for the exit, which stands in the first one south of its mark; Bob's own way is CampaignRooms.blocked
    this._solidRect(0, 0, W, Z0); this._solidRect(0, Z1, W, H); this._solidRect(0, 0, X0, H); this._solidRect(X1, 0, W, H);
    this._roomArea = area;
    root.CampaignRoomsKit.build(this, area, area.realm);

    // doors, the keeper and any hotspot from the area's actors
    (area.actors || []).forEach(function (a) {
      var x = a.x / S, z = a.y / S;
      var id = 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y);
      if (a.act === 'leave-room') {
        self._doorMark({ id: id, act: a.act, label: a.label, sub: 'Exit', x: x, z: z - 0.1, out: true });
      } else if (a.act === 'room-keeper') {
        var kz = (a.actorY || a.y) / S - 0.45;
        var k = self._actorMesh(1.28, 1.6, true);
        self.interiorKeeper = k;
        // each keeper wears the townsfolk set that suits the shop (no longer a recoloured Bob)
        self.interiorKeeperTex = self._challengerTex(a.sprite || KEEPER_SPRITE[T.keeper] || 'road-courier');
        self._setActorTex(k, self.interiorKeeperTex['down-idle']);
        k.mesh.position.set(x, 0, kz); k.shadow.position.set(x, 0.012, kz);
        self._register({ id: id, act: a.act, label: a.label, sub: a.kind === 'home' || a.kind === 'house' ? 'Talk' : a.role || 'Shop', roomId: a.roomId }, [], [x - 1, kz - 0.5, x + 1, z - 0.9, 2], [x, z]);
      } else if (a.act === 'home-note') {
        self._register({ id: id, act: a.act, label: a.label, sub: 'Nobody is in' }, [], [x - 0.6, z - 1.2, x + 0.6, z - 0.4, 1], [x, z]);
      } else if (a.act === 'city-knight' && KNIGHT_NPCS[a.person] && self.knightTex && self.knightTex[a.person]) {
        // A Knight waiting in the shop: the same walking sprite as on the street, with a Talk hotspot
        self._knightNpcs([{ id: a.person, x: x, z: z, act: a.act, sub: 'SiegeKnight', r: 0.6 }]);
      } else if (a.act === 'cave-chest') {
        self._register({ id: id, act: a.act, label: a.label, sub: a.sub || 'Open', chestId: a.chestId }, [], [x - 0.7, z - 1.0, x + 0.7, z - 0.1, 1.2], [x, z]);
      } else if (a.act === 'wild-foe') {
        return;   // below, with the raiders
      } else if (a.act === 'temple') {   // the altar
        self._register({ id: id, act: a.act, label: a.label, sub: a.sub }, [], [x - 1.7, z - 2.2, x + 1.7, z - 0.9, 1.6], [x, z]);
      } else {
        self._doorMark({ id: id, act: a.act, label: a.label, sub: a.sub, x: x, z: z });
      }
    });
    // A hovel: its chest, and whoever has moved in, as in a cave.
    (area.props || []).forEach(function (p) { if (p.art === 'treasure') root.CampaignCaves.chest(self, { x: p.x, y: p.y - p.d / 2, opened: p.opened }); });
    this._denizens(area);
    this.spawn = { x: area.spawn[0] / S, z: area.spawn[1] / S };
    this.setFollower(cfg.followerId, cfg.follower);
  };

  /** Who lives in a cave or hovel: the raiders at their post, and wild Siegelings that wander about their spots. */
  World3D.prototype._denizens = function (area) {
    this._raiderPosts(area);
    var wilds = (area.actors || []).filter(function (a) { return a.card && a.act === 'wild-foe'; });
    if (wilds.length) this._wildRoamers(wilds.map(function (a) { return a.card; }), wilds.map(function (a) { return [a.x / AREA_PX, a.y / AREA_PX, area.cave ? 2.0 : 1.2]; }));
  };

  /**
   * Cave interior (area.cave from CampaignRooms.caveLayout): a winding passage and chambers carved from rock, glowing
   * crystals that light the way, stalagmites and treasure chests. Godot: a GridMap cave with OmniLight3D crystals.
   */
  World3D.prototype.loadCave = function (area, cfg) {
    if (!this.ready) return;
    cfg = cfg || {};
    var S = AREA_PX, self = this;
    var W = Math.ceil(area.width / S), H = Math.ceil(area.height / S);
    var key = 'cave:' + area.id, K = root.CampaignCaves.LOOK[area.id];
    // dim enough for the crystals to matter, never so dark that the rock loses its colour
    LOOK[key] = Object.assign({}, LOOK.abyss, { sky: K.sky, fog: K.sky, hemiS: '#fff4ea', hemiG: K.sheets[2], hemiI: 0.62, sun: '#fff0dc', sunI: 0.3, night: 0.4, grade: [1, 1, 1] });
    this._newScene(key, W, H, hash(area.id));
    this.interiorKeeper = null;
    this._caveArea = area;   // isBlocked asks campaign-caves.js, as the flat view does
    root.CampaignCaves.build(this, area);
    (area.actors || []).forEach(function (a) {
      var ax = a.x / S, az = a.y / S, id = 'a-' + a.act + '-' + Math.round(a.x) + '-' + Math.round(a.y);
      if (a.act === 'leave-room') self._doorMark({ id: id, act: a.act, label: a.label, sub: 'Back outside', x: ax, z: az - 0.1, glow: '#ffe2a8', out: true, noDoor: true });
      else if (a.act === 'cave-chest') self._register({ id: id, act: a.act, label: a.label, sub: a.sub || 'Open', chestId: a.chestId }, [], [ax - 0.7, az - 1.0, ax + 0.7, az - 0.1, 1.2], [ax, az]);
    });
    this._denizens(area);
    this._motes(root.CampaignWeather && root.CampaignWeather.CAVES[area.id]);
    this.spawn = { x: area.spawn[0] / S, z: area.spawn[1] / S };
    this.setFollower(cfg.followerId, cfg.follower);
  };

  /**
   * The raiders who hold a post (a cave's middle chamber, the camps of the Wildlands): two sprites, moved to whichever
   * post is nearest, so eight camps cost no more than one. They watch Bob come, and are away while the post sleeps.
   */
  World3D.prototype._raiderPosts = function (area) {
    var S = AREA_PX, self = this, pad = this.origin && !area.cave ? this.origin : { x: 0, z: 0 };
    if (!this.raiderTex || !(area.ambushes || []).length) return;
    var posts = area.ambushes.map(function (p) { return { id: p.id, x: p.x / S + pad.x, z: p.y / S + pad.z, camp: p.camp }; });
    this.posts = { list: posts, at: null, show: 0, men: [-1, 1].map(function (s) {
      var a = self._actorMesh(1.28, 1.6, true);
      self._setActorTex(a, self.raiderTex['down-idle']);
      a.mesh.visible = a.shadow.visible = false;
      return { a: a, side: s };
    }) };
  };
  World3D.prototype._stepRaiders = function (px, pz, now, dt) {
    var P = this.posts, self = this;
    if (!P) return;
    var best = null, bd = 16;
    P.list.forEach(function (p) { var d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = p; } });
    if (best !== P.at) { P.at = best; P.show = 0; }
    var up = best && !this._ambush && !(this.armed && this.armed[best.id] === false);
    P.show = this._still ? (up ? 1 : 0) : Math.max(0, Math.min(1, P.show + (up ? dt * 3 : -dt * 8)));
    P.men.forEach(function (m, i) {
      var on = P.show > 0.02 && !!best;
      m.a.mesh.visible = m.a.shadow.visible = on;
      if (!on) return;
      // beside their fire in a camp, either side of the way through in a cave
      var x = best.x + m.side * (best.camp ? 0.95 : 0.8), z = best.z + (best.camp ? 0.35 : 0.1) + i * 0.25;
      var hop = bd < 5 && !self._still ? Math.abs(Math.sin(now / 150 + i * 1.3)) * 0.12 : 0;   // they have seen him
      m.a.mesh.position.set(x, hop, z);
      m.a.shadow.position.set(x, 0.012, z);
      m.a.mesh.scale.y = (m.a.mesh.userData.postY || (m.a.mesh.userData.postY = m.a.mesh.scale.y)) * (0.2 + 0.8 * P.show);
      self._setActorTex(m.a, self.raiderTex[(self._dirFromDelta(px - x, pz - z) || 'down') + '-idle'] || self.raiderTex['down-idle']);
    });
  };

  /** Ambush: a raider leaps at (x,z) and lands there with an alert bubble (stepped in frame()). from: their post, or null to drop from behind. */
  World3D.prototype.ambusher = function (x, z, from) {
    if (!this.scene || !this.raiderTex || this._ambush) return;
    var a = this._actorMesh(1.28, 1.6, true);
    this._setActorTex(a, this.raiderTex['down-idle']);
    a.mesh.position.set(x, 2.4, z - 2.6); a.shadow.position.set(x, 0.012, z);
    var tex = canvasTex(32, 32, function (g) {
      g.fillStyle = '#2b2233'; g.beginPath(); g.arc(16, 13, 12, 0, 6.3); g.fill();
      g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(16, 13, 10, 0, 6.3); g.fill();
      g.fillStyle = '#2b2233'; g.fillRect(14, 6, 4, 9); g.fillRect(14, 17, 4, 4);
    });
    var bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    bubble.scale.set(0.7, 0.7, 1); bubble.position.set(x, 2.0, z); bubble.visible = false; this.scene.add(bubble);
    this._ambush = { a: a, bubble: bubble, x: x, z: z, dx: from ? from.x - x : 0, dz: from ? from.z - z : -2.6, t0: performance.now() };
  };

  /** The raider's leap: an arc from behind and above down to the spot, a squash on landing, then the alert bubble. */
  World3D.prototype._stepAmbush = function (now) {
    var am = this._ambush;
    if (!am || am.t0 == null) return;
    var t = Math.min(1, (now - am.t0) / 520), m = am.a.mesh;
    m.position.set(am.x + am.dx * (1 - t), Math.sin(t * Math.PI) * 1.4 + (1 - t) * (am.dx ? 0 : 1), am.z + am.dz * (1 - t));
    var land = t >= 1 ? Math.max(0, 1 - (now - am.t0 - 520) / 180) : 0;   // squash, then spring back
    m.scale.y = m.userData.baseSY || (m.userData.baseSY = m.scale.y);
    m.scale.y = m.userData.baseSY * (1 - 0.18 * land);
    am.a.shadow.scale.setScalar(0.6 + 0.4 * t);
    am.bubble.visible = t >= 1;
    if (t >= 1 && land <= 0) { m.scale.y = m.userData.baseSY; am.t0 = null; }
  };

  /** The raider goes again (the talk ended without a fight). */
  World3D.prototype.clearAmbusher = function () {
    var am = this._ambush;
    if (!am) return;
    this.scene.remove(am.a.mesh, am.a.shadow, am.bubble);
    this._ambush = null;
  };

  World3D.prototype.getBuildings = function () {
    var fromBuildings = this.buildings.filter(function (b) { return !!b.act; }).map(function (b) {
      return {
        id: b.id, act: b.act, landId: b.landId, label: b.label, sub: b.sub, disabled: b.disabled,
        x: b.cx, z: b.cz, approachX: b.approachX, approachZ: b.approachZ
      };
    });
    // Same object references so Overworld proximity tracks wandering knights.
    return fromBuildings.concat(this.npcHotspots || []);
  };

  // ------------------------------------------------------------------ per-frame
  /** Ease trees out of the camera's sightline and restore them as the party passes. */
  World3D.prototype._cutTrees = function (target, offset, first) {
    // Redesign phase 6: a tree between the camera and Bob no longer shrinks away; it swaps for a see-through ghost
    // (its own instances, transparent, depth off) that fades in and out, and the solid instances hide meanwhile.
    var self = this, zero = new THREE.Matrix4().makeScale(0, 0, 0), dirty = {};
    var now = performance.now(), dt = Math.min(0.1, (now - (this._treeT || now)) / 1000); this._treeT = now;
    var ease = first ? 1 : 1 - Math.pow(0.0005, dt);
    this.trees.forEach(function (td) {
      var gap = td.z - target.z, along = gap / (offset.z || 1);
      var across = Math.abs(td.x - target.x - offset.x * along);
      var height = target.y + offset.y * along;
      // whole wherever any of the crown can stand over him (it reaches 1.3 sizes out and 3 up); target is half a tile in front of him, so gap starts below 0
      var cut = smooth(gap, -0.45, -0.1) * (1 - smooth(along, 0.85, 1)) *
        (1 - smooth(across, 1.05 * td.size, 1.6 * td.size)) * (1 - smooth(height, 2.5 * td.size, 3.3 * td.size));
      var want = 0.68 * cut;
      td.fade = td.fade || 0;
      if (td.fade === want || (!td.ghost && want < 0.01)) return;
      td.fade += (want - td.fade) * ease;
      if (Math.abs(want - td.fade) < 0.01) td.fade = want;
      if (td.fade > 0.01 && !td.ghost) {
        var bySrc = {};
        td.inst.forEach(function (it) { (bySrc[it.mesh.uuid] = bySrc[it.mesh.uuid] || []).push(it); });
        td.ghost = Object.keys(bySrc).map(function (k) {
          var list = bySrc[k], src = list[0].mesh, mat = src.material.clone();
          mat.transparent = true; mat.depthWrite = false;
          var gm = new THREE.InstancedMesh(src.geometry, mat, list.length);
          list.forEach(function (it, j) {
            gm.setMatrixAt(j, it.base);
            if (src.instanceColor) gm.setColorAt(j, new THREE.Color().fromArray(src.instanceColor.array, it.i * 3));
            src.setMatrixAt(it.i, zero); dirty[src.uuid] = src;
          });
          gm.renderOrder = 2; self.scene.add(gm);
          return gm;
        });
      }
      if (!td.ghost) return;
      if (td.fade <= 0.01) {
        td.ghost.forEach(function (gm) { self.scene.remove(gm); gm.material.dispose(); gm.dispose(); });
        td.ghost = null; td.fade = 0;
        td.inst.forEach(function (it) { it.mesh.setMatrixAt(it.i, it.base); dirty[it.mesh.uuid] = it.mesh; });
        return;
      }
      td.ghost.forEach(function (gm) { gm.material.opacity = 1 - td.fade; });
    });
    Object.keys(dirty).forEach(function (k) { dirty[k].instanceMatrix.needsUpdate = true; });
  };

  World3D.prototype._labels = function (px, pz, nearId) {
    var w = this._w, h = this._h, cam = this.camera, v = V3(px, 0, pz).project(cam), feet = (1 - v.y) * h / 2, bobX = (v.x + 1) * w / 2;
    var head = (1 - v.set(px, 2.15, pz).project(cam).y) * h / 2;
    this.buildings.forEach(function (b) {
      if (!b.el) return;
      var dx = b.cx - px, dz = b.cz - pz, dist = Math.sqrt(dx * dx + dz * dz);
      var near = b.id === nearId;
      var alpha = near ? 1 : 1 - smooth(dist, 7, 12);
      b.el.classList.toggle('is-near', near);
      v.set(b.cx, b.labelY, b.cz).project(cam);
      if (alpha <= 0.01 || v.z > 1) { b.el.style.opacity = '0'; return; }
      b.el.style.opacity = String(alpha);
      // A name whose place is on screen is read whole: it slides in from the edge rather than losing its end.
      var lx = (v.x + 1) * w / 2, half = (b.elW || (b.elW = b.el.offsetWidth)) / 2 + 4;
      if (lx > 0 && lx < w && half * 2 < w) lx = Math.max(half, Math.min(w - half, lx));
      // A way out's name hangs low, right where Bob arrives: it goes over his head instead of over his face.
      var ly = (1 - v.y) * h / 2;
      if (Math.abs(lx - bobX) < half + 8 && ly > head && ly - (b.elH || (b.elH = b.el.offsetHeight)) < feet) ly = head;
      b.el.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px) translate(-50%,-100%)';
    });
  };

  World3D.prototype._stepNpcs = function (dt, t) {
    var self = this;
    this.npcs.forEach(function (n) {
      if (n.gone) return;
      if (n.leaving && !n.moving) {
        // Walking out (knightLeave): on to the next waypoint, or off the map at the last one.
        var next = n.leaving.shift();
        if (next) { n.tx = next[0]; n.tz = next[1]; n.moving = true; }
        else { n.gone = true; self.scene.remove(n.a.mesh); self.scene.remove(n.a.shadow); if (n.onGone) n.onGone(); return; }
      }
      if (n.moving) {
        var dx = n.tx - n.x, dz = n.tz - n.z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < 0.05) { n.moving = false; n.wait = 1.5 + self.rnd() * 3.5; }
        else {
          var speed = n.leaving ? 2.6 : n.kind === 'knight' ? 0.7 : 0.9;
          var s = Math.min(d, speed * dt);
          var nx = n.x + dx / d * s, nz = n.z + dz / d * s;
          if (!n.leaving && self.isBlocked(nx, nz, 0.2)) { n.moving = false; n.wait = 0.8; }
          else {
            n.x = nx; n.z = nz;
            if (n.kind === 'knight') {
              var faced = self._dirFromDelta(dx, dz);
              if (faced) n.dir = faced;
            } else if (Math.abs(dx) > 0.02) {
              n.left = dx < 0;
            }
          }
        }
      } else if ((n.wait -= dt) <= 0) {
        var a = self.rnd() * 6.28, r = self.rnd() * n.r;
        n.tx = n.hx + Math.cos(a) * r; n.tz = n.hz + Math.sin(a) * r;
        n.moving = true;
      }
      // Knight hotspots follow the wandering sprite so the A prompt stays on them.
      if (n.kind === 'knight') {
        var bi, b = null, spots = self.npcHotspots || [];
        for (bi = 0; bi < spots.length; bi++) {
          if (spots[bi].id === 'npc-' + n.knightId) { b = spots[bi]; break; }
        }
        if (b) {
          b.x = b.cx = n.x;
          b.z = b.cz = n.z;
          b.approachX = n.x;
          b.approachZ = n.z + 1.0;
        }
        n.a.mesh.position.set(n.x, 0, n.z);
        n.a.shadow.position.set(n.x, 0.012, n.z);
        if (n.bubble) n.bubble.position.set(n.x, 1.95 + Math.sin((t + n.phase) / 380) * 0.06, n.z);
        var pose = n.moving ? ['idle', 'walk-a', 'idle', 'walk-b'][Math.floor((t + n.phase) / 120) & 3] : 'idle';
        self._setActorTex(n.a, n.tex[(n.dir || 'down') + '-' + pose] || n.tex['down-idle']);
        return;
      }
      if (n.hot) {
        n.hot.x = n.hot.cx = n.x;
        n.hot.z = n.hot.cz = n.z;
        n.hot.approachX = n.x;
        n.hot.approachZ = n.z + 0.9;
      }
      n.a.mesh.position.set(n.x, -n.a.sink, n.z);
      n.a.shadow.position.set(n.x, 0.012, n.z);
      self._animSiegeling(n.a, n.moving, n.left, t + n.phase);
    });
  };

  /**
   * A named Knight walks out of the area along `path` (map px, the area's own coordinates, as in describeArea) and
   * is removed at the end; their interact hotspot goes at once. Used when a Sanctuary Knight heads for their realm.
   */
  World3D.prototype.knightLeave = function (knightId, path, onGone) {
    var S = AREA_PX, o = this.origin || { x: 0, z: 0 };
    var n = (this.npcs || []).filter(function (q) { return q.kind === 'knight' && q.knightId === knightId && !q.gone; })[0];
    this.npcHotspots = (this.npcHotspots || []).filter(function (h) { return h.id !== 'npc-' + knightId; });
    this.circles = (this.circles || []).filter(function (c) { return !n || c.x !== n.hx || c.z !== n.hz; });
    if (!n) { if (onGone) onGone(); return false; }
    n.leaving = path.map(function (p) { return [o.x + p[0] / S, o.z + p[1] / S]; });
    n.moving = false;
    n.onGone = onGone;
    return true;
  };

  /** state: { x, z, dir, walking, frame, nearId } — Bob's position in tile units. */
  /** Four real point lights follow the lamps/fires nearest the player (a fixed count, so shaders never recompile). */
  World3D.prototype._lightPool = function (px, pz, now) {
    var spots = this.lampSpots;
    if (!spots || !spots.length) return;
    var N = 4, self = this, i;
    if (!this.lightPool) {
      this.lightPool = [];
      for (i = 0; i < N; i++) { var l = new THREE.PointLight(0xffc46a, 0, 6, 1.8); this.scene.add(l); this.lightPool.push(l); }
    }
    var order = spots.map(function (sp) { return { sp: sp, d: (sp.x - px) * (sp.x - px) + (sp.z - pz) * (sp.z - pz) }; }).sort(function (a, b) { return a.d - b.d; });
    this.lightPool.forEach(function (l, k) {
      var o = order[k];
      if (!o) { l.intensity = 0; return; }
      var fade = 1 - smooth(Math.sqrt(o.d), o.sp.d * 1.4, o.sp.d * 2.4); // lights beyond reach fade out instead of popping
      l.position.set(o.sp.x, o.sp.y, o.sp.z);
      l.color.set(o.sp.color);
      l.distance = o.sp.d;
      l.intensity = o.sp.i * fade * (0.93 + Math.sin(now / 160 + k * 1.7) * 0.04 + Math.sin(now / 47 + k) * 0.03);
    });
  };

  World3D.prototype.frame = function (state) {
    if (!this.ready || !this.scene || !this._w) return;
    var now = performance.now(), dt = Math.min(0.05, (now - (this._lastT || now)) / 1000);
    this._lastT = now;
    if (!this._still) this.uTime.value = (now / 1000) % 3600;
    var px = state.x, pz = state.z, dir = state.dir || 'down', walking = !!state.walking;
    // Every load* builds its whole scene synchronously, so the first frame after one sees it complete.
    if (!this._chunked) { this._chunked = true; this._chunkScenery(); }
    // The dev overview (camZoom) pulls the camera back, so its draw distance stretches with it.
    var far = CAM_FAR * Math.max(1, this.camZoom || 1);
    if (this.camera.far !== far) { this.camera.far = far; this.camera.updateProjectionMatrix(); this.post.uniforms.camRange.value.y = far; }

    if (!this.actors.player) this.actors.player = this._actorMesh(1.36, BOB_PLANE_H, true);
    var p = this.actors.player;
    var pose = walking ? ['idle', 'walk-a', 'idle', 'walk-b'][state.frame & 3] : 'idle';
    // Crossing between left- and right-facing plays the paper flip; until its midpoint Bob keeps his old direction.
    var side = /left/.test(dir) ? true : /right/.test(dir) ? false : p.flipSide;
    if (side != null && this._paperFlip(p, side, now) !== side && p.lastDir) dir = p.lastDir;
    else p.lastDir = dir;
    this._setActorTex(p, this.bobTex[dir + '-' + pose] || this.bobTex['down-idle']);
    if (this.interiorKeeper && this.interiorKeeperTex) this._setActorTex(this.interiorKeeper, this.interiorKeeperTex['down-idle']);   // until its atlas loads
    var bob = walking ? Math.abs(Math.sin(now / 105)) * 0.045 : 0; // small hop between steps keeps the 3-pose walk feeling smooth
    var up = this.groundY(px, pz), go = state.enter || 0;
    if (go || this._went) {   // in at a door: smaller and into its shade (scale.x belongs to the flip while one runs)
      var fit = 1 - 0.24 * go; this._went = go; p.mesh.scale.y = BOB_PLANE_H * fit; if (p.flipAt == null) p.mesh.scale.x = 1.36 * fit;
      p.mesh.material.color.setScalar(1 - 0.7 * go);
    }
    p.mesh.position.set(px, up + bob, pz);
    p.shadow.position.set(px, up + 0.012, pz);
    p.shadow.scale.setScalar(1 - bob * 2.2);

    // Follower walks Bob's breadcrumb trail ~1.1 tiles behind.
    var tr = this.trail, last = tr[tr.length - 1];
    if (!last || Math.hypot(last.x - px, last.z - pz) > 0.08) tr.push({ x: px, z: pz });
    if (tr.length > 80) tr.shift();
    var f = this.actors.follower;
    if (f) {
      var need = 1.1, acc = 0, i, fx = tr[0].x, fz = tr[0].z;
      for (i = tr.length - 1; i > 0; i--) {
        var seg = Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z);
        if (acc + seg >= need) { var k = (need - acc) / seg; fx = tr[i].x + (tr[i - 1].x - tr[i].x) * k; fz = tr[i].z + (tr[i - 1].z - tr[i].z) * k; break; }
        acc += seg;
      }
      if (tr.length < 2) { fx = px - 0.5; fz = pz + 0.7; }
      if (this._fPrev == null) this._fPrev = { x: fx, z: fz, left: false };
      var fdx = fx - this._fPrev.x;
      if (Math.abs(fdx) > 0.004) this._fPrev.left = fdx < 0;
      var fMoving = Math.hypot(fdx, fz - this._fPrev.z) > 0.004;
      this._fPrev.x = fx; this._fPrev.z = fz;
      var fy = this.groundY(fx, fz);
      f.mesh.position.set(fx, fy - f.sink, fz);
      f.shadow.position.set(fx, fy + 0.012, fz);
      this._animSiegeling(f, fMoving, this._fPrev.left, now);
    }
    if (this.marks && !up) root.CampaignWeather.stepMarks(this, px, pz, f ? f.mesh.position.x : null, f ? f.mesh.position.z : null, this.followerLand, now);
    this._stepNpcs(dt, now);
    if (this._popPending) { this._popPending = false; this._startPopUp(px, pz); }
    if (this._pop) this._stepPopUp(dt);

    // Offset HD-2D camera (AnimeVs 'offset' pose), eased.
    var tgt = V3(px, 0.62 + up * 0.6, pz + 0.55);
    var portrait = this.camera.aspect < 0.8;
    // A room is framed, not followed: on a phone the camera stops before a side wall or the yard fills the screen.
    if (this._room) { tgt.x = portrait ? Math.max(6.2, Math.min(9.8, px)) : 8 + (px - 8) * 0.35; tgt.z = Math.max(6.6, Math.min(this._room.z1 - (portrait ? 5.4 : 5.8), tgt.z)); }
    // A hamlet has streets to walk now, so the camera follows as it does in a city; it only stops short of the side
    // hedges, and stands a little further back so a whole row of houses fits.
    if (this._hamlet) tgt.x = Math.max(portrait ? 5.5 : 9, Math.min(this.mapW - (portrait ? 5.5 : 9), tgt.x));
    // At a town's seal a phone looks a little toward the landmark, from a little further off, so both fit. It follows from where Bob stands, never from time, so the
    // picture holds still when he does.
    var back = this._hamlet ? 1.14 : 1;
    if (this._sealView && portrait) { var sv = this._sealView, near = 1 - smooth(Math.hypot(px - sv.x, pz - sv.z), 1.2, 5); tgt.x += sv.dx * near; tgt.z -= 0.75 * near; back = 1 + 0.17 * near; }
    // Coming up to a city the camera draws back and lifts its eyes, so the whole of it opens up ahead. Also from place, never time.
    this._approaches.forEach(function (a) { var close = 1 - smooth(Math.hypot((px - a.x) * 0.8, pz - a.z), 1.5, a.reach); tgt.z -= a.north * close; back = Math.max(back, 1 + a.back * close); });
    var want = tgt.clone().add((portrait ? V3(0, 13.4, 11.5) : V3(0, 12.9, 12.5)).multiplyScalar((this.camZoom || 1) * (this._room && portrait ? 1.2 : back))); // camZoom: dev overview only
    var first = !this.camPos;
    if (first) { this.camPos = want.clone(); this.camLook = tgt.clone(); }
    else {
      var ease = 1 - Math.pow(0.88, dt * 60); // frame-rate independent version of the old 0.12 per frame
      this._camMoved = this.camLook.distanceToSquared(tgt) > 0.0004;
      this.camPos.lerp(want, ease); this.camLook.lerp(tgt, ease);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld();

    if (this._wild && root.CampaignWorldGround) root.CampaignWorldGround.light(this, this.camLook.x, this.camLook.z, this._wild, first ? 1 : Math.min(1, dt * 1.6));
    this._fitSun(portrait, back);
    // The sun moves in whole texels of its shadow map, so shadow edges hold still while the camera glides.
    var texel = (this.sun.shadow.camera.right - this.sun.shadow.camera.left) / this.sun.shadow.mapSize.x, tall = (this.sun.shadow.camera.top - this.sun.shadow.camera.bottom) / this.sun.shadow.mapSize.y;
    if (!this.sunAxes) { var z0 = this.sunOff.clone().normalize(), x0 = V3(0, 1, 0).cross(z0).normalize(); this.sunAxes = [x0, z0.clone().cross(x0)]; }
    var aim = this.sun.target.position.copy(this.camLook), sx = aim.dot(this.sunAxes[0]), sy = aim.dot(this.sunAxes[1]);
    aim.addScaledVector(this.sunAxes[0], Math.round(sx / texel) * texel - sx).addScaledVector(this.sunAxes[1], Math.round(sy / tall) * tall - sy);
    this.sun.position.copy(aim).add(this.sunOff);
    this.sun.target.updateMatrixWorld();

    this._cutTrees(tgt, this.camPos.clone().sub(tgt), first);
    var cutaway = this._cutaway;
    this._placeCutaway(p, cutaway.cutPlayer.value, cutaway.cutPlayerDepth.value, true);
    if (this.rampAt(px, pz, 0.1)) cutaway.cutPlayer.value.set(0, 0, 0, 0);   // on the steps nothing hides him, and the window would eat the steps
    this._placeCutaway(f, cutaway.cutFollower.value, cutaway.cutFollowerDepth.value, false);
    this._fadeOccluders(px, pz, first);

    if (root.CampaignWeather) root.CampaignWeather.step(this, this.camLook.x, this.camLook.z, now, dt);
    if (this.motes) {
      var mp = this.motes.geometry.attributes.position;
      for (i = 0; i < mp.count; i++) { var y = mp.getY(i) + 0.003 + Math.sin(now / 700 + i) * 0.002; if (y > 3.9) y = 0.3; mp.setY(i, y); }
      mp.needsUpdate = true;
    }
    if (this.spray) {
      var sp = this.spray.pts.geometry.attributes.position, s = this.spray;
      s.seeds.forEach(function (sd, j) {
        var k2 = ((now / 900) + sd[1]) % 1;
        sp.setXYZ(j, s.x + Math.cos(sd[0]) * k2 * 0.55, 1.5 + k2 * 0.6 - k2 * k2 * 1.4, s.z + Math.sin(sd[0]) * k2 * 0.55);
      });
      sp.needsUpdate = true;
    }
    if (this.water) { this.water.offset.x = (now / 9000) % 1; this.water.offset.y = Math.sin(now / 2400) * 0.05; }
    this.lampLights.forEach(function (l, j) { l.intensity = (l.userData.base || (l.userData.base = l.intensity)) * (0.93 + Math.sin(now / 160 + j * 1.7) * 0.04 + Math.sin(now / 47 + j) * 0.03); });
    this.crystals.forEach(function (c) {
      c.mesh.rotation.y = now / 700 + c.phase;
      c.mesh.position.y = c.y + Math.sin(now / 520 + c.phase) * 0.12;
      c.rune.material.opacity = 0.5 + Math.sin(now / 400 + c.phase) * 0.25;
    });

    this._paperUpdate(px, pz, now);
    if (this.cityMoves.length && !this._pop) root.CampaignCity.step(this, now);
    if (this._roomStep && !reduced.matches) this._roomStep(now);
    this._stepAmbush(now);
    this._stepRaiders(px, pz, now, dt);
    this._stepDoors(px, pz, dt);
    this._labels(px, pz, state.nearId);
    this._lightPool(px, pz, now);

    // Shadows only need re-rendering while the player, camera or an NPC moves; idle scenes refresh every 4th frame (animated NPCs).
    // A phone redraws them every other frame as Bob walks: between two, the map keeps the matrix it was drawn with, so nothing slips.
    this._shadowTick = (this._shadowTick || 0) + 1;
    this.renderer.shadowMap.needsUpdate = first || this._shadowTick % (walking || this._camMoved ? (this.sun.shadow.mapSize.x < 4096 ? this.quality.shade : 1) : 4) === 0;

    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(this.scene, this.camera);
    if (first) this.renderer.compile(this.scene, this.camera);   // what is not in view yet, so nothing compiles as Bob walks up to it
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
    this._warm(walking);
  };

  /**
   * After a scene appears its pictures go to the GPU one at a time, a few frames apart, instead of the moment each first comes
   * into view. Pictures still loading are asked for again on the second round. Shaders are kept from scene to scene: a room and
   * the street outside want different ones, and three.js would throw each set away at every door.
   */
  World3D.prototype._warm = function (walking) {
    var n = this._warmTick = (this._warmTick || 0) + 1, R = this.renderer;
    if (n === 10 || n === 240) {
      var list = this._cold = [], seen = {};
      this.scene.traverse(function (o) {
        [].concat(o.material || []).forEach(function (m) { ['map', 'emissiveMap'].forEach(function (k) { var t = m[k]; if (t && !seen[t.uuid]) { seen[t.uuid] = true; list.push(t); } }); });
      });
      R.info.programs.forEach(function (p) { if (!p.held && !/^(Raw)?ShaderMaterial$/.test(p.name)) { p.held = true; p.usedTimes++; } });
    }
    if (!this._cold || n % (walking ? 6 : 2)) return;
    var t;
    while ((t = this._cold.shift())) {
      var pic = t.image, whole = pic && (pic.complete === undefined || pic.complete && pic.naturalWidth);
      if (!whole || !t.version || R.properties.get(t).__version === t.version) continue;
      R.initTexture(t); return;
    }
    this._cold = null;
  };

  /**
   * The sun looks only at ground the camera can see. A caster and its shadow lie on one ray of the sun, so whatever is left
   * out of this box could not have shaded anything on screen: a phone, seeing a narrow strip, redraws about half as much.
   * The numbers are the screen's corners (ground to rooftops) seen from the sun, for the two camera poses in frame();
   * they grow with the camera's drawing back, in steps, so the shadow map does not resize while he walks.
   */
  World3D.prototype._fitSun = function (portrait, back) {
    var k = Math.ceil((this.camZoom || 1) * (this._room ? 1.2 : back) * 8 - 0.01) / 8, a = this.camera.aspect, key = (portrait ? 'p' : 'l') + k + a, c = this.sun.shadow.camera;
    if (this.sun.fitKey === key) return;
    this.sun.fitKey = key;
    // a wider phone sees further to both sides; the sun stands to the north-west, so that is mostly its own left and right
    var w = portrait ? Math.max(0, a - 0.462) * 15 : Math.max(0, a - 1.778) * 9;
    c.left = -(portrait ? 17.6 : 16) * k - w; c.right = (portrait ? 8.4 : 9.6) * k + w; c.top = (portrait ? 7.6 : 9.4) * k + w * 0.8; c.bottom = -(portrait ? 14 : 15) * k - w * 0.8;
    c.updateProjectionMatrix();
  };

  /**
   * Papercraft ink: dark lines along the folds of every solid prop (houses, roofs, walls, rocks, crates), drawn once
   * after a scene is built. Ground tiles, water, sprites, foliage and anything see-through are skipped.
   * Godot: an outline pass (inverted-hull or a depth/normal edge shader) on the prop materials.
   */
  var INK = new THREE.LineBasicMaterial({ color: col('#2b2233'), transparent: true, opacity: 0.75 });
  World3D.prototype.inkScene = function () {
    if (!this.scene) return;
    var todo = [], cache = {}, self = this;
    var buildingInk;
    // See-through effects (beams, glows, markers) must not write depth, or the post pass inks their outline.
    this.scene.traverse(function (o) {
      [].concat(o.material || []).forEach(function (m) {
        if (m && m.transparent && !(m.alphaTest > 0) && m.opacity < 0.99) m.depthWrite = false;
      });
    });
    this.scene.traverse(function (o) {
      if (!o.isMesh || o.isInstancedMesh || o.userData.noInk || !o.geometry || !o.geometry.attributes.position) return;
      var g = o.geometry, mats = [].concat(o.material);
      if (g.type === 'PlaneGeometry' || g.type === 'CircleGeometry' || g.type === 'RingGeometry' || g.type === 'ShapeGeometry') return;
      if (mats.some(function (m) { return !m || m.alphaTest > 0 || m.isMeshBasicMaterial || (m.transparent && !o.userData.building) || m.isPointsMaterial; })) return;
      if (g.attributes.position.count > 600) return;
      if (o.children.some(function (c) { return c.isLineSegments; })) return;   // paper towns ink themselves
      todo.push(o);
    });
    todo.forEach(function (o) {
      var key = o.geometry.uuid, eg = cache[key] || (cache[key] = new THREE.EdgesGeometry(o.geometry, 30));
      if (o.userData.building && !buildingInk) {
        buildingInk = INK.clone();
        self._cutawayMaterial(buildingInk);
      }
      var line = new THREE.LineSegments(eg, o.userData.building ? buildingInk : INK);
      line.raycast = function () {};
      o.add(line);
    });
  };

  /** Bounding sphere over every instance of an InstancedMesh, in the mesh's own space (what r151 computes itself). */
  function instanceSphere(mesh) {
    var geo = mesh.geometry, box = new THREE.Box3(), one = new THREE.Box3(), m4 = new THREE.Matrix4(), i;
    if (!geo.boundingBox) geo.computeBoundingBox();
    for (i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m4); box.union(one.copy(geo.boundingBox).applyMatrix4(m4)); }
    return box.getBoundingSphere(new THREE.Sphere());
  }

  /**
   * Chunk culling, run once per built scene. Every instanced batch standing loose in the scene gets real bounds so the
   * camera (and the sun's shadow camera) can skip it when it is out of view; batches heavy enough to matter (the trees,
   * the forest ring past the map edge, rocks, bushes, flowers) are also cut into CHUNK-tile grid cells, so only the
   * cells near Bob are drawn. Each cell shares the batch's geometry and material, so the picture is unchanged.
   * Batches that belong to a building (they fold up, fade and get cut away with it) or that something animates stay
   * as they are. Trees keep per-instance handles for the camera cut-through, so those are pointed at the new cells.
   * Godot: a VisibilityNotifier / visibility range per MultiMeshInstance3D cell.
   */
  World3D.prototype._chunkScenery = function () {
    var S = this.scene;
    if (!S) return;
    var pinned = [], moved = [], m4 = new THREE.Matrix4(), c3 = new THREE.Color(), ident = new THREE.Matrix4();
    (this.buildings || []).concat(this._popOnly || []).forEach(function (b) { pinned = pinned.concat(b.parts || []); });
    (this.paperSpin || []).forEach(function (sp) { pinned.push(sp.mesh); });
    (this.crystals || []).forEach(function (cr) { pinned.push(cr.mesh); });
    (this.popups || []).forEach(function (pu) { pu.pieces.forEach(function (pc) { pinned.push(pc.g); }); });
    S.children.slice().forEach(function (o) {
      if (!o.isInstancedMesh || o.boundingSphere || o.count < 1 || pinned.indexOf(o) >= 0) return;
      o.updateMatrix();
      if (!o.matrix.equals(ident)) return;   // grid cells are keyed in world space
      var geo = o.geometry, tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      var split = tri * o.count >= CHUNK_MIN_TRIS, cells = {}, keys = [], i;
      for (i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4);
        var key = split ? Math.floor(m4.elements[12] / CHUNK) + ',' + Math.floor(m4.elements[14] / CHUNK) : '';
        if (!cells[key]) { cells[key] = []; keys.push(key); }
        cells[key].push(i);
      }
      if (keys.length === 1) { o.boundingSphere = instanceSphere(o); o.frustumCulled = true; return; }
      var at = new Array(o.count);
      keys.forEach(function (key) {
        var list = cells[key], c = new THREE.InstancedMesh(geo, o.material, list.length);
        list.forEach(function (src, j) {
          o.getMatrixAt(src, m4); c.setMatrixAt(j, m4);
          if (o.instanceColor) c.setColorAt(j, c3.fromArray(o.instanceColor.array, src * 3));
          at[src] = { mesh: c, i: j };
        });
        c.name = o.name; c.visible = o.visible; c.renderOrder = o.renderOrder; c.layers.mask = o.layers.mask;
        c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow;
        c.customDepthMaterial = o.customDepthMaterial; c.customDistanceMaterial = o.customDistanceMaterial;
        c.boundingSphere = instanceSphere(c);
        c.frustumCulled = true;
        S.add(c);
      });
      S.remove(o);
      moved.push({ from: o, at: at });
      o.dispose();
    });
    if (!moved.length) return;
    function find(mesh) { for (var k = 0; k < moved.length; k++) if (moved[k].from === mesh) return moved[k]; return null; }
    this.trees.forEach(function (td) {
      td.inst.forEach(function (it) {
        var mv = find(it.mesh);
        if (mv) { var to = mv.at[it.i]; it.mesh = to.mesh; it.i = to.i; }
      });
    });
  };

  World3D.planFor = planFor;
  World3D.exploreFor = exploreFor; // pad/outskirts of an area, so the map adapter can size its walkable bounds
  root.CampaignWorld3D = World3D;
})(window);
