// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Squires: a new game starts inside Sanctuary City; the squire at its gate stops Bob on every way out until beaten; the
// squires on the roads stop him on every pass. None of those talks can be declined or closed.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const WAITING = { homeLandId: 'fire', foilRoad: 'earth', foil: 'Kellan', sparOpen: true, sparDone: false };

async function open(b, over, at, flat) {
  const errors = [], p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errors.push(e.message); });
  let run = { token: 'squires', area: 'wildlands', interior: null, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true },
    unlockedLandIds: [], ralliedLandIds: [], clearedRivalLandIds: [], lands: [], cityKnights: ['fire', 'ice', 'wind', 'earth'].map(id => ({ id, landId: id, name: 'Knight ' + id, knight: 'Knight ' + id })), cityKnightsTotal: 4, wilds: { wildlands: [], cave: [] }, currentLand: { name: 'Sanctuary', templeNext: 'SIEGE' }, ...over };
  await p.addInitScript(([area, at]) => {
    localStorage.setItem('sieglingsCampaignToken', 'squires');
    if (at) sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'squires', area, player: { x: at[0], y: at[1], facing: 'down', atlas: 1 }, at: Date.now() }));
  }, [run.area, at]);
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/api/**', r => {
    const url = r.request().url();
    if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
    if (url.endsWith('/area')) run = { ...run, area: r.request().postDataJSON().area };
    return r.fulfill({ json: run });
  });
  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
  return { p, errors, set: more => { run = { ...run, ...more }; } };
}
const says = p => p.evaluate(() => { const d = JSON.parse(render_game_to_text()).dialogue; return d && { who: d.speaker, choices: d.choices.map(c => c.text || c) }; });
const talk = p => p.waitForFunction(() => JSON.parse(render_game_to_text()).dialogue, null, { timeout: 15000 });

const cases = {
  async 'the gate: inside first with a goal, then stopped on every exit'(b) {
    for (const flat of [true, false]) {
      const { p, errors } = await open(b, { area: 'sanctuary', story: WAITING }, [1040, 1400], flat);
      await p.waitForTimeout(1500);
      assert.equal(await says(p), null, 'nobody talks to him inside'); assert.equal(await p.evaluate(() => __m.area.id), 'sanctuary');
      assert.match(await p.textContent('.cm-hud-goal'), /Optional.*Find the Knights.*0\/4/s);
      for (let exit = 1; exit <= (flat ? 2 : 1); exit++) {
        await p.keyboard.down('ArrowDown'); await p.waitForFunction(() => __m.area.id === 'wildlands' || __m.near?.act === 'woods' && !__m.hd, null, { timeout: 20000 }); await p.keyboard.up('ArrowDown');
        if (flat) await p.evaluate(() => __m.tryInteract());   // 3D walks through the gate; the flat view asks
        await talk(p); assert.equal((await says(p)).who, 'Kellan', 'exit ' + exit);
        await p.keyboard.press('Escape'); await p.waitForTimeout(700); assert.ok(await says(p), 'closing it does not get him past');
        if (flat && exit === 1) {   // back in by the server, as after a lost battle, and out again
          await p.evaluate(async () => { await fetch('/api/campaign/area', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"area":"sanctuary"}' }); }); await p.reload();
          await p.waitForFunction(() => window.__m?.area?.id === 'sanctuary' && __m.active, null, { timeout: 30000 }); await p.waitForTimeout(600);
        }
      }
      assert.deepEqual(errors, []); await p.close();
    }
  },
  async 'the roads: a squire stops him on every pass, and stands where the road runs'(b) {
    const { p, errors } = await open(b, {}, [2500, 2400], true);
    const r = await p.evaluate(() => {
      const m = __m; m.active = false; const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
      return m.area.sentries.map(s => {
        let n = 0; m.onInteract = () => { n++; }; m.ambushArmed = {};
        for (let i = 0; i < 3; i++) for (const d of [s.r + 80, 20, -s.r - 80]) { m.player.x = s.x + d; m.player.y = s.y; m.checkAmbush(); }
        return [s.actor.act, n, Math.round(Math.min(...m.area.roads.flatMap(q => q.slice(1).map((c, i) => seg(s.x, s.y, q[i], c)))))];
      });
    });
    assert.equal(r.length, 4); r.forEach(q => { assert.equal(q[0], 'road-rival'); assert.equal(q[1], 3, 'once a pass'); assert.ok(q[2] < 45, 'beside its road: ' + q[2]); });
    assert.deepEqual(errors, []); await p.close();
  },
  async 'a beaten squire lets him by'(b) {
    const { p } = await open(b, { clearedRivalLandIds: ['fire', 'ice', 'wind', 'earth'] }, [2500, 2400], true);
    assert.equal(await p.evaluate(() => (__m.area.sentries || []).length), 0); await p.close();
  }
};
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  try { await Promise.all(Object.entries(cases).filter(([n]) => n.includes(process.argv[2] || '')).map(async ([n, f]) => { try { await f(browser); console.log('passed', n); } catch (e) { bad++; console.error('FAILED', n, e.message); } })); } finally { await browser.close(); }
  if (bad) process.exit(1);
})();
