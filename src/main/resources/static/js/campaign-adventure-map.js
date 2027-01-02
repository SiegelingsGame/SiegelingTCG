/* Oblique ground plane with foot-anchored, depth-sorted scenery and characters. */
(function () {
  'use strict';

  const WIDTH = 1120;
  const HEIGHT = 820;
  const TERRAIN_MARGIN = 420;
  const PITCH = .62;
  const SKEW = .22;
  const projectX = (x, y) => x + (y - HEIGHT / 2) * SKEW;
  const projectY = (y, elevation = 0) => y * PITCH - elevation;
  const BOB_FRAME_WIDTH = 96;
  const BOB_FRAME_HEIGHT = 144;
  const BOB_FOOT_Y = 136;
  const BOB_SCALE = .46;
  const BOB_COLUMNS = { down: 0, up: 1, left: 2, right: 3 };
  const cleanBobFrames = new WeakMap();
  const SCENERY = '/img/campaign/overworld/';
  // rival: where the realm's squire stands, on the road itself, so nobody walks round them (SENTRY_R).
  const ROADS = [
    { id: 'ice', city: 'Frostveil', knight: 'Glacia', sprite: 'glacia', x: 2500, y: 320, rival: [2470, 700] },
    { id: 'wind', city: 'Zephyr Reach', knight: 'Airek', sprite: 'ser-airek', x: 330, y: 2100, rival: [1000, 2140] },
    { id: 'fire', city: 'Emberfall', knight: 'Pyla', sprite: 'pyla', x: 4670, y: 2100, rival: [3950, 2150] },
    { id: 'earth', city: 'Rootwild', knight: 'Tweeg', sprite: 'tweeg', x: 4200, y: 3520, rival: [3600, 3500] }
  ];
  // The far realms are reached from here, and left to here: they have no gate of their own on the Wildlands.
  const CARAVAN_POST = [3600, 1090];
  /** Where Bob stands in the Wildlands after leaving a realm: on the road in front of its gate, clear of the doors. */
  function wildArrival(from) {
    const road = ROADS.find(r => r.id === from);
    if (road) return { x: road.x, y: road.y + 150 };
    return [...OUTER_REALMS, ...ELDER_REALMS].some(r => r.id === from) ? { x: CARAVAN_POST[0], y: CARAVAN_POST[1] + 150 } : null;
  }
  const PALETTES = {
    city: ['#687754', '#a3aa6c', '#c9ad83', '#394a3d'],
    wild: ['#566c4b', '#9ba773', '#bca17c', '#344639'],
    ice: ['#748e93', '#c2d9d9', '#b7c9c8', '#465e6d'],
    wind: ['#607e62', '#a0ad78', '#c4b798', '#385949'],
    fire: ['#795440', '#bc7951', '#ddba8d', '#49322a'],
    earth: ['#5e7448', '#98a665', '#c3aa7d', '#3b4d39'],
    water: ['#5f8f8a', '#a9d2c8', '#e2d6b2', '#2f5a64'],
    metal: ['#69735f', '#a3ab92', '#c6c2b4', '#3a403c'],
    electric: ['#5e6688', '#a3a8cc', '#cfcbd8', '#2f3558'],
    poison: ['#5d6b3c', '#97a061', '#d8cba4', '#3a3a2a'],
    light: ['#d6b566', '#f0dca0', '#f3e6c2', '#a07a3e'],
    shadow: ['#66508f', '#8b74b8', '#a698c0', '#30244d'],
    psychic: ['#cf9cc8', '#f0cbe4', '#ead6ec', '#8d5f9f'],
    undead: ['#9a90a8', '#c3bacb', '#cfc8c4', '#584d6a']
  };
  // Runtime copy of the four 11×11 grids from draft #1412, with cellar-sized building lots
  // inside their blocked cells. B is the atlas COMB token; all other tokens are verbatim.
  const CORE_ATLAS = {
    fire: {"grid":["###########","#####D#####","#####.###.#","#M....VBKX#","#.###.###.#","#.#R..###.#","#.#.#..CS.#","#U#.#P#.#.#","#..QNT..###","#####.#####","#####G#####"],"names":{"B":"Cinder Maw rehearsal yard","C":"Emberfall","G":"Road or regional gate","X":"Lower Smelter","T":"Ashgrove","U":"Cinderrest","D":"Cinder Temple","M":"Ember Forge: Temper Timing","Q":"Ore for Two Fires","R":"Pressure Shift","P":"Teach Heat"},"lots":[[5,7],[5,6],[5,8],[7,8]],"bridges":[[5,4]]},
    ice: {"grid":["###########","###D####M##","#.#.####.##","#XKUV...R##","#.###.#####","#.###.#####","#.SC....Q##","#.#..P##.##","#####TN.B##","#####.#####","#####G#####"],"names":{"U":"Frostpine","C":"Frostveil","G":"Road or regional gate","X":"Sealed Freight Depot","T":"Pinecrest","B":"Frozen Gullet side caverns","D":"Glacier Temple","M":"Sled Slalom","Q":"A Lantern for Pinecrest","R":"Whiteout Circuit","P":"Teach Frost"},"lots":[[5,3],[5,2],[5,4],[7,2]],"bridges":[[6,6],[8,7]]},
    wind: {"grid":["###########","###D#######","###.#####.#","#M....VBKX#","#.###.###.#","#.###.###.#","#Q.....TS.#","###R#P..#.#","#####N#####","##U..C#####","#####G#####"],"names":{"B":"Whisper Hollow scout course","T":"Windrow","G":"Road or regional gate","X":"Lower Eyrie","C":"Zephyr Reach","U":"Galemoor","D":"Skyspire Temple","M":"Kite Slalom","Q":"The Missing Wind Sock","R":"Three Updrafts","P":"Teach Gust"},"lots":[[8,6],[8,4],[9,6],[8,3]],"bridges":[[6,5],[7,6]]},
    earth: {"grid":["###########","######D####","#.####.####","#XKTV...M##","#.###.##.##","#.###.##.##","#.SU....Q##","#.#.#P##.##","###..CNR.B#","#####.#####","#####G#####"],"names":{"T":"Mossbank","U":"Fernhollow","G":"Road or regional gate","X":"High Canopy Orchard","C":"Rootwild","B":"Mossroot Cavern","D":"Rootheart Temple","M":"Root Garden","Q":"Which Grove Gets Water?","R":"Burrow Routes","P":"Teach Root"},"lots":[[7,4],[7,6],[8,2],[9,4]],"bridges":[[6,6]]}
  };
  // The four Outer Knight towns, copied the same way from draft #1412's Outer grids (OUTER_REGION_PAPER_POPOUT.md).
  // They are not on a Wildlands road: Bob reaches them from the Caravan post, as before. Extra keys set what the core
  // four hard-code: where the realm Knight stands, a temple shifted east so its own cell stays a through route
  // (Stormspire's relay tower sits on the way to Arc Drain), and shore-only trees where the blocked ground is sea.
  const OUTER_ATLAS = {
    water: {"grid":["###########","###########","#B...D###.#","#.###.VTKX#","#.###.###.#","#M.R..###.#","##.##..US.#","##.##P#.#.#","##Q.NC..###","#####.#####","#####G#####"],"names":{"B":"Drowned Grotto","C":"Tideglass","G":"Road or regional gate","X":"Mirror Bay Isle","T":"Shellquay","U":"Brinewatch","D":"Conch Vault","M":"Tide Fishing","Q":"Bells Beneath the Bay","R":"Salvage Window","P":"Teach Current"},"lots":[[7,6],[7,4],[9,6],[9,4]],"bridges":[[7,2],[4,9]],"knightAt":[62,-50],"shoreTrees":true},
    metal: {"grid":["###########","#####D#####","#.###.#####","#XKBV.#####","#.###..R.M#","#.###.##.##","#.SC....Q##","#.#.#P##.##","###..TN.U##","#####.#####","#####G#####"],"names":{"B":"Loose Rail Mine","C":"Ironhold","G":"Road or regional gate","X":"Counterweight Vault","T":"Rivet Row","U":"Slagbank","D":"Iron Foundry Depths","M":"Rail Cart Sort","Q":"The Lost Shift Ledger","R":"Shift Change","P":"Teach Magnet"},"lots":[[5,3],[5,2],[5,4],[7,4]],"bridges":[[5,8]],"knightAt":[60,40]},
    electric: {"grid":["###########","#######B###","#######.#.#","##M...VDKX#","##.##.###.#","##Q...###.#","#####..CS.#","#####P..#.#","##.RNT#####","##U##.#####","#####G#####"],"names":{"B":"Arc Drain","C":"Stormspire","G":"Road or regional gate","X":"Highline Observatory","T":"Copperbreak","U":"Rainpost","D":"Thunder Relay Tower","M":"Storm Stack","Q":"Ground the Beacon","R":"Rolling Blackout","P":"Teach Charge"},"lots":[[5,7],[5,6],[5,8],[7,8]],"bridges":[[4,2]],"knightAt":[-60,40],"templeShift":50,"slimTemple":true},
    poison: {"grid":["###########","###D#######","##M...###.#","##.##.VUKX#","##.##.###.#","##Q.R.###.#","##.##..TS.#","##B.NP#.#.#","#####C..###","#####.#####","#####G#####"],"names":{"B":"Sourmire Warrens","C":"Venomfen","G":"Road or regional gate","X":"High Reed Nursery","T":"Sporecross","U":"Reedwick","D":"Glassroot Conservatory","M":"Apothecary Blend","Q":"The Missing Dose","R":"Bloom Watch","P":"Teach Filter"},"lots":[[7,6],[8,4],[9,6],[9,4]],"bridges":[[4,2],[4,5]],"knightAt":[62,-50]}
  };
  // The Outer Knights keep their roster stand-ins here (label and figure unchanged from the old realm square).
  const OUTER_REALMS = [
    { id: 'water', city: 'Tideglass', knight: 'Realm SiegeKnight', sprite: 'squire-bob', outer: true },
    { id: 'metal', city: 'Ironhold', knight: 'Realm SiegeKnight', sprite: 'squire-bob', outer: true },
    { id: 'electric', city: 'Stormspire', knight: 'Realm SiegeKnight', sprite: 'squire-bob', outer: true },
    { id: 'poison', city: 'Venomfen', knight: 'Realm SiegeKnight', sprite: 'squire-bob', outer: true }
  ];
  // The four Elder towns, from the same draft's Elder grids (ELDER_REGION_PAPER_POPOUT.md). The owner approved its streets and
  // its names; its puzzles, skills and rewards are still only proposals, so nothing here refers to those.
  const ELDER_ATLAS = {
    light: {"grid":["###########","#####..B###","#.###.#####","#XKDV....M#","#.###.###.#","#.###.###.#","#.SC..R..Q#","#.#..P#####","#####TN.U##","#####.#####","#####G#####"],"names":{"G":"Road or regional gate","C":"Dawnhaven","T":"Sunstep","U":"Bell Terrace","B":"Gleam Quarry","D":"Temple of the First Lantern","M":"Prism Mosaics","Q":"A Light Through the Window","R":"First Light Circuit","X":"Moonless Cloister"},"lots":[[5,3],[5,2],[5,4],[7,2]],"bridges":[[4,5],[4,9]]},
    shadow: {"grid":["###########","#######B###","#######.#.#","#M....VDKX#","#.###.###.#","#.###.###.#","#Q.....US.#","###R#P..#.#","#####N#####","##T..C#####","#####G#####"],"names":{"G":"Road or regional gate","C":"Gloamwood","T":"Wickshade","U":"Nightmarket","B":"Veilbreak Woods","D":"The Unlit Archive","M":"Lantern Hide and Seek","Q":"Three Familiar Shadows","R":"Moving Cover","X":"Sunshaft Archives"},"lots":[[8,4],[8,6],[8,3],[9,6]],"bridges":[[4,1],[7,9]],"templeShift":50,"slimTemple":true},
    psychic: {"grid":["###########","###########","#.###...B##","#XKDV.##.##","#.###...M##","#.###.#####","#.ST..#####","#.#..P.R.##","#####CN..U#","#####.##Q##","#####G#####"],"names":{"G":"Road or regional gate","C":"Dreamfold","T":"Glasswake","U":"Pillowcross","B":"Fractured Gallery","D":"The Folded Observatory","M":"Dream Tile Match","Q":"The Letter With No Address","R":"False Paths","X":"Locked Memory Annex"},"lots":[[8,4],[6,6],[9,6],[9,4]],"bridges":[[5,5],[4,7]],"knightAt":[62,-50]},
    undead: {"grid":["###########","#D....#####","#.###.###.#","#.#Q#.VUKX#","#.#.#.###.#","#.#.#.###.#","#M.R...TS.#","#####P#.#.#","##B.NC..###","#####.#####","#####G#####"],"names":{"G":"Road or regional gate","C":"Hollow March","T":"Bellrest","U":"Lantern Barrow","B":"March of Mounds","D":"Crypt of the Last Watch","M":"Grave Bell Ensemble","Q":"The Watch That Never Ended","R":"Chimes of the Watch","X":"Names Beneath the Bell"},"lots":[[7,6],[7,4],[9,6],[9,4]],"bridges":[[4,1],[5,3]],"knightAt":[62,-50]}
  };
  const ELDER_REALMS = [
    { id: 'light', city: 'Dawnhaven' }, { id: 'shadow', city: 'Gloamwood' }, { id: 'psychic', city: 'Dreamfold' }, { id: 'undead', city: 'Hollow March' }
  ].map(realm => ({ ...realm, knight: 'Realm SiegeKnight', sprite: 'squire-bob', outer: true }));
  const ATLAS = { ...CORE_ATLAS, ...OUTER_ATLAS, ...ELDER_ATLAS };
  const ATLAS_PITCH = 200;
  const atlasCenter = (row, col) => [(col + .5) * ATLAS_PITCH, (row + .5) * ATLAS_PITCH];
  const atlasWalk = code => code && code !== '#' && code !== 'K' && code !== 'S';
  const atlasCode = (grid, x, y) => grid[Math.floor(y / ATLAS_PITCH)]?.[Math.floor(x / ATLAS_PITCH)];
  /** Streets, and the open ground between them (townGround). Only water and the fenced-off pocket stay shut. */
  const atlasOpen = (atlas, x, y) => atlasWalk(atlasCode(atlas.grid, x, y)) || atlas.open.has(Math.floor(y / ATLAS_PITCH) + ',' + Math.floor(x / ATLAS_PITCH));
  /**
   * What the squares between a town's streets are: ground Bob may cross, blocks of homes, and the edges where open ground
   * meets shut ground. The street plan itself (grid, pins) is untouched, so the paper maps still match the walk.
   */
  function townGround(id, grid, pins, lots, sea) {
    const open = new Set(), blocks = [], edges = [], decks = [], P = ATLAS_PITCH, at = (r, c) => grid[r]?.[c];
    const river = (r, c) => id === 'ice' && c === 6 && r >= 3 && r <= 8 || id === 'wind' && c === 8 && r >= 4 && r <= 9;
    // The sealed pocket: X and every lane behind its two gates. No ground beside any of it may open, or Bob walks round the gates.
    const sealed = new Set(), lanes = [[Math.floor(pins.X[1] / P), Math.floor(pins.X[0] / P)]];
    for (const [r, c] of lanes) {
      if (sealed.has(r + ',' + c)) continue;
      sealed.add(r + ',' + c);
      if (!'KS'.includes(at(r, c))) for (const [y, x] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (at(y, x) && at(y, x) !== '#') lanes.push([y, x]);
    }
    const pocket = (r, c) => [-1, 0, 1].some(y => [-1, 0, 1].some(x => sealed.has((r + y) + ',' + (c + x))));
    for (let r = 0; r < 11; r++) for (let c = 0; c < 11; c++) {
      if (at(r, c) !== '#' || river(r, c)) continue;
      if (!sea && !pocket(r, c)) open.add(r + ',' + c);
      if (r < 1 || c < 1 || r > 9 || c > 9 || lots.some(([y, x]) => y === r && x === c)) continue;
      // Nothing tall by the seal, on the way to the landmark, or in front of the temple.
      const x = (c + .5) * P, y = (r + .5) * P, dx = (x - pins.C[0]) / 40, dz = (y - pins.C[1]) / 40;
      if (Math.hypot(dx, dz) < 6 || Math.abs(x - pins.D[0]) < 150 && y > pins.D[1] - 100 && y < pins.D[1] + 260) continue;
      if ((r * 5 + c * 3) % 7 === 0) continue;   // a green here and there
      // Whole tiles, so the 3D collision (a tile grid) and the flat one agree: four wide, two deep, lanes all round.
      const west = c * P + ((r + c) % 2 ? 40 : 0);
      // A town on the water has no open ground, so its blocks that touch a lane stand on boardwalks (campaign-city-scape.js decks).
      if (sea && !pocket(r, c) && [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(([y, x]) => atlasWalk(at(y, x)))) { open.add(r + ',' + c); decks.push([c * P, r * P]); }
      blocks.push({ ...prop(west + 80, r * P + 120, 'block', 160, 120), rect: [-80, -80, 80, 0], seed: r * 7 + c * 3 });
    }
    open.forEach(key => {
      const [r, c] = key.split(',').map(Number), shut = (y, x) => y >= 0 && x >= 0 && y < 11 && x < 11 && !open.has(y + ',' + x) && !atlasWalk(at(y, x)) && !river(y, x);
      if (shut(r - 1, c)) edges.push([c * P, r * P, (c + 1) * P, r * P, 0, -1]);
      if (shut(r + 1, c)) edges.push([c * P, (r + 1) * P, (c + 1) * P, (r + 1) * P, 0, 1]);
      if (shut(r, c - 1)) edges.push([c * P, r * P, c * P, (r + 1) * P, -1, 0]);
      if (shut(r, c + 1)) edges.push([(c + 1) * P, r * P, (c + 1) * P, (r + 1) * P, 1, 0]);
    });
    return { open, blocks, edges, decks };
  }
  /** A town's ground, once each: its plan never changes. */
  const towns = {}, streets = {};
  function townOf(id) {
    if (towns[id]) return towns[id];
    const { grid, lots, shoreTrees } = ATLAS[id], all = lots.slice(), pins = {};
    cityLots[id].forEach(([r, c]) => { if (!all.some(([y, x]) => y === r && x === c)) all.push([r, c]); });
    grid.forEach((row, r) => [...row].forEach((code, c) => { if (code !== '#' && code !== '.') pins[code] = atlasCenter(r, c); }));
    return (towns[id] = townGround(id, grid, pins, all, shoreTrees));
  }
  /** Every home on a town's blocks with a front door Bob can reach. The number is the room's id, so the order must not change. */
  function homesOf(id) {
    if (!window.CampaignHomes) return [];
    if (streets[id]) return streets[id];
    if (id === 'sanctuary') {   // its rows were drawn with room at every door
      return (streets[id] = SANCTUARY_BLOCKS.flatMap(b => window.CampaignHomes.terrace(-1.9, 1.95, b.seed).map(h => [Math.round(b.x + h.door * 40), b.y]))
        .map(([x, y], n) => ({ x, y, act: 'enter-room', kind: 'house', house: true, roomId: 'sanctuary-house-' + (n + 1), label: window.CampaignHomes.home('sanctuary', n + 1).door })));
    }
    if (!ATLAS[id]) return [];
    const town = townOf(id), list = [], ground = { grid: ATLAS[id].grid, open: town.open };
    const add = (x, y, own) => {
      const roomId = id + '-house-' + (list.length + 1);   // free: room for all of Bob, on the step and a pace back from it
      const free = [16, 28].every(d => [-15, 15].every(dx => [-15, 15].every(dy => atlasOpen(ground, x + dx, y + d + dy)))) && !town.blocks.some(o => o !== own && window.CampaignWayside.blocks(o, x, y + 20));
      list.push({ x, y, act: 'enter-room', kind: 'house', house: true, roomId, label: window.CampaignHomes.home(id, list.length + 1).door, free });
    };
    town.blocks.forEach(b => window.CampaignHomes.terrace(-1.9, 1.95, b.seed).forEach(h => add(Math.round(b.x + h.door * 40), b.y, b)));
    // The houses that stand alone on a lot without a trade (describeAtlas). In 3D they sit on whole tiles, door right of the middle.
    ATLAS[id].lots.forEach(([r, c], i) => { if (i && i !== 3 && !cityLots[id].some(([y, x]) => y === r && x === c)) { const [x, y] = atlasCenter(r, c); add(x + 40, y + 60); } });
    // A lot house with another lot at its feet (Venomfen's stands over the fountain garden) has no step to stand on.
    list.forEach(h => { if (h.free && ATLAS[id].lots.some(([r, c]) => { const [x, y] = atlasCenter(r, c); return Math.abs(x - h.x) < 120 && y - h.y > 60 && y - h.y < 240; }) && !town.blocks.some(b => b.y === h.y)) h.free = false; });
    return (streets[id] = list.filter(h => h.free));
  }
  /** The high street: the way from the gate to the seal, paved wide. */
  function highStreet(grid, pins) {
    const cell = ([x, y]) => [Math.floor(y / ATLAS_PITCH), Math.floor(x / ATLAS_PITCH)], from = cell(pins.G), to = cell(pins.C).join(), seen = new Map([[from.join(), null]]), queue = [from];
    for (const n of queue) {
      if (n.join() === to) break;
      for (const [dr, dc] of [[-1, 0], [0, 1], [0, -1], [1, 0]]) { const m = [n[0] + dr, n[1] + dc]; if (atlasWalk(grid[m[0]]?.[m[1]]) && !seen.has(m.join())) { seen.set(m.join(), n); queue.push(m); } }
    }
    const way = [];
    for (let n = cell(pins.C); n; n = seen.get(n.join())) way.unshift(atlasCenter(...n));
    return way;
  }
  // A shared, seam-free paper wash for the background. The grid is a mask, not a set of visible tiles.
  const ATLAS_GROUND = {
    // Each realm's open land is its own colour, away from its paving and its roofs, so the three read apart.
    fire: ['#b98a5c','#96593f','#dcb380'],
    ice: ['#e3edf5','#b3cbdf','#ffffff'],
    earth: ['#86a553','#5f8440','#b9bf6c'],
    wind: ['#abc473','#7fa665','#dcd694'],
    water: ['#7cc3b8','#3f8fa6','#ecdcae'],
    metal: ['#8f9d80','#667560','#b7a883'],
    electric: ['#8088b8','#5a659c','#b5b2dc'],
    poison: ['#8a9a50','#5f7238','#93bd86'],
    light: ['#c3c987','#a3ae66','#ecdfa0'],
    shadow: ['#577e69','#44655a','#86a884'],
    psychic: ['#e6bcd8','#b9b6e8','#fadfee'],
    undead: ['#9fab9c','#7f8d86','#cbcbbd']
  };

  /** The 3D view wants only the closed squares, with holes where its streets run. The flat view (whole) prints one unbroken sheet. */
  function paintAtlasGround(ctx, atlas, id, size, whole) {
    const [base, low, high] = ATLAS_GROUND[id], span = size / 11, lots = new Set(atlas.lotCells.map(p => p.join(',')));
    ctx.save();
    if (!whole) {
      ctx.beginPath();
      atlas.grid.forEach((row,r)=>[...row].forEach((code,c)=>{
        if (code==='#'&&!lots.has(r+','+c)) ctx.rect(c*span,r*span,span,span);
      }));
      ctx.clip();
      ctx.fillStyle=base; ctx.fillRect(0,0,size,size);
    }
    // Broad overlapping pools of colour are independent of the collision grid.
    for (let i=0;i<29;i++) {
      const x=((i*397+83)%863)/863*size, y=((i*499+17)%857)/857*size, r=(.072+(i%5)*.032)*size;
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      const ink=i%3===0?high:low;
      g.addColorStop(0,ink+(i%3===0?'8c':'60')); g.addColorStop(1,ink+'00');
      ctx.fillStyle=g; ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    // The water is printed on the same sheet; the bridges stay as existing scenery.
    if (id==='ice'||id==='wind') {
      const col=id==='ice'?6:8, first=id==='ice'?3:4, last=id==='ice'?8:9, x=(col+.5)*span;
      const river=new Path2D(); river.moveTo(x-span*.12,first*span);
      river.bezierCurveTo(x+span*.23,(first+1.6)*span,x-span*.28,(last-1.5)*span,x+span*.07,(last+1)*span);
      ctx.lineWidth=span*.76; ctx.lineCap='round'; ctx.strokeStyle=id==='ice'?'#80b7cc':'#699f9e'; ctx.stroke(river);
      if (whole) atlas.river=river;
      ctx.strokeStyle='#d8edf087'; ctx.lineWidth=span*.045;
      for(let r=first;r<=last;r++) {
        const y=(r+.45)*span, off=(r%3-1)*span*.13;
        ctx.beginPath(); ctx.moveTo(x+off-span*.17,y); ctx.quadraticCurveTo(x+off,y+span*.05,x+off+span*.16,y); ctx.stroke();
      }
    }
    // Outer towns print one quiet pattern on the same sheet (from the plates): sea foam, rail ties, circuit traces, reeds.
    if (OUTER_ATLAS[id] || ELDER_ATLAS[id]) {
      ctx.lineCap='round'; ctx.lineWidth=span*.035; ctx.strokeStyle=id==='metal'?'#3c403d55':id==='electric'?'#efe6ff4d':id==='shadow'?'#c9b4ee40':'#f4fff466';
      for (let i=0;i<46;i++) {
        const x=((i*331+41)%811)/811*size, y=((i*577+59)%797)/797*size, k=span*(.16+(i%3)*.06);
        ctx.beginPath();
        if (id==='water') { ctx.moveTo(x-k,y); ctx.quadraticCurveTo(x,y-k*.7,x+k,y); ctx.quadraticCurveTo(x+k*.4,y+k*.2,x+k*.1,y-k*.2); }
        else if (id==='metal') { ctx.moveTo(x-k,y-k*.15); ctx.lineTo(x+k,y-k*.15); ctx.moveTo(x-k,y+k*.15); ctx.lineTo(x+k,y+k*.15); }
        else if (id==='electric') { ctx.moveTo(x-k,y); ctx.lineTo(x,y); ctx.lineTo(x,y+k); ctx.moveTo(x+k*.12,y+k); ctx.arc(x,y+k,k*.12,0,Math.PI*2); }
        else if (id==='light') { for (let n=0;n<5;n++) { const a=Math.PI*(1+n/4); ctx.moveTo(x+Math.cos(a)*k*.45,y+Math.sin(a)*k*.45); ctx.lineTo(x+Math.cos(a)*k,y+Math.sin(a)*k); } }
        else if (id==='shadow') { ctx.moveTo(x-k,y); ctx.quadraticCurveTo(x,y-k*.8,x+k,y); ctx.quadraticCurveTo(x,y+k*.5,x-k,y); ctx.moveTo(x-k,y); ctx.lineTo(x+k,y); }
        else if (id==='psychic') { ctx.moveTo(x,y-k); ctx.lineTo(x+k*.6,y); ctx.lineTo(x,y+k); ctx.lineTo(x-k*.6,y); ctx.closePath(); ctx.moveTo(x,y-k); ctx.lineTo(x,y+k); }
        else if (id==='undead') { ctx.moveTo(x-k,y); ctx.quadraticCurveTo(x-k*.4,y-k*.45,x,y-k*.1); ctx.quadraticCurveTo(x+k*.5,y+k*.3,x+k,y-k*.1); }
        else { ctx.moveTo(x,y+k*.5); ctx.quadraticCurveTo(x-k*.2,y,x-k*.1,y-k*.6); ctx.moveTo(x+k*.2,y+k*.5); ctx.quadraticCurveTo(x+k*.3,y,x+k*.4,y-k*.45); }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  const mixHex = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

  /** Flat view: where Bob may walk, as one paler cut sheet with round corners. Its edge lies on the collision squares' edge. */
  function paintAtlasFloor(ctx, atlas, id, bottom) {
    const [ground, low, light] = ATLAS_GROUND[id], P = ATLAS_PITCH, IN = 22, open = new Path2D();
    const walk = (r, c) => !!atlasWalk(atlas.grid[r]?.[c]);
    atlas.grid.forEach((row, r) => [...row].forEach((code, c) => {
      if (!walk(r, c)) return;
      const x = c * P + IN, y = r * P + IN, side = P - IN * 2;
      // Below the gate the sheet runs off the page, as the road does.
      open.rect(x, y, side, code === 'G' ? bottom - y : walk(r + 1, c) ? P : side);
      if (walk(r, c + 1)) open.rect(x, y, P, side);
      if (walk(r, c + 1) && walk(r + 1, c) && walk(r + 1, c + 1)) open.rect(x, y, P, P);
    }));
    // A closed square's own corner, where three open ones meet round it, is cut round as well.
    for (let r = 1; r < 11; r++) for (let c = 1; c < 11; c++) for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const round = [[0, 0], [0, 1], [1, 0], [1, 1]].every(([y, x]) => walk(r - 1 + y, c - 1 + x) === !(y === dr && x === dc));
      if (!round) continue;
      const sx = dc ? 1 : -1, sy = dr ? 1 : -1, x = c * P - sx * IN, y = r * P - sy * IN, R = 52;
      open.moveTo(x, y); open.lineTo(x + sx * R, y); open.arcTo(x, y, x, y + sy * R, R); open.closePath();
    }
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = low; ctx.lineWidth = 52; ctx.stroke(open);
    ctx.strokeStyle = ctx.fillStyle = mixHex(ground, light, .42); ctx.lineWidth = 42; ctx.stroke(open); ctx.fill(open);
    ctx.restore();
  }

  // The element emblems are drawn in campaign-emblems.js, for this view and the 3D one alike.
  function paintCityEmblem(g, x, y, r, element) { window.CampaignEmblems.paint(g, x, y, r, element); }

  // Each lot faces south onto a through street. The blocked lot itself stays outside the walk mask.
  const cityLots = {
    fire: [[5,6],[7,6],[4,4],[2,3]], ice: [[5,4],[7,7],[5,7],[2,5]],
    wind: [[8,4],[5,6],[5,3],[2,4]], earth: [[5,4],[5,6],[5,7],[2,5]],
    water: [[7,3],[5,6],[4,4],[4,2]], metal: [[5,4],[7,7],[5,6],[3,8]],
    electric: [[5,6],[7,2],[4,4],[2,3]], poison: [[6,3],[5,6],[4,3],[1,5]],
    light: [[5,4],[7,7],[5,7],[2,6]], shadow: [[8,3],[5,6],[5,3],[2,3]],
    psychic: [[6,8],[3,6],[5,4],[1,6]], undead: [[7,3],[5,6],[5,2],[5,4]]
  };
  const services = ['shop', 'broker', 'trader', 'home'];
  /**
   * How a realm's landmark stands on its lot, in map px: pulled a little toward the seal and turned to face it, with the
   * doorstep in front. The landmark is the realm's Legendary Temple, so this is where Bob walks in, in both views.
   */
  function landmarkStand(id) {
    const atlas = ATLAS[id], [x, y] = atlasCenter(...atlas.lots[0]), row = atlas.grid.findIndex(r => r.includes('C')), C = atlasCenter(row, atlas.grid[row].indexOf('C'));
    const side = Math.sign(Math.round((x - C[0]) / 40)), level = y - 3 - C[1] > -80, yaw = -side * (level ? .55 : id === 'wind' ? .95 : .3);   // Zephyr Reach has a house close south of its eyrie, so that one looks to the street
    const cx = x - side * 12, cy = y - 3, out = 130;
    return { x: cx, y: cy, yaw, side, level, door: [cx + Math.sin(yaw) * out, cy + Math.cos(yaw) * out] };
  }
  /** The temple's door on its landmark. Before the realm is rallied it is there to be read, and stays shut. */
  function templeDoor(run) {
    const id = run.area, land = run.currentLand || {}, next = land.templeNext, steps = land.templeSteps || 4;
    const { door: [x, y] } = landmarkStand(id), name = land.templeName || ATLAS[id].names.D, room = (run.rooms || []).find(r => r.area === id && r.kind === 'temple');
    if (!(run.ralliedLandIds || []).includes(id) && next !== 'DONE' || !next || next === 'LOCKED') return trainer(x, y, name, 'temple-shut', { landmark: true, sub: 'Sealed' });
    const sub = next === 'DONE' ? 'Sigil won' : next === 'LEGENDARY' ? (land.legendary?.name || 'The Legendary') + ' · Final battle'
      : 'Trial ' + Math.min((land.templeStep || 0) + 1, steps) + '/' + steps + ' · ' + (next === 'SIEGE' ? 'Siege' : 'Arena');
    // A server from before the halls has no room to walk into: its door leads straight to the trial, as it used to.
    return trainer(x, y, name, room ? 'enter-room' : 'temple', { landmark: true, doorway: true, sub, ...(room ? { roomId: room.id, kind: 'temple', portal: true, entrance: true } : {}) });
  }
  function cityDoors(run) {
    return (ATLAS[run.area] ? [templeDoor(run)] : []).concat((run.rooms || []).filter(room => room.area === run.area && services.includes(room.kind)).map(room => {
      const i = services.indexOf(room.kind);
      const [x,y] = cityLots[run.area] ? atlasCenter(...cityLots[run.area][i])
        : SANCTUARY_DOORS[i];
      return trainer(x, y + (cityLots[run.area] ? 128 : 28), room.name, 'enter-room',
        { roomId:room.id, portal:true, entrance:true, doorway:true, kind:room.kind });
    }));
  }

  function atlasArea(run, id, land, road) {
    const { grid, names, lots: landmarks, bridges, knightAt, templeShift = 0, shoreTrees } = ATLAS[id];
    const lots = landmarks.slice();
    cityLots[id].forEach(([r,c]) => {
      if (!lots.some(([row,col]) => row === r && col === c)) lots.push([r,c]);
    });
    const pins = {}, roads = [], trees = [], props = [];
    const shore = (row, col) => [[0,1],[1,0],[0,-1],[-1,0]].some(([dr,dc]) => atlasWalk(grid[row+dr]?.[col+dc]));
    for (let row=0; row<11; row++) for (let col=0; col<11; col++) {
      const code = grid[row][col], p = atlasCenter(row,col);
      if (code !== '#' && code !== '.') pins[code] = p;
      if (atlasWalk(code)) [[0,1],[1,0]].forEach(([dr,dc]) => {
        if (atlasWalk(grid[row+dr]?.[col+dc])) roads.push([p,atlasCenter(row+dr,col+dc)]);
      });
      const channel = id==='ice' && col===6 && row>=3 && row<=8 || id==='wind' && col===8 && row>=4 && row<=9;
      if (code === '#' && !channel && !lots.some(([r,c])=>r===row&&c===col) && row>0 && row<10&&col>0&&col<10 && (row*7+col*5)%4!==0 &&
        (!shoreTrees || shore(row,col))) {
        trees.push([p[0]+(col%2?24:-28),p[1]+(row%2?20:-30),.60+((row*11+col)%5)*.10]);
        if ((row+col)%3===0) trees.push([p[0]-48,p[1]+38,.57]);
      }
    }
    const [gx,gy] = pins.G, [cx,cy] = pins.C, tx = pins.D[0] + templeShift, ty = pins.D[1];
    roads.push([pins.G,[gx,gy+99]]);
    const town = townOf(id), avenue = highStreet(grid, pins);
    const fronts = homesOf(id);
    const rallied = (run.ralliedLandIds || []).includes(id);
    const [kdx,kdy] = knightAt || [id==='fire'||id==='wind'?-60:60, id==='earth'||id==='wind'?-44:40];
    const actors = [...cityDoors(run), trainer(gx,gy+59,'The Wildlands','woods',{portal:true,atlasExit:true}),
      trainer(cx+kdx,cy+kdy,road.knight,rallied?'talk':'knight',{person:road.sprite})];
    if (road.outer && !(run.clearedRivalLandIds || []).includes(id)) {
      // The realm's unnamed duelist, as on the old square; they wait at the plate's optional-challenger pin.
      actors.push(trainer(pins.V[0],pins.V[1]-36,'Realm rival','rival',{person:'veteran-duelist',sprite:'veteran-duelist'}));
    }
    const duelCount = Math.max(1, (run.challengers || []).reduce((n,c)=>n+c.members.length,0));
    challengerActors(run).forEach((a,i) => {
      const pin = i < 4 ? pins.V : pins.N;
      actors.push({...a,x:pin[0]+((i%4)-1.5)*31,y:pin[1]+24+Math.floor(i/4)*Math.min(6,20/duelCount)});
    });
    const story=run.story || {}, tales=window.CampaignStory, knightedName=(story.knighted || {})[id];
    if (tales && knightedName && land.sigilEarned && (id!==story.homeLandId||story.ceremonyReady||story.questOneComplete)) {
      const knight=tales.rivalByName(knightedName);
      if (knight) actors.push(trainer(cx+48,cy+24,knight.name,'knighted',{person:knight.id,sub:'New Knight of '+road.city}));
    }
    actors.push(...window.CampaignSpots.corners(run, id, pins, names));
    const squares = [];
    for (let row=0; row<11; row++) for (let col=0; col<11; col++) if (town.open.has(row+','+col)) squares.push(atlasCenter(row,col));
    // A town on the water has streets and no open ground: its wild Siegelings keep to the quiet ends of the lanes.
    if (!squares.length) {
      const lanes = [[Math.floor(gy/ATLAS_PITCH), Math.floor(gx/ATLAS_PITCH)]], seen = new Set([lanes[0].join()]);   // from the gate, so never in the shut pocket
      for (const [r,c] of lanes) for (const [y,x] of [[r-1,c],[r+1,c],[r,c-1],[r,c+1]]) {
        if (!seen.has(y+','+x) && atlasWalk(grid[y]?.[x])) { seen.add(y+','+x); lanes.push([y,x]); }
      }
      lanes.forEach(([r,c]) => { if (grid[r][c]==='.') squares.push(atlasCenter(r,c)); });
    }
    actors.push(...window.CampaignSpots.townLife(run, id, pins, avenue, actors, squares, (x, y) =>
      [-40,0,40].every(dx => [-40,0,40].every(dy => atlasOpen({ grid, open: town.open }, x+dx, y+dy) && !town.blocks.some(b => window.CampaignWayside.blocks(b, x+dx, y+dy)))) &&
      !lots.some(([r,c]) => Math.hypot(atlasCenter(r,c)[0]-x, atlasCenter(r,c)[1]-y) < 170)));
    // The plate's old temple cell, at the end of its street, keeps a quiet garden: the realm's own emblem in the round.
    props.push(prop(tx,ty+8,'element-garden',96,96,true));
    lots.forEach(([r,c],i)=>{
      const [x,y]=atlasCenter(r,c);
      const service = services[cityLots[id].findIndex(([row,col]) => row === r && col === c)];
      props.push(i===0 ? {...prop(x,y+67,'arena',232,201,true), realm:id, atlasTemple:true} :
        i===3 ? prop(x,y+42,'fountain',90,69,true) : {...prop(x,y+(service?98:63),'house',166,146,true),
          market:service === 'shop', service});
    });
    props.push(...town.blocks);
    // One small sign in the square once the realm's Knight is won over, on ground the plan already blocks.
    if (rallied) {
      const beside = ['ice','metal','light','fire','electric'].includes(id);   // towns whose blocked ground comes level with the seal
      const west = ['ice','metal','light','earth','shadow','psychic'].includes(id);   // the side a phone looks toward
      props.push(prop(cx+(west?-113:113), cy+(beside?66:113), 'won-sign', 34, 40));
    }
    for (const k of ['T','U','M','Q','R','P','B','X','K','S']) {
      const [x,y]=pins[k];
      props.push({ ...prop(x,y,'atlas-setpiece',110,86), token:k, name:names[k] });
    }
    return { id, name:land.name||road.city, palette:id, width:2200,height:2200, coreCity:true, outerCity:!!road.outer,
      homes: homesOf(id), atlas:{grid,pins,names,bridges,lotCells:lots,open:town.open,edges:town.edges,decks:town.decks,avenue}, spawn:[gx,gy-34], props, actors, roads,
      // Nothing tall stands over the seal, between it and the landmark, or in front of an Elder temple's door.
      // Most blocks keep a tree in the yard behind their homes, inside the footprint Bob already walks round.
      trees: trees.filter(t => !town.blocks.some(b => Math.abs(t[0]-b.x) < 112 && t[1] > b.y-112 && t[1] < b.y+34) && !(window.CampaignCity && window.CampaignCity.coversSquare((t[0]-cx)/40, (t[1]-cy)/40)) &&
        !(ELDER_ATLAS[id] && Math.abs(t[0]-tx)<70 && t[1]>ty && t[1]<ty+230) &&
        // and none on the step of a door that opens
        !fronts.some(h => Math.abs(t[0]-h.x) < 64 && t[1] > h.y-20 && t[1] < h.y+110))
        .concat(town.blocks.filter(b => b.seed % 4).map(b => [b.x + (b.seed % 2 ? 46 : -46), b.y - 74, .66 + b.seed % 3 * .1])) };
  }

  // The Wildlands are a long route: cities sit far apart, with caves, meadows and hamlets between them.
  const WILD_W = 5000;
  const WILD_H = 4200;
  const TRAILS = {
    north: { name: 'Frostpine Trail', colors: ['#6a8884', '#abc2b8', '#465e63'], tree: 'fir' },
    west: { name: 'Galegrass Vale', colors: ['#5e7649', '#a4b671', '#3b5540'], tree: 'oak' },
    east: { name: 'Cinderwood Road', colors: ['#795e46', '#c49b63', '#503d35'], tree: 'ember-tree' },
    south: { name: 'Rootwild Woods', colors: ['#5c7a3a', '#a3b45c', '#4a4a30'], tree: 'oak' }
  };
  const REALM_TREES = { ice: 'fir', fire: 'ember-tree' };
  const DIRECTIONS = {
    ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1],
    ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0]
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const trainer = (x, y, label, act, extra) => ({ x, y, label, act, ...extra });
  const prop = (x, y, art, w, h, solid = false) => ({ x, y, art, w, h, solid });

  function distanceToSegment(x, y, [ax, ay], [bx, by]) {
    const dx = bx - ax;
    const dy = by - ay;
    const fraction = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(x - ax - fraction * dx, y - ay - fraction * dy);
  }

  function isOnRoad(roads, x, y, margin) {
    return roads.some(points => points.some((point, i) => i > 0 &&
      distanceToSegment(x, y, points[i - 1], point) <= margin));
  }

  function cleanBobFrame(image) {
    if (cleanBobFrames.has(image)) return cleanBobFrames.get(image);
    const canvas = document.createElement('canvas');
    const { naturalWidth: width, naturalHeight: height } = image;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const frame = ctx.getImageData(0, 0, width, height);
    const original = new Uint8ClampedArray(frame.data);

    // The original cutout has a light matte on translucent contour pixels.
    // Borrow color from the adjacent opaque line while retaining soft alpha.
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        const i = (y * width + x) * 4;
        const alpha = original[i + 3];
        if (!alpha || alpha >= 250) continue;
        if (alpha < 52) {
          frame.data[i + 3] = 0;
          continue;
        }
        let closest = -1;
        let score = Infinity;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const j = ((y + dy) * width + x + dx) * 4;
            if (original[j + 3] < 250) continue;
            const brightness = (original[j] + original[j + 1] + original[j + 2]) / 765;
            const candidate = dx * dx + dy * dy + brightness * 2;
            if (candidate < score) { closest = j; score = candidate; }
          }
        }
        if (closest < 0) continue;
        frame.data[i] = original[closest];
        frame.data[i + 1] = original[closest + 1];
        frame.data[i + 2] = original[closest + 2];
        frame.data[i + 3] = (alpha - 52) * 255 / 198;
      }
    }
    ctx.putImageData(frame, 0, 0);
    cleanBobFrames.set(image, canvas);
    return canvas;
  }

  function trailAt(x, y) {
    // Rootwild lies south of Emberfall, on the same side: whichever region the ground there belongs to (campaign-world-ground.js) names the trail.
    const land = window.CampaignWorldGround, at = land?.REGIONS.findIndex(r => r.id === 'earth');
    if (land && land.weights(x, y)[at] > 0.35) return TRAILS.south;
    if (y < 1500 + Math.sin(x / 193) * 90) return TRAILS.north;
    if (x < 1500 + Math.sin(y / 194) * 90) return TRAILS.west;
    if (x > 3500 + Math.sin(y / 179) * 90) return TRAILS.east;
    return null;
  }

  function citizen(name, speed, offset, waypoints) {
    const segments = waypoints.map(([x, y, pause = 0], i) => {
      const [nextX, nextY] = waypoints[(i + 1) % waypoints.length];
      const dx = nextX - x, dy = nextY - y;
      return { x, y, dx, dy, pause, travel: Math.hypot(dx, dy) / speed };
    });
    const duration = segments.reduce((time, segment) => time + segment.pause + segment.travel, 0);
    return { name, offset, segments, duration };
  }

  const SANCTUARY_TOWNSFOLK = [
    citizen('courier', 77, .6, [[1010, 1560], [1010, 1260], [460, 1260, .9], [460, 900], [800, 900, .6], [1010, 900]]),
    citizen('merchant', 53, 1.2, [[1280, 900], [1620, 900], [1620, 540, 1.8], [1076, 540, 1.1], [1076, 690]]),
    citizen('guard', 59, 1.1, [[1004, 1538], [1004, 1624, 1.5], [1077, 1624], [1077, 1538, .8]]),
    citizen('courier', 64, 2.3, [[1620, 1260], [1076, 1260, 1.2], [1076, 1120], [1330, 1120, .7], [1620, 1120]]),
    citizen('merchant', 48, 3.1, [[160, 900], [460, 900, 1.4], [460, 540], [760, 540, 1.6], [460, 540], [160, 540]])
  ];

  // Where a SiegeKnight runs an errand out on the streets of Sanctuary City after the opening (run.cityKnights): Ser
  // Airek on the Arena steps. Pyla, Tweeg and Glacia wait inside the shops (CampaignRooms.roomKnights). Talking to one,
  // or leaving the city, sends them home.
  // [x, y, name, the way out along the streets to the south gate (map px)]
  const CITY_KNIGHT_SPOTS = {
    'ser-airek': [1126, 390, 'Ser Airek', [[1040, 412], [1040, 1860]]]
  };

  /**
   * Quest 2 in Sanctuary City (docs/STORYBOARD.md 1.6-1.8): Bob's Outer Knight waits by the fountain from the end of
   * Quest 1 and runs the four Outer trials; once all are passed, the knighting is held on the Arena steps.
   * The Outer Knights have no walking sprite yet, so the 3D map stands their card beside a marker (knightId, artUrl).
   */
  function outerActors(run) {
    const story = run.story || {}, next = story.outerNext, outer = story.outerKnight || {};
    if (next === 'DONE' && outer.id) return act2Actors(run);
    if (!next || next === 'LOCKED' || next === 'DONE' || !outer.id) return [];
    const name = outer.name || 'Outer Knight';
    const trial = (story.outerTrialList || [])[story.outerTrials || 0];
    const sub = next === 'MEET' ? 'Your Outer Knight'
      : next === 'TRAINING' ? 'Training · caves ' + (story.trainingCaves || 0) + '/' + (story.trainingCavesNeeded || 2)
      : next === 'CEREMONY' ? 'Your knighting awaits'
      : 'Outer trial ' + ((story.outerTrials || 0) + 1) + '/4 · ' + (trial ? trial.knight || trial.element : '') + ' · ' + (next === 'SIEGE' ? 'Siege' : 'Arena');
    const list = [trainer(1300, 1010, name, 'outer-knight', { knightId: outer.id, artUrl: outer.artUrl, element: outer.element, sub })];
    if (next === 'CEREMONY') list.push(trainer(1040, 444, 'The Knighting', 'ceremony', { doorway: true, sub: 'Sanctuary Arena · Act 1 finale' }));
    return list;
  }

  /**
   * Act 2 in Sanctuary City (docs/STORYBOARD.md 2.1-2.6): the Outer Knight stays by the fountain to bring the old
   * orders' notice and guide Bob, and the Arena opens for the bonding Bob watches, then the Elder Trials.
   */
  function act2Actors(run) {
    const story = run.story || {}, outer = story.outerKnight || {}, act2 = story.act2 || {}, next = act2.next;
    if (!next || next === 'LOCKED') return [];
    const steps = act2.elderSteps || 8, done = act2.elderTrials || 0;
    const trial = (act2.elderList || [])[Math.min(Math.floor(done / 2), 3)] || {};
    const sub = next === 'NOTICE' ? 'Your Outer Knight has news'
      : next === 'WATCH' ? 'Go to the Arena and watch'
      : next === 'FRIENDS' ? 'Your friends are waiting'
      : next === 'LORD' ? 'Trial of Lords · ' + (act2.lordTrials || 0) + '/' + (act2.lordSteps || 12)
      : next === 'ITERNITY' ? 'Trial of Lords · ' + (act2.iternity || 'Iternity')
      : next === 'HUNT' ? 'Go after ' + (act2.cosmosis || 'Cosmosis')
      : next === 'COSMOSIS' ? 'Meet at the Arena tonight'
      : next === 'DONE' ? (act2.iternalLord || 'Iternal Lord') + ' · Act 2 complete' : 'Elder Trials · ' + Math.floor(done / 2) + '/' + (steps / 2);
    const list = [trainer(1300, 1010, outer.name || 'Outer Knight', 'outer-knight', { knightId: outer.id, artUrl: outer.artUrl, element: outer.element, sub })];
    if (next === 'WATCH') list.push(trainer(1040, 444, 'The Bonding', 'act2-arena', { doorway: true, sub: 'Sanctuary Arena · watch' }));
    if (next === 'KNIGHT' || next === 'LEGENDARY') {
      const foe = next === 'KNIGHT' ? trial.knight || 'Elder Knight' : trial.legendary || 'Legendary';
      list.push(trainer(1040, 444, 'Elder Trial ' + (Math.floor(done / 2) + 1) + '/4', 'act2-arena', { doorway: true, sub: 'Sanctuary Arena · ' + foe }));
    }
    if (next === 'LORD') {
      const lord = (act2.lordList || [])[act2.lordTrials || 0] || {};
      list.push(trainer(1040, 444, 'Trial of Lords ' + ((act2.lordTrials || 0) + 1) + '/' + (act2.lordSteps || 12), 'act2-arena',
        { doorway: true, sub: 'Sanctuary Arena · ' + (lord.lord || 'Siegelord') }));
    }
    if (next === 'ITERNITY') list.push(trainer(1040, 444, act2.iternity || 'Iternity', 'act2-arena', { doorway: true, sub: 'Sanctuary Arena · Trial of Lords' }));
    if (next === 'COSMOSIS') list.push(trainer(1040, 444, act2.cosmosis || 'Cosmosis', 'act2-arena', { doorway: true, sub: 'Sanctuary Arena · tonight' }));
    return list;
  }

  // ---- Sanctuary City: a walled town on a grid (map px, 40 to a tile; 52 x 44 tiles) ------------------------------------
  // Every front faces south, so streets run east-west with buildings on their north side and low things (stalls, plots,
  // the park) on their south side: nothing tall ever stands between the camera and the street Bob is walking.
  //   Arena Row   y 540   the Arena's forecourt, the forge and the lodge
  //   Market St   y 900   through the fountain circus; Provisions and the trader, with the market on its south side
  //   Homes Lane  y 1260  the broker, a home, and rows of houses; the park and the kitchen plots lie south of it
  // Streets are three tiles of paving (Gate Street four), and every front stands `front` px back from its street's
  // middle, on a tile line (the 3D houses sit on whole tiles, and Bob comes out of a door 16 px in front of it).
  const SANC = { w: 2080, h: 1760, mid: 1040, rows: [540, 900, 1260], sides: [460, 1620], plaza: [1040, 900, 220], arena: 300, front: 60, paving: 62 };
  const SANCTUARY_DOORS = [null, [1240, 1260 - 60], [1420, 900 - 60], [840, 1260 - 60]];   // broker, trader, home: where each house stands (the shop is Provisions)
  // The rows of plain houses: [x, the street they front]. Their front doors open (homesOf), so the order must not change.
  const SANCTUARY_BLOCKS = [[150, 0], [330, 0], [1750, 0], [1930, 0], [140, 1], [310, 1], [1770, 1], [1940, 1], [140, 2], [310, 2], [620, 2], [1460, 2], [1770, 2], [1940, 2]]
    .map(([x, row], n) => ({ ...prop(x, SANC.rows[row] - SANC.front, 'block', 160, 120), rect: [-80, -80, 80, 0], seed: n * 5 + row * 3 + 2 }));
  // Where Bob first stands: well inside, on Gate Street. The gate's reach is 100 px, and a start within it put "The
  // Wildlands" under the very thumb that had just pressed "Enter the city".
  const SANCTUARY_START = [SANC.mid, 1400], SANCTUARY_GATE = [SANC.mid, SANC.h - 312];

  function sanctuary(run) {
    const { w, h, mid, rows: [arenaRow, market, homes], sides: [west, east], plaza, arena, front } = SANC;
    const gate = { ...prop(mid, h - 124, 'sanctuary-gate', 394, 180), passage: 64 };
    const knights = (run.cityKnights || []).filter(id => CITY_KNIGHT_SPOTS[id])
      .map(id => trainer(CITY_KNIGHT_SPOTS[id][0], CITY_KNIGHT_SPOTS[id][1], CITY_KNIGHT_SPOTS[id][2], 'city-knight', { person: id }));
    const thing = (kind, x, y, r = 22) => ({ x, y, r, art: 'wayside', kind, w: 80, h: 110 });
    const doors = CampaignRooms.doors;
    return {
      id: 'sanctuary', name: 'Sanctuary City', palette: 'city', width: w, height: h, planned: { paving: SANC.paving },
      spawn: SANCTUARY_START, citizens: SANCTUARY_TOWNSFOLK,
      // City wall (map px): from the south gate's posts, round the sides and across the back.
      walls: { x0: 30, y0: -40, x1: w - 30, y1: h - 148, gate: [mid, 118] },
      plaza: { x: plaza[0], y: plaza[1], r: plaza[2] },
      homes: homesOf('sanctuary'),
      // The park's pond, the kitchen plots behind the houses, and the orchard by the west wall.
      land: {
        ponds: [[580, 1470, 88]],
        farms: [[500, 640, 280, 80], [1300, 640, 280, 80], [1330, 1356, 380, 180]],
        orchards: [[90, 1350, 3, 3], [1790, 1350, 3, 3]]
      },
      actors: [
        trainer(mid, h - 105, 'The Wildlands', 'woods', { portal: true, entrance: true }),
        trainer(mid, arena + 42, 'Manage ArenaTeam', 'preset', { portal: true }),
        ...knights,
        ...outerActors(run),
        ...cityDoors(run),
        ...(run.rooms || []).filter(room => room.area === 'sanctuary' && doors[room.id])
          .map(room => {
            const door = doors[room.id];
            return trainer(door.x, door.y, room.name, 'enter-room',
              { roomId: room.id, portal: true, entrance: true, doorway: true });
          })
      ],
      roads: [
        [[mid, h], [mid, arena + 86]],   // to the foot of the Arena's steps
        ...[arenaRow, market, homes].map(y => [[140, y], [w - 140, y]]),
        ...[west, east].map(x => [[x, arenaRow], [x, homes]])
      ],
      props: [
        prop(mid, arena, 'arena', 362, 240, true),
        prop(doors.forge.x, arenaRow - front, 'house', 240, 190, true),
        prop(doors.lodge.x, arenaRow - front, 'house', 240, 190, true),
        prop(doors.provisions.x, market - front, 'house', 240, 190, true),
        ...SANCTUARY_DOORS.filter(Boolean).map(([x, y]) => prop(x, y, 'house', 220, 184, true)),
        prop(plaza[0], plaza[1] + 20, 'fountain', 94, 68, true),
        gate,
        ...SANCTUARY_BLOCKS,
        // the market, south of Market Street by Provisions: nothing nearer a street than its green verge
        thing('stall', 560, 1016), thing('stall', 690, 1030), thing('stall', 812, 1012), thing('crates', 546, 1090), thing('cart', 740, 1110, 24), thing('tub', 640, 1100, 15),
        // the Arena's forecourt
        thing('standard', 880, 440, 12), thing('standard', 1200, 440, 12), thing('notice', 900, 640, 18), thing('bench', 1180, 644, 18),
        // the forge's yard and the lodge's
        thing('crates', 800, 430), thing('cart', 520, 620, 24), thing('standard', 1290, 436, 12), thing('crates', 1560, 640),
        // the east side: a well off the trader's street, and benches under the wall
        thing('well', 1500, 1020, 26), thing('bench', 1400, 1050, 18), thing('bed', 1730, 1090, 20), thing('sig', 1330, 1010, 18),
        // the park: a pond, a picnic, benches, a bed of flowers
        thing('picnic', 300, 1460, 30), thing('bench', 470, 1356, 18), thing('bench', 720, 1420, 18), thing('bed', 780, 1530, 20), thing('bed', 380, 1556, 20), thing('mailbox', 940, 1360, 14),
        thing('scarecrow', 1520, 1440, 14), thing('well', 1230, 1370, 26), thing('hives', 1850, 1030, 26)
      ],
      // Outside the wall, either side of the road to the gate. Inside it the streets plant their own (campaign-world3d.js).
      trees: [[110, h - 60], [300, h - 30], [520, h - 70], [760, h - 40], [1320, h - 40], [1560, h - 70], [1780, h - 30], [1970, h - 60]]
    };
  }

  // Main road runs north from the Sanctuary gate; a crossroads at the hub leads west and east; branches reach Rootwild and the Caravan post.
  // Every gate faces south, so every city's road swings round to climb its last eight tiles straight up to the gate, and ends there.
  const WILD_ROADS = [
    [[2500, 4200], [2500, 3600], [2545, 3000], [2480, 2500], [2500, 2100], [2460, 1500], [2520, 900], [2500, 640], [2500, 320]],
    [[2500, 2100], [2000, 2160], [1400, 2060], [900, 2200], [560, 2410], [330, 2420], [330, 2100]],
    [[2500, 2100], [3100, 2050], [3700, 2150], [4100, 2200], [4440, 2410], [4670, 2420], [4670, 2100]],
    [[2545, 3000], [3100, 3160], [3450, 3330], [3620, 3560], [3860, 3760], [4200, 3830], [4200, 3520]],
    [[2460, 1500], [3000, 1300], [3400, 1120], [3600, 1090]]
  ];

  // Residents are inside their villages. Travelers still stand by the meadows and roads.
  const WILD_VILLAGERS = [
    ['v-meadow-0', 1620, 3440], ['v-meadow-1', 3420, 2680], ['v-meadow-2', 1520, 1130],
    ['v-road-0', 2560, 3500], ['v-road-1', 1800, 2200], ['v-road-2', 3300, 2150], ['v-road-3', 2560, 1900], ['v-road-4', 3000, 1300]
  ];

  /** The squires on the Wildlands roads: crossing in front of one is a fight, so each circle covers the whole road there. */
  const SENTRY_R = 130;
  function sentries(actors) {
    return actors.filter(a => a.act === 'road-rival' || a.act === 'spar-rival')
      .map(a => ({ id: 'squire-' + (a.landId || a.act), x: a.x, y: a.y, r: a.act === 'spar-rival' ? 150 : SENTRY_R, actor: a }));
  }

  function challengerActors(run) {
    return (run.challengers || []).flatMap(c => c.members.map(member =>
      trainer(member.x, member.y, c.name, 'challenger', {
        person: member.sprite, challenger: c, sub: c.cleared ? 'Rematch' : (c.members.length > 1 ? 'Duo duel' : 'Friendly duel')
      })));
  }

  // Give the ordinary travelers visual variety without renaming them or changing their tips.
  const VILLAGER_VISUALS = {
    'v-meadow-0': 'trail-scout', 'v-meadow-1': 'retired-ferryman', 'v-meadow-2': 'orchard-keeper',
    'v-road-0': 'road-courier', 'v-road-1': 'hill-shepherd', 'v-road-2': 'forge-squire',
    'v-road-3': 'trail-scout', 'v-road-4': 'lantern-squire'
  };

  function describeArea(run) {
    const interior = CampaignRooms.room(run);
    if (interior) {
      if (interior.theme?.kind && window.CampaignEmblems.has(run.area)) interior.theme.crest = run.area;
      return interior;
    }
    const id = run.area || 'sanctuary';
    if (id === 'wildlands') {
      const entrants = [
        trainer(2500, 4126, 'Sanctuary City', 'exit', { portal: true, entrance: true }),
        trainer(...CARAVAN_POST, 'Caravan post', 'realms', { portal: true })
      ];
      const objectives = {
        'missing-supplies': [1450, 1850, 'Supply crate', 'crate'],
        'trail-beacon': [2700, 1060, 'Trail beacon', 'waystone'],
        // Chapter 1 side quests (CampaignPlaces.QUESTS): each spot sits beside a hamlet or road Bob passes anyway.
        'sunleaf-seeds': [1980, 3560, 'Seed sack', 'crate'],
        'pinecrest-lantern': [2790, 980, 'Lantern post', 'waystone'],
        'ashgrove-ore': [3830, 1960, 'Ore crate', 'crate'],
        'rival-watch': [3220, 1230, 'Signal flag', 'waystone']
      };
      for (const quest of run.placeQuests || []) {
        if (quest.stage !== 'ACTIVE') continue;
        const village = quest.objectiveLabel && CampaignRooms.villages.find(entry => entry.id === quest.room);
        const spot = village ? [village.x - 160, village.y + 148, quest.objectiveLabel, 'crate'] : objectives[quest.id];
        if (!spot) continue;
        const [x, y, label, objective] = spot;
        entrants.push(trainer(x, y, label, 'quest-find', { questId: quest.id, objective }));
      }
      // Act 1 (docs/STORYBOARD.md): the foil, the rival who will take Bob's place, waits just outside the gate for a
      // friendly Siege, Bob's first battle. Their road post stays empty until then.
      const story = run.story || {};
      const tales = typeof window !== 'undefined' ? window.CampaignStory : null;
      const foil = story.sparOpen && tales ? tales.rivalByName(story.foil) : null;
      if (foil) {
        const knight = (ROADS.find(r => r.id === story.foilRoad) || {}).knight;
        entrants.push(trainer(2575, 3945, foil.name, 'spar-rival', { person: foil.id, sub: (knight ? knight + '’s squire' : 'Squire') }));
      }
      ROADS.forEach(road => {
        entrants.push(trainer(road.x, road.y, road.city, 'travel', { landId: road.id, portal: true }));
        if (foil && road.id === story.foilRoad) return;
        if (!(run.clearedRivalLandIds || []).includes(road.id)) {
          // The realm's Knight sent their squire (Bob's rival, CampaignStory.squireOf) to guard the road.
          const story = typeof window !== 'undefined' ? window.CampaignStory : null;
          const squire = story && story.squireOf(road.sprite);
          entrants.push(squire
            ? trainer(road.rival[0], road.rival[1], squire.name, 'road-rival', { landId: road.id, person: squire.id, sub: road.knight + '’s squire' })
            : trainer(road.rival[0], road.rival[1], road.city + ' rival', 'road-rival', { landId: road.id, person: 'veteran-duelist', sprite: 'veteran-duelist' }));
        }
      });
      // Wild Siegelings live in three meadows, two to a meadow.
      const wilds = ((run.wilds || {}).wildlands || []).slice(0, 6).map((card, i) => {
        const spots = [[1440, 3260], [1580, 3370], [3240, 2520], [3390, 2620], [1340, 960], [1470, 1070]];
        return trainer(...spots[i], card.name, 'wild-foe', { card, cardId: card.id, roam: i + 1 });
      });
      // Village lanes and cave mouths lead into their own maps.
      Object.entries(CampaignRooms.doors).filter(([, door]) => door.area === 'wildlands').forEach(([roomId, door]) => {
        entrants.push(trainer(door.x, door.y, door.name, 'enter-room',
          { roomId, portal: true, entrance: true, doorway: true, villageGate: door.village }));
      });
      const dialogue = window.CampaignDialogue;
      const villagers = WILD_VILLAGERS.map(([tree, x, y]) =>
        trainer(x, y, (dialogue && dialogue.trees[tree] && dialogue.trees[tree].speaker) || 'Villager',
          'villager', { person: tree, sprite: VILLAGER_VISUALS[tree] }));
      return {
        id, name: 'The Wildlands', palette: 'wild', width: WILD_W, height: WILD_H, spawn: [2500, 4034], actors: entrants.concat(villagers, challengerActors(run), wilds, window.CampaignSpots.wellActors(run)),
        ambushes: window.CampaignSpots.ambushes(run), sentries: sentries(entrants), sights: window.CampaignSpots.sights({ id }, run.sights),
        roads: WILD_ROADS,
        lanes: CampaignRooms.villages.map(v => v.lane.map(([x, y], i, all) => {
          // drawn over the road, so it stops at the road's edge; the 3D ground merges the two by itself
          const last = all[i - 1], far = i === all.length - 1 ? 1 - 44 / Math.hypot(x - last[0], y - last[1]) : 1;
          return far < 1 ? [v.x + last[0] + (x - last[0]) * far, v.y + last[1] + (y - last[1]) * far] : [v.x + x, v.y + y];
        })),
        props: [
          { ...prop(2500, 4116, 'sanctuary-gate', 322, 150), passage: 52 },
          ...window.CampaignWayside.wildProps(CampaignRooms.villages, ROADS, CampaignRooms.doors),
          ...window.CampaignSpots.props(run)
        ]
      };
    }

    if (id === 'sanctuary') return sanctuary(run);
    return atlasArea(run, id, run.currentLand || {}, [...ROADS, ...OUTER_REALMS, ...ELDER_REALMS].find(item => item.id === id));
  }

  class AdventureMap {
    constructor(onInteract, onPrompt) {
      this.onInteract = onInteract;
      this.onPrompt = onPrompt;
      this.root = document.createElement('div');
      this.root.className = 'cm-road-map';
      this.root.innerHTML = '<canvas class="cm-road-view" aria-label="Adventure map"></canvas>' +
        '<div class="cm-road-labels" aria-hidden="true"></div>' +
        '<div class="cm-hud-top"><div class="cm-road-hud"><strong></strong><span></span><p role="status"></p></div></div>' +
        '<div class="cm-road-stick" role="group" aria-label="Move Squire Bob"><i></i></div>';
      this.canvas = this.root.querySelector('canvas');
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.labelLayer = this.root.querySelector('.cm-road-labels');
      this.labels = new Map();
      this.terrain = document.createElement('canvas');
      this.terrainCtx = this.terrain.getContext('2d', { alpha: false });
      this.keys = new Set();
      this.stick = [0, 0];
      this.frame = 0;
      this.elapsed = 0;
      this.clock = 0;
      this.images = new Map();
      this.bobSheet = new Image();
      this.bobSheet.onload = () => this.invalidate();
      this.bobSheet.src = '/img/sprites/squire-bob/adventure-frames.png';
      this.observer = new ResizeObserver(() => this.invalidate());
      this.observer.observe(this.root);
      this.corner = window.CampaignCornerMap ? window.CampaignCornerMap.mount(this) : null;
      this.bindInput();
    }

    /** Where the player may walk (map pixels); the HD map widens this to its outskirts. */
    walkBounds(area) {
      return { x0: 26, y0: 26, x1: area.width - 26, y1: area.height - 26 };
    }

    load(host, run, follower, arrival, options) {
      if (this.root.parentNode !== host) host.appendChild(this.root);
      const next = describeArea(run);
      this.path = this.doorstep = null;
      next.width ??= WIDTH;
      next.height ??= HEIGHT;
      const changedArea = !this.area || next.id !== this.area.id || this.token !== run.token || arrival;
      if (changedArea) {
        this.ambushArmed = {};
        this.player = { x: next.spawn[0], y: next.spawn[1], facing: 'down' };
        if (arrival && (!next.atlas || (arrival.atlas === 1 && atlasOpen(next.atlas,arrival.x,arrival.y)))) {
          const b = this.walkBounds(next);
          this.player.x = clamp(arrival.x, b.x0, b.x1);
          this.player.y = clamp(arrival.y, b.y0, b.y1);
        }
        this.companion = { x: this.player.x - 38, y: this.player.y + 22 };
        this.clock = 0;
        // The HD-2D renderer never paints this canvas; a 5000px-wide Wildlands bitmap would cost ~120MB for nothing.
        if (!this.skipTerrain) {
          this.terrain.width = next.width + 2 * TERRAIN_MARGIN;
          this.terrain.height = next.height + 2 * TERRAIN_MARGIN;
        }
        this.images.clear();
        this.terrainDirty = true;
      }
      this.area = next;
      if (changedArea && arrival && !this.skipTerrain) this.freeBob();   // the 3D map asks once its own scene stands
      this.root.classList.toggle('is-indoors', !!next.indoor);
      this.token = run.token;
      this.run = run;
      this.follower = follower;
      this.roamers = next.actors.filter(actor => actor.roam);
      if (this.encounterDistance == null || changedArea) this.resetEncounterDistance();
      this.heading = this.root.querySelector('.cm-road-hud strong');
      this.heading.textContent = next.name;
      this.trail = null;
      this.root.querySelector('.cm-road-hud span').textContent = '◎ ' + run.gold + '  ·  ⚑ ' + run.ralliedLandIds.length;
      // lastMessage persists on the server; re-rendering or crossing into another area
      // must not replay a receipt already shown. Explicit actions may repeat a receipt.
      const bannerKey = JSON.stringify([run.token, run.lastMessage || '']);
      if (options?.showBanner === false) this.setBanner(null);
      else if (options?.repeatBanner || this.lastRunBanner !== bannerKey) this.setBanner(run.lastMessage);
      else if (changedArea) this.setBanner(null);
      this.lastRunBanner = bannerKey;
      this.invalidate();
    }

    /**
     * A place saved before the scenery changed may lie inside something solid now, or in a pocket with no way out. Bob
     * goes to the nearest spot he could have walked to from this area's own entrance, so he never lands past a closed
     * gate or across water. Both views run this; each asks its own blocked().
     */
    freeBob() {
      const STEP = 20, p = this.player, b = this.walkBounds(this.area), flood = (x0, y0, limit) => {
        const seen = new Set([x0 + ',' + y0]), open = [[x0, y0]];
        for (let i = 0; i < open.length && open.length < limit; i++) for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
          const x = open[i][0] + dx, y = open[i][1] + dy, key = x + ',' + y;
          if (seen.has(key) || x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
          seen.add(key);
          if (!this.blocked(x, y)) open.push([x, y]);
        }
        return open;
      };
      const stuck = this.blocked(p.x, p.y);
      if (!stuck && flood(p.x, p.y, 60).length >= 60) return false;   // room for some 60 steps is not a pocket
      let [sx, sy] = this.area.spawn;
      if (this.area.indoor) { p.x = sx; p.y = sy; return true; }
      for (let r = STEP, a = 0; this.blocked(sx, sy) && r < 400; a += .8, r += 2) { sx = this.area.spawn[0] + Math.cos(a) * r; sy = this.area.spawn[1] + Math.sin(a) * r; }
      let best = [sx, sy], least = Infinity;
      flood(sx, sy, Infinity).forEach(q => { const d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < least) { least = d; best = q; } });
      [p.x, p.y] = best;
      this.companion = { x: p.x - 38, y: p.y + 22 };
      return true;
    }

    /** A receipt that came while Bob walks: said once, with the purse brought up to date, and not again on the next load. */
    noteReceipt(run, message) {
      this.root.querySelector('.cm-road-hud span').textContent = '◎ ' + run.gold + '  ·  ⚑ ' + run.ralliedLandIds.length;
      if (!message) return;
      run.lastMessage = message;
      this.setBanner(message);
      this.lastRunBanner = JSON.stringify([run.token, message]);
    }

    /** Bob's lines rise out of the FAB as a speech bubble (tab pointing down at it) rather than sitting in the top card.
     *  'Name: “…”' lines wear that speaker's tag; everything else is Squire Bob. Tap it, or wait, to fold it away. */
    setBanner(message) {
      const banner = this.root.querySelector('.cm-road-hud p');
      banner.textContent = '';
      banner.hidden = true;
      let say = this.root.querySelector('.cm-bob-say');
      if (!say) {
        say = document.createElement('button');
        say.type = 'button';
        say.className = 'cm-bob-say';
        say.innerHTML = '<b class="cm-bob-say-who"></b><span class="cm-bob-say-line"></span>';
        say.addEventListener('click', () => this.hideSay());
        this.root.appendChild(say);
      }
      clearTimeout(this.sayTimer);
      if (!message) { this.hideSay(); return; }
      const m = /^([^:“"]{2,40}):\s*[“"](.*)[”"]\s*$/.exec(message);
      // A narrated line that quotes someone else ('Kellan grins. “…”') is nobody's to say, Bob's least of all.
      const who = m ? m[1] : /[“"]/.test(message) ? '' : 'Squire Bob';
      const whoTag = say.querySelector('.cm-bob-say-who');
      whoTag.textContent = who;
      whoTag.hidden = !who;
      say.querySelector('.cm-bob-say-line').textContent = m ? m[2] : message;
      say.setAttribute('aria-label', who ? who + ': ' + (m ? m[2] : message) : message);
      say.hidden = false;
      say.classList.remove('is-up');
      void say.offsetWidth;   // restart the rise for every new line
      say.classList.add('is-up');
      this.sayTimer = setTimeout(() => this.hideSay(), Math.min(14000, 4500 + message.length * 45));
    }

    /** Who and what stands close enough for Bob's maps: [{ name, kind, x, y }] in map px. Doors and chests are places, not people. */
    standingNear() {
      const p = this.player;
      return (this.area.actors || []).filter(n => !n.portal && !n.doorway && !n.villageGate && n.act !== 'cave-chest').map(n => {
        const at = this.actorPosition(n);
        return { name: n.label, kind: n.card ? 'wild' : n.objective ? 'thing' : 'person', x: at.x, y: at.y };
      }).filter(n => Math.hypot(n.x - p.x, n.y - p.y) <= 280);
    }

    hideSay() {
      const say = this.root.querySelector('.cm-bob-say');
      if (say) say.classList.remove('is-up');
    }

    bindInput() {
      window.addEventListener('keydown', event => {
        if (!this.active || document.hidden || event.altKey || event.ctrlKey || event.metaKey ||
            /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return;
        const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
        if (DIRECTIONS[key]) {
          event.preventDefault();
          this.keys.add(key);
          this.invalidate();
        } else if (!event.repeat && (key === 'e' || ((key === 'Enter' || key === ' ') && event.target.tagName !== 'BUTTON'))) {
          event.preventDefault();
          this.tryInteract();
        }
      });
      window.addEventListener('keyup', event => this.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
      window.addEventListener('blur', () => this.clearInput());
      document.addEventListener('visibilitychange', () => {
        this.clearInput();
        if (document.hidden) this.cancelFrame();
        else this.invalidate();
      });
      const pad = this.root.querySelector('.cm-road-stick');
      const positionStick = event => {
        const rect = pad.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) / 28;
        const y = (event.clientY - rect.top - rect.height / 2) / 28;
        const size = Math.max(1, Math.hypot(x, y));
        this.stick = [x / size, y / size];
        pad.firstElementChild.style.transform = 'translate(' + this.stick.map(n => n * 25 + 'px').join(',') + ')';
        this.invalidate();
      };
      pad.addEventListener('pointerdown', event => {
        if (!this.active || this.pointer != null) return;
        this.pointer = event.pointerId;
        pad.setPointerCapture(event.pointerId);
        positionStick(event);
      });
      pad.addEventListener('pointermove', event => {
        if (event.pointerId === this.pointer) positionStick(event);
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
        pad.addEventListener(type, event => {
          if (event.pointerId === this.pointer) this.clearInput();
        });
      });
    }

    clearInput() {
      this.keys.clear();
      this.pointer = null;
      this.stick = [0, 0];
      this.root.querySelector('.cm-road-stick i').style.transform = '';
      this.invalidate();
    }

    enable(on) {
      this.active = on;
      if (!on) this.cancelFrame();
      this.clearInput();
    }

    cancelFrame() {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.previous = 0;
    }

    invalidate() {
      if (document.hidden || !this.area || this.frame) return;
      // Paused under a talk, menu or scene, the map still draws one still frame (no walking). Otherwise a map that
      // loads straight into a talk (back from the spar) stays black, and sprites that finish loading meanwhile stay
      // missing, until the overlay closes.
      this.frame = requestAnimationFrame(now => {
        if (this.active) { this.tick(now); return; }
        this.frame = 0;
        if (this.area && !document.hidden) this.paint();
      });
    }

    /** The least time between two drawn frames, in ms. */
    pace() { return this.keys.size || this.pointer != null ? 32 : 48; }

    tick(now) {
      this.frame = 0;
      if (!this.active || document.hidden) return;
      const milliseconds = this.previous ? now - this.previous : 50;
      if (milliseconds < this.pace()) {
        this.invalidate();
        return;
      }
      this.previous = now;
      this.step(Math.min(milliseconds / 1000, .055));
      this.paint();
      if (this.area.id === 'wildlands' || this.area.indoor || this.area.village || this.area.citizens?.length ||
          this.keys.size || this.pointer != null || this.path) this.invalidate();
      else this.previous = 0;
    }

    // ---- doors: Bob walks himself in and out of the ones he can be seen to walk through ----
    /** The way through a door (map px, the last point in its doorway), or null for a door that opens where he stands. */
    doorPath(actor, _out) { return actor.house ? [[actor.x, actor.y + 16], [actor.x, actor.y - 9]] : null; }
    /** Bob walks in at the door, then `done`. Nothing else answers until he is through. */
    goIn(actor, done) {
      if (this.path) return;
      const points = this.active && this.doorPath(actor);
      if (!points) { done(); return; }
      this.clearInput();
      this.path = { points, door: points[points.length - 1], front: points[points.length - 2] || [this.player.x, this.player.y], done };
      this.invalidate();
    }
    /** ...and out again, from the doorway to the foot of the steps. */
    comeOut(actor) {
      const points = actor && this.doorPath(actor, true);
      if (!points || points.length < 2) return;
      const [door, front] = [points[points.length - 1], points[points.length - 2]];
      Object.assign(this.player, { x: door[0], y: door[1], facing: 'down' });
      this.companion = { x: door[0], y: door[1] };
      this.path = { points: [front], door, front };
      this.invalidate();
    }
    /** The door would not open after all: he stands in front of it. */
    backOut() { if (this.doorstep) { [this.player.x, this.player.y] = this.doorstep; this.doorstep = null; } }
    /** 0 on the doorstep, 1 in the doorway: the 3D view draws him going into the shade. */
    entering() {
      const door = this.path ? this.path.door : this.doorstep && this.throughDoor;
      return door ? clamp(1 - Math.hypot(this.player.x - door[0], this.player.y - door[1]) / 22, 0, 1) : 0;
    }
    walkPath(dt) {
      const way = this.path, p = this.player, [x, y] = way.points[0], dx = x - p.x, dy = y - p.y, far = Math.hypot(dx, dy), step = 115 * dt;   // a walk, not a run: it is there to be watched
      this.moving = true; this.elapsed += dt; this.clock += dt;
      if (far > 1) p.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      if (far > step) { p.x += dx / far * step; p.y += dy / far * step; return; }
      p.x = x; p.y = y; way.points.shift();
      if (way.points.length) return;
      this.path = null; this.moving = false;
      if (way.done) { this.doorstep = way.front; this.throughDoor = way.door; way.done(); }
    }
    /** What the pushes on the stick and keys come to where Bob stands. */
    steer(dx, dy) { return [dx, dy]; }

    step(dt) {
      if (this.path) { this.walkPath(dt); return; }
      let [dx, dy] = this.stick;
      this.keys.forEach(key => {
        dx += DIRECTIONS[key][0];
        dy += DIRECTIONS[key][1];
      });
      const pushed = [dx, dy];
      [dx, dy] = this.steer(dx, dy);
      const magnitude = Math.hypot(dx, dy);
      const p = this.player;
      this.moving = magnitude > .13;
      const fromX = p.x;
      const fromY = p.y;
      if (this.moving) {
        const step = dt * (this.speed || 215) / Math.max(1, magnitude);
        p.facing = Math.abs(pushed[0]) >= Math.abs(pushed[1]) ? (pushed[0] < 0 ? 'left' : 'right') : (pushed[1] < 0 ? 'up' : 'down');
        const b = this.walkBounds(this.area);
        const x = clamp(p.x + dx * step, b.x0, b.x1);
        const y = clamp(p.y + dy * step, b.y0, b.y1);
        if (!this.blocked(x, p.y)) p.x = x;
        if (!this.blocked(p.x, y)) p.y = y;
        const f = this.companion;
        const distance = Math.hypot(p.x - f.x, p.y - f.y);
        if (distance > 43) {
          const pace = Math.min(distance - 43, 205 * dt) / distance;
          f.x += (p.x - f.x) * pace;
          f.y += (p.y - f.y) * pace;
        }
        this.elapsed += dt;
      }
      // Only while he is really walking about: a scene or a talk moves nobody's map on.
      if (window.CampaignWalked) window.CampaignWalked.step(this.token, this.area, p.x, p.y);
      this.clock += dt;
      if (this.area.id === 'wildlands') {
        const trail = trailAt(p.x, p.y);
        if (trail !== this.trail) {
          this.heading.textContent = trail ? trail.name : this.area.name;
          this.trail = trail;
        }
      }
      let nearest = this.area.actors.reduce((best, actor) => {
        const pos = this.actorPosition(actor);
        // A village fire is rested at from any side: its point lies below the flames, so the fire's own middle counts too.
        const hearth = actor.hearth ? Math.hypot(actor.hearth[0] - p.x, actor.hearth[1] - p.y) : Infinity;
        const distance = Math.min(Math.hypot(pos.x - p.x, pos.y - p.y), hearth, this.sideReach(actor, p));
        // Gates reach further: their label sits below the gate, and standing on it should be enough.
        return distance < (actor.portal ? 100 : 69) && distance < best.distance ? { actor, distance } : best;
      }, { actor: null, distance: Infinity }).actor;
      // The front doors of a town's homes: too many to be actors, so the nearest is found here, after anyone who is closer.
      if (this.area.homes && (!nearest || this.moving && p.facing === 'up')) {
        const home = this.area.homes.reduce((best, h) => { const d = Math.hypot(h.x - p.x, h.y + 14 - p.y); return d < best.d ? { h, d } : best; }, { h: null, d: 44 }).h;
        nearest = nearest || home;
        // A street runs past every one of them, so only a push at the door itself goes in.
        if (home && this.moving && p.facing === 'up' && Math.abs(home.x - p.x) < 13 && p.y - home.y < 22) { this.near = home; this.onInteract(home.act, home); return; }
      }
      if (nearest !== this.near) {
        this.near = nearest;
        // Beside a city: have its arrival pictures in hand before he goes in.
        if (this.area.id === 'wildlands' && window.CampaignCityArrival && nearest && (nearest.act === 'travel' || nearest.act === 'exit')) window.CampaignCityArrival.warm(nearest.landId || 'sanctuary');
        this.onPrompt(nearest, nearest && this.actionLabel(nearest));
      }
      if (!this.skipTerrain && this.moving && (nearest?.villageGate || nearest?.atlasExit || (this.area.atlas && nearest?.act === 'temple')) &&
          Math.hypot(p.x - nearest.x, p.y - nearest.y) < 18) {
        this.onInteract(nearest.act, nearest);
        return;
      }
      if (this.moving) this.checkSights();
      if (this.checkAmbush()) return;
      this.maybeRandomEncounter(Math.hypot(p.x - fromX, p.y - fromY));
    }

    /** How far Bob is from the whole of a place, not only its front step. The 3D view knows how big each one is. */
    sideReach(actor, p) {
      // A city is entered from beside any of its walls, not only at the gate: its footprint is the front both views draw.
      const city = this.area.id === 'wildlands' && { travel: [-360, -300, 360, 5], exit: [-360, -5, 360, 60] }[actor.act];
      if (!city) return Infinity;
      const d = Math.hypot(Math.max(actor.x + city[0] - p.x, 0, p.x - actor.x - city[2]), Math.max(actor.y + city[1] - p.y, 0, p.y - actor.y - city[3]));
      return d < 95 ? 62 + d * .07 : Infinity;   // just inside the 69 px anyone answers at: whoever stands closer still comes first
    }

    /** A raider's post or a squire on the road: reaching one starts the fight, every time (the page runs it). */
    checkAmbush() {
      const squire = this.area.sentries && window.CampaignSpots.sprung(this.ambushArmed, this.area.sentries, this.player.x, this.player.y);
      if (squire) {
        const met = this.onInteract(squire.actor.act, squire.actor);
        if (met === false) this.ambushArmed[squire.id] = true;
        return met !== false;
      }
      const zone = this.area.ambushes && window.CampaignSpots.sprung(this.ambushArmed, this.area.ambushes, this.player.x, this.player.y);
      if (!zone) return false;
      const started = this.onInteract('cave-ambush', { act: 'cave-ambush', label: zone.cave ? 'Cave raider' : 'Raider', x: zone.x, y: zone.y,
        ambushPoint: zone.cave || zone.inside ? null : zone.id, beaten: zone.beaten });
      if (started === false) this.ambushArmed[zone.id] = true;   // the page was busy: this visit still counts as unmet
      return started !== false;
    }

    /** Ids of the sights Bob has just come upon, once each; the page sends them on together and the server pays. */
    checkSights() {
      const { x, y } = this.player;
      const found = (this.area.sights || []).filter(s => !s.found && Math.hypot(s.x - x, s.y - y) < s.r);
      if (!found.length) return;
      found.forEach(s => { s.found = true; });
      this.onInteract('sights', { act: 'sights', found });
    }

    resetEncounterDistance() {
      // 14 to 28 tiles of off-road walking between ambushes (was 5 to 12, which felt like a fight every few steps)
      this.encounterDistance = 560 + Math.random() * 560;
    }

    maybeRandomEncounter(distance) {
      if (!distance || !this.roamers.length || this.area.id !== 'wildlands') return;
      const { x, y } = this.player;
      // Roads and dirt trails are safe: the margins cover their whole drawn width (the 3D ground paints road out to
      // 52px from a road's line plus edge wobble, and trails to 24px), so walking anywhere on them never springs one.
      const trails = (this.area.ex && this.area.ex.trails) || [];
      if (isOnRoad(this.area.roads, x, y, 66) || isOnRoad(trails, x, y, 36) || this.area.actors.some(actor =>
        !actor.roam && Math.hypot(actor.x - x, actor.y - y) < 104)) return;
      if ((this.area.ambushes || []).some(z => Math.hypot(z.x - x, z.y - y) < z.r + 90)) return;   // one fight at a time
      this.encounterDistance -= distance;
      if (this.encounterDistance > 0) return;
      this.resetEncounterDistance();
      // Raiders keep to their camps now, so only about one chance meeting in ten is one; the rest are wild Siegelings.
      if (Math.random() < 0.1) {
        this.onInteract('raider-ambush', { act: 'raider-ambush', label: 'Raider', x, y });
        return;
      }
      // The land's own element first: near Frostveil the grass hides Ice, as long as Bob has met any.
      const G = window.CampaignWorldGround, near = G && G.region(x, y, Math.random()).toUpperCase();
      const local = this.roamers.filter(actor => String(actor.card?.element || '').toUpperCase() === near);
      const pool = local.length ? local : this.roamers;
      const lead = pool[Math.floor(Math.random() * pool.length)];
      this.onInteract('wild-ambush', lead);
    }

    blocked(x, y) {
      if (this.area.atlas && [-15,15].some(dx => [-15,15].some(dy => !atlasOpen(this.area.atlas,x+dx,y+dy)))) return true;
      if (this.area.cave) return window.CampaignCaves.blocked(this.area, x, y);
      if (this.area.indoor) {
        return CampaignRooms.blocked(this.area, x, y);
      }
      if (this.area.land?.ponds?.some(q => Math.hypot(x - q[0], y - q[1]) < q[2] + 14)) return true;   // water, as the 3D ground has it
      return this.area.props.some(p => {
        if (p.r || p.rect) return window.CampaignWayside.blocks(p, x, y);   // the same footprint as in 3D
        const distance = Math.abs(x - p.x);
        if (p.passage) return distance > p.passage && distance < p.w / 2 && Math.abs(y - p.y) < 17;
        return p.solid && distance < p.w * .36 && y > p.y - p.h * .46 && y < p.y - 7;
      });
    }

    actionLabel(actor) {
      if (actor.act === 'challenger') return (actor.challenger.cleared ? 'Rematch ' : 'Challenge ') + actor.label;
      if (actor.act === 'temple-shut') return actor.label + ' · ' + actor.sub;
      if (actor.act === 'well') return (actor.awake ? 'Spar at the ' : 'Wake the ') + actor.label;
      if (actor.house) return 'Enter ' + actor.label;
      if (actor.act === 'look') return 'Look over ' + actor.label;
      if (actor.act === 'travel' || actor.act === 'exit') return 'Enter ' + actor.label;
      if (actor.doorway) return 'Enter ' + actor.label + (actor.sub ? ' · ' + actor.sub : '');
      if (actor.objective) return 'Inspect ' + actor.label.toLowerCase();
      if (actor.act === 'villager' || actor.act === 'city-knight' || actor.act === 'spar-rival' || actor.act === 'knighted' ||
        actor.act === 'outer-knight') return 'Talk to ' + actor.label;
      if (actor.act === 'wild-foe' || actor.act === 'knight' || actor.act === 'rival' || actor.act === 'road-rival') {
        return 'Challenge ' + actor.label;
      }
      return actor.label;
    }

    tryInteract() {
      if (this.active && this.near) this.onInteract(this.near.act, this.near);
    }

    actorPosition(actor) {
      if (!actor.roam) return actor;
      return {
        x: actor.x + Math.sin(this.clock * .9 + actor.roam * 2) * 31,
        y: actor.y + Math.cos(this.clock * .76 + actor.roam * 2) * 24
      };
    }

    citizenPosition(person) {
      let time = (this.clock + person.offset) % person.duration;
      for (const { x, y, dx, dy, travel, pause } of person.segments) {
        if (time < pause + travel) {
          const walking = time >= pause;
          const progress = walking ? (time - pause) / travel : 0;
          return {
            x: x + dx * progress, y: y + dy * progress, walking,
            flip: dx + dy * SKEW < 0, stride: walking ? (time - pause) * 11 : 0
          };
        }
        time -= pause + travel;
      }
      return person.segments[0];
    }

    image(url) {
      if (!url) return null;
      if (!this.images.has(url)) {
        const image = new Image();
        image.onload = () => this.invalidate();
        image.src = url;
        this.images.set(url, image);
      }
      const image = this.images.get(url);
      return image.complete && image.naturalWidth ? image : null;
    }

    paintTerrain() {
      const ctx = this.terrainCtx;
      let [ground, light, road, dark] = PALETTES[this.area.palette] || PALETTES.city;
      // A town's open land is the same colour here as in the 3D view; only its road colour is the flat view's own.
      if (this.area.atlas) [ground, dark, light] = ATLAS_GROUND[this.area.id];
      const wild = this.area.id === 'wildlands';
      const { width, height } = this.area;
      if (this.area.indoor) {
        ctx.fillStyle = this.backdrop();
        ctx.fillRect(0, 0, this.terrain.width, this.terrain.height);
        ctx.save();
        ctx.translate(TERRAIN_MARGIN, TERRAIN_MARGIN);
        if (this.area.cave) window.CampaignCaves.ground(ctx, this.area); else CampaignRooms.ground(ctx, this.area.theme, this.area.hall);
        ctx.restore();
        this.groves = [];
        this.terrainDirty = false;
        return;
      }
      let seed = 917;
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      ctx.save();
      ctx.translate(TERRAIN_MARGIN, TERRAIN_MARGIN);
      ctx.fillStyle = ground;
      ctx.fillRect(-TERRAIN_MARGIN, -TERRAIN_MARGIN, this.terrain.width, this.terrain.height);

      // Overlapping brush patches blend the biome boundaries into the ground plane.
      for (let y = -TERRAIN_MARGIN; y < height + TERRAIN_MARGIN; y += 48) {
        for (let x = -TERRAIN_MARGIN; x < width + TERRAIN_MARGIN; x += 56) {
          const gx = x + random() * 44;
          const gy = y + random() * 42;
          const colors = (wild ? trailAt(gx, gy) : null)?.colors || [ground, light, dark];
          const radius = 60 + random() * 64;
          const wash = ctx.createRadialGradient(gx, gy, 0, gx, gy, radius);
          const color = colors[random() < .67 ? 0 : random() < .6 ? 1 : 2];
          wash.addColorStop(0, color + 'bb');
          wash.addColorStop(1, color + '00');
          ctx.fillStyle = wash;
          ctx.fillRect(gx - radius, gy - radius, radius * 2, radius * 2);
        }
      }
      for (let i = 0; i < 31000; i++) {
        const x = random() * this.terrain.width - TERRAIN_MARGIN;
        const y = random() * this.terrain.height - TERRAIN_MARGIN;
        ctx.fillStyle = i % 2 ? '#ffedc414' : '#23291e19';
        ctx.fillRect(x, y, 1 + random() * 3, 1 + random() * 2);
      }

      if (this.area.atlas) {
        paintAtlasGround(ctx, this.area.atlas, this.area.id, width, true);
        paintAtlasFloor(ctx, this.area.atlas, this.area.id, height + TERRAIN_MARGIN);
      }
      // Drawing only: past the gate the road runs off the page, as it does in the 3D view.
      const roads = this.area.atlas ? this.area.roads.concat([[this.area.atlas.pins.G, [this.area.atlas.pins.G[0], height + TERRAIN_MARGIN]]]) : this.area.roads;
      const routes = new Path2D();
      roads.forEach(points => {
        points.forEach(([x, y], i) => i ? routes.lineTo(x, y) : routes.moveTo(x, y));
      });
      ctx.lineJoin = ctx.lineCap = 'round';
      const roadWidth = wild ? 103 : this.area.coreCity ? 88 : this.area.id === 'sanctuary' ? 132 : 148;
      [[dark + '60', roadWidth + 22], [dark + '90', roadWidth + 8], [road, roadWidth], ['#ffecd02b', roadWidth - 16]]
        .forEach(([color, lineWidth]) => {
          ctx.lineWidth = lineWidth;
          ctx.strokeStyle = color;
          ctx.stroke(routes);
        });

      if (this.area.lanes) {
        const lanes = new Path2D();
        this.area.lanes.forEach(points => {
          points.forEach(([x, y], i) => i ? lanes.lineTo(x, y) : lanes.moveTo(x, y));
        });
        ctx.lineWidth = 43;
        ctx.strokeStyle = '#675646a8';
        ctx.stroke(lanes);
        ctx.lineWidth = 35;
        ctx.strokeStyle = road;
        ctx.stroke(lanes);
      }
      if (wild) {
        // Sparse dust and stones break up open road surfaces and leave forks clear.
        for (let i = 0; i < 2700; i++) {
          const x = random() * width;
          const y = random() * height;
          if (!isOnRoad(this.area.roads, x, y, 46)) continue;
          ctx.fillStyle = i % 3 ? '#f5d8a64d' : '#71584050';
          ctx.fillRect(x, y, 1 + random() * 6, 1 + random() * 3);
        }
      } else {
        // Stagger the paving across the full road network, including intersections.
        for (let y = 174; y < height + 95; y += 17) {
          for (let x = 142 + (y % 2) * 13; x < width - 110; x += 28) {
            if (!isOnRoad(roads, x + 13, y + 7, roadWidth / 2 - 15)) continue;
            const sy = y + random() * 2;
            ctx.fillStyle = '#604e3d38';
            ctx.beginPath();
            ctx.roundRect(x, sy + 2, 26, 15, 3);
            ctx.fill();
            ctx.fillStyle = road;
            ctx.beginPath();
            ctx.roundRect(x, sy, 26, 14, 3);
            ctx.fill();
            ctx.fillStyle = random() < .65 ? '#fff2db26' : '#3c3a2819';
            ctx.fill();
          }
        }
      }

      for (let y = -65; y < height + 80; y += 24) {
        for (let x = -64; x < width + 70; x += 25) {
          const gx = x + random() * 24;
          const gy = y + random() * 22;
          if (random() < .36 || isOnRoad(roads, gx, gy, roadWidth / 2 + 11)
              || (this.area.lanes && isOnRoad(this.area.lanes, gx, gy, 23))) continue;
          if (this.area.atlas?.river) {   // no grass on open water; a bridge or floor over it keeps its own
            const [r, c] = [Math.floor(gy / ATLAS_PITCH), Math.floor(gx / ATLAS_PITCH)];
            ctx.lineWidth = ATLAS_PITCH * .76;
            if (!atlasWalk(this.area.atlas.grid[r]?.[c]) && ctx.isPointInStroke(this.area.atlas.river, gx + TERRAIN_MARGIN, gy + TERRAIN_MARGIN)) continue;
          }
          const accent = (wild ? trailAt(gx, gy) : null)?.colors[1] || light;
          const size = .45 + random() * .65;
          const lean = random() * 8 - 4;
          ctx.fillStyle = accent + (wild ? '7a' : '61');
          ctx.beginPath();
          ctx.moveTo(gx - 4 * size, gy);
          ctx.quadraticCurveTo(gx - 6 * size, gy - 5 * size, gx - 8 * size + lean, gy - 12 * size);
          ctx.lineTo(gx - 2 * size, gy - 5 * size);
          ctx.lineTo(gx + lean, gy - 15 * size);
          ctx.quadraticCurveTo(gx + 3 * size, gy - 9 * size, gx + 2 * size, gy - 5 * size);
          ctx.lineTo(gx + 7 * size + lean, gy - 9 * size);
          ctx.lineTo(gx + 4 * size, gy);
          ctx.fill();
        }
      }
      // after the paving and the tufts, so nothing is laid over a bridge or the emblem
      if (this.area.atlas) {
        // A boardwalk, as in the 3D view: boards across the way Bob walks, a rail on each side. The water is the town sheet's own.
        const { bridges, grid } = this.area.atlas, wood = this.area.id === 'ice' ? '#a28365' : '#bc985d';
        bridges.forEach(([r, c]) => {
          ctx.save();
          ctx.translate(...atlasCenter(r, c));
          if (!(atlasWalk(grid[r][c - 1]) && atlasWalk(grid[r][c + 1]))) ctx.rotate(Math.PI / 2);
          ctx.fillStyle = '#3a2c2140'; ctx.fillRect(-47, -48, 94, 102);
          for (let k = -5; k <= 5; k++) {
            ctx.fillStyle = k % 3 ? wood : '#d5b487'; ctx.fillRect(k * 8.4 - 3.7, -47, 7.4, 94);
          }
          ctx.fillStyle = '#6d4b33'; ctx.fillRect(-48, -51, 96, 7); ctx.fillRect(-48, 44, 96, 7);
          ctx.restore();
        });
        paintCityEmblem(ctx, ...this.area.atlas.pins.C, 56, this.area.id);
      }
      ctx.restore();

      const groves = this.area.trees?.slice() || [[55, 85], [241, 112], [411, 101], [695, 111], [896, 126], [1053, 89],
        [64, 745], [246, 782], [417, 800], [706, 792], [875, 768], [1030, 778]];
      if (wild) {
        groves.push([170, 239], [310, 143], [425, 657], [736, 658], [908, 181], [1029, 625],
          [140, 681], [356, 606], [950, 513], [207, 517], [881, 692], [55, 542], [1089, 235]);
      } else if (!this.area.trees) {
        groves.push([125, 252], [226, 303], [909, 282], [1010, 332], [208, 576], [948, 585],
          [72, 493], [1059, 455]);
      }
      for (let x = 47, i = 0; x < width + 65; x += 147, i++) {
        if (!this.area.trees || Math.abs(x - width / 2) > 125) groves.push([x, height + 58 + i % 2 * 40]);
        groves.push([x, -34 - i % 3 * 19]);
      }
      this.groves = groves.map(([x, y, size], i) => ({
        x, y, tree: (wild ? trailAt(x, y) : null)?.tree || REALM_TREES[this.area.palette] || 'oak',
        size: size ?? (.79 + random() * .43), flip: i % 2 !== 0
      }));
      this.terrainDirty = false;
    }

    paintShadow(ctx, x, y, w, h, opacity) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(w, h);
      const shade = ctx.createRadialGradient(0, 0, .16, 0, 0, 1);
      shade.addColorStop(0, 'rgba(25, 31, 24, ' + opacity + ')');
      shade.addColorStop(1, 'rgba(25, 31, 24, 0)');
      ctx.fillStyle = shade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    /** What a room stands on: a cave's top sheet of rock, or a table in the realm's own dark wood. */
    backdrop() {
      if (this.area.cave) return window.CampaignCaves.LOOK[this.area.id].sheets[3];
      const wall = parseInt((this.area.theme?.wall || '#8a6a58').slice(1), 16), dark = n => Math.round(((wall >> n) & 255) * .4 + [40, 26, 30][2 - n / 8]);
      return 'rgb(' + dark(16) + ',' + dark(8) + ',' + dark(0) + ')';
    }

    paintSprite(ctx, image, x, y, maxW, maxH) {
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;   // a drawing or a picture
      const scale = Math.min(maxW / iw, maxH / ih);
      const w = iw * scale;
      const h = ih * scale;
      ctx.drawImage(image, x - w / 2, y - h, w, h);
    }

    paintTree(ctx, actor, x, y) {
      const image = this.image(SCENERY + actor.tree + '.webp');
      if (!image) return;
      ctx.save();
      ctx.translate(x, y);
      if (actor.flip) ctx.scale(-1, 1);
      // A nearby canopy may overlap the hero as they walk behind the trunk.
      const dx = Math.abs(projectX(this.player.x, this.player.y) - x);
      const dy = y - projectY(this.player.y);
      if (dy > 0 && dy < 133 * actor.size && dx < 57 * actor.size) ctx.globalAlpha = .48;
      this.paintSprite(ctx, image, 0, 0, 129 * actor.size, 142 * actor.size);
      ctx.restore();
    }

    landmark(id) {
      const held = this.landmarks || (this.landmarks = {});
      return held[id] || (held[id] = window.CampaignPaperMapArt.landmark(id, 420, 'open').canvas);
    }

    /** A won realm's one small sign (campaign-world-city.js wonSign is the same thing in 3D). */
    paintWonSign(ctx, x, y) {
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineWidth = 1.5; ctx.strokeStyle = '#2b2233';
      ctx.fillStyle = '#6a4a2e'; ctx.fillRect(x - 13, y - 40, 4, 40); ctx.fillRect(x + 9, y - 40, 4, 40);
      ctx.fillStyle = '#f3e6c8'; ctx.fillRect(x - 17, y - 40, 34, 27); ctx.strokeRect(x - 17, y - 40, 34, 27);
      ctx.fillStyle = '#c9482f'; ctx.beginPath(); ctx.moveTo(x - 21, y - 40); ctx.lineTo(x, y - 52); ctx.lineTo(x + 21, y - 40); ctx.closePath(); ctx.fill(); ctx.stroke();
      paintCityEmblem(ctx, x, y - 27, 11, this.area.id);
      ctx.restore();
    }

    paintProp(ctx, p, x, y) {
      if (p.art === 'campfire') {
        CampaignRooms.prop(ctx, p, x, y, null, this.clock);
        return;
      }
      if (p.art === 'wayside' || p.art === 'cave-front' || p.art === 'gate-landmark' || p.art === 'hamlet-front') return window.CampaignWayside.flat(ctx, p, x, y);
      if (p.art === 'won-sign') return this.paintWonSign(ctx, x, y);
      if (p.art === 'element-garden') {
        this.paintProp(ctx, { art: 'fountain', w: p.w, h: 72 }, x, y);
        window.CampaignEmblems.paint(ctx, x, y - 66, 24, this.area.id);
        return;
      }
      // A realm's arena is its landmark here too, in the drawing the paper map uses.
      const image = p.realm && window.CampaignPaperMapArt ? this.landmark(p.realm) : this.image(SCENERY + (p.art === 'block' ? 'house' : p.art) + '.webp');
      if (!image) return;
      ctx.save();
      const aboveFoot = (p.y - this.player.y) * PITCH;
      const offset = Math.abs(projectX(this.player.x, this.player.y) - x);
      const behindGateStone = p.passage && (offset > p.passage * .72 || aboveFoot + 62 > p.h * .66);
      if ((p.solid || behindGateStone) && aboveFoot > 0 && aboveFoot < p.h && offset < p.w * .42) ctx.globalAlpha = .62;
      this.paintSprite(ctx, image, x, y, p.w, p.h);
      ctx.restore();
    }

    paint() {
      const width = Math.floor(this.root.clientWidth);
      const height = Math.floor(this.root.clientHeight);
      if (!width || !height) return;
      // One art pixel spans two CSS pixels, independent of the device's DPI.
      const pixels = .5;
      const canvas = this.canvas;
      const mapHeight = Math.max(220, height - 78);
      const baseScale = Math.min(1.42, Math.max(.84, Math.min(1.23, mapHeight / (HEIGHT * PITCH)),
        Math.min(width / 930, mapHeight / 560)));
      // Bound the visible world on wide displays so the projected terrain fills every corner.
      const scale = this.area.indoor
        ? Math.min(1.88, Math.max(.78, Math.min(width / 595, mapHeight / 440)))
        : Math.max(baseScale, width / 1560, height / 780);
      if (canvas.width !== Math.floor(width * pixels) || canvas.height !== Math.floor(height * pixels)) {
        canvas.width = Math.floor(width * pixels);
        canvas.height = Math.floor(height * pixels);
      }
      const viewW = width / scale;
      const viewH = mapHeight / scale;
      const px = projectX(this.player.x, this.player.y);
      const py = projectY(this.player.y);
      const left = projectX(0, 0);
      const right = projectX(this.area.width, this.area.height);
      const x = viewW >= right - left ? (left + right - viewW) / 2
        : clamp(px - viewW / 2, left, right - viewW);
      const depth = projectY(this.area.height);
      const spare = Math.max(74, (viewH - depth) / 2 + 20);
      const y = this.area.indoor && !this.area.cave && !this.area.hall ? (depth - 75 - viewH) / 2
        : clamp(py - viewH * .56, -spare, depth + spare - viewH);
      if (this.terrainDirty) this.paintTerrain();
      const ctx = this.ctx;
      ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
      ctx.fillStyle = this.area.indoor ? this.backdrop() : this.area.atlas ? ATLAS_GROUND[this.area.id][1] : (PALETTES[this.area.palette] || PALETTES.city)[3];
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.scale(scale, scale);
      ctx.translate(-x, -y);
      ctx.imageSmoothingEnabled = false;
      ctx.save();
      ctx.transform(1, 0, SKEW, PITCH, -HEIGHT * SKEW / 2, 0);
      ctx.drawImage(this.terrain, -TERRAIN_MARGIN, -TERRAIN_MARGIN);
      ctx.restore();
      if (this.area.indoor && !this.area.cave) {
        CampaignRooms.shell(ctx, this.area.theme, projectX, projectY, this.area.hall);
        CampaignRooms.accents(ctx, this.clock, projectX, projectY);
      }
      const actors = this.area.actors.map(actor => {
        const { x, y } = this.actorPosition(actor);
        return { ...actor, x, y: actor.actorY ?? y, labelKey: actor, marked: actor === this.near };
      });
      if (this.area.citizens) this.area.citizens.forEach(person => {
        actors.push({ ...this.citizenPosition(person), citizen: person.name });
      });
      actors.push(...this.groves, ...this.area.props.map(p => ({ ...p, drawProp: true })));
      actors.push({ ...this.player, person: 'squire-bob', player: true });
      if (this.follower) actors.push({ ...this.companion, card: this.follower, follower: true });
      const visible = actors.filter(actor => {
        const sx = projectX(actor.x, actor.y);
        const sy = projectY(actor.y);
        const radius = actor.w ? actor.w / 2 + 24 : 130;
        return sx + radius >= x && sx - radius <= x + viewW && sy >= y - 35 && sy <= y + viewH + 165;
      });
      visible.forEach(actor => {
        const sx = projectX(actor.x, actor.y);
        const sy = projectY(actor.y);
        if (actor.tree) this.paintShadow(ctx, sx + 14 * actor.size, sy, 69 * actor.size, 15 * actor.size, .44);
        else if (actor.drawProp) this.paintShadow(ctx, sx + actor.w * .09, sy - 4, actor.w * .57, actor.w * .15, .50);
        else if (!actor.portal) this.paintShadow(ctx, sx, sy, actor.card ? 29 : 23, 8, .64);
      });
      visible.sort((a, b) => a.y - b.y).forEach(actor => this.paintActor(ctx, actor));
      ctx.restore();
      this.placeLabels(visible, x, y, scale);
      if (this.corner) this.corner.update();
    }

    paintActor(ctx, actor) {
      const x = projectX(actor.x, actor.y), y = projectY(actor.y);
      if (actor.tree) {
        this.paintTree(ctx, actor, x, y);
        return;
      }
      if (actor.drawProp) {
        if (actor.art === 'atlas-setpiece') {
          const tile = { T:'house', U:'house', M:'house', B:'shrine', X:'house', Q:'waystone', R:'waystone', P:'pillar', K:'sanctuary-gate', S:'sanctuary-gate' }[actor.token];
          this.paintProp(ctx, {...actor, art:tile}, x-30, y-48);
          return;
        }
        if (this.area.cave) window.CampaignCaves.prop(ctx, actor, x, y, this.area);
        else if (this.area.indoor) CampaignRooms.prop(ctx, actor, x, y, this.area.theme, this.clock);
        else this.paintProp(ctx, actor, x, y);
        return;
      }
      if (actor.keeper && !actor.sprite) {
        const id = actor.roomId === 'provisions' ? 'merchant' : actor.roomId === 'forge' ? 'guard' : 'courier';
        const image = this.image(SCENERY + id + '.webp');
        if (image) this.paintSprite(ctx, image, x, y, 65, 81);
        return;
      }
      if (actor.objective) {
        if (actor.objective === 'crate') CampaignWayside.flat(ctx, { kind: 'parcel' }, x, y);
        else this.paintProp(ctx, { art: 'waystone', w: 48, h: 52 }, x, y);
        return;
      }
      if (actor.act === 'village-save') {
        this.paintProp(ctx, { art: 'waystone', w: 58, h: 72 }, x, y - 18);
        return;
      }
      if (actor.doorway || actor.landmark) {
        ctx.fillStyle = actor.marked ? '#fff2ba' : '#ead29c';
        ctx.fillRect(x - 5, y - 14, 10, 3);
        ctx.fillRect(x - 3, y - 11, 6, 3);
        return;
      }
      if (actor.citizen) {
        const image = this.image(SCENERY + actor.citizen + '.webp');
        if (image) {
          const sway = Math.sin(actor.stride);
          ctx.save();
          ctx.translate(x, y - Math.abs(sway) * 2.5);
          ctx.rotate(sway * .065);
          if (actor.flip) ctx.scale(-1, 1);
          this.paintSprite(ctx, image, 0, 0, 54, 61);
          ctx.restore();
        }
        return;
      }
      if (actor.marked || (actor.portal && !actor.entrance)) {
        ctx.beginPath();
        ctx.ellipse(x, y, actor.portal ? 25 : 23, 8, 0, 0, Math.PI * 2);
        ctx.fillStyle = actor.marked ? '#f9d9774f' : '#243d3780';
        ctx.strokeStyle = actor.marked ? '#ffeab0' : '#d9bd89ba';
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
      }
      if (actor.portal && !actor.entrance) {
        ctx.fillStyle = '#65482f';
        ctx.fillRect(x - 3, y - 33, 6, 33);
        ctx.beginPath();
        ctx.roundRect(x - 19, y - 42, 38, 22, 5);
        ctx.fillStyle = actor.marked ? '#ffe4a4' : '#433c30';
        ctx.fill();
        ctx.strokeStyle = '#dcc28d';
        ctx.stroke();
        ctx.fillStyle = actor.marked ? '#392a24' : '#ffe6af';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(actor.x < 180 ? '←' : actor.x > 920 ? '→' : actor.y < 180 ? '↑' : actor.y > 650 ? '↓' : '◆', x, y - 26);
      } else if (actor.act === 'challenger' || actor.sprite) {
        const image = this.image('/img/sprites/challengers/' + (actor.sprite || actor.person) + '/down-idle.webp');
        if (image) this.paintSprite(ctx, image, x, y + 2, 70, 70);
      } else if (actor.person === 'squire-bob') {
        this.paintBob(ctx, actor, x, y);
      } else if (actor.person) {
        const image = this.image('/img/sprites/' + actor.person + '/' + (actor.facing || 'down') + '-idle.webp');
        if (image) {
          this.paintSprite(ctx, image, x, y + 2, 78, 92);
        }
      } else if (actor.card) {
        this.paintCreature(ctx, actor.card, x, y);
      }
    }

    paintBob(ctx, actor, x, y) {
      if (!this.bobSheet.complete || !this.bobSheet.naturalWidth) return;
      const column = BOB_COLUMNS[actor.facing || 'down'];
      // Every pre-cleaned cell shares the same scale and foot position.
      const row = actor.player && this.moving ? (Math.floor(this.elapsed * 8) % 2 ? 1 : 2) : 0;
      const w = BOB_FRAME_WIDTH * BOB_SCALE;
      const h = BOB_FRAME_HEIGHT * BOB_SCALE;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      if (actor.act === 'road-rival') ctx.filter = 'hue-rotate(145deg)';
      ctx.drawImage(this.bobSheet, column * BOB_FRAME_WIDTH, row * BOB_FRAME_HEIGHT,
        BOB_FRAME_WIDTH, BOB_FRAME_HEIGHT, x - w / 2, y - BOB_FOOT_Y * BOB_SCALE, w, h);
      ctx.restore();
    }

    placeLabels(actors, cameraX, cameraY, scale) {
      const visible = new Set();
      for (const actor of actors) {
        if (!actor.labelKey) continue;
        const key = actor.labelKey;
        visible.add(key);
        let label = this.labels.get(key);
        if (!label) {
          label = document.createElement('span');
          label.textContent = actor.label;
          this.labelLayer.appendChild(label);
          this.labels.set(key, label);
        }
        label.classList.toggle('is-near', actor.marked);
        const x = Math.round((projectX(actor.x, actor.y) - cameraX) * scale);
        const y = Math.round((projectY(actor.y) - cameraY + (actor.keeper ? -82 : 22)) * scale);
        label.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      }
      for (const [key, label] of this.labels) {
        if (visible.has(key)) continue;
        label.remove();
        this.labels.delete(key);
      }
    }

    paintCreature(ctx, card, x, y) {
      const sprites = window.SiegeSprites;
      const sheet = sprites && sprites.forCard(card.id);
      const image = this.image(sheet ? sheet.dir + 'idle.webp' : sprites?.overlayUrl(card));
      if (image && sheet) {
        const h = 37 / sheet.fit;
        const w = h * sheet.w / sheet.h;
        const frame = Math.floor(this.clock * 6) % sheet.frames.idle;
        ctx.drawImage(image, frame * sheet.w, 0, sheet.w, sheet.h, x - w / 2, y - h + h * sheet.base, w, h);
      } else if (image) {
        this.paintSprite(ctx, image, x, y, 78, 61);
      } else {
        const element = (card.element || 'neutral').toLowerCase();
        const icon = this.image('/img/notches/notch-' + element + '.webp');
        ctx.fillStyle = '#203533';
        ctx.beginPath();
        ctx.arc(x, y - 16, 15, 0, 2 * Math.PI);
        ctx.fill();
        if (icon) ctx.drawImage(icon, x - 11, y - 27, 22, 22);
      }
    }

    snapshot() {
      return {
        projection: 'oblique 2.5D', area: this.area.id, indoors: !!this.area.indoor, trail: this.trail?.name || null, player: { x: Math.round(this.player.x), y: Math.round(this.player.y), ...(this.area.atlas ? { atlas: 1 } : {}) },
        near: this.near?.label || null, running: this.active && !document.hidden, frameScheduled: !!this.frame,
        citizens: (this.area.citizens || []).map(person => {
          const { x, y, walking } = this.citizenPosition(person);
          return { name: person.name, x: Math.round(x), y: Math.round(y), walking };
        }),
        points: this.area.actors.map(actor => {
          const { x, y } = this.actorPosition(actor);
          return { label: actor.label, act: actor.act, x: Math.round(x), y: Math.round(y) };
        })
      };
    }
  }

  AdventureMap.cleanOpeningSprite = function (image) {
    const clean = () => {
      if (image.naturalWidth) image.src = cleanBobFrame(image).toDataURL();
    };
    if (image.complete) clean();
    else image.addEventListener('load', clean, { once: true });
  };
  // Area data is plain (props, roads, trees, actors, spawn); the HD-2D renderer builds its scene from the same description.
  AdventureMap.describeArea = describeArea;
  AdventureMap.cityDoors = cityDoors;
  AdventureMap.homesOf = homesOf;
  AdventureMap.landmarkStand = landmarkStand;
  AdventureMap.paintCityEmblem = paintCityEmblem;
  AdventureMap.paintAtlasGround = paintAtlasGround;
  AdventureMap.ATLAS_GROUND = ATLAS_GROUND;
  AdventureMap.paintAtlasFloor = paintAtlasFloor;   // the paper town maps print the same open ground
  // Where the doors stand, for the paper map's regional pages: the server names a town's rooms only while Bob is in it.
  AdventureMap.doorPlan = { services, cityLots, sanctuary: SANCTUARY_DOORS, atlasCenter };
  AdventureMap.cityKnightSpots = CITY_KNIGHT_SPOTS;
  AdventureMap.sanctuaryGate = { x: SANCTUARY_GATE[0], y: SANCTUARY_GATE[1], atlas: 1 };
  AdventureMap.wildArrival = wildArrival;
  AdventureMap.sentryReach = SENTRY_R;
  window.CampaignAdventureMap = AdventureMap;
})();
