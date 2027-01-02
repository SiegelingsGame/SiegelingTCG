// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Leaving any realm sets Bob on the road in front of the gate he came out of (the far realms: at the Caravan post),
// free to walk and not straight back inside. The API is mocked. Argument: "flat" or "3D" for one view.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const NEAR = ['ice', 'wind', 'fire', 'earth'], FAR = ['water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];

async function leave(b, from, flat) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), errors = [];
  p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errors.push(e.message); });
  let run = { token: 'exits', area: from, interior: null, phase: 'LAND', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true },
    unlockedLandIds: NEAR.concat(FAR), ralliedLandIds: [], clearedRivalLandIds: NEAR, lands: [], wilds: { wildlands: [], cave: [] }, currentLand: { name: from, templeName: 'Temple', templeNext: 'SIEGE' } };
  await p.addInitScript(area => {
    localStorage.setItem('sieglingsCampaignToken', 'exits');
    sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'exits', area, player: { x: 0, y: 0 }, at: Date.now() }));   // back from a battle: no title screen
  }, from);
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/api/**', r => {
    const url = r.request().url();
    if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
    if (url.endsWith('/area')) run = { ...run, area: r.request().postDataJSON().area, phase: 'WORLD' };
    return r.fulfill({ json: run });
  });
  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  const ready = id => p.waitForFunction(id => window.__m?.active && __m.area?.id === id && (!__m.hd || __m.world3d.ready), id, { timeout: 45000 });
  await ready(from);
  await p.evaluate(() => { const gate = __m.area.actors.find(a => a.act === 'woods'); __m.onInteract(gate.act, gate); });
  await ready('wildlands'); await p.waitForTimeout(flat ? 300 : 1200);
  const r = await p.evaluate(from => {
    const m = __m, q = m.player, gate = m.area.actors.find(a => a.landId === from && a.act === 'travel') || m.area.actors.find(a => a.act === 'realms');
    const seg = (a, c) => { const dx = c[0] - a[0], dy = c[1] - a[1], t = Math.max(0, Math.min(1, ((q.x - a[0]) * dx + (q.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q.x - a[0] - dx * t, q.y - a[1] - dy * t); };
    return { hd: !!m.hd, act: gate.act, dx: Math.round(Math.abs(q.x - gate.x)), dy: Math.round(q.y - gate.y), road: Math.round(Math.min(...m.area.roads.flatMap(l => l.slice(1).map((c, i) => seg(l[i], c))))),
      blocked: m.blocked(q.x, q.y), south: m.blocked(q.x, q.y + 40), facing: q.facing };
  }, from);
  if (process.env.SCREEN_DIR) await p.screenshot({ path: `${process.env.SCREEN_DIR}/exit-${from}-${flat ? 'flat' : '3D'}.png` });
  const tag = from + (flat ? ' flat ' : ' 3D ') + JSON.stringify(r);
  assert.equal(r.hd, !flat, tag); assert.equal(r.act, NEAR.includes(from) ? 'travel' : 'realms', tag);
  assert(r.dx <= 24, tag + ': not in front of the gate'); assert(r.dy > 100 && r.dy < 220, tag + ': in its reach, or far from it');
  if (r.act === 'travel') assert(r.road <= 30, tag + ': off the road');
  assert(!r.blocked && !r.south, tag + ': hemmed in'); assert.equal(r.facing, 'down', tag); assert.deepEqual(errors, [], tag);
  console.log('passed', tag); await p.close();
}
(async () => {
  const only = process.argv[2], b = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const jobs = []; let bad = 0;
  if (only !== '3D') NEAR.concat(FAR).forEach(id => jobs.push([id, true]));
  if (only !== 'flat') NEAR.concat('water').forEach(id => jobs.push([id, false]));   // every far realm takes the same way out
  await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) try { await leave(b, ...j); } catch (e) { bad++; console.error('FAILED', j[0], e.message.slice(0, 400)); } }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
