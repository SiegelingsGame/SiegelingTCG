// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Raiders: every arrival at one of their points starts an ambush, in both views, beaten or not, and never twice in one visit.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';

async function open(b, flat, over, at) {
  const calls = [], errors = [], p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errors.push(e.message); });   // leaving for the battle cuts the page's own fade short
  let run = { token: 'ambush', area: 'wildlands', interior: null, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true },
    unlockedLandIds: ['fire'], ralliedLandIds: [], clearedRivalLandIds: [], lands: [], ambushCleared: [], ambushPointsBeaten: [], wilds: { wildlands: [], cave: [] }, currentLand: { name: 'Sanctuary', templeNext: 'SIEGE' }, ...over };
  await p.addInitScript(([area, at]) => {
    localStorage.setItem('sieglingsCampaignToken', 'ambush'); Math.random = () => 0.1;   // below .7: the raider wants a Siege
    if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'ambush', area, player: { x: at[0], y: at[1], facing: 'up' }, at: Date.now() })); }
  }, [run.interior || 'wildlands', at]);
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/siege?campaign=1', r => r.fulfill({ contentType: 'text/html', body: '<title>battle</title>' }));
  await p.route('**/api/**', r => {
    const url = r.request().url();
    if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
    if (r.request().method() === 'POST') calls.push([url.split('/api/campaign/')[1], r.request().postDataJSON() || {}]);
    if (/(raider|wild)\/start$/.test(url)) run = { ...run, phase: 'WILD_BATTLE' }; if (url.endsWith('/settle')) run = { ...run, phase: 'WORLD' };
    return r.fulfill({ json: run });
  });
  const ready = async () => { await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 }); };
  const go = async () => { await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' }); await ready(); };
  await go(); return { p, calls, errors, go };
}

const cases = {
  async 'every arrival springs it, the edge does not, and a busy page keeps it armed'(b) {
    for (const flat of [true, false]) for (const [over, at, id] of [[{ ambushPointsBeaten: ['camp-pool'] }, [880, 2900], 'camp-pool'], [{ interior: 'cinder-maw', ambushCleared: ['cinder-maw'] }, [320, 560], 'cinder-maw']]) {
      const { p, errors } = await open(b, flat, over, at);
      const r = await p.evaluate(id => {
        const m = __m, c = m.area.ambushes.find(q => q.id === id), was = m.onInteract; let n = 0, busy = false; m.active = false;
        m.onInteract = act => { if (act === 'cave-ambush') { n++; if (busy) return false; } };
        const to = dx => { m.player.x = c.x + dx; m.player.y = c.y; m.checkAmbush(); }, count = f => { n = 0; f(); return n; };
        m.ambushArmed = {};
        const out = { crossings: count(() => { for (let i = 0; i < 12; i++) { to(c.r + 90); to(c.r - 10); to(0); to(-c.r + 10); } }) };
        out.edge = count(() => { for (let i = 0; i < 80; i++) to(c.r + (i % 2 ? 15 : -15)); });   // still inside the visit: he has not walked off
        out.back = count(() => { to(c.r + 70); to(0); });
        out.busy = count(() => { to(c.r + 70); busy = true; to(0); to(0); busy = false; });
        m.onInteract = was; return out;
      }, id);
      assert.deepEqual(r, { crossings: 12, edge: 0, back: 1, busy: 2 }, `${id} ${flat ? 'flat' : '3D'}`);
      assert.deepEqual(errors, []); await p.close();
    }
  },
  async 'no point lies on a road and all eight are there'(b) {
    const { p } = await open(b, true, {}, [2500, 2400]);
    const near = await p.evaluate(() => {
      const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
      return __m.area.ambushes.map(c => [c.id, Math.min(...__m.area.roads.flatMap(r => r.slice(1).map((q, i) => seg(c.x, c.y, r[i], q)))) - c.r]);
    });
    assert.equal(near.length, 8); assert.deepEqual(near.filter(n => n[1] < 40), [], 'a camp reaches its road'); await p.close();
  },
  async 'played: walk in, fight, come back, stay, walk off, walk in again'(b) {
    const { p, calls, errors, go } = await open(b, true, {}, [880, 2860]);
    const fight = async () => {
      await p.waitForSelector('.cm-ambush', { timeout: 30000 }); await p.waitForSelector('.cm-ambush', { state: 'detached' });
      for (let i = 0; i < 12 && !p.url().includes('/siege'); i++) { await p.evaluate(() => { const q = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /battle|old way|bring it|fight/i.test(b.textContent)); if (q[0]) q[0].click(); }).catch(() => {}); await p.waitForTimeout(400); }
      assert(p.url().includes('/siege?campaign=1'), 'the battle opens: ' + p.url());
    };
    await p.keyboard.down('ArrowUp'); await fight(); await p.keyboard.up('ArrowUp').catch(() => {});
    assert.deepEqual(calls.filter(c => c[0] === 'raider/start'), [['raider/start', { ambushPoint: 'camp-pool' }]], 'the server is told which camp');
    await go(); await p.waitForTimeout(1500);
    assert.equal(await p.locator('.cm-ambush').count(), 0, 'not caught again where he stands after the battle');
    const at = await p.evaluate(() => [__m.player.x, __m.player.y, __m.area.ambushes.find(c => c.id === 'camp-pool')].flat()); assert(Math.hypot(at[0] - at[2].x, at[1] - at[2].y) <= at[2].r + 5, 'back in the camp');
    await p.keyboard.down('ArrowDown'); await p.waitForFunction(() => { const c = __m.area.ambushes.find(c => c.id === 'camp-pool'); return Math.hypot(__m.player.x - c.x, __m.player.y - c.y) > c.r + 75; }, null, { timeout: 30000 }); await p.keyboard.up('ArrowDown');
    assert.equal(calls.filter(c => c[0] === 'raider/start').length, 1, 'free to walk off');
    await p.keyboard.down('ArrowUp'); await fight(); assert.equal(calls.filter(c => c[0] === 'raider/start').length, 2, 'and caught when he comes back'); assert.deepEqual(errors, []); await p.close();
  },
  async 'towns: wild Siegelings, corners, passers-by and the practice ring can be reached, and a wild fight ends where it began'(b) {
    const ring = { id: 'fire-ring', name: 'Ring Keeper', area: 'fire', cleared: false, members: [{ sprite: 'trail-scout', name: 'Ring Keeper', line: 'x', x: 0, y: 0 }] };
    const wild = ['sundile', 'breezee', 'fawny'].map(i => ({ id: i, name: i })), rooms = ['shop', 'broker', 'trader', 'home'].map(k => ({ id: 'fire-' + k, area: 'fire', kind: k, name: k, keeper: 'T' }));
    const { p, calls, errors, go } = await open(b, true, { area: 'fire', ring, rooms, wilds: { fire: wild, wildlands: [], cave: [] } }, [1100, 1900]);
    const seen = await p.evaluate(() => {
      const m = __m, A = m.area.actors, q = [[m.player.x, m.player.y]], met = new Set(q.map(String)), D = 20;
      for (const [x, y] of q) for (const [dx, dy] of [[D, 0], [-D, 0], [0, D], [0, -D]]) { const n = [x + dx, y + dy]; if (!met.has(String(n)) && Math.max(...n) < 2200 && Math.min(...n) > 0) { met.add(String(n)); if (!m.blocked(...n)) q.push(n); } }
      const far = q.filter(s => Math.min(...A.map(a => Math.hypot(a.x - s[0], a.y - s[1]))) > 400).length / q.length;
      return { n: ['wild-foe', 'look', 'villager', 'challenger'].map(k => A.filter(a => a.act === k).length), stuck: A.filter(a => !q.some(s => Math.hypot(s[0] - a.x, s[1] - a.y) < 60)).map(a => a.act + ' ' + a.label), far };
    });
    assert.deepEqual(seen.n.slice(0, 3), [3, 5, 2]); assert(seen.n[3] >= 1, 'the ring'); assert.deepEqual(seen.stuck, []); assert(seen.far < .3, 'ground over 400 px from anything: ' + seen.far);
    await p.evaluate(() => { const a = __m.area.actors.find(a => a.act === 'wild-foe'); __m.roamers = []; Object.assign(__m.player, { x: a.x, y: a.y + 30 }); __m.onInteract('wild-foe', a); });
    await p.waitForURL('**/siege?campaign=1', { timeout: 20000 }); assert.equal(calls.at(-1)[0], 'wild/start');
    const was = await p.evaluate(() => JSON.parse(sessionStorage.getItem('sieglingsAdventureBattleLocation')).player); await go();
    const at = await p.evaluate(() => [__m.area.id, Math.round(__m.player.x), Math.round(__m.player.y)]); assert.equal(at[0], 'fire'); assert(Math.hypot(at[1] - was.x, at[2] - was.y) < 4, at + ' / ' + JSON.stringify(was));
    assert.deepEqual(errors, []); await p.close();
  }
};
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let failed = 0;
  for (const n of Object.keys(cases).filter(n => n.includes(process.argv[2] || ''))) try { await cases[n](browser); console.log('passed', n); } catch (e) { failed++; console.log('FAILED', n, '\n  ', e.message); }
  await browser.close(); process.exit(failed ? 1 : 0);
})();
