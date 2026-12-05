/* Walkable rooms share the overworld's plane, collision coordinates and sprite depth sort. */
(function () {
  'use strict';

  const doors = {
    provisions: { x: 252, y: 642, name: 'Sunleaf Provisions' },
    forge: { x: 1186, y: 650, name: 'Ember & Anvil' },
    lodge: { x: 1151, y: 871, name: 'Scout Lodge' }
  };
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

  function room(run) {
    const id = run.interior;
    const theme = plans[id];
    if (!theme) return null;
    return {
      id, name: doors[id].name, palette: 'city', indoor: true, theme, width: 640, height: 620,
      spawn: [320, 500], roads: [], props: theme.props,
      actors: [
        { x: 320, y: 558, label: 'Leave ' + doors[id].name, act: 'leave-room', portal: true, entrance: true },
        { x: 320, y: 343, actorY: 253, label: 'Talk to ' + theme.keeper, act: 'room-keeper',
          roomId: id, keeper: true }
      ]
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

  window.CampaignRooms = { doors, room, ground, shell, prop, accents };
})();
