// The walk must stay smooth: big cards are cut ahead of time and kept, shaders outlive a scene, sheets decode off the main
// thread, and the picture steps down only for a device that is really slow. Counts and rules, not stopwatch readings.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8080';

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const run = { token: 't', area: 'wildlands', phase: 'WORLD', playerName: 'Squire', gold: 1, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true },
    unlockedLandIds: ['ice'], ralliedLandIds: [], clearedRivalLandIds: ['fire', 'ice', 'wind', 'earth'], lands: [], wilds: { wildlands: [{ id: 'breezee', name: 'Breezee' }] }, currentLand: { name: 'x', id: 'wildlands' } };
  await page.addInitScript(() => {
    localStorage.setItem('sieglingsCampaignToken', 't');
    sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 't', area: 'wildlands', player: { x: 2500, y: 2500, facing: 'up', atlas: 1 }, at: Date.now() }));
  });
  await page.route('**/api/**', r => r.fulfill({ json: r.request().url().includes('/options') ? { starters: [] } : run }));
  await page.route('**/js/campaign-hd-map.js?*', async r => {
    const q = await r.fetch();
    await r.fulfill({ response: q, body: await q.text() + '\n;(()=>{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}})();' });
  });
  await page.goto(base + '/campaign.html', { waitUntil: 'domcontentloaded' });

  await page.waitForFunction(() => window.CampaignWorld3D);
  const ladder = await page.evaluate(() => {
    const run = (frame, walking = true) => {
      localStorage.removeItem('sieglingsWorldQuality');
      const q = new CampaignWorld3D.Quality(() => {});
      for (let i = 0; i < 2000; i++) q.watch(frame(i, q), walking);
      return q;
    };
    const pick = q => [q.pace, q.scale];
    const out = { fast: pick(run(() => 16.7)), stalls: pick(run(i => i % 20 ? 16.7 : 120)), still: pick(run(() => 90, false)), capped: pick(run(() => 33.3)), slow: run(() => 90).level, last: CampaignWorld3D.LADDER.length - 1 };
    out.kept = new CampaignWorld3D.Quality(() => {}).level;
    localStorage.removeItem('sieglingsWorldQuality');
    return out;
  });
  assert.deepEqual(ladder.fast, [15, 1], 'a fast phone keeps 60 and the full picture');
  assert.deepEqual(ladder.stalls, [15, 1], 'a stall now and then costs nothing');
  assert.deepEqual(ladder.still, [15, 1], 'standing still is not judged');
  assert.deepEqual(ladder.capped, [31, 1], 'a phone held at 30 keeps the full picture at an even 30');
  assert.equal(ladder.slow, ladder.last, 'a very slow phone goes to the lightest');
  assert.equal(ladder.kept, ladder.last, 'and starts there next time');
  console.log('passed the picture follows the device');

  await page.waitForFunction(() => window.__m?.active && window.__m.world3d?.ready, null, { timeout: 40000 });
  const walk = await page.evaluate(async () => {
    const m = window.__m, w = m.world3d, City = window.CampaignCity, tick = () => new Promise(r => requestAnimationFrame(r));
    const waiting = () => w.popups.filter(p => p.make).length, early = [];
    w.popups.forEach(p => {
      if (!p.make) return;
      const make = p.make, build = make.build;
      make.build = () => { early.push(!!p.ready); return build(); };
    });
    const before = waiting();
    for (let y = 2500; y > 900; y -= 8) { m.player.y = y; m.paint(); await tick(); }
    const frames = w.renderer.info.programs.length, kept = w.renderer.info.programs.filter(p => p.held).length;
    const again = City.prepare('face-ice', () => { throw new Error('cut twice'); }, 0);
    const pics = Object.values(w.imgTex).filter(t => t.image).map(t => t.image.constructor.name);
    return { before, after: waiting(), early, frames, kept, again, pics, ask: w.renderer.debug.checkShaderErrors };
  });
  assert.ok(walk.before > walk.after && walk.early.length, 'fronts are built on the way: ' + JSON.stringify(walk));
  assert.ok(walk.early.every(Boolean), 'every front was cut before it was wanted: ' + JSON.stringify(walk.early));
  assert.equal(walk.again, true, "Ice's front is kept, not cut again");
  assert.ok(walk.kept > 5, 'shaders are held for the next scene');
  assert.equal(walk.ask, false);
  assert.ok(walk.pics.length && walk.pics.every(n => n === 'ImageBitmap'), 'sheets are decoded off the main thread: ' + walk.pics);
  console.log('passed fronts, shaders and sheets are ready before Bob is');
  assert.deepEqual(errors, []);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
