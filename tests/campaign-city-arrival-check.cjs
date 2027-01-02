// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// A city is entered from beside any of its walls with the right flank, and the arrival scene covers the load. The API is mocked.
// Argument: part of a case name. SCREEN_DIR saves pictures.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const REALMS = ['ice', 'wind', 'fire', 'earth', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];

async function wilds(b, opts) {
  const c = await b.newContext({ viewport: opts.size || { width: 390, height: 844 }, reducedMotion: opts.calm ? 'reduce' : 'no-preference' }), p = await c.newPage();
  p.errors = []; p.api = { wait: 0, fail: false };
  p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) p.errors.push(e.message); });
  let run = { token: 'arrive', area: 'wildlands', interior: null, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true },
    unlockedLandIds: REALMS, ralliedLandIds: [], clearedRivalLandIds: REALMS.slice(0, 4), lands: [], wilds: { wildlands: [], cave: [] } };
  await p.addInitScript(() => {
    localStorage.setItem('sieglingsCampaignToken', 'arrive');
    sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'arrive', area: 'wildlands', player: { x: 2500, y: 2100 }, at: Date.now() }));   // back from a battle: no title screen
  });
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/api/**', async r => {
    const url = r.request().url(), body = r.request().postDataJSON?.() || {};
    if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
    if (url.endsWith('/area') || /enter-land/.test(url)) {
      await new Promise(f => setTimeout(f, p.api.wait));
      if (p.api.fail) return r.fulfill({ status: 500, json: { error: 'The gate is stuck.' } });
      const area = body.area || body.landId; run = { ...run, area, phase: REALMS.includes(area) ? 'LAND' : 'WORLD', currentLand: REALMS.includes(area) ? { name: area, templeName: 'Temple', templeNext: 'SIEGE' } : null };
    }
    return r.fulfill({ json: run });
  });
  await p.goto(origin + '/campaign.html' + (opts.flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  await active(p, 'wildlands');
  return p;
}
const active = (p, id) => p.waitForFunction(id => window.__m?.active && __m.area?.id === id && (!__m.hd || __m.world3d.ready), id, { timeout: 60000 });
/** Bob beside a city: on `side` of its walls, `gap` px off. */
const beside = (p, act, land, side, gap) => p.evaluate(([act, land, side, gap]) => {
  const a = __m.area.actors.find(q => q.act === act && (!land || q.landId === land)), at = { front: [a.x, a.y + 5 + gap], left: [a.x - 360 - gap, a.y - 150], right: [a.x + 360 + gap, a.y - 150], back: [a.x + 200, a.y - 300 - gap], wing: [a.x - 320, a.y + 5 + gap], north: [a.x + 300, a.y - 5 - gap] }[side];
  __m.path = null; __m.area.sentries = null; __m.player.x = at[0]; __m.player.y = at[1]; __m.step(0.001); __m.invalidate();
  return { near: __m.near && __m.near.act, land: __m.near && __m.near.landId, flank: document.querySelector('[data-act-label]')?.textContent };
}, [act, land, side, gap]);
const press = p => p.locator('[data-act-label]').first().click();
const scene = p => p.evaluate(() => { const e = document.querySelector('.ca-scene:not(.is-over)'); return e && { city: e.dataset.city, moments: e.querySelectorAll('.ca-lines p').length, title: e.querySelector('.ca-title b').textContent }; });

const cases = {
  async 'the flank offers a city from every side'(b) {
    for (const flat of [true, false]) {
      const p = await wilds(b, { flat });
      for (const [land, name] of [['fire', 'Emberfall'], ['earth', 'Rootwild'], ['wind', 'Zephyr Reach'], ['ice', 'Frostveil']]) {
        for (const side of land === 'ice' ? ['front', 'left', 'right', 'wing'] : ['front', 'left', 'right', 'back', 'wing']) {
          const r = await beside(p, 'travel', land, side, 60), tag = [flat ? 'flat' : '3D', land, side, JSON.stringify(r)].join(' ');
          assert.equal(r.near, 'travel', tag); assert.equal(r.land, land, tag); assert.equal(r.flank, 'Enter ' + name, tag);
        }
        assert.notEqual((await beside(p, 'travel', land, 'left', 180)).near, 'travel', land + ' offered from too far');
      }
      assert.equal((await beside(p, 'exit', null, 'north', 60)).flank, 'Enter Sanctuary City');
      assert.deepEqual(p.errors, []); await p.close();
    }
  },
  async 'the scene covers the load, then the city is live'(b) {
    for (const flat of [true, false]) {
      const p = await wilds(b, { flat }); p.api.wait = 1500;
      await beside(p, 'travel', 'earth', 'left', 50); await press(p); await p.waitForTimeout(500);
      assert.deepEqual(await scene(p), { city: 'earth', moments: 3, title: 'Rootwild' });
      assert.equal(await p.evaluate(() => __m.active), false, 'Bob stands still meanwhile');
      await p.keyboard.press('ArrowUp');   // never reaches the map
      await p.click('.ca-skip'); await p.waitForTimeout(100);
      assert.equal(await p.isVisible('.ca-wait'), true, 'a skip before the city stands waits for it'); assert((await scene(p)) !== null);
      await active(p, 'earth'); await p.waitForTimeout(700);
      assert.equal(await p.locator('.ca-scene').count(), 0); assert.equal(await p.evaluate(() => __m.active), true);
      if (!flat) assert.equal(await p.evaluate(() => __m.hd), true);
      // Back out and in again: one moment, and another one the time after.
      const said = [];
      for (let i = 0; i < 2; i++) {
        await p.evaluate(() => { const g = __m.area.actors.find(a => a.act === 'woods'); __m.onInteract(g.act, g); }); await active(p, 'wildlands');
        await beside(p, 'travel', 'earth', 'right', 50); await press(p); await p.waitForTimeout(500);
        assert.equal((await scene(p)).moments, 1); said.push(await p.textContent('.ca-lines p'));
        await p.click('.ca-skip'); await active(p, 'earth'); await p.waitForTimeout(600);
      }
      assert.notEqual(said[0], said[1]); assert.deepEqual(p.errors, []); await p.close();
    }
  },
  async 'it plays to its own end, and a tap hurries it'(b) {
    const p = await wilds(b, { flat: true });
    await beside(p, 'exit', null, 'north', 50); await press(p); await p.waitForTimeout(600);
    assert.equal((await scene(p)).city, 'sanctuary');
    const t = await p.evaluate(() => CampaignCityArrival.current().time()); await p.mouse.click(195, 420); await p.waitForTimeout(150);
    const u = await p.evaluate(() => CampaignCityArrival.current().time()); assert(u > t + 1000, `tap ${t} -> ${u}`);
    assert.equal(await p.textContent('.ca-live'), await p.evaluate(() => CampaignCityArrival.lines('sanctuary')[0]));
    await active(p, 'sanctuary'); await p.waitForTimeout(600); assert.equal(await p.locator('.ca-scene').count(), 0);
    assert.deepEqual(p.errors, []); await p.close();
  },
  async 'a refused entry leaves Bob where he was'(b) {
    const p = await wilds(b, { flat: true }); p.api.fail = true; p.api.wait = 1500;
    await beside(p, 'travel', 'fire', 'right', 50); await press(p); await p.waitForTimeout(600); assert(await scene(p));
    await active(p, 'wildlands'); await p.waitForTimeout(600);
    assert.equal(await p.locator('.ca-scene').count(), 0); assert(await p.evaluate(() => Math.abs(__m.player.x - 4670 - 410) < 5));
    p.api.fail = false; await beside(p, 'travel', 'fire', 'right', 50); await press(p); await p.waitForTimeout(400); assert(await scene(p), 'and can try again');
    await p.close();
  },
  async 'every city at every size, still and moving'(b) {
    const sizes = [[320, 568], [390, 844], [844, 390], [768, 1024], [1920, 1080]], bad = [];
    const look = async (calm, width, height) => {
      const p = await b.newPage(); await p.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' });
      p.on('pageerror', e => bad.push(e.message)); p.on('response', r => { if (r.status() > 399) bad.push(r.url()); });
        await p.setViewportSize({ width, height });
        for (const id of ['sanctuary'].concat(REALMS)) {
          await p.goto(`${origin}/campaign-arrival-fixture.html?at=1&city=${id}`);
          const out = await p.evaluate(async () => {
            const res = []; await Promise.all([...document.images].map(i => i.decode().catch(() => 0)));
            for (let i = 0; i < scene.stops.length; i++) {
              scene.seek(scene.stops[i].at + 1700); await new Promise(r => setTimeout(r, 60));
              const W = innerWidth, box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
              const line = document.querySelectorAll('.ca-lines p')[i], m = document.querySelectorAll('.is-moment')[i], bits = [...m.querySelectorAll('.ca-bit')].filter(q => q.querySelector('img')).map(box);
              res.push({ line: box(line), shown: +getComputedStyle(line).opacity, skip: box(document.querySelector('.ca-skip')), on: +getComputedStyle(m).opacity, left: Math.min(...bits.map(q => q[0])), right: Math.max(...bits.map(q => q[2])), top: Math.min(...bits.map(q => q[1])), bottom: Math.max(...bits.map(q => q[3])), street: box(document.querySelector('.ca-street')), blank: [...document.images].filter(i => !i.naturalWidth).map(i => i.src), W, H: innerHeight, scroll: document.documentElement.scrollWidth });
            }
            return res;
          });
          out.forEach((q, i) => {
            const tag = `${id} ${i} ${width}x${height} ${calm} ${JSON.stringify(q)}`;
            assert(q.shown > 0.95 && q.on > 0.95, tag); assert(q.line[0] >= 8 && q.line[2] <= q.W - 8 && q.line[1] >= 4, tag);
            assert.deepEqual(q.blank, [], tag + ' pictures missing');
            assert(q.street[0] <= 0 && q.street[1] <= 0 && q.street[2] >= q.W && q.street[3] >= q.H, tag + ' street leaves a gap');
            assert(q.left >= -12 && q.right <= q.W + 12 && q.bottom <= q.H, tag + ' moment cut off'); assert(q.skip[3] - q.skip[1] >= 44 && q.scroll <= q.W, tag);
            assert(q.line[3] < q.top + 6, tag + ' words over faces'); assert(q.line[2] < q.skip[0] || q.line[1] >= q.skip[3], tag + ' words under Skip');
          });
        }
      await p.close();
    };
    await Promise.all(sizes.map(s => look(false, ...s)).concat(sizes.slice(1, 3).map(s => look(true, ...s))));
    assert.deepEqual(bad, []);
  }
};
(async () => {
  const b = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  await Promise.all(Object.keys(cases).filter(n => !process.argv[2] || n.includes(process.argv[2])).map(async n => { try { await cases[n](b); console.log('passed', n); } catch (e) { bad++; console.error('FAILED', n, e.message.slice(0, 700)); } }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
