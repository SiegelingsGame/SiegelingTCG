// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Sanctuary City and the twelve hamlets as places with streets: every door, shop, keeper, fire and waystone can be walked
// to from the gate in both views, the streets are clear from end to end, doors keep their distance from one another, and
// a position saved on an older, smaller map never leaves Bob inside a house.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const ROOMS = ['provisions', 'forge', 'lodge'].map(id => ({ id, area: 'sanctuary', name: id }))
  .concat(['broker', 'trader', 'home'].map(kind => ({ id: 'sanctuary-' + kind, area: 'sanctuary', kind, name: kind })));
const HAMLETS = ['dewmoor', 'fernhollow', 'crossgate', 'windrow', 'pinecrest', 'ashgrove', 'tinker', 'harrow', 'mossbank', 'galemoor', 'cinderrest', 'frostpine'];

async function open(b, over, at, flat) {
  const errors = [], p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.on('pageerror', e => { if (!/Transition was aborted/.test(e.message)) errors.push(e.message); });
  const run = { token: 'towns', area: 'sanctuary', interior: null, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: ROOMS, starterId: 'sundile', roster: [], story: { sparDone: true }, lootedChests: [],
    unlockedLandIds: ['fire', 'ice', 'wind', 'earth'], ralliedLandIds: [], clearedRivalLandIds: [], lands: [], ambushPointsBeaten: [], wilds: { wildlands: [] }, currentLand: { name: 'Sanctuary', templeNext: 'SIEGE' }, ...over };
  await p.addInitScript(([area, at]) => {
    localStorage.setItem('sieglingsCampaignToken', 'towns'); Math.random = () => 0.1;
    if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'towns', area, player: { x: at[0], y: at[1], facing: 'up' }, at: Date.now() })); }
  }, [run.interior || run.area, at]);
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
  await p.route('**/api/**', r => { const u = r.request().url(); if (u.endsWith('/api/campaign/room')) run.interior = r.request().postDataJSON().roomId; return r.fulfill({ json: u.includes('/options') ? { starters: [] } : run }); });
  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
  return { p, errors };
}

/** In the page: what can be walked to from where Bob stands, and how the streets and doors lie. */
function survey() {
  const m = __m, A = m.area, D = 10, W = A.width / D | 0, H = A.height / D | 0, seen = new Uint8Array(W * H), q = [[m.player.x / D | 0, m.player.y / D | 0]];
  seen[q[0][1] * W + q[0][0]] = 1;
  for (let i = 0; i < q.length; i++) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = q[i][0] + a, y = q[i][1] + c; if (x < 0 || y < 0 || x >= W || y >= H || seen[y * W + x] || m.blocked(x * D, y * D)) continue; seen[y * W + x] = 1; q.push([x, y]); }
  const near = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (seen[((y / D | 0) + dy) * W + (x / D | 0) + dx]) return true; return false; };
  const spots = A.actors.filter(a => a.act !== 'villager').map(a => ({ id: a.roomId || a.act, x: a.x, y: a.y, ok: near(a.x, a.y + (a.act === 'woods' ? -75 : 12), 4) }))   // the city gate is answered from inside it
    .concat((A.homes || []).map(h => ({ id: h.roomId, x: h.x, y: h.y, ok: near(h.x, h.y + 24, 3), door: true })))
    .concat(A.actors.filter(a => a.act === 'villager').map(a => ({ id: 'keeper', x: a.x, y: a.y, ok: near(a.x, a.y + 30, 4) })));
  // a street is walkable along its whole length, and has room either side of its middle
  let shut = 0, tight = 0, steps = 0; const bad = [];
  for (const road of A.roads) for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1], [bx, by] = road[i], len = Math.hypot(bx - ax, by - ay); if (len < 60) continue;
    for (let t = 30; t < len - 30; t += 20) {
      const x = ax + (bx - ax) * t / len, y = ay + (by - ay) * t / len, nx = -(by - ay) / len, ny = (bx - ax) / len;
      if (y > A.height - 190 || y < 60) continue;   // the gate itself and the far side of the wall
      if (A.plaza && Math.hypot(x - A.plaza.x, y - A.plaza.y) < 90) continue;   // the fountain: the street goes round it
      steps++; if (m.blocked(x, y)) { shut++; bad.push([x | 0, y | 0]); } else if (m.blocked(x + nx * 22, y + ny * 22) && m.blocked(x - nx * 22, y - ny * 22)) tight++;
    }
  }
  const doors = A.actors.filter(a => a.doorway).concat(A.homes || []);
  let close = 1e9; doors.forEach((a, i) => doors.slice(i + 1).forEach(o => { close = Math.min(close, Math.hypot(a.x - o.x, a.y - o.y)); }));
  return { w: A.width, h: A.height, spots, bad, shut, tight, steps, close, houses: A.props.filter(p => p.art === 'house').length, homes: (A.homes || []).length, open: q.length * D * D };
}

const cases = {
  async 'Sanctuary: a walled town on a grid, every door in reach in both views'(b) {
    for (const flat of [true, false]) {
      const { p, errors } = await open(b, {}, [1040, 1400], flat), r = await p.evaluate(survey), view = flat ? 'flat' : '3D';
      assert.ok(r.w >= 2000 && r.h >= 1700, 'the town is half as big again as the old one');
      r.spots.forEach(s => assert.ok(s.ok, `${s.id} at ${s.x},${s.y} cannot be walked to (${view})`));
      assert.equal(r.spots.filter(s => s.door).length, 28, 'front doors that open');
      ['provisions', 'forge', 'lodge', 'sanctuary-broker', 'sanctuary-trader', 'sanctuary-home', 'preset', 'woods'].forEach(id => assert.ok(r.spots.some(s => s.id === id), id));
      assert.equal(r.shut, 0, `a street is blocked (${view}) at ` + r.bad.join(' ')); assert.equal(r.tight, 0, `a street is pinched (${view})`);
      assert.ok(r.close >= 50, 'doors crowd one another: ' + r.close);
      assert.ok(r.open > 1.2e6, 'open ground to walk: ' + r.open);
      assert.deepEqual(errors, []); await p.close();
    }
  },
  async 'Sanctuary: a spot saved on the old map never lands inside a building'(b) {
    for (const at of [[720, 700], [437, 383], [640, 470], [1040, 280]]) {
      const { p } = await open(b, {}, at, false), r = await p.evaluate(survey), stuck = await p.evaluate(() => __m.blocked(__m.player.x, __m.player.y));
      assert.ok(!stuck && r.open > 1.2e6, at + ' leaves Bob shut in: ' + r.open); await p.close();
    }
  },
  async 'Sanctuary: a house on Homes Lane opens, someone is in, and Bob comes out on its step'(b) {
    const { p, errors } = await open(b, {}, [1040, 1400], false);
    const door = await p.evaluate(() => { const h = __m.area.homes.find(h => !CampaignHomes.home('sanctuary', CampaignHomes.parse(h.roomId).n).empty); __m.player.x = h.x + 20; __m.player.y = h.y + 40; __m.player.facing = 'down'; __m.step(0); return h; });
    assert.equal(await p.evaluate(() => __m.near?.roomId), door.roomId); await p.keyboard.press('e');
    await p.waitForFunction(id => __m.area.id === id && __m.active, door.roomId, { timeout: 25000 });
    const spot = await p.evaluate(() => { const a = __m.area.actors.find(a => a.act === 'room-keeper'), at = __m.actorPosition(a); __m.player.x = at.x; __m.player.y = at.y; __m.step(0); return __m.near?.act; });
    assert.equal(spot, 'room-keeper'); await p.keyboard.press('e');
    const talk = await p.evaluate(() => JSON.parse(render_game_to_text()).dialogue); assert.ok(talk.text.length > 10); await p.keyboard.press('Escape');
    await p.evaluate(() => __m.onInteract('leave-room', { act: 'leave-room' }));
    await p.waitForFunction(() => __m.area.id === 'sanctuary' && __m.active && !__m.path, null, { timeout: 25000 });
    const out = await p.evaluate(() => ({ x: __m.player.x, y: __m.player.y, shut: __m.blocked(__m.player.x, __m.player.y) }));
    assert.ok(Math.abs(out.x - door.x) < 3 && Math.abs(out.y - door.y - 16) < 3 && !out.shut, JSON.stringify([out, door]));
    assert.deepEqual(errors, []); await p.close();
  },
  ...Object.fromEntries([0, 1, 2, 3].map(part => ['hamlets ' + (part + 1) + ': streets, seven homes, keeper, fire and waystone in reach', async b => {
    for (const id of HAMLETS.filter((_, i) => i % 4 === part)) for (const flat of [true, false]) {
      const { p, errors } = await open(b, { area: 'wildlands', interior: id, rooms: [] }, [640, 980], flat), r = await p.evaluate(survey), view = id + (flat ? ' flat' : ' 3D');
      assert.deepEqual([r.w, r.h], [1280, 1120]); assert.equal(r.houses, 7, view);
      r.spots.forEach(s => assert.ok(s.ok, `${s.id} at ${s.x},${s.y} cannot be walked to (${view})`));
      ['leave-room', 'village-rest', 'village-save', 'keeper'].forEach(k => assert.ok(r.spots.some(s => s.id === k), k));
      assert.equal(r.shut, 0, `a street is blocked (${view}) at ` + r.bad.join(' ')); assert.equal(r.tight, 0, `a street is pinched (${view})`);
      assert.ok(r.open > 4.5e5, `open ground (${view}): ` + r.open);
      assert.deepEqual(errors, []); await p.close();
    }
  }])),
  async 'a hamlet: the camera follows Bob down its streets, and both views agree on the ground'(b) {
    const { p, errors } = await open(b, { area: 'wildlands', interior: 'crossgate', rooms: [] }, [640, 980], false);
    const cam = async (x, y) => { await p.evaluate(([x, y]) => { __m.player.x = x; __m.player.y = y; }, [x, y]); const at = () => p.evaluate(() => { const c = __m.world3d.camera.position; return [c.x * 40, c.z * 40]; });
      for (let was = await at(), i = 0; i < 40; i++) { await p.waitForTimeout(300); const now = await at(); if (Math.hypot(now[0] - was[0], now[1] - was[1]) < 1) return now; was = now; }   // eased, so wait for it to come to rest
      return at(); };
    const a = await cam(300, 640), c = await cam(980, 640), n = await cam(640, 400);
    assert.ok(c[0] - a[0] > 450, 'follows east-west: ' + a + ' ' + c); assert.ok(c[1] - n[1] > 150, 'follows north-south');
    const r = await p.evaluate(() => { const m = __m; let differ = 0, open = 0; for (let y = 120; y < 1000; y += 8) for (let x = 60; x < 1220; x += 8) { const f = CampaignAdventureMap.prototype.blocked.call(m, x, y), d = m.blocked(x, y); if (!f) open++; if (f !== d) differ++; } return { differ, open }; });
    assert.ok(r.open > 6000 && r.differ / r.open < .12, JSON.stringify(r)); assert.deepEqual(errors, []); await p.close();
  }
};
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  try { await Promise.all(Object.entries(cases).filter(([n]) => n.includes(process.argv[2] || '')).map(async ([n, f]) => { try { await f(browser); console.log('passed', n); } catch (e) { bad++; console.log('FAILED', n, '\n ', String(e.message).slice(0, 600)); } })); } finally { await browser.close(); }
  if (bad) process.exit(1);
})();
