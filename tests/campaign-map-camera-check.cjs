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

  async 'names, the Next flag, banners and Bob come and go with the page, both ways'(b) {
    for (const size of SIZES) {
      const run = makeRun({ area: 'sanctuary' }); run.lands.forEach(l => { if (['earth', 'light', 'fire'].includes(l.id)) l.rallied = l.rivalCleared = true; });
      const t = await walk(b, run, { size, motion: 'no-preference' }), p = t.page, at = size.join('x') + ': ';
      await p.evaluate(() => { const A = CampaignPaperMapArt.pieces, was = A.banner; window.__banners = []; A.banner = function (g) { __banners.push(g.globalAlpha); return was.apply(A, arguments); }; });
      await t.world(); await p.waitForTimeout(500); await clock(p);
      const look = () => p.evaluate(() => {
        const n = document.querySelector('.cpm-places'), o = e => e && !e.hidden ? +getComputedStyle(e).opacity : 0, c = document.querySelector('.cpm-stage'), L = CampaignPaperMapArt.layout(Math.floor(document.querySelector('.cpm-sheet').clientWidth), Math.floor(document.querySelector('.cpm-sheet').clientHeight)), q = L.at.sanctuary, d = c.width / L.w, z = CampaignPaperMapArt.sizeOf('sanctuary', L), h = Math.max(27 * L.u, z * .46);
        const px = c.getContext('2d').getImageData(Math.round((q.x + z * .43 - h * .12) * d), Math.round((q.y + z * .2 - h * .8) * d), Math.max(1, Math.round(h * .24 * d)), Math.max(1, Math.round(h * .6 * d))).data; let a = 0; for (let i = 3; i < px.length; i += 4) a += px[i];
        const f = document.querySelector('.cpm-next'); return { p: CampaignRegionMap.at(), names: o(n), next: f.closest('.cpm-places') && !f.hidden ? o(n) : -1, bob: getComputedStyle(c).visibility === 'hidden' ? 0 : a / (px.length / 4) / 255, banner: __banners.length ? __banners.splice(0) : [0] };
      });
      const still = await look(); assert.ok(still.names === 1 && still.bob > .5, at + JSON.stringify(still));
      const legs = async (press, n) => { const seen = []; await p.evaluate(press); seen.push(await look()); for (let i = 0; i < n; i++) { await p.evaluate(() => __step(16)); const q = await look(); seen.push(q); if (i > 3 && (q.p === 0 || q.p === 1)) break; } return seen; };
      const into = () => document.querySelector('[data-place=fire]').click(), out = () => CampaignPaperMap.back();
      const smooth = (seen, sign, name) => {
        ['names', 'bob'].forEach(k => { const full = k === 'bob' ? still.bob : 1; let part = 0; seen.forEach((q, i) => { const v = q[k] / full; if (v > .1 && v < .9) part++; if (i) assert.ok(Math.abs(v - seen[i - 1][k] / full) < .35 && (v - seen[i - 1][k] / full) * sign > -.08, at + name + ' ' + k + ' jumps: ' + seen.map(x => (x[k] / full).toFixed(2))); }); assert.ok(part >= 2, at + name + ': ' + k + ' never seen part-way: ' + seen.map(x => (x[k] / full).toFixed(2))); });
        assert.ok(seen.some(q => q.banner.some(a => a > .1 && a < .9)), at + name + ': banners never seen part-way'); assert.ok(seen.some(q => q.banner.length >= 3), at + 'the tapped realm keeps its banner while it fades');
      };
      smooth(await legs(into, 90), -1, 'in'); await settle(p); let q = await look(); assert.deepEqual([q.p, q.names], [1, 0]);
      smooth(await legs(out, 60), 1, 'back'); await settle(p); q = await look(); assert.deepEqual([q.p, q.names], [0, 1]);
      // Turned round part-way: they carry on from where they were.
      let half = await legs(into, 14); const a = half[half.length - 1]; half = await legs(out, 0); assert.ok(a.names < 1 && Math.abs(half[0].names - a.names) < .01 && Math.abs(half[0].bob - a.bob) < .05, at + 'turned round: ' + JSON.stringify([a, half[0]]));
      await settle(p); assert.equal((await look()).names, 1); assert.equal(await p.evaluate(() => document.querySelector('.cpm-places').style.opacity), ''); await p.evaluate(() => __free()); await t.done();
    }
  },

  async 'what slides across a page never shows a cut end or passes the page edge'(b) {
    for (const size of [[390, 844], [844, 390]]) {
      const run = makeRun({ area: 'sanctuary' }); run.ralliedLandIds = lands; run.lands.forEach(l => { l.rallied = true; });
      const t = await walk(b, run, { size, motion: 'no-preference' }), p = t.page; await t.world(); await p.waitForTimeout(500); await clock(p);
      const bad = await p.evaluate(ids => {
        const A = CampaignRegionMapArt, was = A.put, bad = {};
        // An end is cut when most of the part's height stops within two pixels of one upright line.
        const ends = art => { const W = art.canvas.width, H = art.canvas.height, D = art.canvas.getContext('2d').getImageData(0, 0, W, H).data, L = [], R = [];
          for (let y = 0; y < H; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (D[(y * W + x) * 4 + 3] > 150) { if (a < 0) a = x; b = x; } if (a >= 0) { L.push(a); R.push(b); } }
          const l = Math.min(...L), r = Math.max(...R); return { l, r, cutL: L.filter(x => x < l + 2).length > L.length * .5, cutR: R.filter(x => x > r - 2).length > R.length * .5 }; };
        A.put = function (g, art, c, d, up) {
          if (!(c.slide || c.fly || c.fan || c.pull || c.edge && !c.fold)) return was.apply(A, arguments);
          const M = CampaignRegionMap.plan(), s = M.sheet, m = g.getTransform(), id = CampaignRegionMap.id() + '/' + c.key, W = g.canvas.width, H = g.canvas.height, shot = () => g.getImageData(0, 0, W, H).data;
          const x0 = m.a * s.x + m.e - 2, x1 = m.a * (s.x + s.w) + m.e + 2, y0 = m.d * s.y + m.f - 2, y1 = m.d * (s.y + s.h) + m.f + 2, before = shot(), out = was.apply(A, arguments), after = shot(); let n = 0;
          for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (x < x0 || x > x1 || y < y0 || y > y1) { const i = (y * W + x) * 4; if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 1] - after[i + 1]) + Math.abs(before[i + 2] - after[i + 2]) > 60) n++; }
          if (n > 3) bad[id + ' passes the edge'] = Math.max(n, bad[id + ' passes the edge'] || 0);
          if (c.slide && c.edge && up > .02) { const e = art.ends = art.ends || ends(art), at = x => c.x + (x - art.ax) / d + (1 - up) * c.slide * 60, slack = 7 * M.u;
            if (e.cutL && at(e.l) > s.x + slack || e.cutR && at(e.r) < s.x + s.w - slack) bad[id + ' shows its end'] = 1; }
          return out;
        };
        ids.forEach(id => { document.querySelector('[data-place=' + id + ']').click(); for (let i = 0; i < 75; i++) __step(32); if (CampaignRegionMap.at() !== 1) bad[id + ' did not open'] = 1; CampaignPaperMap.back(); for (let i = 0; i < 25; i++) __step(32); }); return bad;
      }, ['water', 'shadow', 'ice', 'electric', 'metal', 'earth', 'fire', 'wind', 'light', 'undead']);
      assert.deepEqual(bad, {}, size.join('x')); await p.evaluate(() => __free()); await t.done();
    }
  },

  async 'controls work from the first frame, and quick fingers never strand a page'(b) {
    const t = await walk(b, makeRun({ area: 'sanctuary', maps: lands }), { motion: 'no-preference' }), p = t.page;
    await t.world(); await p.waitForTimeout(500); await clock(p);
    await p.evaluate(() => document.querySelector('[data-place=fire]').click());
    assert.deepEqual(await flank(p), ['World map', 'Show road'], 'before a single frame');
    await p.evaluate(() => { __step(160); document.querySelector('.crm-spot[data-spot=shop]').click(); });
    assert.equal(await p.textContent('.cpm-words h3'), 'Shop');
    await p.evaluate(() => CampaignPaperMap.act()); assert.deepEqual((await pose(p)).open, [true, true]);
    assert.equal((await flank(p))[0], 'Region map');
    await p.evaluate(() => { __step(48); document.querySelector('.clm-spot[data-spot=broker]').click(); }); assert.match(await p.textContent('.cpm-words h3'), /Broker|Enna/);
    // Back, Back, Back as fast as they come: local, region, world, closed
    await p.evaluate(() => { CampaignPaperMap.back(); __step(32); CampaignPaperMap.back(); __step(32); }); assert.deepEqual((await pose(p)).open, [false, false]);
    assert.ok(await p.evaluate(() => CampaignPaperMap.isOpen())); assert.deepEqual(await flank(p).then(f => f[0]), 'Menu');
    await p.evaluate(() => { CampaignPaperMap.back(); }); assert.ok(!(await p.evaluate(() => CampaignPaperMap.isOpen())));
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

  async 'the left flank names the size it goes to, the shield closes from any size, and both follow a move that is turned round'(b) {
    const t = await walk(b, makeRun({ area: 'fire', maps: lands }), { motion: 'no-preference', at: [1100, 2050] }), p = t.page, shield = () => p.evaluate(() => { const f = document.querySelector('.sn-fab'), i = f.querySelector('.sn-emblem'); return [f.getAttribute('aria-label'), getComputedStyle(i, '::after').clipPath !== 'none']; });
    const off = await shield(); assert.equal(off[1], false, 'the S while he walks'); await p.evaluate(() => { window.__left = () => document.querySelector('.cm-walk-dock [data-dock-left]').click(); });
    for (const size of ['world', 'region', 'local']) {
      await t.world(); assert.equal((await flank(p))[0], 'Menu'); assert.deepEqual(await shield(), ['Close map', true]);
      if (size !== 'world') { await t.region('fire'); assert.equal((await flank(p))[0], 'World map'); assert.deepEqual(await shield(), ['Close map', true]); }
      if (size === 'local') { await p.evaluate(() => CampaignPaperMap.act()); assert.equal((await flank(p))[0], 'Region map'); assert.deepEqual(await shield(), ['Close map', true]); }
      await p.click('.sn-fab'); assert.deepEqual([await p.evaluate(() => [CampaignPaperMap.isOpen(), __walk.active]), await shield()], [[false, true], off], 'one tap from the ' + size + ' map');
    }
    // straight from the corner map: up one size at a time, and off the map to the adventure
    await p.click('.cm-hud-mini'); assert.equal((await flank(p))[0], 'Region map'); await p.waitForFunction(() => !CampaignMapCamera.moving() && CampaignRegionMap.isOpen() && CampaignRegionMap.ready()); await clock(p);
    await p.evaluate(() => { CampaignPaperMap.back(); __step(96); }); assert.equal((await flank(p))[0], 'World map');
    await p.evaluate(() => { CampaignPaperMap.act(); __step(32); }); assert.equal((await flank(p))[0], 'Region map', 'turned round'); await settle(p);
    await p.evaluate(() => { CampaignPaperMap.back(); __step(1600); CampaignPaperMap.back(); __step(96); }); assert.equal((await flank(p))[0], 'Adventure');
    await p.evaluate(() => { document.querySelector('[data-place=fire]').click(); __step(32); }); assert.equal((await flank(p))[0], 'World map', 'turned round');
    await p.evaluate(() => { CampaignPaperMap.back(); __step(1600); CampaignPaperMap.back(); }); assert.equal(await p.evaluate(() => CampaignPaperMap.isOpen()), false);
    await p.evaluate(() => __free()); await t.done();
  },

  async 'the Wildlands map and a cave share the camera'(b) {
    const t = await walk(b, makeRun({ area: 'wildlands', maps: ['wildlands', 'cinder-maw'] }), { motion: 'no-preference', at: [3300, 2060] }), p = t.page;
    await t.world(); await p.waitForTimeout(500); await clock(p);
    await p.evaluate(() => { document.querySelector('[data-place=wildlands]').click(); __step(1600); CampaignPaperMap.act(); __step(2600); document.querySelector('.clm-spot[data-spot=cinder-maw]').click(); __step(600); CampaignPaperMap.act(); __step(160); });
    assert.equal(await p.evaluate(() => document.querySelectorAll('.cpm-sheet > .clm').length), 2, 'both maps are on the table');
    // A cave goes up a whole size, to its page with the cave chosen, even when turned round on the way in.
    for (let n = 0; n < 2; n++) {
      assert.equal((await flank(p))[0], 'Region map'); await p.evaluate(() => { CampaignPaperMap.back(); }); assert.equal((await flank(p))[0], 'World map');
      await settle(p); assert.deepEqual(await clean(p), REST); assert.deepEqual([(await pose(p)).open, await p.evaluate(() => CampaignRegionMap.chosen())], [[true, false], 'cinder-maw']);
      if (!n) await p.evaluate(() => { CampaignPaperMap.act(); __step(2600); });
    }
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
