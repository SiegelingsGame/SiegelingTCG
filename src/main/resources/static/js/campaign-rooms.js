/* Walkable rooms share the overworld's plane, collision coordinates and sprite depth sort. */
(function () {
  'use strict';

  const villages = [
    ['dewmoor', 'Dewmoor', 'earth', 2900, 3600, 'retired-ferryman'],
    ['fernhollow', 'Fernhollow', 'wind', 2000, 3300, 'hill-shepherd'],
    ['crossgate', 'Crossgate Stop', 'city', 2900, 2350, 'veteran-duelist'],
    ['windrow', 'Windrow', 'wind', 1750, 1750, 'gale-squire'],
    ['pinecrest', 'Pinecrest', 'ice', 2900, 780, 'lantern-squire'],
    ['ashgrove', 'Ashgrove', 'fire', 3700, 1700, 'forge-squire'],
    ['tinker', 'Tinker Wagons', 'caravan', 1050, 2500, 'road-courier'],
    ['harrow', 'Harrow Rest', 'city', 3950, 2600, 'ferry-captain'],
    ['mossbank', 'Mossbank', 'earth', 3300, 2950, 'orchard-keeper'],
    ['galemoor', 'Galemoor', 'wind', 1100, 1650, 'trail-scout'],
    ['cinderrest', 'Cinder Rest', 'fire', 4400, 1450, 'veteran-duelist'],
    ['frostpine', 'Frostpine', 'ice', 1800, 700, 'hill-shepherd']
  ].map(([id, name, theme, x, y, sprite]) => ({ id, name, theme, x, y, sprite, kind: 'hamlet' }));

  const doors = {
    provisions: { x: 252, y: 642, name: 'Sunleaf Provisions' },
    forge: { x: 1186, y: 650, name: 'Ember & Anvil' },
    lodge: { x: 1151, y: 871, name: 'Scout Lodge' },
    // Wildlands caves: the door ring stands just in front of each cave mouth (map px)
    'hollow-gaze': { x: 600, y: 3370, name: 'Hollow Gaze Cave', area: 'wildlands', cave: true },
    'cinder-maw': { x: 4450, y: 870, name: 'Cinder Maw', area: 'wildlands', cave: true },
    'frozen-gullet': { x: 3100, y: 400, name: 'Frozen Gullet', area: 'wildlands', cave: true },
    mossroot: { x: 4600, y: 2870, name: 'Mossroot Cavern', area: 'wildlands', cave: true },
    'whisper-hollow': { x: 800, y: 1170, name: 'Whisper Hollow', area: 'wildlands', cave: true }
  };
  villages.forEach(village => {
    doors[village.id] = { x: village.x, y: village.y + 96, name: village.name, area: 'wildlands', village: true };
  });

  function villageRoom(run, village) {
    const { id, name, theme, sprite } = village;
    const person = 'v-' + id;
    const keeper = window.CampaignDialogue?.trees[person]?.speaker || 'Village keeper';
    return {
      id, name, village: true, palette: ['ice', 'wind', 'fire'].includes(theme) ? theme : 'wild',
      width: 800, height: 640, spawn: run.villageSave === id ? [560, 438] : [400, 500],
      roads: [[[400, 625], [400, 275]], [[200, 365], [600, 365]]],
      trees: [[90, 225, 1], [685, 196, .9], [92, 490, 1], [715, 542, .9]],
      props: [
        { x: 185, y: 250, w: 160, h: 165, art: 'house', solid: true, market: true },
        { x: 590, y: 255, w: 160, h: 155, art: 'house', solid: true },
        { x: 405, y: 183, w: 150, h: 150, art: 'house', solid: true },
        { x: 208, y: 438, w: 64, h: 55, art: 'campfire', solid: true }
      ],
      actors: [
        { x: 400, y: 581, label: 'Return to the Wildlands', act: 'leave-room', portal: true, villageGate: true },
        { x: 185, y: 298, label: keeper, act: 'villager', person, sprite, roomId: id },
        { x: 208, y: 469, label: 'Rest by the fire', act: 'village-rest' },
        { x: 560, y: 411, label: 'Save at the waystone', act: 'village-save' }
      ]
    };
  }
  // Cave look: floor/rock tints and two crystal glows per cave
  const caveThemes = {
    'hollow-gaze': { floor: '#4a4a58', rock: '#6a6a7c', glow: '#7ad0ff', glow2: '#b49cff', sky: '#101420', fog: '#1a2030' },
    'cinder-maw': { floor: '#4e3a34', rock: '#7a4a3a', glow: '#ff9a4a', glow2: '#ffd070', sky: '#1c0e0a', fog: '#2e1812' },
    'frozen-gullet': { floor: '#5a6c7c', rock: '#8ea6bc', glow: '#a8e8ff', glow2: '#ffffff', sky: '#0e1a26', fog: '#1c2e3e' },
    mossroot: { floor: '#3a4636', rock: '#58704a', glow: '#8aff9a', glow2: '#e8ff8a', sky: '#0c160e', fog: '#16261a' },
    'whisper-hollow': { floor: '#46385a', rock: '#6c5a88', glow: '#d08aff', glow2: '#ff8ad0', sky: '#160c24', fog: '#261638' }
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
  const stock = [
    { x: 188, y: 173, w: 155, d: 54, art: 'shelf' },
    { x: 453, y: 173, w: 132, d: 54, art: 'shelf' },
    { x: 320, y: 315, w: 248, d: 46, art: 'counter' },
    { x: 134, y: 459, w: 66, d: 38, art: 'crate' },
    { x: 514, y: 479, w: 64, d: 55, art: 'crate' }
  ];
  const plans = {
    provisions: { keeper: 'Mira', rug: '#426c57', trim: '#a9bc79', floor: '#80533e', wall: '#d1aa77',
      props: stock },
    forge: { keeper: 'Smith Rowan', rug: '#884938', trim: '#e2a761', floor: '#5c5054', wall: '#927970',
      props: [
        { x: 177, y: 187, w: 145, d: 78, art: 'hearth' },
        { x: 475, y: 175, w: 134, d: 44, art: 'shelf' },
        { x: 320, y: 315, w: 248, d: 46, art: 'counter' },
        { x: 152, y: 441, w: 88, d: 52, art: 'anvil' },
        { x: 511, y: 483, w: 58, d: 50, art: 'crate' }
      ] },
    lodge: { keeper: 'Scout Iona', rug: '#365e71', trim: '#a0c1cc', floor: '#785542', wall: '#c8af91',
      props: [
        { x: 176, y: 173, w: 143, d: 52, art: 'shelf' },
        { x: 468, y: 173, w: 133, d: 58, art: 'hearth' },
        { x: 320, y: 315, w: 224, d: 50, art: 'mapTable' },
        { x: 133, y: 423, w: 76, d: 53, art: 'crate' },
        { x: 511, y: 469, w: 66, d: 52, art: 'crate' }
      ] }
  };

  const cityPlans = {
    shop: { ...plans.provisions, sprite: 'orchard-keeper' },
    broker: { ...plans.lodge, rug: '#484271', trim: '#efc975', sprite: 'veteran-duelist',
      props: [stock[0], stock[1], plans.lodge.props[2], { x: 156, y: 445, w: 104, d: 56, art: 'hearth' }] },
    trader: { ...plans.provisions, rug: '#823e35', trim: '#f6b66e', sprite: 'ferry-captain',
      props: [stock[0], stock[2], stock[3], stock[4], { x: 479, y: 186, w: 74, d: 60, art: 'crate' },
        { x: 405, y: 207, w: 64, d: 52, art: 'crate' }] },
    home: { ...plans.lodge, rug: '#864b44', trim: '#efb873', sprite: 'hill-shepherd',
      props: [plans.forge.props[0], stock[1], { x: 320, y: 314, w: 104, d: 48, art: 'teaTable' },
        { x: 491, y: 414, w: 88, d: 142, art: 'bed' },
        { x: 154, y: 430, w: 92, d: 54, art: 'crate' }] }
  };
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
      spawn: [cave.exit[0], cave.exit[1] - 70], roads: [], props: [],
      // A trainer may leap out when the player first reaches the middle chamber, until that cave's raider is beaten
      ambush: (run.ambushCleared || []).includes(id) ? null : { x: cave.chambers[1][0], y: cave.chambers[1][1], r: 95 },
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

  function room(run) {
    const id = run.interior;
    const village = villages.find(entry => entry.id === id);
    if (village) return villageRoom(run, village);
    if (doors[id] && doors[id].cave) return caveRoom(run);
    const local = (run.rooms || []).find(entry => entry.id === id && entry.kind);
    const home = local?.kind === 'home';
    const theme = local ? { ...cityPlans[local.kind], keeper: local.keeper, kind: local.kind } : plans[id];
    if (!theme) return null;
    return {
      id, name: local?.name || doors[id].name, palette: 'city', indoor: true, theme, width: 640, height: 620,
      spawn: [320, 500], roads: [], props: theme.props,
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

  function ground(ctx, theme) {
    fill(ctx, '#28202a', 52, 109, 536, 495);
    fill(ctx, theme.floor, 62, 114, 516, 472);
    for (let y = 117, row = 0; y < 585; y += 27, row++) {
      fill(ctx, '#251e2b55', 65, y + 24, 510, 3);
      for (let x = 71 + row % 3 * 28; x < 557; x += 84) {
        fill(ctx, '#2a202749', x, y, 3, 24);
        fill(ctx, '#f9d3a523', x + 6, y + 3, 47, 3);
        fill(ctx, '#36283129', x + 14, y + 14, 29, 3);
      }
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

  function shell(ctx, theme, xAt, yAt) {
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
      [xAt(x, 114), y - 57], [xAt(x, 564), yAt(564) - end],
      [xAt(x, 564), yAt(564)], [xAt(x, 114), y]
    ]);
    side(62, 15);
    side(578, 15);
    polygon(ctx, '#d2a56c', [[left, y - 57], [left + 5, y - 57],
      [xAt(62, 564) + 5, yAt(564) - 15], [xAt(62, 564), yAt(564) - 15]]);
    polygon(ctx, '#d2a56c', [[right - 5, y - 57], [right, y - 57],
      [xAt(578, 564), yAt(564) - 15], [xAt(578, 564) - 5, yAt(564) - 15]]);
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
    if (obj.art === 'shelf') {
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

  window.CampaignRooms = { doors, villages, room, ground, shell, prop, accents, caveLayout, roomKnights, knightExit };
})();
