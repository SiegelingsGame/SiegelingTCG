// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright. An argument runs matching checks only.
// The corner map and the paper bar beside it, in both views: the local map's own knowledge, heading and goal, a tap that opens
// it, nothing drawn at rest, room at every size, and the Settings switch.
const assert = require('node:assert/strict');
const { makeRun, walk, runAll, core, LEFT, FAB } = require('./campaign-local-map-check.cjs');

const SIZES = [[390, 844], [375, 553], [320, 568], [844, 390], [667, 375], [1920, 1080]];
// No surprise raider in the caves while the map is being looked at.
const QUIET = () => { const r = Math.random; Math.random = () => .7 + r() * .29; };
const printed = t => t.page.waitForFunction(() => window.__walk && __walk.corner && __walk.corner.print && !__walk.corner.jobs.length && __walk.corner.at, null, { timeout: 60000 });
const start = async (b, run, o = {}) => { const t = await walk(b, run, { init: QUIET, ...o }); await printed(t); return t; };
const say = t => t.page.getAttribute('.cm-hud-mini', 'aria-label');
/** Set Bob down and let one frame pass. */
const put = (t, x, y, facing = 'down') => t.page.evaluate(([x, y, f]) => new Promise(done => { const w = __walk; w.player.x = x; w.player.y = y; w.player.facing = f; w.corner.looked = 0; w.step(0); w.paint(); requestAnimationFrame(() => done()); }), [x, y, facing]);
const hash = t => t.page.evaluate(() => { const c = document.querySelector('.cm-hud-mini canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 7; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2]) | 0; return h; });

const checks = {
  async 'it knows what the local map knows, and no more'(b) {
    for (const [area, interior, at] of [['fire', null, [1100, 2050]], ['sanctuary', null, [1040, 1720]], ['wildlands', null, [2500, 3400]], ['wildlands', 'hollow-gaze', [600, 700]]]) for (const owned of [false, true]) {
      const id = interior || area, t = await start(b, makeRun({ area, interior, maps: owned ? [id] : [], unlocked: core }), { at }), p = t.page;
      const r = await p.evaluate(owned => {
        const c = __walk.corner, M = c.M, V = c.print.V, g = c.print.page.getContext('2d'), d = V.dpr, blank = CampaignLocalMapArt.pocket(Object.assign({}, M, { spots: [], owned: false, look: () => [], ink: { any: false, w: M.ink.w, h: M.ink.h, has: () => false }, known: () => false }), V.s, d);
        blank.jobs.forEach(f => f());
        blank.lay(M.crop.x, M.crop.y, M.crop.x + M.crop.w, M.crop.y + M.crop.h);
        const b = blank.page.getContext('2d'), out = { spots: M.spots.map(s => s.key).sort(), told: [], shown: 0, tiles: 0 }, main = M.spots.filter(s => s.main);
        for (let z = 0; z < M.ink.h; z++) for (let x = 0; x < M.ink.w; x++) {
          let near = false; for (let a = -4; a <= 9 && !near; a++) for (let e = -4; e <= 4 && !near; e++) near = M.ink.has(x + e, z + a);   // a tall cutout may lean over blank paper
          const mx = (x + .5) * 40, my = (z + .5) * 40, X = Math.round((mx * V.s + V.ox) * d), Y = Math.round((my * V.s + V.oy) * d);
          if (X < 1 || Y < 1 || X >= V.w * d - 1 || Y >= V.h * d - 1 || near || main.some(s => Math.hypot(s.x - mx, s.y - my) < 460)) continue;
          out.tiles++; const p1 = g.getImageData(X, Y, 1, 1).data, p2 = b.getImageData(X, Y, 1, 1).data; if (Math.abs(p1[0] - p2[0]) + Math.abs(p1[1] - p2[1]) + Math.abs(p1[2] - p2[2]) > 6) out.shown++;
        }
        return out;
      }, owned);
      assert.ok(r.tiles > 40, id + ': enough blank paper to look at: ' + r.tiles);
      if (owned) assert.ok(r.shown > r.tiles * .5, id + ': a bought map is printed: ' + r.shown + ' of ' + r.tiles); else assert.equal(r.shown, 0, id + ': something shows on ground Bob has not seen');
      await p.click('.cm-hud-mini'); await p.waitForFunction(() => CampaignLocalMap.isOpen());
      assert.deepEqual(await p.evaluate(() => CampaignLocalMap.model().spots.filter(s => !/^near/.test(s.key)).map(s => s.key).sort()), r.spots, id);
      await t.done();
    }
  },

  async 'walking inks it, heading turns, and the goal is on it or points the way'(b) {
    for (const hd of [0, 1]) {
      const t = await start(b, makeRun({ area: 'wildlands', unlocked: core }), { hd, at: [2500, 3400] }), p = t.page;
      assert.equal(await say(t), 'Map of The Wildlands. Open the local map. Your next goal lies to the north-west.');
      const a = await p.evaluate(() => [CampaignWalked.stamp(), CampaignCornerMap.paints, __walk.corner.M.ink.any]); assert.ok(a[2]);
      await p.keyboard.down('ArrowUp'); await p.waitForFunction(n => CampaignWalked.stamp() > n + 2, a[0], { timeout: 60000 }); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(700);
      const c = await p.evaluate(() => { const k = __walk.corner, V = k.print.V, M = k.M, q = __walk.player; const x = Math.floor((q.x + M.pad.l) / 40), z = Math.floor((q.y + M.pad.t) / 40), g = k.print.page.getContext('2d').getImageData(Math.round(((x + .5) * 40 * V.s + V.ox) * V.dpr), Math.round(((z - 5.5) * 40 * V.s + V.oy) * V.dpr), 1, 1).data; return { has: M.ink.has(x, z - 6), px: [...g], paints: CampaignCornerMap.paints }; });
      assert.ok(c.has && Math.abs(c.px[0] - 0xef) + Math.abs(c.px[1] - 0xe0) + Math.abs(c.px[2] - 0xba) > 30, 'the new ground is printed: ' + JSON.stringify(c)); assert.ok(c.paints > a[1]);
      const seen = {}; for (const f of ['up', 'down', 'left', 'right']) { await put(t, 2500, 3000, f); seen[f] = await hash(t); } assert.equal(new Set(Object.values(seen)).size, 4, 'four headings');
      // toward Zephyr Reach, all along the way; then close enough to see its flag
      const gate = await p.evaluate(() => { const M = __walk.corner.M; return [M.goal.x - M.pad.l, M.goal.y - M.pad.t]; });
      await put(t, gate[0] + 900, gate[1]); assert.match(await say(t), /to the west\.$/); assert.equal(await p.evaluate(() => __walk.corner.edge), true);
      // Bob's heading is a blade; the way to the goal is the gold flag on a dark disc. Told apart without their colours: the disc round it is dark.
      const disc = await p.evaluate(() => { const c = __walk.corner, S = c.canvas.width / c.canvas.getBoundingClientRect().width, y = c.at[1], d = c.canvas.getContext('2d').getImageData(Math.round(3 * S), Math.round((y - 8) * S), Math.round(16 * S), Math.round(16 * S)); let dark = 0, gold = 0; for (let i = 0; i < d.data.length; i += 4) { const q = d.data; if (q[i] + q[i + 1] + q[i + 2] < 200) dark++; if (q[i] > 235 && q[i + 1] > 180 && q[i + 2] < 110) gold++; } return [dark, gold].map(n => n / (d.width * d.height)); });
      assert.ok(disc[0] > .4 && disc[1] > .06, 'a flag on a dark disc: ' + disc);
      await put(t, gate[0] + 260, gate[1] + 40); assert.equal(await p.evaluate(() => __walk.corner.edge), false, 'on the paper now');
      await t.done();
    }
    // the same goal from other places
    const from = async (run, at, want) => { const t = await start(b, makeRun({ unlocked: core, ...run }), { at }); assert.deepEqual(await t.page.evaluate(() => { const g = __walk.corner.M.goal; return g && g.key; }), want, JSON.stringify(run)); await t.done(); };
    { const t = await start(b, makeRun({ area: 'fire', unlocked: core })); assert.deepEqual(await t.page.evaluate(() => ['fire', 'ice', 'wind', 'wildlands', 'mossroot'].map(id => CampaignPaperMap.goalIn(__walk.run, id))), ['gate', null, null, 'wind', null], 'a gate he is not behind is no way anywhere'); await t.done(); }
    await from({ area: 'fire' }, [1100, 1000], 'gate'); await from({ area: 'sanctuary' }, [1040, 1540], 'gate'); await from({ area: 'wildlands', interior: 'cinder-maw' }, [600, 700], 'mouth');
    await from({ area: 'wind', ralliedLandIds: ['wind'], lands: makeRun({ unlocked: core }).lands.map(l => l.id === 'wind' ? { ...l, rallied: true } : l) }, [1100, 1000], 'temple');
  },

  async 'a tap opens the local map where Bob stands, and Back climbs out'(b) {
    for (const motion of ['reduce', 'no-preference']) for (const [area, interior, size, at] of [['fire', null, [390, 844], [1100, 1300]], ['wildlands', 'cinder-maw', [844, 390], [600, 700]], ['wildlands', null, [1920, 1080], [2500, 3400]]]) {
      const t = await start(b, makeRun({ area, interior, unlocked: core }), { motion, size, at }), p = t.page, title = () => p.textContent('#cpmTitle'), name = await p.textContent('.cm-road-hud strong');
      await p.click('.cm-hud-mini'); assert.deepEqual(await p.evaluate(() => [CampaignPaperMap.isOpen(), CampaignLocalMap.isOpen(), CampaignLocalMap.id()]), [true, true, interior || area]);
      assert.equal(await title(), name);
      if (motion !== 'reduce') assert.ok(await p.evaluate(() => CampaignMapCamera.moving()), 'it grows out of the corner');
      await p.waitForFunction(() => !CampaignMapCamera.moving() && CampaignRegionMap.isOpen() && CampaignRegionMap.ready(), null, { timeout: 20000 });
      const bob = await p.evaluate(() => { const V = CampaignLocalMap.view(), M = CampaignLocalMap.model(), s = document.querySelector('.clm-scroll'), r = s.getBoundingClientRect(); return [M.bob.x * V.s + V.ox - s.scrollLeft, M.bob.y * V.s + V.oy - s.scrollTop, r.width, r.height]; });
      assert.ok(bob[0] > 0 && bob[1] > 0 && bob[0] < bob[2] && bob[1] < bob[3], 'Bob is in view: ' + bob);
      await p.click(LEFT); await p.waitForFunction(() => !CampaignLocalMap.there() && !CampaignRegionMap.moving()); assert.deepEqual(await p.evaluate(() => [CampaignRegionMap.isOpen(), CampaignRegionMap.id()]), [true, area]);
      await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen()); assert.equal(await title(), 'World Map');
      assert.ok(await p.evaluate(() => { const c = document.querySelector('.cpm-sheet > canvas'), d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; return d[3] > 200 && document.querySelectorAll('.cpm-place').length === 14; }), 'the world is drawn');
      await p.click(LEFT); await p.waitForFunction(() => !CampaignPaperMap.isOpen()); await p.waitForFunction(() => __walk.active);
      assert.ok(await p.evaluate(() => document.activeElement.classList.contains('cm-hud-mini')), 'focus comes back to the corner map');
      // straight back through it before it has settled
      await p.evaluate(() => { document.querySelector('.cm-hud-mini').click(); CampaignPaperMap.back(); }); await p.waitForFunction(() => !CampaignMapCamera.moving() && !CampaignLocalMap.there());
      assert.deepEqual(await p.evaluate(() => [CampaignRegionMap.isOpen(), document.querySelectorAll('.cmc-carry').length]), [true, 0]);
      await t.done();
    }
  },

  async 'it draws only when something has moved'(b) {
    for (const hd of [0, 1]) for (const [area, interior, at] of [['fire', null, [1100, 1300]], ['wildlands', 'cinder-maw', [600, 700]]]) {
      const run = makeRun({ area, interior, wilds: {}, unlocked: core }), t = await start(b, run, { hd, at }), p = t.page; await p.waitForTimeout(800);
      const rest = await p.evaluate(() => new Promise(done => { const a = CampaignCornerMap.paints; let lay = 0; const pr = __walk.corner.print, was = pr.lay; pr.lay = function () { lay++; return was.apply(this, arguments); }; setTimeout(() => done([CampaignCornerMap.paints - a, lay, !!__walk.corner.frame]), 2000); }));
      assert.deepEqual(rest, [0, 0, false], (hd ? '3D ' : 'flat ') + (interior || area) + ' at rest');
      // walking over ground he knows copies the print and never prints
      const steps = await p.evaluate(() => { const c = __walk.corner, w = __walk, n = CampaignCornerMap.paints, x = w.player.x; let lay = 0; const was = c.print.lay; c.print.lay = function () { lay++; return was.apply(this, arguments); }; const ms = [];
        for (let i = 0; i < 60; i++) { w.player.x = x + 30 * Math.sin(i / 4); const a = performance.now(); c.update(); ms.push(performance.now() - a); } w.player.x = x; ms.sort((a, b) => a - b); return { paints: CampaignCornerMap.paints - n, lay, mid: ms[30], most: ms[59] }; });
      console.log(`    ${hd ? '3D  ' : 'flat'} ${interior || area}: at rest 0 redraws in 2 s; 60 steps ${steps.paints} redraws, ${steps.mid.toFixed(2)}ms typical, ${steps.most.toFixed(1)}ms most`);
      assert.ok(steps.lay === 0 && steps.paints > 5 && steps.paints < 60 && steps.mid < 6, JSON.stringify(steps));
      // the same place with a run that says nothing new keeps its print
      assert.ok(await p.evaluate(() => { const c = __walk.corner, was = c.print; __walk.run = JSON.parse(JSON.stringify(__walk.run)); c.update(); return c.print === was && !c.jobs.length; }), 'printed again for nothing');
      await t.done();
    }
    // how long the printing and the inking take, for the two largest places, on the sharpest phone
    const t = await start(b, makeRun({ area: 'wildlands', unlocked: core }), { dpr: 3, at: [2500, 3400] });
    const cost = await t.page.evaluate(async () => { const c = __walk.corner, out = {}, wait = () => new Promise(r => setTimeout(r, 0));
      for (const id of ['wildlands', 'sanctuary']) { const made = [], B = CampaignPaperMapArt, own = B.canvas; B.canvas = function () { const c = own.apply(this, arguments); made.push(c); return c; }; const M = CampaignLocalMapArt.model({ ...__walk.run, area: id }, id, { flat: false }), P = CampaignLocalMapArt.pocket(M, .1, 2); let most = 0; const shut = () => made.slice(0, 3).forEach(c => c.getContext('2d').getImageData(0, 0, 1, 1));   // or the paint is only promised
         for (const j of P.jobs) { const a = performance.now(); j(); shut(); most = Math.max(most, performance.now() - a); await wait(); }
        P.lay(M.crop.x, M.crop.y, M.crop.x + M.crop.w, M.crop.y + M.crop.h); const x = M.W / 2, y = M.H / 2, l = []; for (let i = 0; i < 9; i++) { const a = performance.now(); P.lay(x - 360, y - 360, x + 360, y + 360); shut(); l.push(performance.now() - a); } l.sort((a, b) => a - b); out[id] = [most, l[4], P.V.w, P.V.h]; P.free(); B.canvas = own; } return out; });
    Object.entries(cost).forEach(([k, v]) => { console.log(`    ${k}: longest printing step ${v[0].toFixed(0)}ms, inking one step ${v[1].toFixed(1)}ms, print ${v[2]}x${v[3]}`); assert.ok(v[0] < 50 && v[1] < 30, k + ' ' + v); });
    await t.done();
  },

  async 'rooms and hamlets have none, a changed run is read again, and the switch hides it'(b) {
    const t = await start(b, makeRun({ area: 'fire', unlocked: core, maps: [] }), { at: [1100, 1300] }), p = t.page, shown = () => p.isVisible('.cm-hud-mini');
    const go = over => p.evaluate(over => { const w = __walk; w.load(w.root.parentNode, { ...w.run, ...over }, null, null, { showBanner: false }); w.paint(); }, over);
    assert.ok(await shown());
    const was = await hash(t); await go({ maps: ['fire'] }); await printed(t); await p.waitForTimeout(200); assert.notEqual(await hash(t), was, 'the map he has just bought shows here too');
    for (const interior of ['pinecrest', 'v-windrow', 'fire-shop'].concat(await p.evaluate(() => CampaignRooms.villages.map(v => v.id)))) {
      const known = await p.evaluate(id => !!CampaignRooms.doors[id], interior); if (!known) continue; await go({ area: 'wildlands', interior }); assert.ok(!(await shown()), interior); assert.ok(!(await p.evaluate(() => __walk.root.classList.contains('has-corner'))));
    }
    await go({ area: 'wildlands', interior: 'mossroot' }); await printed(t); assert.ok(await shown()); assert.match(await say(t), /Mossroot/);
    await go({ area: 'fire', interior: null }); await printed(t); assert.match(await say(t), /^Map of Emberfall/);
    // Settings, by hand, and what the villagers say of it
    await p.click(FAB); await p.evaluate(() => { const l = [...document.querySelectorAll('.cm-fan-btn')].find(e => /setting/i.test(e.textContent)); if (l) l.click(); }); await p.waitForSelector('[data-minimap]');
    const wide = await p.evaluate(() => document.querySelector('.cm-hud-top').getBoundingClientRect().width);
    await p.click('[data-minimap]'); assert.ok(!(await p.evaluate(() => document.querySelector('.cm-hud-mini').getClientRects().length))); assert.ok(await p.evaluate(() => document.querySelector('.cm-hud-top').getBoundingClientRect().width) > wide + 80, 'the bar takes the room');
    const n = await p.evaluate(() => CampaignCornerMap.paints); await put(t, 900, 1300); await put(t, 1100, 1100); assert.equal(await p.evaluate(() => CampaignCornerMap.paints), n, 'hidden, it costs nothing');
    await p.click('[data-minimap]'); await put(t, 1100, 1200); await p.waitForTimeout(200); assert.ok(await p.evaluate(() => CampaignCornerMap.paints) > n);
    await t.done();
  },

  async 'keyboard: reached by Tab, opened by Enter, and the arrows still walk'(b) {
    const t = await start(b, makeRun({ area: 'fire', unlocked: core }), { size: [1920, 1080], at: [1100, 1300] }), p = t.page;
    await p.evaluate(() => document.activeElement.blur()); let on = false;
    for (let i = 0; i < 25 && !on; i++) { await p.keyboard.press('Tab'); on = await p.evaluate(() => document.activeElement.classList.contains('cm-hud-mini')); }
    assert.ok(on, 'Tab never reaches it');
    const y = await p.evaluate(() => __walk.player.y); await p.keyboard.down('ArrowUp'); await p.waitForFunction(y => __walk.player.y < y - 20, y); await p.keyboard.up('ArrowUp');
    await p.keyboard.press('Enter'); assert.ok(await p.evaluate(() => CampaignLocalMap.isOpen() && document.activeElement.classList.contains('clm-spot')), 'on a named spot');
    assert.equal(await p.evaluate(() => document.querySelector('.cm-hud-mini').tagName + document.querySelector('.cm-hud-mini canvas').getAttribute('aria-hidden')), 'BUTTONtrue');
    await t.done();
  },

  async 'the bar and the map have room at every size, and a notch is kept clear'(b) {
    const t = await start(b, makeRun({ area: 'wildlands', gold: 12345, siegeSquad: ['sundile', 'sundile', 'sundile'], rosterCards: [{ id: 'sundile', name: 'Sundile', element: 'FIRE', health: 34 }], unlocked: core }), { at: [2500, 3400] }), p = t.page;
    for (const size of SIZES) for (const name of ['Emberfall', 'The Wildlands', 'Sanctuary City', 'Whisper Hollow']) {
      await p.setViewportSize({ width: size[0], height: size[1] }); await p.waitForTimeout(120);
      const r = await p.evaluate(name => { const q = s => document.querySelector(s).getBoundingClientRect(), h = document.querySelector('.cm-road-hud strong'); h.textContent = name; const m = q('.cm-hud-mini'), bar = q('.cm-road-hud'), top = q('.cm-hud-top'), gold = q('.cm-road-hud span'), n = h.getBoundingClientRect(), cards = [...document.querySelectorAll('.cm-hud-card')].map(e => e.getBoundingClientRect());
        return { m: [m.width, m.height], in: m.right <= innerWidth && bar.left >= 0, clear: bar.right <= m.left && top.right <= m.left && cards.every(c => c.right <= m.left || c.top >= m.bottom), cut: h.scrollWidth > h.clientWidth, crossed: !(n.right <= gold.left + 1 || n.bottom <= gold.top + 1), scroll: [Math.max(0, document.documentElement.scrollHeight - innerHeight), Math.max(0, document.documentElement.scrollWidth - innerWidth)] }; }, name);
      assert.deepEqual(r, { m: [104, 104], in: true, clear: true, cut: false, crossed: false, scroll: [0, 0] }, size + ' ' + name);
    }
    const notch = await p.evaluate(() => { document.documentElement.style.setProperty('--sn-sat', '47px'); const r = [document.querySelector('.cm-hud-mini'), document.querySelector('.cm-road-hud')].map(e => e.getBoundingClientRect().top); document.documentElement.style.removeProperty('--sn-sat'); return r; });
    assert.ok(notch.every(y => y >= 47), 'below the notch: ' + notch);
    const ratio = await p.evaluate(() => { const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, c = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05), s = e => getComputedStyle(document.querySelector(e)); return [c(lum(s('.cm-road-hud strong').color), lum(s('.cm-road-hud').backgroundColor)), c(lum(s('.cm-road-hud span').color), lum(s('.cm-road-hud span').backgroundColor))]; });
    assert.ok(ratio.every(x => x > 7), 'contrast ' + ratio); await t.done();
  }
};
runAll(checks);
