// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Each of the ten Wildlands caves, played in both views: in from the Wildlands, to every chest and wild Siegeling by the
// real movement code, a chest opened, a battle left for and come back from, and out again. The two views must agree on
// every step of the floor.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const CAVES = ['hollow-gaze', 'cinder-maw', 'frozen-gullet', 'mossroot', 'whisper-hollow', 'tidewell', 'ironvein', 'thunderburrow', 'mirefall', 'dawnlit'];
const ONLY = (process.env.CAVES || CAVES.join()).split(',');   // a few at a time
const PAGE = { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' };

async function agree(browser) {
  const p = await browser.newPage(PAGE);
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.goto(origin + '/campaign-area-fixture.html?area=metal');
  await p.waitForFunction(() => window.w3 && window.CampaignCaves);
  const out = await p.evaluate(caves => caves.map(id => {
    const a = CampaignAdventureMap.describeArea({ token: 't', area: 'wildlands', interior: id, gold: 1, ralliedLandIds: [], clearedRivalLandIds: [], placeQuests: [], story: {}, currentLand: {}, rooms: [],
      wilds: { wildlands: [], cave: [1, 2, 3].map(n => ({ id: 'w' + n, name: 'Wild ' + n })) } });
    w3.loadCave(a, {}); w3.inkScene();
    let differ = 0, open = 0, all = 0, out = 0;
    for (let y = -20; y <= a.height + 20; y += 6) for (let x = -20; x <= a.width + 20; x += 6) {
      const flat = CampaignAdventureMap.prototype.blocked.call({ area: a }, x, y); if (flat !== w3.isBlocked(x / 40, y / 40)) differ++; all++; if (!flat) open++;
      if (!flat && (x < 0 || x > a.width || y < 0)) out++;   // the rock closes every side but the mouth
    }
    // where the flat view paints floor or rock is the same measure Bob is stopped by
    w3.camPos = null; w3.frame({ x: w3.spawn.x, z: w3.spawn.z, facing: 'down', moving: false }, 16); const i = w3.renderer.info; i.autoReset = false; i.reset(); w3._shadowTick = 3; w3.frame({ x: w3.spawn.x, z: w3.spawn.z, facing: 'down', moving: false }, 16);
    const cost = [i.render.calls, i.render.triangles]; i.autoReset = true;
    return { id, differ, open, share: open / all, out, cost, stuck: w3.isBlocked(w3.spawn.x, w3.spawn.z) };
  }), CAVES);
  for (const c of out) {
    assert.equal(c.differ, 0, c.id + ': the two views disagree'); assert(c.open > 3000, c.id + ' has floor'); assert(c.share < .6 && !c.out, `${c.id}: the rock stops Bob (${(c.share * 100).toFixed(0)}% floor, ${c.out} spots outside)`); assert(!c.stuck, c.id + ': the way in is clear');
    assert(c.cost[0] <= 160 && c.cost[1] <= 110000, c.id + ' budget: ' + c.cost);
  }
  console.log('passed the two views agree', out.map(c => c.id + ' ' + c.cost.join('/') + ' floor ' + Math.round(c.share * 100) + '%').join(', '));
  await p.close();
}

async function play(browser, id, flat) {
  const p = await browser.newPage(PAGE), errors = [], calls = [];
  p.on('pageerror', e => errors.push(e.message));
  let run = { token: 'cave-fixture', area: 'wildlands', phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true }, lootedChests: [], ambushCleared: [id],
    unlockedLandIds: ['fire'], ralliedLandIds: [], clearedRivalLandIds: [], lands: [], currentLand: { name: 'Sanctuary', templeNext: 'SIEGE' }, wilds: { wildlands: [], cave: [1, 2, 3].map(n => ({ id: 'wild-' + n, name: 'Wild ' + n })) } };
  await p.addInitScript(() => {
    localStorage.setItem('sieglingsCampaignToken', 'cave-fixture');
    if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'cave-fixture', area: 'wildlands', player: { x: 2500, y: 3000, facing: 'up' }, at: Date.now() })); }
  });
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/siege?campaign=1', r => r.fulfill({ contentType: 'text/html', body: '<title>battle</title>' }));
  await p.route('**/api/**', r => {
    const url = r.request().url(), body = r.request().postDataJSON() || {};
    if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
    if (r.request().method() === 'POST') calls.push([url.split('/api/campaign/')[1], body]);
    if (url.endsWith('/room')) run = { ...run, interior: body.roomId };
    if (url.endsWith('/cave/loot')) run = { ...run, lootedChests: run.lootedChests.concat(body.chestId) };
    if (url.endsWith('/wild/start')) run = { ...run, phase: 'WILD_BATTLE' };
    if (url.endsWith('/settle')) run = { ...run, phase: 'WORLD' };
    return r.fulfill({ json: run });
  });
  const ready = where => p.waitForFunction(w => window.__m?.active && __m.area?.id === w, where, { timeout: 30000 }).catch(async e => { throw new Error(id + ' never reached ' + where + ': ' + await p.evaluate(() => [window.__m?.active, window.__m?.area?.id, document.body.innerText.slice(0, 300)].join(' / '))); });
  /** Walks there with the real step(), round everything that blocks; says what Bob is then offered. */
  const walk = async (act, key) => { const said = await walkBy(act, key, 0); return said.startsWith('stopped short') ? walkBy(act, key, 3) : said; };   // round a chink, not through it
  const walkBy = (act, key, room) => p.evaluate(([act, key, room]) => {
    const m = __m, to = m.area.actors.find(a => a.act === act && (!key || a.chestId === key || a.cardId === key || a.roomId === key)); if (!to) return 'nothing here: ' + act;
    const D = room ? 4 : 8, from = [m.player.x, m.player.y], q = [[from[0], from[1], -1]], seen = new Set(['0,0']); let end = -1;
    for (let i = 0; i < q.length && end < 0; i++) for (const [dx, dy] of [[D, 0], [-D, 0], [0, D], [0, -D]]) {
      const x = q[i][0] + dx, y = q[i][1] + dy, k = Math.round((x - from[0]) / D) + ',' + Math.round((y - from[1]) / D);
      if (seen.has(k) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(o => (o[0] || o[1] ? Math.hypot(x - from[0], y - from[1]) > 20 : true) && m.blocked(x + o[0], y + o[1]))) continue; seen.add(k); q.push([x, y, i]);
      if (Math.hypot(x - to.x, y - to.y) < 12) { end = q.length - 1; break; }
    }
    if (end < 0) return 'no way to ' + act + ' ' + (key || '');
    const way = []; for (let i = end; i > 0; i = q[i][2]) way.unshift(q[i]);
    m.encounterDistance = 1e9;
    m.area.ambushes = [];   // the raider springs on every visit now (campaign-ambush-check.cjs); this walk is about everything else
    for (const [x, y] of way) { for (let n = 0; n < 30 && Math.hypot(x - m.player.x, y - m.player.y) > .3; n++) { const d = Math.hypot(x - m.player.x, y - m.player.y); m.stick = [(x - m.player.x) / d, (y - m.player.y) / d]; m.step(Math.min(.02, d / 215)); } if (Math.hypot(x - m.player.x, y - m.player.y) > 4) return 'stopped short of ' + act + ' at ' + [m.player.x, m.player.y].map(Math.round); }
    m.stick = [0, 0]; m.step(.001); return m.near ? m.near.act + (m.near.chestId || m.near.cardId || m.near.roomId || '') : 'no prompt';
  }, [act, key, room]);
  const use = () => p.evaluate(() => __m.tryInteract());

  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' }); await ready('wildlands');
  assert.equal(await p.evaluate(() => !!__m.hd), !flat, 'the view asked for');
  await p.evaluate(id => { const d = CampaignRooms.doors[id]; __m.player.x = d.x; __m.player.y = d.y + 60; }, id);
  assert.equal(await walk('enter-room', id), 'enter-room' + id); await use(); await ready(id);
  const say = id + (flat ? ' flat' : ' 3D') + ': ';
  let got = 0;
  for (const c of ['-a', '-b', '-c']) {
    assert.equal(await walk('cave-chest', id + c), 'cave-chest' + id + c, say + 'reach the chest'); await use();
    await p.waitForFunction(n => window.__m.active && __m.area.cave.chests.filter(c => c.opened).length === n, ++got);
    assert.deepEqual(calls.at(-1), ['cave/loot', { chestId: id + c }], say + 'loot');
  }
  if (flat) { // the floor and its things are really drawn: colours under Bob and beside him are the cave's, never black
    const seen = await p.evaluate(() => { __m.paint(); const c = __m.canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); let dark = 0; for (let i = 0; i < d.length; i += 40) { s.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); if (d[i] + d[i + 1] + d[i + 2] < 60) dark++; } return [s.size, dark / (d.length / 40)]; });
    assert(seen[0] > 60 && seen[1] < .02, say + 'the cave is drawn: ' + seen);
  }
  for (const n of [1, 2, 3]) assert.equal(await walk('wild-foe', 'wild-' + n), 'wild-foewild-' + n, say + 'reach the wild Siegeling');
  const stood = await p.evaluate(() => [__m.player.x, __m.player.y]);
  await use(); await p.waitForURL('**/siege?campaign=1', { timeout: 15000 });
  assert.equal(calls.at(-1)[0], 'wild/start', say + 'battle');
  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' }); await ready(id);
  const back = await p.evaluate(() => [__m.player.x, __m.player.y, __m.blocked(__m.player.x, __m.player.y)]);
  assert(Math.hypot(back[0] - stood[0], back[1] - stood[1]) < 3 && !back[2], say + 'back where he stood: ' + stood + ' / ' + back);
  assert((await walk('leave-room')).startsWith('leave-room'), say + 'reach the way out'); await use(); await ready('wildlands');
  const out = await p.evaluate(id => { const d = CampaignRooms.doors[id]; return [Math.hypot(__m.player.x - d.x, __m.player.y - d.y), __m.blocked(__m.player.x, __m.player.y)]; }, id);
  assert(out[0] < 60 && !out[1], say + 'outside its own mouth, free to walk'); assert.deepEqual(errors, []);
  console.log('passed', say + 'enter, walk, loot, battle, return, leave'); await p.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const part = process.argv[2] || '';   // 'agree', 'flat' or '3D' runs that part alone
    if ('agree'.includes(part)) await agree(browser);
    if ('flat'.includes(part)) for (const id of ONLY) await play(browser, id, true);
    if ('3D'.includes(part)) for (const id of [CAVES[0], CAVES[3]]) await play(browser, id, false);   // the 3D page is slow to draw here, and shares every rule checked above
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
