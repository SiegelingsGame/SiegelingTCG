/* Walkable rooms share the overworld's plane, collision coordinates and sprite depth sort. */
(function () {
  'use strict';

  // x, y: the middle of the hamlet on the Wildlands map. lane: from its gate to the nearest road, measured from there. The
  // gate always faces south, so a hamlet stands north of its road where it can, and its lane goes round it where it cannot.
  // plan: its street plan inside (PLANS), mirrored when flip is set.
  const villages = [
    ['dewmoor', 'Dewmoor', 'earth', 2820, 3560, 'retired-ferryman', [[0, 90], [-40, 140], [-320, 270]], 'arc', 0],
    ['fernhollow', 'Fernhollow', 'wind', 2170, 3330, 'hill-shepherd', [[0, 90], [40, 140], [345, 260]], 'bend', 1],
    ['crossgate', 'Crossgate Stop', 'city', 2960, 1750, 'veteran-duelist', [[0, 90], [0, 180], [-20, 313]], 'inn', 0],
    ['windrow', 'Windrow', 'wind', 1750, 1800, 'gale-squire', [[0, 90], [0, 160], [40, 318]], 'row', 0],
    ['pinecrest', 'Pinecrest', 'ice', 2800, 740, 'lantern-squire', [[0, 90], [-40, 140], [-290, 250]], 'bend', 0],
    ['ashgrove', 'Ashgrove', 'fire', 3600, 1760, 'forge-squire', [[0, 90], [0, 190], [40, 380]], 'row', 1],
    ['tinker', 'Tinker Wagons', 'caravan', 1080, 2420, 'road-courier', [[0, 90], [20, 135], [195, 135], [235, 70], [235, -60], [200, -326]], 'arc', 1],
    ['harrow', 'Harrow Rest', 'city', 3760, 2540, 'ferry-captain', [[0, 90], [-20, 135], [-195, 135], [-235, 70], [-235, -60], [-210, -414]], 'inn', 1],
    ['mossbank', 'Mossbank', 'earth', 3300, 2950, 'orchard-keeper', [[0, 90], [0, 170], [-30, 293]], 'row', 0],
    ['galemoor', 'Galemoor', 'wind', 1120, 1760, 'trail-scout', [[0, 90], [0, 190], [-40, 389]], 'inn', 0],
    ['cinderrest', 'Cinder Rest', 'fire', 4100, 1830, 'veteran-duelist', [[0, 90], [0, 200], [-30, 367]], 'bend', 1],
    ['frostpine', 'Frostpine', 'ice', 2160, 720, 'hill-shepherd', [[0, 90], [40, 140], [345, 230]], 'arc', 1]
  ].map(([id, name, theme, x, y, sprite, lane, plan, flip]) => ({ id, name, theme, x, y, sprite, lane, plan, flip, kind: 'hamlet' }));

  // Street plans for the hamlets' own maps (1280 x 1120 px, 32 x 28 tiles): each is a small place with streets, not a yard.
  // Every house fronts a street on its south side, so nothing tall stands between the camera and where Bob walks; fields,
  // orchards and the green fill the south sides. homes: [x, y of the front, width]; homes[0] is the keeper's. Fronts stand
  // on tile lines (x and y in 40s): the 3D houses sit on whole tiles, and Bob comes out of a door 16 px in front of it.
  const VILLAGE = { w: 1280, h: 1120, lane: 640, step: 70 };   // step: from a front door down to the middle of its street
  const PLANS = {
    // a crescent of homes round the green, and a back lane below it
    arc: { homes: [[640, 400, 260], [440, 480], [840, 480], [280, 600], [1000, 600], [280, 840], [1000, 840]],
      streets: [[[640, 1105], [640, 440]], [[280, 710], [440, 580], [640, 500], [840, 580], [1000, 710]], [[200, 910], [1080, 910]]],
      green: [640, 660], fire: [520, 770], stone: [770, 765], trade: [860, 760], sides: [[420, 760], [420, 1010]], lamps: [[560, 600], [720, 600]], tub: [880, 1010], bench: [545, 1000], notice: [745, 1000],
      farms: [[110, 150, 250, 210], [920, 150, 250, 210]], orchards: [[760, 1000, 5, 1]], extra: [['scarecrow', 235, 255, 14], ['well', 1080, 720, 26], ['bench', 180, 720, 18], ['bed', 560, 1040, 20]] },
    // one street that turns the corner and climbs to an upper row
    bend: { homes: [[840, 680, 260], [280, 680], [480, 680], [520, 320], [720, 320], [920, 320], [1200, 520]],
      streets: [[[640, 1105], [640, 750]], [[200, 750], [1040, 750], [1040, 390], [420, 390]], [[1200, 590], [1040, 590]]],
      green: [640, 900], fire: [490, 930], stone: [800, 920], trade: [770, 580], sides: [[360, 880], [930, 880]], lamps: [[560, 850], [960, 850]], tub: [940, 480], bench: [330, 480], notice: [730, 850],
      farms: [[230, 480, 300, 110]], orchards: [[860, 930, 4, 2]], ponds: [[250, 980, 70]], extra: [['scarecrow', 380, 535, 14], ['well', 620, 500, 26], ['bench', 400, 1010, 18], ['bed', 1160, 690, 20]] },
    // a single long street, with a back row behind its west end
    row: { homes: [[680, 560, 260], [160, 560], [440, 560], [920, 560], [1120, 560], [280, 280], [520, 280]],
      streets: [[[640, 1105], [640, 630]], [[150, 630], [1150, 630]], [[300, 630], [300, 350]], [[200, 350], [640, 350]]],
      green: [640, 830], fire: [480, 850], stone: [805, 840], trade: [930, 760], sides: [[330, 740], [1050, 740]], lamps: [[560, 706], [730, 706]], tub: [1130, 740], bench: [500, 740], notice: [780, 740],
      farms: [[140, 800, 260, 210], [760, 160, 380, 190]], orchards: [[880, 910, 4, 2]], extra: [['scarecrow', 270, 905, 14], ['well', 760, 420, 26], ['bench', 1000, 420, 18], ['bed', 160, 440, 20]] },
    // a crossroads under the big house at the head of the lane
    inn: { homes: [[640, 320, 260], [240, 560], [440, 560], [840, 560], [1040, 560], [360, 320], [920, 320]],
      streets: [[[640, 1105], [640, 390]], [[150, 630], [1130, 630]], [[290, 390], [990, 390]]],
      green: [640, 640], fire: [500, 770], stone: [785, 760], trade: [860, 470], sides: [[430, 470], [330, 760]], lamps: [[555, 545], [725, 545]], tub: [960, 760], bench: [545, 850], notice: [740, 470],
      farms: [[130, 820, 330, 200], [830, 820, 320, 200]], orchards: [[100, 110, 3, 2], [1010, 110, 3, 2]], extra: [['scarecrow', 990, 910, 14], ['well', 250, 470, 26], ['cart', 1050, 460, 24], ['bed', 720, 980, 20]] }
  };
  /** A hamlet's plan as it stands: mirrored across the lane when it is flipped. */
  function planOf(village) {
    const plan = PLANS[village.plan], W = VILLAGE.w, f = village.flip, mx = x => f ? W - x : x, at = ([x, y, ...more]) => [mx(x), y, ...more], out = {};
    Object.keys(plan).forEach(key => {
      const v = plan[key];
      out[key] = key === 'streets' ? v.map(line => line.map(at)) : key === 'farms' ? v.map(([x, y, w, h]) => [f ? W - x - w : x, y, w, h])
        : key === 'orchards' ? v.map(([x, y, c, r]) => [f ? W - x - c * 70 : x, y, c, r]) : key === 'extra' ? v.map(([kind, x, y, r]) => [kind, mx(x), y, r])
        : Array.isArray(v[0]) ? v.map(at) : at(v);
    });
    return out;
  }

  const doors = {
    provisions: { x: 660, y: 867, name: 'Sunleaf Provisions' },
    forge: { x: 660, y: 507, name: 'Ember & Anvil' },
    lodge: { x: 1420, y: 507, name: 'Scout Lodge' },
    // Wildlands caves: the door ring stands just in front of each cave mouth (map px)
    'hollow-gaze': { x: 600, y: 3370, name: 'Hollow Gaze Cave', area: 'wildlands', cave: true },
    'cinder-maw': { x: 4450, y: 870, name: 'Cinder Maw', area: 'wildlands', cave: true },
    'frozen-gullet': { x: 3100, y: 400, name: 'Frozen Gullet', area: 'wildlands', cave: true },
    mossroot: { x: 4600, y: 2870, name: 'Mossroot Cavern', area: 'wildlands', cave: true },
    'whisper-hollow': { x: 800, y: 1170, name: 'Whisper Hollow', area: 'wildlands', cave: true },
    tidewell: { x: 1600, y: 3960, name: 'Tidewell Grotto', area: 'wildlands', cave: true },
    ironvein: { x: 3280, y: 1520, name: 'Ironvein Dig', area: 'wildlands', cave: true },
    thunderburrow: { x: 4720, y: 1240, name: 'Thunder Burrow', area: 'wildlands', cave: true },
    mirefall: { x: 300, y: 3800, name: 'Mirefall Sink', area: 'wildlands', cave: true },
    dawnlit: { x: 1440, y: 1480, name: 'Dawnlit Hollow', area: 'wildlands', cave: true }
  };
  // Hovels: one room each, well off the roads. den: who has moved in, raiders or a nest of wild Siegelings of that element.
  const HOVELS = [
    ['charcoal-hovel', 'Charcoal Burner’s Hovel', 'fire', 'raiders', 4440, 344],
    ['trapper-hovel', 'Trapper’s Hovel', 'ice', 'raiders', 1520, 664],
    ['goatherd-hovel', 'Goatherd’s Hovel', 'wind', 'nest', 1560, 2424],
    ['woodcutter-hovel', 'Woodcutter’s Hovel', 'earth', 'raiders', 2880, 2544],
    ['forager-hovel', 'Forager’s Hovel', 'earth', 'nest', 3640, 4024],
    ['kitemaker-hovel', 'Kitemaker’s Hovel', 'wind', 'raiders', 600, 1664],
    ['ferryman-hovel', 'Ferryman’s Hovel', 'water', 'nest', 1080, 3224],
    ['potter-hovel', 'Potter’s Hovel', 'fire', 'nest', 4400, 1504]
  ];
  HOVELS.forEach(([id, name, element, den, x, y]) => { doors[id] = { x, y, name, area: 'wildlands', hovel: true, element, den }; });
  villages.forEach(village => {
    doors[village.id] = { x: village.x, y: village.y + 96, name: village.name, area: 'wildlands', village: true };
  });

  /** The front doors of a hamlet's six side houses: 'dewmoor-house-1' and so on, in the order of its plan. */
  function villageHomes(village) {
    return planOf(village).homes.slice(1).map(([x, y], n) => ({ x, y, act: 'enter-room', kind: 'house', house: true, inRoom: village.id, roomId: village.id + '-house-' + (n + 1),
      label: window.CampaignHomes ? window.CampaignHomes.home(village.id, n + 1).door : 'A home' }));
  }
  /** The door a hamlet house's room opens onto, or null for any other room. */
  function villageDoor(roomId) {
    const at = window.CampaignHomes?.parse(roomId), village = at && villages.find(v => v.id === at.area);
    return village ? villageHomes(village)[at.n - 1] || null : null;
  }
  function villageRoom(run, village) {
    const { id, name, theme, sprite } = village;
    const person = 'v-' + id;
    const keeper = window.CampaignDialogue?.trees[person]?.speaker || 'Village keeper';
    const plan = planOf(village), host = plan.homes[0], [sx, sy] = plan.stone, { w, h, lane } = VILLAGE;
    return {
      id, name, village: true, palette: ['ice', 'wind', 'fire'].includes(theme) ? theme : 'wild',
      width: w, height: h, green: plan.green, spawn: run.villageSave === id ? [sx, sy + 27] : [lane, h - 140],
      // its streets, and a step from each door down to the one it fronts
      roads: plan.streets.concat(plan.homes.map(([x, y]) => [[x, y + 6], [x, y + VILLAGE.step - 20]])),
      // every house but the keeper's, who meets Bob at the door, can be walked into
      homes: villageHomes(village),
      land: { farms: plan.farms || [], orchards: plan.orchards || [], ponds: plan.ponds || [] },
      trees: [[70, 90, 1], [w - 80, 70, .9], [60, 520, 1], [w - 70, 500, .9], [80, h - 150, 1], [w - 90, h - 130, .9], [330, h - 60, .9], [w - 330, h - 70, 1]],
      props: plan.homes.map(([x, y, wide = 170], n) => ({ x, y, w: wide, h: n ? 155 + n % 2 * 10 : 170, art: 'house', solid: true, market: !n }))
        .concat({ x: plan.fire[0], y: plan.fire[1], w: 64, h: 55, art: 'campfire', solid: true }, window.CampaignWayside.hamletProps(id, plan)),
      actors: [
        { x: lane, y: h - 59, label: 'Return to the Wildlands', act: 'leave-room', portal: true, villageGate: true },
        { x: host[0], y: host[1] + 43, label: keeper, act: 'villager', person, sprite, roomId: id },
        { x: plan.fire[0], y: plan.fire[1] + 31, label: 'Rest by the fire', act: 'village-rest', hearth: [plan.fire[0], plan.fire[1] - 16] },
        { x: sx, y: sy, label: 'Save at the waystone', act: 'village-save' }
      ]
    };
  }
  // Cave look: floor/rock tints and two crystal glows per cave
  const caveThemes = {
    'hollow-gaze': { floor: '#4a4a58', rock: '#6a6a7c', glow: '#7ad0ff', glow2: '#b49cff', sky: '#101420', fog: '#1a2030' },
    'cinder-maw': { floor: '#4e3a34', rock: '#7a4a3a', glow: '#ff9a4a', glow2: '#ffd070', sky: '#1c0e0a', fog: '#2e1812' },
    'frozen-gullet': { floor: '#5a6c7c', rock: '#8ea6bc', glow: '#a8e8ff', glow2: '#ffffff', sky: '#0e1a26', fog: '#1c2e3e' },
    mossroot: { floor: '#3a4636', rock: '#58704a', glow: '#8aff9a', glow2: '#e8ff8a', sky: '#0c160e', fog: '#16261a' },
    'whisper-hollow': { floor: '#46385a', rock: '#6c5a88', glow: '#d08aff', glow2: '#ff8ad0', sky: '#160c24', fog: '#261638' },
    tidewell: { floor: '#3c5666', rock: '#4f7f92', glow: '#7ae8ff', glow2: '#ffd9a0', sky: '#0a1c26', fog: '#123040' },
    ironvein: { floor: '#4a4a50', rock: '#70727c', glow: '#ffb45a', glow2: '#c8dcf0', sky: '#121318', fog: '#1e2028' },
    thunderburrow: { floor: '#46465e', rock: '#62648a', glow: '#ffe45a', glow2: '#9ab8ff', sky: '#0e1024', fog: '#1a1c38' },
    mirefall: { floor: '#40462e', rock: '#646c3e', glow: '#c8ff5a', glow2: '#d88aff', sky: '#10140a', fog: '#1c2212' },
    dawnlit: { floor: '#6a5a3a', rock: '#a08a54', glow: '#ffeca0', glow2: '#ffffff', sky: '#2a2010', fog: '#3a2e18' }
  };

  /**
   * Procedural-looking but deterministic cave plan (map px): a winding passage from the mouth at the bottom to a
   * far chamber, two side chambers and three chests. Plain data, same output every time for a given cave id.
   */
  function caveLayout(id) {
    let h = 2166136261;
    for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ys = [900, 760, 590, 420, 230];
    const path = [];
    ys.forEach((y, i) => path.push([i === 0 ? 440 : clamp(path[i - 1][0] + (rnd() - .5) * 320, 270, 610), y]));
    const side = rnd() < .5 ? -1 : 1;
    const a = [clamp(path[2][0] + side * 250, 130, 750), path[2][1] - 20];
    const b = [clamp(path[3][0] - side * 250, 130, 750), path[3][1] + 10];
    const c = [path[4][0], path[4][1] - 10];
    return {
      width: 880, height: 960, path, radius: 84,
      chambers: [[path[1][0], path[1][1], 120], [path[2][0], path[2][1], 135], [a[0], a[1], 105], [b[0], b[1], 105], [c[0], c[1], 165]],
      chests: [{ id: id + '-a', x: a[0], y: a[1] }, { id: id + '-b', x: b[0], y: b[1] }, { id: id + '-c', x: c[0], y: c[1] - 30 }],
      exit: [440, 884]
    };
  }
  // Furniture: x is the middle, y the front edge, w and d the footprint, in map px. Both views draw these and both walk
  // round them (blocked, below), so a piece belongs here even when it is only dressing. The keeper's place (320, 253),
  // the talking spot in front of the counter, the rug and the way to the door stay clear in every plan.
  const spot = (x, y, w, d, art) => ({ x, y, w, d, art });
  const sign = spot(478, 334, 52, 48, 'signature');   // the thing you would only find in this realm (campaign-rooms-kit.js)
  const stock = [
    spot(196, 173, 140, 54, 'shelf'), spot(444, 173, 140, 54, 'shelf'), spot(320, 315, 248, 46, 'counter'), sign,
    spot(156, 446, 84, 50, 'bin'), spot(492, 446, 84, 50, 'bin'), spot(136, 316, 56, 46, 'sack'), spot(536, 238, 34, 34, 'barrel'),
    spot(106, 572, 34, 34, 'plant'), spot(534, 572, 34, 34, 'plant')
  ];
  const pillarAt = x => spot(x, 154, 36, 34, 'pillar');
  const plans = {
    provisions: { keeper: 'Mira', rug: '#426c57', trim: '#a9bc79', floor: '#80533e', wall: '#d1aa77', props: stock },
    forge: { keeper: 'Smith Rowan', rug: '#884938', trim: '#e2a761', floor: '#5c5054', wall: '#927970',
      props: [spot(177, 187, 145, 78, 'hearth'), spot(456, 172, 134, 44, 'tools'), spot(320, 315, 248, 46, 'counter'), spot(152, 441, 88, 52, 'anvil'),
        spot(114, 336, 40, 40, 'barrel'), sign, spot(511, 470, 58, 50, 'crate'), spot(106, 572, 34, 34, 'barrel')] },
    lodge: { keeper: 'Scout Iona', rug: '#365e71', trim: '#a0c1cc', floor: '#785542', wall: '#c8af91',
      props: [spot(192, 168, 130, 42, 'chest'), spot(456, 180, 133, 64, 'hearth'), spot(320, 315, 224, 50, 'mapTable'), spot(140, 423, 60, 50, 'pack'),
        sign, spot(511, 469, 66, 52, 'crate'), spot(116, 312, 48, 50, 'chair'), spot(534, 572, 34, 34, 'plant'), spot(106, 572, 34, 34, 'plant')] }
  };

  const cityPlans = {
    // a full shop: goods on both walls, the counter in the middle, tilted bins you walk between
    shop: { ...plans.provisions, sprite: 'orchard-keeper' },
    // an office: an L of a desk, pigeonholes, the great map over a map chest, a globe and a chair to wait in
    broker: { ...plans.lodge, rug: '#484271', trim: '#efc975', sprite: 'veteran-duelist',
      props: [spot(190, 166, 150, 42, 'pigeon'), spot(444, 168, 128, 42, 'chest'), spot(310, 315, 220, 46, 'desk'), spot(222, 365, 44, 50, 'deskLeg'),
        spot(150, 316, 50, 46, 'globe'), sign, spot(152, 470, 50, 50, 'chair'), spot(488, 470, 50, 50, 'chair'), spot(534, 572, 34, 34, 'plant')] },
    // a loading bay: the counter runs to the left wall, crates climb the right one, and a hand cart waits by the door
    trader: { ...plans.provisions, rug: '#823e35', trim: '#f6b66e', sprite: 'ferry-captain',
      props: [spot(180, 173, 150, 54, 'shelf'), spot(488, 216, 134, 84, 'stack'), spot(245, 315, 310, 46, 'counter'), spot(492, 455, 112, 60, 'cart'),
        { ...sign, y: 322 }, spot(150, 452, 76, 50, 'stack'), spot(112, 560, 34, 34, 'barrel'), spot(152, 572, 34, 34, 'barrel'), spot(530, 570, 48, 40, 'sack')] },
    // somebody's home: hearth, table laid for two, a made bed
    home: { ...plans.lodge, rug: '#864b44', trim: '#efb873', sprite: 'hill-shepherd',
      props: [spot(177, 187, 145, 78, 'hearth'), spot(444, 170, 120, 46, 'dresser'), spot(320, 315, 92, 50, 'teaTable'), spot(248, 306, 26, 26, 'stool'), spot(392, 306, 26, 26, 'stool'),
        spot(490, 424, 88, 142, 'bed'), spot(152, 340, 52, 48, 'signature'), spot(152, 470, 54, 50, 'chair'), spot(106, 572, 34, 34, 'plant'), spot(534, 572, 34, 34, 'plant')] }
  };
  // A realm's Legendary Temple, inside its landmark: a hall twice as deep as a shop. The channels are the element itself, so
  // Bob keeps to the nave and the two crossings; the altar is where the next trial begins.
  const HALL = { x0: 2, x1: 14, z0: 3, z1: 21 };
  const hallProps = [
    spot(320, 184, 160, 64, 'idol'), spot(320, 262, 152, 48, 'altar'), spot(196, 252, 36, 36, 'brazier'), spot(444, 252, 36, 36, 'brazier'),
    spot(140, 508, 120, 188, 'channel'), spot(500, 508, 120, 188, 'channel'), spot(140, 764, 120, 188, 'channel'), spot(500, 764, 120, 188, 'channel')
  ];
  function templeRoom(run, local) {
    const land = run.currentLand || {}, next = land.templeNext, steps = land.templeSteps || 4, done = next === 'DONE', step = done || next === 'LEGENDARY' ? steps : Math.min(land.templeStep || 0, steps);
    const kit = window.CampaignRoomsKit?.KITS[local.area] || { floor: [], wall: [] };
    const theme = { kind: 'temple', props: hallProps, step, steps, done, seals: Array.from({ length: steps }, (_, i) => 19.1 - i * 10.2 / Math.max(1, steps - 1)),
      floor: kit.floor[1], wall: kit.wall[1], rug: kit.cloth, trim: kit.trim, crest: local.area, lit: window.CampaignElements?.FLOW[local.area]?.c[0] || kit.cloth };
    const altar = done ? ['The Sigil is yours', 'The hall is quiet'] : next === 'LEGENDARY' ? [land.legendary?.name || 'The Legendary', 'Final battle']
      : ['Trial ' + (step + 1) + ' of ' + steps, next === 'SIEGE' ? 'Siege' : 'Arena'];
    return {
      id: local.id, realm: local.area, name: local.name, palette: 'city', indoor: true, hall: HALL, theme, width: 640, height: 880, spawn: [320, 748], roads: [], props: hallProps,
      actors: [
        { x: 320, y: 798, label: 'Leave ' + local.name, act: 'leave-room', portal: true, entrance: true, kind: 'temple' },
        { x: 320, y: 300, label: altar[0], sub: altar[1], act: 'temple', altar: true, done }
      ]
    };
  }

  const residents = { sanctuary:'lantern-squire', fire:'forge-squire', ice:'retired-ferryman', earth:'orchard-keeper',
    wind:'gale-squire', water:'ferry-captain', metal:'forge-squire', electric:'road-courier', poison:'trail-scout',
    shadow:'lantern-squire', light:'orchard-keeper', psychic:'hill-shepherd', undead:'retired-ferryman' };

  // SiegeKnights who wait inside a shop after the opening (run.cityKnights), where Bob can find them: their spot beside
  // the rug and the way out through the door (map px). Ser Airek stays on the Arena steps outside.
  const roomKnights = {
    forge: { id: 'pyla', name: 'Lady Pyla' },
    provisions: { id: 'tweeg', name: 'Tweeg' },
    lodge: { id: 'glacia', name: 'Glacia' }
  };
  const knightSpot = [430, 400];
  const knightExit = [[400, 520], [320, 560], [320, 680]];

  function caveRoom(run) {
    const id = run.interior, door = doors[id], theme = caveThemes[id];
    const cave = caveLayout(id), looted = run.lootedChests || [];
    cave.chests.forEach(chest => { chest.opened = looted.includes(chest.id); });
    return {
      id, name: door.name, palette: 'city', indoor: true, cave, theme, width: cave.width, height: cave.height,
      spawn: [cave.exit[0], cave.exit[1] - 70], roads: [],
      props: window.CampaignCaves.props({ id, cave, width: cave.width, height: cave.height }),   // drawn by the flat view; the 3D cave builds the same things
      // The raider's post, in the middle chamber: every arrival is a fight, beaten before or not (CampaignSpots.sprung).
      ambushes: [{ id, x: cave.chambers[1][0], y: cave.chambers[1][1], r: 95, cave: true, beaten: (run.ambushCleared || []).includes(id) }],
      actors: [{ x: cave.exit[0], y: cave.exit[1], label: 'Leave ' + door.name, act: 'leave-room', portal: true, entrance: true }]
        .concat(cave.chests.filter(chest => !chest.opened).map(chest =>
          ({ x: chest.x, y: chest.y + 34, label: 'Treasure chest', act: 'cave-chest', chestId: chest.id, portal: false })))
        // wild Siegelings of the cave's element guard the chambers
        .concat(((run.wilds || {}).cave || []).slice(0, 3).map((card, i) => {
          const [cx, cy] = [[cave.chambers[1][0], cave.chambers[1][1] + 20], [cave.chambers[3][0], cave.chambers[3][1] + 55],
            [cave.chambers[4][0], cave.chambers[4][1] + 75]][i];
          return { x: cx, y: cy, label: card.name, act: 'wild-foe', card, cardId: card.id, roam: i + 1 };
        }))
    };
  }

  // A hovel's one room. The way from the door to the middle stays clear, and so does the chest's front.
  const hovelPlan = [
    spot(196, 187, 130, 78, 'hearth'), spot(490, 424, 88, 142, 'bed'), spot(330, 176, 92, 46, 'crate'), spot(146, 430, 56, 48, 'stack'),
    spot(118, 556, 34, 34, 'barrel'), spot(160, 566, 48, 40, 'sack'), spot(536, 238, 34, 34, 'barrel'), spot(526, 566, 48, 40, 'sack')
  ];
  const CHEST = [446, 196];
  function hovelRoom(run) {
    const id = run.interior, door = doors[id], chestId = id + '-a', opened = (run.lootedChests || []).includes(chestId), raiders = door.den === 'raiders';
    const lit = window.CampaignElements?.FLOW[door.element]?.c || ['#d9a441'];
    return {
      id, realm: 'hovel', name: door.name, palette: 'city', indoor: true, width: 640, height: 620, spawn: [320, 500], roads: [],
      theme: { kind: 'hovel', keeper: '', rug: raiders ? '#7a1f2c' : '#a98a52', trim: lit[2] || lit[0], floor: '#6d5138', wall: '#a98a66' },
      props: hovelPlan.concat({ x: CHEST[0], y: CHEST[1], w: 44, d: 26, art: 'treasure', opened }),
      // inside: the server knows the place by where Bob is, not by a camp's name
      ambushes: raiders ? [{ id, x: 320, y: 318, r: 95, inside: true, beaten: (run.ambushPointsBeaten || []).includes(id) }] : [],
      actors: [{ x: 320, y: 558, label: 'Leave ' + door.name, act: 'leave-room', portal: true, entrance: true, kind: 'hovel' }]
        .concat(opened ? [] : [{ x: CHEST[0], y: CHEST[1] + 34, label: 'Treasure chest', act: 'cave-chest', chestId, portal: false }])
        .concat(raiders ? [] : ((run.wilds || {}).cave || []).slice(0, 2).map((card, i) =>
          ({ x: [250, 380][i], y: [340, 390][i], label: card.name, act: 'wild-foe', card, cardId: card.id, roam: i + 1 })))
    };
  }

  /** Behind a front door on a town's blocks (campaign-homes.js): one of eight plans, in the realm's own material. */
  // What Bob can look through in a home, best first; every furniture plan in campaign-homes.js holds at least one.
  const SEARCHABLE = [['chest', 'chest'], ['dresser', 'dresser'], ['shelf', 'shelves'], ['tools', 'tool rack'], ['bin', 'bin'], ['crate', 'crate'], ['barrel', 'barrel']];
  function houseRoom(id, run) {
    const { area, n } = window.CampaignHomes.parse(id), who = window.CampaignHomes.home(area, n), plan = window.CampaignHomes.PLANS[who.plan];
    const kit = window.CampaignRoomsKit?.KITS[area], [x, y] = plan.who, name = who.empty ? 'An open house' : who.name + '’s home';
    const theme = { kind: 'home', keeper: who.name, rug: '#864b44', trim: '#efb873', floor: '#785542', wall: '#c8af91', lit: window.CampaignElements?.FLOW[area]?.c[0] };
    if (kit) Object.assign(theme, { floor: kit.floor[1], wall: kit.wall[1], trim: kit.trim, rug: [kit.cloth, kit.goods[0], kit.leaf[0], kit.goods[1]][who.tint] });
    return {
      id, realm: area, name, palette: 'city', indoor: true, theme, width: 640, height: 620, spawn: [320, 500], roads: [],
      // only a realm with an element of its own has pillars to stand here (a Sanctuary or hamlet home has none, and no collision for them)
      props: plan.props.concat(window.CampaignElements?.PILLAR[area] ? [pillarAt(548), spot(256, 584, 28, 26, 'post'), spot(384, 584, 28, 26, 'post')] : []), stands: who.empty ? null : [x, y],
      actors: [
        { x: 320, y: 558, label: 'Leave ' + (who.empty ? 'the house' : name), act: 'leave-room', portal: true, entrance: true, kind: 'house' },
        // one small find per home per run; the server (CampaignPlaces.homeFind) decides what it is and pays once
        ...(() => {
          if (((run && run.lootedChests) || []).includes(id + '-find')) return [];
          const kind = SEARCHABLE.find(([art]) => plan.props.some(p => p.art === art)), at = kind && plan.props.find(p => p.art === kind[0]);
          return at ? [{ x: at.x, y: at.y + 34, label: 'Search the ' + kind[1], sub: 'Look', act: 'cave-chest', chestId: id + '-find', portal: false }] : [];
        })(),
        who.empty ? { x, y: y + 60, label: 'Read the note', act: 'home-note', tree: who.tree, roomId: id }
          : { x, y: y + (who.plan === 'cook' || who.plan === 'study' ? 100 : 52), actorY: y, label: 'Talk to ' + who.name, act: 'room-keeper', roomId: id, tree: who.tree, keeper: true, kind: 'house', speaker: who.name, role: 'At home', sprite: who.sprite }
      ]
    };
  }

  function room(run) {
    const id = run.interior;
    const village = villages.find(entry => entry.id === id);
    if (village) return villageRoom(run, village);
    if (doors[id] && doors[id].cave) return caveRoom(run);
    if (doors[id] && doors[id].hovel) return hovelRoom(run);
    if (window.CampaignHomes?.parse(id)) return houseRoom(id, run);
    const local = (run.rooms || []).find(entry => entry.id === id && entry.kind);
    if (local?.kind === 'temple') return templeRoom(run, local);
    const home = local?.kind === 'home';
    const theme = local ? { ...cityPlans[local.kind], keeper: local.keeper, kind: local.kind } : plans[id];
    if (!theme) return null;
    // Material colours come from the realm's kit, so the flat room is made of the same stuff as the 3D one.
    const realm = local?.area || 'sanctuary', kit = window.CampaignRoomsKit?.KITS[realm];
    if (kit && realm !== 'sanctuary') Object.assign(theme, { floor: kit.floor[1], wall: kit.wall[1], rug: kit.cloth, trim: kit.trim, lit: window.CampaignElements?.FLOW[realm]?.c[0] });
    // Where a wall leaves a corner free, the realm's own pillar stands in it. Sanctuary belongs to no element.
    const props = realm === 'sanctuary' ? theme.props : theme.props.concat(home ? [] : [pillarAt(100)], local.kind === 'trader' ? [] : [pillarAt(540)], spot(256, 584, 28, 26, 'post'), spot(384, 584, 28, 26, 'post'));
    return {
      id, realm, name: local?.name || doors[id].name, palette: 'city', indoor: true, theme, width: 640, height: 620,
      spawn: [320, 500], roads: [], props,
      actors: [
        { x: 320, y: 558, label: 'Leave ' + (local?.name || doors[id].name), act: 'leave-room', portal: true, entrance: true, kind: local?.kind },
        { x: 320, y: 343, actorY: 253, label: 'Talk to ' + theme.keeper, act: 'room-keeper',
          roomId: id, keeper: true, kind: local?.kind, speaker: theme.keeper, role: local?.name,
          sprite: home ? residents[local.area] : theme.sprite }
      ].concat(roomKnights[id] && (run.cityKnights || []).includes(roomKnights[id].id)
        ? [{ x: knightSpot[0], y: knightSpot[1], label: roomKnights[id].name, act: 'city-knight', person: roomKnights[id].id }]
        : [])
    };
  }

  /** Whether Bob may not stand at a spot in a room (map px). The one rule for the flat view and the 3D one. */
  function blocked(area, x, y) {
    if (x < 90 || x > 550 || y < 136 || y > (area.hall ? area.hall.z1 * 40 - 28 : 572)) return true;
    if (area.stands && Math.abs(x - area.stands[0]) < 20 && y > area.stands[1] - 18 && y < area.stands[1] + 12) return true;   // whoever lives here
    return area.props.some(p => Math.abs(x - p.x) < p.w / 2 + 8 && y > p.y - p.d && y < p.y + 9);
  }

  function fill(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function polygon(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
  }

  function ground(ctx, theme, hall) {
    const deep = hall ? (hall.z1 - 15) * 40 : 0;   // how much further a temple's hall runs than a room
    fill(ctx, '#28202a', 52, 109, 536, 495 + deep);
    fill(ctx, theme.floor, 62, 114, 516, 472 + deep);
    for (let y = 117, row = 0; y < 585 + deep; y += 27, row++) {
      fill(ctx, '#251e2b55', 65, y + 24, 510, 3);
      for (let x = 71 + row % 3 * 28; x < 557; x += 84) {
        fill(ctx, '#2a202749', x, y, 3, 24);
        fill(ctx, '#f9d3a523', x + 6, y + 3, 47, 3);
        fill(ctx, '#36283129', x + 14, y + 14, 29, 3);
      }
    }
    if (hall) {
      fill(ctx, theme.trim, 250, 290, 140, 530); fill(ctx, theme.rug, 257, 290, 126, 530);
      theme.seals.forEach((z, i) => {   // a seal lights when its trial is won
        ctx.globalAlpha = i < theme.step ? 1 : i === theme.step ? .7 : .3;
        window.CampaignEmblems.paint(ctx, 320, z * 40, 36, theme.crest); ctx.globalAlpha = 1;
      });
      fill(ctx, '#362528', 265, 794, 110, 48); fill(ctx, '#bf9969', 269, 794, 102, 36); fill(ctx, '#7e5a45', 274, 802, 92, 19);
      return;
    }
    fill(ctx, '#2c2329', 193, 356, 254, 164);
    fill(ctx, theme.trim, 199, 361, 242, 151);
    fill(ctx, theme.rug, 206, 368, 228, 137);
    for (let x = 219; x < 435; x += 21) {
      fill(ctx, theme.trim, x, 374, 7, 4);
      fill(ctx, theme.trim, x, 494, 7, 4);
    }
    polygon(ctx, theme.trim, [[320, 390], [360, 435], [320, 478], [280, 435]]);
    polygon(ctx, theme.rug, [[320, 400], [349, 435], [320, 467], [291, 435]]);
    fill(ctx, theme.trim, 315, 425, 10, 20);
    fill(ctx, theme.trim, 306, 431, 28, 8);
    if (theme.crest) window.CampaignAdventureMap.paintCityEmblem(ctx, 320, 435, 44, theme.crest);
    fill(ctx, '#362528', 265, 554, 110, 48);
    fill(ctx, '#bf9969', 269, 554, 102, 36);
    fill(ctx, '#7e5a45', 274, 562, 92, 19);
    fill(ctx, '#e6bf82', 306, 574, 28, 4);
  }

  function shell(ctx, theme, xAt, yAt, hall) {
    const foot = hall ? hall.z1 * 40 - 36 : 564;
    const left = xAt(62, 114), right = xAt(578, 114), y = yAt(114);
    const rim = '#3a2c37';
    fill(ctx, rim, left - 5, y - 105, right - left + 10, 108);
    fill(ctx, theme.wall, left, y - 98, right - left, 94);
    fill(ctx, '#fff0bf43', left, y - 96, right - left, 5);
    fill(ctx, '#472d3380', left, y - 15, right - left, 13);
    for (let x = left + 17; x < right - 20; x += 63) {
      fill(ctx, '#5a3a434e', x, y - 47, 49, 3);
      fill(ctx, '#6b49454e', x + 23, y - 76, 36, 2);
    }
    const middle = (left + right) / 2;
    fill(ctx, '#46353f', middle - 41, y - 88, 82, 65);
    fill(ctx, '#e3bb75', middle - 37, y - 85, 74, 58);
    fill(ctx, '#385067', middle - 31, y - 79, 62, 46);
    fill(ctx, '#79a8b1', middle - 29, y - 77, 58, 24);
    fill(ctx, '#a7c4aa', middle - 29, y - 53, 58, 10);
    fill(ctx, '#e3bb75', middle - 3, y - 79, 6, 47);
    fill(ctx, '#e3bb75', middle - 31, y - 59, 62, 5);
    const side = (x, end) => polygon(ctx, '#76564b', [
      [xAt(x, 114), y - 57], [xAt(x, foot), yAt(foot) - end],
      [xAt(x, foot), yAt(foot)], [xAt(x, 114), y]
    ]);
    side(62, 15);
    side(578, 15);
    polygon(ctx, '#d2a56c', [[left, y - 57], [left + 5, y - 57],
      [xAt(62, foot) + 5, yAt(foot) - 15], [xAt(62, foot), yAt(foot) - 15]]);
    polygon(ctx, '#d2a56c', [[right - 5, y - 57], [right, y - 57],
      [xAt(578, foot), yAt(foot) - 15], [xAt(578, foot) - 5, yAt(foot) - 15]]);
  }

  // PixelForge supplies the looping torch frames and the painted warm light stays on the room plane.
  let flame;
  function fire(ctx, x, y, time, size = 2) {
    if (!window.PixelForge) return;
    if (!flame) {
      const spec = { w: 20, h: 24, frames: 12, fps: 10, seed: 17, loop: true,
        layers: [{ type: 'flame', ramp: ['#a64237','#e5723a','#ffc166','#fff0a3'],
          x: 10, y: 20, width: 11, height: 17, cut: .17, dither: .25 }] };
      flame = PixelForge.render(spec).frames.map(pixels => {
        const canvas = document.createElement('canvas');
        canvas.width = spec.w;
        canvas.height = spec.h;
        const gc = canvas.getContext('2d');
        gc.putImageData(new ImageData(pixels, spec.w, spec.h), 0, 0);
        return canvas;
      });
    }
    const frame = flame[Math.floor(time * 10) % flame.length];
    ctx.drawImage(frame, x - 10 * size, y - 20 * size, frame.width * size, frame.height * size);
  }

  function warmPool(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, '#ffc17155');
    glow.addColorStop(.5, '#f894482b');
    glow.addColorStop(1, '#c25d1600');
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function prop(ctx, obj, x, y, theme, time) {
    const w = obj.w;
    const left = x - w / 2;
    const wood = '#734b38';
    const dark = '#312735';
    const shine = '#d49c5e';
    if (obj.art === 'campfire') {
      fill(ctx, dark, x - 21, y - 5, 42, 7);
      fill(ctx, wood, x - 14, y - 7, 28, 6);
      warmPool(ctx, x, y - 8, 32, 32);
      fire(ctx, x, y - 4, time, 3);
      return;
    }
    if (obj.art === 'treasure') {
      const opened = obj.opened;
      fill(ctx, dark, x - 25, y - 21, 50, 23); fill(ctx, '#8a5a2b', x - 23, y - 19, 46, 19);
      fill(ctx, dark, x - 25, y - (opened ? 42 : 36), 50, 17); fill(ctx, '#a8713a', x - 23, y - (opened ? 40 : 34), 46, 14);
      if (opened) fill(ctx, '#3a2c1a', x - 21, y - 25, 42, 6); else fill(ctx, '#ffe08a', x - 4, y - 24, 8, 10);
      [-13, 13].forEach(at => fill(ctx, '#d9b24a', x + at - 2, y - (opened ? 19 : 33), 4, opened ? 19 : 33));
      return;
    }
    if (obj.art === 'teaTable') {
      fill(ctx, dark, left, y - 40, w, 40);
      fill(ctx, wood, left + 3, y - 37, w - 6, 34);
      fill(ctx, shine, left, y - 37, w, 23);
      fill(ctx, theme.rug, x - 16, y - 37, 32, 34);
      [x - 26, x + 26].forEach(cx => {
        fill(ctx, '#fff1cc', cx - 5, y - 35, 10, 10);
        fill(ctx, '#7d3d27', cx - 3, y - 34, 6, 3);
      });
      return;
    }
    if (obj.art === 'bed') {
      fill(ctx, dark, left - 3, y - 108, w + 6, 112);
      fill(ctx, wood, left, y - 105, w, 102);
      fill(ctx, '#f9e8c3', left + 5, y - 94, w - 10, 80);
      fill(ctx, '#fff6e4', left + 14, y - 91, w - 28, 18);
      fill(ctx, theme.rug, left + 5, y - 68, w - 10, 58);
      fill(ctx, theme.trim, left + 5, y - 61, w - 10, 5);
      return;
    }
    // The newer pieces: plain cards in the realm's colours, one clear silhouette each.
    const cloth = theme?.rug || '#884938', trim = theme?.trim || shine;
    const disc = (color, cx, cy, rx, ry = rx) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
    if (obj.art === 'signature') {
      fill(ctx, dark, left, y - 14, w, 16); fill(ctx, shine, left + 2, y - 13, w - 4, 11);
      if (theme.crest) window.CampaignEmblems.paint(ctx, x, y - 40, 25, theme.crest);
      else { fill(ctx, wood, x - 2, y - 84, 4, 72); polygon(ctx, theme.trim, [[x + 2, y - 82], [x + 30, y - 72], [x + 2, y - 60]]); }
      return;
    }
    if (obj.art === 'channel') {   // the element, low between its rims, with a pillar at either end
      fill(ctx, dark, left - 3, y - obj.d * .72 - 3, w + 6, obj.d * .72 + 6); fill(ctx, theme.lit, left + 3, y - obj.d * .72 + 3, w - 6, obj.d * .72 - 6);
      for (let i = 0; i < 6; i++) fill(ctx, '#ffffff55', left + 10 + (i * 37 + Math.floor(time * 6)) % (w - 34), y - 14 - i * obj.d * .11, 24, 3);
      [y - 8, y - obj.d * .72 + 18].forEach(foot => { const px = x < 320 ? left + w - 20 : left + 20; fill(ctx, dark, px - 11, foot - 76, 22, 78); fill(ctx, theme.trim, px - 9, foot - 74, 18, 74); disc(theme.lit, px, foot - 78, 13, 11); });
      return;
    }
    if (obj.art === 'pillar') { fill(ctx, dark, x - 13, y - 78, 26, 80); fill(ctx, trim, x - 11, y - 76, 22, 76); fill(ctx, cloth, x - 11, y - 46, 22, 9); disc(theme.lit || cloth, x, y - 80, 15, 11); return; }
    if (obj.art === 'post') { fill(ctx, dark, x - 9, y - 46, 18, 48); fill(ctx, trim, x - 7, y - 44, 14, 44); disc(theme.lit || cloth, x, y - 48, 11, 9); return; }
    if (obj.art === 'brazier') { fill(ctx, dark, x - 3, y - 30, 6, 32); disc(dark, x, y - 32, 18, 9); disc(trim, x, y - 33, 16, 7); disc(theme.lit, x, y - 44, 9, 14); disc('#fff6d8', x, y - 40, 4, 7); return; }
    if (obj.art === 'altar') { fill(ctx, dark, left, y - 40, w, 42); fill(ctx, '#d8cbb4', left + 3, y - 37, w - 6, 36); fill(ctx, '#f7ecd4', left - 3, y - 44, w + 6, 10); fill(ctx, cloth, x - 26, y - 44, 52, 40); fill(ctx, trim, x - 26, y - 8, 52, 4); return; }
    if (obj.art === 'idol') { fill(ctx, dark, left, y - 22, w, 24); fill(ctx, trim, left + 3, y - 20, w - 6, 18); window.CampaignEmblems.paint(ctx, x, y - 78, 54, theme.crest); return; }
    if (obj.art === 'barrel') { fill(ctx, dark, left, y - 40, w, 42); fill(ctx, wood, left + 2, y - 37, w - 4, 36); disc(shine, x, y - 37, w / 2, 7); disc(wood, x, y - 37, w / 2 - 4, 4); fill(ctx, trim, left + 2, y - 22, w - 4, 4); return; }
    if (obj.art === 'plant') { fill(ctx, dark, x - 11, y - 18, 22, 20); fill(ctx, cloth, x - 9, y - 16, 18, 16); [['#4c7a3c', -9, -30, 13], ['#6a9a4a', 8, -32, 13], ['#7fae58', 0, -43, 13]].forEach(l => disc(l[0], x + l[1], y + l[2], l[3])); return; }
    if (obj.art === 'sack') { disc(dark, x - 11, y - 13, 18, 16); disc('#cdb688', x - 11, y - 14, 16, 14); disc(dark, x + 13, y - 10, 14, 13); disc('#dcc79a', x + 13, y - 11, 12, 11); fill(ctx, trim, x - 15, y - 31, 8, 5); return; }
    if (obj.art === 'stool') { fill(ctx, dark, x - 9, y - 16, 18, 18); fill(ctx, wood, x - 7, y - 14, 14, 14); disc(cloth, x, y - 17, 14, 7); return; }
    if (obj.art === 'chair') { fill(ctx, dark, left, y - 52, w, 54); fill(ctx, cloth, left + 3, y - 49, w - 6, 34); fill(ctx, trim, left + 9, y - 27, w - 18, 14); fill(ctx, cloth, left + 3, y - 14, w - 6, 13); return; }
    if (obj.art === 'globe') { fill(ctx, dark, x - 12, y - 14, 24, 16); fill(ctx, wood, x - 10, y - 12, 20, 12); disc(dark, x, y - 34, 23); disc('#7fb0c4', x, y - 34, 20); disc('#8fae5a', x - 6, y - 39, 9, 6); disc('#8fae5a', x + 7, y - 27, 7, 8); return; }
    if (obj.art === 'cart') { fill(ctx, dark, left, y - 44, w - 18, 34); fill(ctx, shine, left + 3, y - 41, w - 24, 28); fill(ctx, cloth, x - 8, y - 60, 30, 28); disc('#cdb688', left + 26, y - 48, 16, 14); fill(ctx, wood, left + w - 26, y - 30, 26, 5); disc(dark, left + 28, y - 9, 13); disc(wood, left + 28, y - 9, 9); return; }
    if (obj.art === 'stack') {
      [[left, y - 36, w * .52, 36], [left + w * .55, y - 30, w * .45, 30], [left + w * .14, y - 64, w * .48, 28]].forEach(c => { fill(ctx, dark, ...c); fill(ctx, '#a8784c', c[0] + 2, c[1] + 2, c[2] - 4, c[3] - 4); fill(ctx, shine, c[0] + 2, c[1] + 2, c[2] - 4, 4); fill(ctx, trim, c[0] + c[2] / 2 - 3, c[1] + 2, 6, c[3] - 4); });
      return;
    }
    if (obj.art === 'bin') {
      polygon(ctx, dark, [[left, y - 30], [left + 6, y - 46], [left + w - 6, y - 46], [left + w, y - 30], [left + w, y + 1], [left, y + 1]]); fill(ctx, wood, left + 3, y - 22, w - 6, 21);
      ['#c2553d', '#e0b04e', '#7ea05a'].forEach((c, i) => { for (let n = 0; n < 6; n++) disc(c, left + w * (i + .22 + n % 3 * .28) / 3, y - 38 + (n > 2 ? 9 : 0), w / 22); });
      return;
    }
    if (obj.art === 'dresser' || obj.art === 'chest') {
      fill(ctx, dark, left, y - 48, w, 50); fill(ctx, wood, left + 2, y - 46, w - 4, 45); fill(ctx, shine, left - 2, y - 50, w + 4, 6);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 2; i++) { fill(ctx, '#8d6146', left + 6 + i * (w - 8) / 2, y - 40 + row * 13, w / 2 - 12, 10); fill(ctx, trim, left + w / 4 + i * w / 2 - 3, y - 36 + row * 13, 6, 3); }
      return;
    }
    if (obj.art === 'pack') { fill(ctx, dark, x - 20, y - 42, 40, 44); fill(ctx, '#8a6a42', x - 18, y - 40, 36, 40); fill(ctx, '#a8824f', x - 18, y - 40, 36, 14); fill(ctx, cloth, x - 23, y - 50, 46, 11); return; }
    if (obj.art === 'tools') {
      fill(ctx, dark, left, y - 81, w, 83); fill(ctx, wood, left + 4, y - 77, w - 8, 76); fill(ctx, shine, left + 4, y - 22, w - 8, 4);
      for (let i = 0; i < 5; i++) { const tx = left + 18 + i * (w - 36) / 4; if (i % 2) { fill(ctx, '#a87646', tx - 2, y - 66, 4, 38); fill(ctx, '#aab2ba', tx - 9, y - 70, 18, 9); } else { fill(ctx, '#d2d9df', tx - 3, y - 70, 6, 32); fill(ctx, trim, tx - 8, y - 39, 16, 4); fill(ctx, '#59404a', tx - 2, y - 35, 4, 9); } }
      return;
    }
    if (obj.art === 'crate') {
      fill(ctx, dark, left - 2, y - 31, w + 4, 33);
      fill(ctx, '#926343', left, y - 29, w, 27);
      fill(ctx, shine, left, y - 29, w, 5);
      fill(ctx, '#593b39', left + 5, y - 12, w - 10, 3);
      fill(ctx, '#5f4037', left + 8, y - 24, 6, 22);
      fill(ctx, '#5f4037', left + w - 14, y - 24, 6, 22);
      return;
    }
    if (obj.art === 'hearth') {
      fill(ctx, dark, left, y - 94, w, 96);
      fill(ctx, '#87645d', left + 7, y - 88, w - 14, 84);
      for (let i = 0; i < 4; i++) {
        fill(ctx, '#a37c68', left + 10, y - 83 + i * 19, w - 20, 4);
      }
      fill(ctx, '#342830', x - 34, y - 48, 68, 43);
      fill(ctx, '#624138', x - 44, y - 9, 88, 10);
      warmPool(ctx, x, y - 13, w * .7, 44);
      fire(ctx, x, y - 8, time, 3);
      return;
    }
    if (obj.art === 'anvil') {
      fill(ctx, '#634542', x - 27, y - 22, 54, 22);
      fill(ctx, '#303546', x - 34, y - 39, 68, 17);
      fill(ctx, '#83939c', x - 32, y - 40, 64, 6);
      fill(ctx, '#4b555d', x - 12, y - 28, 24, 15);
      return;
    }
    if (obj.art === 'shelf' || obj.art === 'pigeon') {
      fill(ctx, dark, left, y - 81, w, 83);
      fill(ctx, wood, left + 4, y - 77, w - 8, 77);
      fill(ctx, '#51343b', left + 12, y - 70, w - 24, 59);
      for (let row = 0; row < 2; row++) {
        const base = y - 46 + row * 29;
        fill(ctx, shine, left + 9, base, w - 18, 4);
        for (let i = 0; i < 5; i++) {
          const px = left + 17 + i * (w - 29) / 5;
          const h = 8 + (i * 7 + row * 5) % 12;
          fill(ctx, ['#779c90','#cf9066','#a1a8a2','#a55056','#dbbd80'][i], px, base - h, 12, h);
          fill(ctx, '#f4d3a7b0', px + 3, base - h + 2, 5, 3);
        }
      }
      return;
    }
    polygon(ctx, shine, [[left, y - 34], [left + 12, y - 55],
      [left + w + 12, y - 55], [left + w, y - 34]]);
    fill(ctx, dark, left, y - 35, w, 36);
    fill(ctx, wood, left + 4, y - 30, w - 8, 28);
    fill(ctx, '#b6794e', left + 7, y - 25, w - 14, 4);
    for (let i = 0; i < 3; i++) {
      fill(ctx, '#4a3037', left + 13 + i * w / 3, y - 18, w / 3 - 26, 12);
    }
    if (obj.art === 'mapTable') {
      fill(ctx, '#e6ca91', x - 49, y - 51, 102, 14);
      fill(ctx, '#568188', x - 30, y - 46, 46, 4);
      fill(ctx, '#8c7954', x + 20, y - 47, 24, 3);
    } else {
      fill(ctx, theme.rug, x - 29, y - 50, 58, 11);
      fill(ctx, theme.trim, x - 25, y - 47, 50, 3);
    }
  }

  function accents(ctx, time, xAt, yAt) {
    [116, 524].forEach(x => {
      const sx = xAt(x, 114), sy = yAt(114) - 36;
      warmPool(ctx, sx, sy + 19, 63, 57);
      fill(ctx, '#59404a', sx - 5, sy - 5, 10, 12);
      fire(ctx, sx, sy, time + x / 50, 1.5);
    });
  }

  window.CampaignRooms = { doors, villages, villageDoor, room, blocked, ground, shell, prop, accents, caveLayout, roomKnights, knightExit };
})();
