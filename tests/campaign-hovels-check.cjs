// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Hovels: every one (and every cave) can be walked to from the south gate, stands clear of roads and other places, and
// inside both views agree on the floor; raiders spring on every arrival, a nest has its Siegelings, and the chest is in reach.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const CARDS = [{ id: 'sundile', name: 'Wild A' }, { id: 'zephlet', name: 'Wild B' }];

async function open(b, over, at, flat) {
  const errors = [], calls = [], p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errors.push(e.message); });
  let run = { token: 'hovels', area: 'wildlands', interior: null, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true }, lootedChests: [],
    unlockedLandIds: ['fire', 'ice', 'wind', 'earth'], ralliedLandIds: [], clearedRivalLandIds: ['fire', 'ice', 'wind', 'earth'], lands: [], ambushPointsBeaten: [], wilds: { wildlands: [], cave: CARDS }, currentLand: { name: 'Sanctuary', templeNext: 'SIEGE' }, ...over };
  await p.addInitScript(([area, at]) => {
    localStorage.setItem('sieglingsCampaignToken', 'hovels'); Math.random = () => 0.1;
    if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'hovels', area, player: { x: at[0], y: at[1], facing: 'up' }, at: Date.now() })); }
  }, [run.interior || run.area, at]);
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/siege?campaign=1', r => r.fulfill({ contentType: 'text/html', body: '<title>battle</title>' }));
  await p.route('**/api/**', r => {
    const url = r.request().url(), body = r.request().postDataJSON() || {};
    if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
    if (r.request().method() === 'POST') calls.push([url.split('/api/campaign/')[1], body]);
    if (url.endsWith('/room')) run = { ...run, interior: body.roomId };
    if (url.endsWith('/cave/loot')) run = { ...run, lootedChests: run.lootedChests.concat(body.chestId) };
    if (/(raider|wild)\/start$/.test(url)) run = { ...run, phase: 'WILD_BATTLE' };
    return r.fulfill({ json: run });
  });
  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
  return { p, errors, calls };
}

const cases = {
  async 'on the map: every door can be walked to and none crowds another'(b) {
    for (const flat of [true, false]) {
      const { p, errors } = await open(b, {}, [2500, 3000], flat);
      const r = await p.evaluate(() => {
        const m = __m, D = 12, W = m.area.width / D | 0, H = m.area.height / D | 0, seen = new Uint8Array(W * H), q = [[m.player.x / D | 0, m.player.y / D | 0]];
        for (let i = 0; i < q.length; i++) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = q[i][0] + a, y = q[i][1] + c; if (x < 0 || y < 0 || x >= W || y >= H || seen[y * W + x] || m.blocked(x * D, y * D)) continue; seen[y * W + x] = 1; q.push([x, y]); }
        const doors = m.area.actors.filter(a => a.act === 'enter-room'), seg = (x, y, a, c) => { const dx = c[0] - a[0], dy = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
        return doors.map(a => { let ok = 0; for (let dy = 0; dy <= 4; dy++) for (let dx = -2; dx <= 2; dx++) ok += seen[((a.y / D | 0) + dy) * W + (a.x / D | 0) + dx] || 0;
          const kind = CampaignRooms.doors[a.roomId];
          return { id: a.roomId, own: !!(kind.cave || kind.hovel), hovel: !!kind.hovel, ok, road: Math.min(...m.area.roads.flatMap(r => r.slice(1).map((c, i) => seg(a.x, a.y - 40, r[i], c)))),
            next: Math.min(...m.area.actors.filter(o => o !== a && o.act !== 'wild-foe').map(o => Math.hypot(o.x - a.x, o.y - a.y)), ...m.area.ambushes.map(o => Math.hypot(o.x - a.x, o.y - a.y) - o.r)) }; });
      });
      assert.equal(r.filter(q => q.hovel).length, 8); assert.equal(r.filter(q => q.own && !q.hovel).length, 10);
      r.forEach(q => assert.ok(q.ok >= 8, `${q.id} cannot be walked to (${flat ? 'flat' : '3D'}): ${q.ok}`));
      r.filter(q => q.hovel).forEach(q => assert.ok(q.road > 100 && q.next > 150, JSON.stringify(q)));
      assert.deepEqual(errors, []); await p.close();
    }
  },
  async 'inside: raiders spring each time, a nest does not, the chest opens'(b) {
    for (const flat of [true, false]) {
      let t = await open(b, { interior: 'trapper-hovel' }, [320, 520], flat);
      const n = await t.p.evaluate(() => { const m = __m, z = m.area.ambushes[0], was = m.onInteract; let n = 0; m.active = false; m.ambushArmed = {}; m.onInteract = a => { if (a === 'cave-ambush') n++; };
        for (let i = 0; i < 3; i++) for (const y of [520, z.y]) { m.player.x = z.x; m.player.y = y; m.checkAmbush(); } m.onInteract = was; m.active = true; return n; });
      assert.equal(n, 3, 'every arrival');
      await t.p.evaluate(() => { const y = __m.player.y; __m.ambushArmed = {}; __m.player.y = 520; __m.checkAmbush(); __m.player.y = y; __m.checkAmbush(); });
      for (let i = 0; i < 40 && !t.p.url().includes('/siege'); i++) { await t.p.evaluate(() => { const q = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /battle|old way|bring it|fight/i.test(b.textContent)); if (q[0]) q[0].click(); }).catch(() => {}); await t.p.waitForTimeout(400); }
      assert.ok(t.p.url().includes('/siege?campaign=1'), 'the battle opens');
      const sent = t.calls.find(c => c[0] === 'raider/start'); assert.ok(sent && !sent[1].ambushPoint, 'the server knows the hovel by where Bob is: ' + JSON.stringify(t.calls)); assert.deepEqual(t.errors, []); await t.p.close();
      t = await open(b, { interior: 'goatherd-hovel' }, [320, 520], flat);
      const inside = await t.p.evaluate(() => { const m = __m, D = 8, seen = new Set(), q = [[320, 520]]; for (let i = 0; i < q.length; i++) for (const [a, c] of [[D, 0], [-D, 0], [0, D], [0, -D]]) { const x = q[i][0] + a, y = q[i][1] + c, k = x + ',' + y; if (x < 0 || y < 0 || x > 640 || y > 620 || seen.has(k) || m.blocked(x, y)) continue; seen.add(k); q.push([x, y]); }
        return { zones: m.area.ambushes.length, wild: m.area.actors.filter(a => a.act === 'wild-foe').length, reach: m.area.actors.map(a => [a.act, Math.min(...q.map(c => Math.hypot(c[0] - a.x, c[1] - a.y)))]) }; });
      assert.equal(inside.zones, 0); assert.equal(inside.wild, 2); inside.reach.forEach(q => assert.ok(q[1] < 30, q.join(' ')));
      await t.p.evaluate(() => { const c = __m.area.actors.find(a => a.act === 'cave-chest'); __m.player.x = c.x; __m.player.y = c.y + 14; __m.player.facing = 'up'; __m.step(.001); __m.tryInteract(); });
      await t.p.waitForFunction(() => !__m.area.actors.some(a => a.act === 'cave-chest'), null, { timeout: 15000 });
      assert.deepEqual(t.calls.find(c => c[0] === 'cave/loot')[1], { chestId: 'goatherd-hovel-a' }); assert.deepEqual(t.errors, []); await t.p.close();
    }
  },
  async 'both views agree on the floor'(b) {
    const { p, errors } = await open(b, { interior: 'forager-hovel' }, [320, 520], false);
    const r = await p.evaluate(() => { const m = __m, w = m.world3d; let differ = 0, open = 0; for (let y = 160; y < 600; y += 6) for (let x = 20; x < 620; x += 6) { const f = CampaignAdventureMap.prototype.blocked.call({ area: m.area }, x, y); if (f !== w.isBlocked(x / 40, y / 40)) differ++; if (!f) open++; } return { differ, open }; });
    assert.ok(r.open > 2500 && r.differ / r.open < .05, JSON.stringify(r)); assert.deepEqual(errors, []); await p.close();
  }
};
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  try { await Promise.all(Object.entries(cases).filter(([n]) => n.includes(process.argv[2] || '')).map(async ([n, f]) => { try { await f(browser); console.log('passed', n); } catch (e) { bad++; console.error('FAILED', n, e.message); } })); } finally { await browser.close(); }
  if (bad) process.exit(1);
})();
