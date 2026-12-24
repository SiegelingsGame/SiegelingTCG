// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright. An argument runs matching checks only.
// The one camera between the world, a regional page and a local map: no jump, turned round part-way, usable from the first frame,
// true after the phone is turned, a fade under reduced motion, and what each move costs a frame.
const assert = require('node:assert/strict');
const { makeRun, walk, runAll, lands, LEFT, GO } = require('./campaign-local-map-check.cjs');

const SIZES = [[390, 844], [320, 568], [844, 390], [1920, 1080]];
/** The animation clock by hand: __step(ms) runs that many 16ms frames, so a move can be looked at anywhere along its way. */
const clock = p => p.evaluate(() => {
  let q = [], now = performance.now(); const real = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = f => { q.push(f); return q.length; }; window.cancelAnimationFrame = () => {};
  window.__step = ms => { for (let k = 0; k < ms; k += 16) { now += 16; const n = q; q = []; n.forEach(f => f(now)); } };
  window.__free = () => { window.requestAnimationFrame = real; q.forEach(f => real(f)); q = []; };
});
/** The picture, as numbers: each leaf's corner, scale and opacity, and the thing being carried. */
const pose = p => p.evaluate(() => {
  const out = {}; [['region', '.crm'], ['local', '.clm'], ['carry', '.cmc-carry']].forEach(([k, s]) => { const e = [...document.querySelectorAll('.cpm-sheet > ' + s)].filter(x => !x.hidden).pop(); if (!e) return;
    const r = e.getBoundingClientRect(); out[k] = [r.left, r.top, r.width].map(v => Math.round(v * 10) / 10).concat(+getComputedStyle(e).opacity); });
  out.t = CampaignMapCamera.at(); out.p = CampaignRegionMap.at(); out.open = [CampaignRegionMap.isOpen() && !CampaignRegionMap.leaving(), CampaignLocalMap.isOpen()]; return out;
});
const flank = p => p.evaluate(() => [...document.querySelectorAll('.cm-walk-dock .sn-flank')].filter(f => f.getClientRects().length).map(f => f.querySelector('span').textContent));
const settle = p => p.evaluate(() => __step(1600));
const clean = p => p.evaluate(() => ({ carry: document.querySelectorAll('.cmc-carry').length, styled: [...document.querySelectorAll('.cpm-sheet > .crm, .cpm-sheet > .clm')].filter(e => e.style.transform || e.style.opacity).length, spare: Math.max(0, document.querySelectorAll('.cpm-sheet > .clm').length - 1), moving: CampaignMapCamera.moving() || CampaignRegionMap.moving() }));
const REST = { carry: 0, styled: 0, spare: 0, moving: false };

const checks = {
  async 'the way back is the way in, and both can be turned round anywhere'(b) {
    for (const size of SIZES) {
      const t = await walk(b, makeRun({ area: 'sanctuary', maps: lands }), { size, motion: 'no-preference' }), p = t.page, at = size.join('x') + ': ';
      await t.world(); await p.waitForTimeout(500); await clock(p);
      // world to region, back at a third of the way, in again, and through
      await p.evaluate(() => document.querySelector('[data-place=fire]').click());
      let last = 0, seen = [];
      const run = async (n, sign, get, most) => { for (let i = 0; i < n; i++) { await p.evaluate(() => __step(16)); const v = await get(); if (v === null) break; assert.ok((v - last) * sign >= -1e-6, at + 'it goes the way it was told: ' + last + ' to ' + v); assert.ok(Math.abs(v - last) <= most, at + 'no jump: ' + last + ' to ' + v); last = v; } };
      const region = async () => { const q = await pose(p); return q.p; };
      await run(26, 1, region, .06); assert.ok(last > .2 && last < .95, at + 'part-way: ' + last);
      await p.evaluate(() => CampaignPaperMap.back()); assert.deepEqual((await pose(p)).open, [false, false]); assert.ok(Math.abs(await region() - last) < 1e-9, at + 'Back does not move the picture by itself');
      assert.equal(await p.textContent('#cpmTitle'), 'World Map');
      await run(6, -1, region, .06); const mid = last; assert.ok(mid > 0);
      await p.evaluate(() => document.querySelector('[data-place=fire]').click()); assert.ok(Math.abs(await region() - mid) < 1e-9, at + 'nor does going in again');
      assert.equal(await p.textContent('#cpmTitle'), 'Emberfall');
      await run(6, 1, region, .06); await settle(p); assert.deepEqual(await clean(p), REST, at);
      // region to local: every pose on the way out is one from the way in
      const box = await p.evaluate(() => { const c = document.querySelector('.crm-spot[data-spot=shop]'); c.click(); __step(700); return CampaignRegionMap.place('shop'); });
      await p.evaluate(() => CampaignPaperMap.act());
      const poses = []; let dark = 0;
      for (let i = 0; i < 60; i++) { await p.evaluate(() => __step(16)); const q = await pose(p); if (q.t === null) break; poses.push(q); dark = Math.max(dark, (1 - q.region[3]) * (1 - q.local[3])); }
      assert.ok(poses.length > 20, at + poses.length + ' frames in'); assert.ok(dark < .02, at + 'one page or the other always covers the table: ' + dark);
      assert.ok(poses.every(q => q.carry), at + 'what was tapped is carried all the way');
      poses.forEach((q, i) => { if (!i) return; const d = Math.hypot(q.carry[0] - poses[i - 1].carry[0], q.carry[1] - poses[i - 1].carry[1]); assert.ok(d < Math.max(...size) * .11, at + 'the shop moves without a jump: ' + d.toFixed(0) + ' px'); });
      const first = poses[0].carry; assert.ok(first[0] < box.x + size[0] && poses.length, at);
      const sheet = await p.evaluate(() => { const r = document.querySelector('.cpm-sheet').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
      poses.forEach(q => { const x = q.carry[0] + q.carry[2] / 2, y = q.carry[1] + 10; assert.ok(x > sheet[0] - 4 && x < sheet[2] + 4 && y > sheet[1] - 50 && y < sheet[3] + 4, at + 'and stays on the page: ' + [x, y]); });
      assert.deepEqual(await clean(p), REST, at);
      await p.evaluate(() => CampaignPaperMap.back());
      for (let i = 0; i < 9; i++) await p.evaluate(() => __step(16));
      let q = await pose(p); const near = poses.reduce((m, x) => Math.abs(x.t - q.t) < Math.abs(m.t - q.t) ? x : m);
      assert.ok(q.t > .1 && q.t < .9, at + q.t);
      ['region', 'local'].forEach(k => q[k].slice(0, 3).forEach((v, i) => assert.ok(Math.abs(v - near[k][i]) < 60 + Math.abs(near[k][2]) * .16, at + k + ' comes back the way it went: ' + q[k] + ' / ' + near[k])));
      // turned round again on the way out: straight back in, same map
      await p.evaluate(() => { window.__canvas = document.querySelector('.clm canvas'); CampaignPaperMap.act(); });
      const turned = await pose(p); assert.ok(Math.abs(turned.t - q.t) < 1e-9, at + 'turning round does not jump'); assert.deepEqual(turned.open, [true, true]);
      await settle(p); assert.deepEqual(await clean(p), REST, at); assert.ok(await p.evaluate(() => document.querySelector('.clm canvas') === __canvas), at + 'nothing was printed twice');
      await p.evaluate(() => { CampaignPaperMap.back(); __step(1600); CampaignPaperMap.back(); __step(1600); });
      q = await pose(p); assert.deepEqual(q.open, [false, false]); assert.equal(q.p, 0);
      await p.evaluate(() => __free()); await t.done();
    }
  },

  async 'controls work from the first frame, and quick fingers never strand a page'(b) {
    const t = await walk(b, makeRun({ area: 'sanctuary', maps: lands }), { motion: 'no-preference' }), p = t.page;
    await t.world(); await p.waitForTimeout(500); await clock(p);
    await p.evaluate(() => document.querySelector('[data-place=fire]').click());
    assert.deepEqual(await flank(p), ['Back', 'Show road'], 'before a single frame');
    await p.evaluate(() => { __step(160); document.querySelector('.crm-spot[data-spot=shop]').click(); });
    assert.equal(await p.textContent('.cpm-words h3'), 'Shop');
    await p.evaluate(() => CampaignPaperMap.act()); assert.deepEqual((await pose(p)).open, [true, true]);
    assert.equal((await flank(p))[0], 'Back');
    await p.evaluate(() => { __step(48); document.querySelector('.clm-spot[data-spot=broker]').click(); }); assert.match(await p.textContent('.cpm-words h3'), /Broker|Enna/);
    // Back, Back, Back as fast as they come: local, region, world, closed
    await p.evaluate(() => { CampaignPaperMap.back(); __step(32); CampaignPaperMap.back(); __step(32); }); assert.deepEqual((await pose(p)).open, [false, false]);
    assert.ok(await p.evaluate(() => CampaignPaperMap.isOpen())); assert.deepEqual(await flank(p).then(f => f[0]), 'Back');
    await p.evaluate(() => { CampaignPaperMap.back(); CampaignPaperMap.back(); }); assert.ok(!(await p.evaluate(() => CampaignPaperMap.isOpen())));
    await settle(p); assert.deepEqual(await clean(p), REST);
    // and another place chosen while one is still folding away
    await p.evaluate(() => { CampaignPaperMap.open(); __step(400); document.querySelector('[data-place=fire]').click(); __step(1500); CampaignPaperMap.back(); __step(64); document.querySelector('[data-place=ice]').click(); __step(1600); });
    assert.equal(await p.evaluate(() => CampaignRegionMap.id()), 'ice'); assert.equal(await p.textContent('#cpmTitle'), 'Frostveil'); assert.deepEqual(await clean(p), REST);
    // a hundred random taps, each followed by a few frames: whatever is open at the end is whole
    const lost = await p.evaluate(() => { let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, bad = [];
      for (let i = 0; i < 100; i++) { const r = rnd(), P = CampaignPaperMap; if (!P.isOpen()) P.open();
        if (r < .4) P.back(); else if (r < .7) { const l = [...document.querySelectorAll('.cpm-place, .crm-spot, .clm-spot')].filter(e => !e.disabled && !e.closest('[inert]') && e.getClientRects().length); if (l.length) l[Math.floor(rnd() * l.length)].click(); }
        else { const e = document.querySelectorAll('.cm-walk-dock .sn-flank')[1]; if (/map/i.test(P.flanks()?.right?.label || '')) P.act(); }
        __step(Math.floor(rnd() * 300)); }
      __step(3000); const P = CampaignPaperMap; if (P.isOpen()) { const shown = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && !e.closest('[inert]') && getComputedStyle(e).visibility !== 'hidden').length; if (!shown('.cpm-place') && !shown('.crm-spot') && !shown('.clm-scroll')) bad.push('nothing can be reached'); }
      return bad; });
    assert.deepEqual(lost, []); const end = await clean(p); assert.deepEqual([end.carry, end.styled, end.moving], [0, 0, false]);
    await p.evaluate(() => __free()); await t.done();
  },

  async 'the Wildlands map and a cave share the camera'(b) {
    const t = await walk(b, makeRun({ area: 'wildlands', maps: ['wildlands', 'cinder-maw'] }), { motion: 'no-preference', at: [3300, 2060] }), p = t.page;
    await t.world(); await p.waitForTimeout(500); await clock(p);
    await p.evaluate(() => { document.querySelector('[data-place=wildlands]').click(); __step(1600); CampaignPaperMap.act(); __step(2600); document.querySelector('.clm-spot[data-spot=cinder-maw]').click(); __step(600); CampaignPaperMap.act(); __step(160); });
    assert.equal(await p.evaluate(() => document.querySelectorAll('.cpm-sheet > .clm').length), 2, 'both maps are on the table');
    const a = await pose(p); await p.evaluate(() => CampaignPaperMap.back()); const c = await pose(p); assert.ok(Math.abs(a.t - c.t) < 1e-9); assert.equal(await p.evaluate(() => CampaignLocalMap.id()), 'wildlands');
    await p.evaluate(() => { __step(32); CampaignPaperMap.act(); }); assert.equal(await p.evaluate(() => CampaignLocalMap.id()), 'cinder-maw');
    await settle(p); assert.deepEqual(await clean(p), REST);
    await p.evaluate(() => { CampaignPaperMap.back(); __step(2600); }); assert.equal(await p.evaluate(() => CampaignLocalMap.id()), 'wildlands'); assert.deepEqual(await clean(p), REST);
    await p.evaluate(() => { CampaignPaperMap.back(); __step(1600); }); assert.deepEqual((await pose(p)).open, [true, false]);
    await p.evaluate(() => __free()); await t.done();
  },

  async 'the phone can be turned in the middle of any move'(b) {
    for (const [from, to] of [[[390, 844], [844, 390]], [[844, 390], [390, 844]], [[1920, 1080], [1024, 768]]]) {
      const t = await walk(b, makeRun({ area: 'sanctuary', maps: lands }), { size: from, motion: 'no-preference' }), p = t.page, turn = async s => { await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(150); };
      await t.world(); await p.waitForTimeout(500); await clock(p);
      const shot = async () => p.evaluate(() => { const c = document.querySelector('.cpm-sheet > .clm:not([hidden]) canvas') || document.querySelector('.crm canvas'), s = document.querySelector('.cpm-sheet'); return [c.style.width, c.style.height, s.clientWidth, s.clientHeight, [...document.querySelectorAll('.cpm-sheet > .clm:not([hidden]) .clm-spot, .crm:not([hidden]) .crm-spot')].map(e => e.dataset.spot + e.style.left + e.style.top).join()]; });
      await p.evaluate(() => { document.querySelector('[data-place=fire]').click(); __step(240); });
      const before = await pose(p); await turn(to); const after = await pose(p); assert.ok(Math.abs(after.p - before.p) < .1, 'it goes on from where it was: ' + before.p + ' ' + after.p);
      await settle(p); assert.deepEqual(await clean(p), REST); const region = await shot();
      await p.evaluate(() => { document.querySelector('.crm-spot[data-spot=shop]').click(); __step(600); CampaignPaperMap.act(); __step(320); }); const mid = await pose(p); assert.ok(mid.t > 0 && mid.t < 1); await turn(from); assert.ok(Math.abs((await pose(p)).t - mid.t) < .1);
      await settle(p); assert.deepEqual(await clean(p), REST); const local = await shot();
      // turned on the way back, too
      await p.evaluate(() => { CampaignPaperMap.back(); __step(96); }); await turn(to); await settle(p); assert.deepEqual(await clean(p), REST);
      assert.deepEqual(await shot(), region, 'the page is the one this size always has');
      await p.evaluate(() => { CampaignPaperMap.back(); __step(96); }); await turn(from); await settle(p);
      await p.evaluate(() => { document.querySelector('[data-place=fire]').click(); __step(1600); document.querySelector('.crm-spot[data-spot=shop]').click(); __step(600); CampaignPaperMap.act(); __step(2600); }); assert.deepEqual(await shot(), local);
      await p.evaluate(() => __free()); await t.done();
    }
  },

  async 'reduced motion: a short fade, nothing travels'(b) {
    const t = await walk(b, makeRun({ area: 'sanctuary', maps: lands }), { motion: 'reduce' }), p = t.page;
    await t.world();
    const look = () => p.evaluate(() => [...document.querySelectorAll('.cpm-sheet > .crm, .cpm-sheet > .clm')].filter(e => !e.hidden).flatMap(e => e.getAnimations().map(a => [e.className.split(' ')[0], a.effect.getTiming().duration, a.effect.getKeyframes().some(k => (k.transform && k.transform !== 'none') || (k.scale && k.scale !== 'none'))])));
    await p.evaluate(() => document.querySelector('[data-place=fire]').click()); assert.equal((await pose(p)).p, 1);
    let a = await look(); assert.ok(a.length === 1 && a[0][1] <= 200 && !a[0][2], JSON.stringify(a));
    await p.evaluate(() => { document.querySelector('.crm-spot[data-spot=shop]').click(); CampaignPaperMap.act(); }); a = (await look()).filter(x => x[0] === 'clm'); assert.ok(a.length === 1 && a[0][1] <= 200 && !a[0][2], JSON.stringify(a)); assert.equal((await pose(p)).t, null);
    await p.evaluate(() => { CampaignPaperMap.back(); CampaignPaperMap.back(); }); assert.deepEqual((await pose(p)).open, [false, false]); assert.deepEqual(await clean(p), REST);
    await t.done();
  },

  async 'what each move costs a frame'(b) {
    for (const [size, dpr] of [[[390, 844], 2], [[1920, 1080], 1]]) {
      const t = await walk(b, makeRun({ area: 'sanctuary', maps: lands.concat('wildlands', 'cinder-maw') }), { size, dpr, motion: 'no-preference' }), p = t.page;
      await p.evaluate(() => { const R = requestAnimationFrame.bind(window); window.__work = 0; window.requestAnimationFrame = f => R(n => { const a = performance.now(); f(n); __work = Math.max(__work, performance.now() - a); }); });
      await t.world(); await p.waitForTimeout(2200);   // the time it takes to look at a map
      const time = (name, act) => p.evaluate(([name, act]) => new Promise(done => { __work = 0; const gaps = []; let last = performance.now(), quiet = 0; const start = last, a = performance.now(); new Function(act)(); const tap = performance.now() - a;
        (function f(now) { gaps.push(performance.now() - last); last = performance.now(); quiet = CampaignMapCamera.moving() || CampaignRegionMap.moving() ? 0 : quiet + 1; if (quiet > 8) { gaps.sort((x, y) => x - y); done([name, Math.round(tap), Math.round(__work), Math.round(gaps[gaps.length >> 1]), Math.round(gaps[gaps.length - 1]), gaps.length, Math.round(last - start)]); } else setTimeout(() => requestAnimationFrame(f), 0); })(); }), [name, act]);
      const rows = [];
      for (const [n, a] of [['world to region', 'document.querySelector("[data-place=fire]").click()'], ['region to local', 'document.querySelector(".crm-spot[data-spot=shop]").click();CampaignPaperMap.act()'], ['local to region', 'CampaignPaperMap.back()'], ['region to world', 'CampaignPaperMap.back()'], ['world to Wildlands', 'document.querySelector("[data-place=wildlands]").click()'], ['Wildlands to its map', 'document.querySelector(".crm-spot[data-spot=caravan]").click();CampaignPaperMap.act()'],
        ['Wildlands to cave', 'document.querySelector(".clm-spot[data-spot=cinder-maw]").click();CampaignPaperMap.act()'], ['cave to Wildlands', 'CampaignPaperMap.back()']]) { rows.push(await time(n, a)); await p.waitForTimeout(700); }
      rows.forEach(r => console.log('    ' + size.join('x') + ' ' + r[0].padEnd(22) + `tap ${r[1]}ms, longest frame of script ${r[2]}ms, frames ${r[3]}ms typical ${r[4]}ms worst, ${r[6]}ms in all`));
      rows.forEach(r => assert.ok(r[1] <= 80, r[0] + ': the tap itself took ' + r[1] + 'ms')); rows.forEach(r => assert.ok(r[2] <= 50, r[0] + ': a frame of ' + r[2] + 'ms of script')); await t.done();
    }
  }
};
runAll(checks);
