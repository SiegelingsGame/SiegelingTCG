// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// Sanctuary City and the twelve hamlets as places with streets: every door, shop, keeper, fire and waystone can be walked
// to from the gate in both views, the streets are clear from end to end, doors keep their distance from one another, and
// a position saved on an older, smaller map never leaves Bob inside a house. Streets are wide enough for two to pass,
// no house or tree stands in one, every doorstep has room on it, and every house that has a door has a room behind it.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const ROOMS = ['provisions', 'forge', 'lodge'].map(id => ({ id, area: 'sanctuary', name: id }))
  .concat(['broker', 'trader', 'home'].map(kind => ({ id: 'sanctuary-' + kind, area: 'sanctuary', kind, name: kind })));
const REALMS = ['fire', 'ice', 'wind', 'earth', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];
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
  await p.route('**/api/**', r => { const u = r.request().url(); if (u.endsWith('/api/campaign/room')) run.interior = r.request().postDataJSON().roomId || run.leaveTo || null; /* leaveTo: out of a hamlet's house is back into the hamlet */ return r.fulfill({ json: u.includes('/options') ? { starters: [] } : run }); });
  await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
  return { p, errors, run };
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
  let shut = 0, tight = 0, steps = 0, width = 999, narrow = null; const bad = [];
  // how far Bob's own middle can move across the street here: the way through is this and his shoulders (20 px) wide
  const span = (x, y, nx, ny) => { let l = 0, r = 0; while (l < 120 && !m.blocked(x - nx * (l + 4), y - ny * (l + 4))) l += 4; while (r < 120 && !m.blocked(x + nx * (r + 4), y + ny * (r + 4))) r += 4; return l + r; };
  for (const road of A.roads) for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1], [bx, by] = road[i], len = Math.hypot(bx - ax, by - ay); if (len < 60) continue;
    for (let t = 30; t < len - 30; t += 20) {
      const x = ax + (bx - ax) * t / len, y = ay + (by - ay) * t / len, nx = -(by - ay) / len, ny = (bx - ax) / len;
      if (y > A.height - 190 || y < 60) continue;   // the gate itself and the far side of the wall
      if (A.plaza && Math.hypot(x - A.plaza.x, y - A.plaza.y) < 90) continue;   // the fountain: the street goes round it
      steps++; if (m.blocked(x, y)) { shut++; bad.push([x | 0, y | 0]); } else { if (m.blocked(x + nx * 22, y + ny * 22) && m.blocked(x - nx * 22, y - ny * 22)) tight++; const w = span(x, y, nx, ny); if (w < width) { width = w; narrow = [x | 0, y | 0]; } }
    }
  }
  const doors = A.actors.filter(a => a.doorway).concat(A.homes || []);
  let close = 1e9; doors.forEach((a, i) => doors.slice(i + 1).forEach(o => { close = Math.min(close, Math.hypot(a.x - o.x, a.y - o.y)); }));
  // a doorstep: most of the ground in front of the door is free to stand on
  const steps2 = (A.homes || []).concat(A.actors.filter(a => a.doorway && !a.landmark)).map(d => { let free = 0, all = 0; const off = d.house ? 14 : 0; for (let y = 16; y <= 72; y += 8) for (let x = -40; x <= 40; x += 8) { all++; if (!m.blocked(d.x + x, d.y + y + off)) free++; } return { id: d.roomId, front: free / all }; });
  return { w: A.width, h: A.height, spots, bad, width, narrow, doorsteps: steps2, shut, tight, steps, close, houses: A.props.filter(p => p.art === 'house').length, homes: (A.homes || []).length, open: q.length * D * D };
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
      if (!flat) { assert.ok(r.width >= 84, `a street narrows to ${r.width} at ${r.narrow}`); r.doorsteps.forEach(d => assert.ok(d.front >= .6, `${d.id} has no room on its step: ${d.front}`)); }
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
      assert.deepEqual([r.w, r.h], [1280, 1120]); assert.equal(r.houses, 7, view); assert.equal(r.spots.filter(s => s.door).length, 6, 'every side house has a door that opens');
      if (!flat) { assert.ok(r.width >= 80, `${id}: a street narrows to ${r.width} at ${r.narrow}`); r.doorsteps.forEach(d => assert.ok(d.front >= .6, `${d.id} has no room on its step: ${d.front}`)); }
      r.spots.forEach(s => assert.ok(s.ok, `${s.id} at ${s.x},${s.y} cannot be walked to (${view})`));
      ['leave-room', 'village-rest', 'village-save', 'keeper'].forEach(k => assert.ok(r.spots.some(s => s.id === k), k));
      assert.equal(r.shut, 0, `a street is blocked (${view}) at ` + r.bad.join(' ')); assert.equal(r.tight, 0, `a street is pinched (${view})`);
      assert.ok(r.open > 4.5e5, `open ground (${view}): ` + r.open);
      assert.deepEqual(errors, []); await p.close();
    }
  }])),
  async 'a hamlet: a side house opens, someone is in, and Bob comes out into the hamlet again'(b) {
    for (const flat of [false, true]) {
      const { p, errors, run } = await open(b, { area: 'wildlands', interior: 'windrow', rooms: [] }, [640, 980], flat);
      const door = await p.evaluate(() => { const h = __m.area.homes[2]; __m.player.x = h.x + 20; __m.player.y = h.y + 40; __m.player.facing = 'down'; __m.step(0); return h; });
      assert.equal(door.roomId, 'windrow-house-3'); assert.equal(await p.evaluate(() => __m.near?.roomId), door.roomId); await p.keyboard.press('e');
      await p.waitForFunction(id => __m.area.id === id && __m.active, door.roomId, { timeout: 25000 });
      const spot = await p.evaluate(() => { const a = __m.area.actors.find(a => a.act === 'room-keeper'), at = __m.actorPosition(a); __m.player.x = at.x; __m.player.y = at.y; __m.step(0); return __m.near?.act; });
      assert.equal(spot, 'room-keeper'); await p.keyboard.press('e');
      const talk = await p.evaluate(() => JSON.parse(render_game_to_text()).dialogue); assert.ok(talk.text.length > 10); await p.keyboard.press('Escape');
      run.leaveTo = 'windrow'; await p.evaluate(() => __m.onInteract('leave-room', { act: 'leave-room' }));
      await p.waitForFunction(() => __m.area.id === 'windrow' && __m.active && !__m.path, null, { timeout: 25000 });
      const out = await p.evaluate(() => ({ x: __m.player.x, y: __m.player.y, shut: __m.blocked(__m.player.x, __m.player.y) }));
      assert.ok(Math.abs(out.x - door.x) < 3 && Math.abs(out.y - door.y - 16) < 3 && !out.shut, (flat ? 'flat ' : '3D ') + JSON.stringify([out, door]));
      assert.deepEqual(errors, []); await p.close();
    }
  },
  ...Object.fromEntries([0, 1, 2].map(part => ['realm cities ' + (part + 1) + ': the avenue from the gate and every street can be walked two abreast', async b => {
    for (const id of REALMS.filter((_, i) => i % 3 === part)) {
      const { p, errors } = await open(b, { area: id, rooms: ['shop', 'broker', 'trader', 'home', 'temple'].map(kind => ({ id: id + '-' + kind, area: id, kind, name: kind, keeper: '' })), ralliedLandIds: [id], currentLand: { id, name: id, templeName: 'Temple', templeNext: 'SIEGE' } }, [1100, 1900], false);
      const r = await p.evaluate(() => { const m = __m, A = m.area, way = A.atlas.avenue; let least = 999, at = null;
        const span = (x, y, nx, ny) => { let l = 0, r = 0; while (l < 120 && !m.blocked(x - nx * (l + 4), y - ny * (l + 4))) l += 4; while (r < 120 && !m.blocked(x + nx * (r + 4), y + ny * (r + 4))) r += 4; return l + r; };
        for (let i = 1; i < way.length; i++) { const [ax, ay] = way[i - 1], [bx, by] = way[i], L = Math.hypot(bx - ax, by - ay); for (let t = 24; t < L - 24; t += 16) { const x = ax + (bx - ax) * t / L, y = ay + (by - ay) * t / L; if (y > A.height - 200 || m.blocked(x, y)) continue; const w = span(x, y, -(by - ay) / L, (bx - ax) / L); if (w < least) { least = w; at = [x | 0, y | 0]; } } }
        const built = A.trees.filter(t => A.homes.some(h => Math.abs(t[0] - h.x) < 64 && t[1] > h.y - 20 && t[1] < h.y + 110)).length;
        return { least, at, built, homes: A.homes.length }; });
      assert.ok(r.least >= 88, `${id}: the avenue narrows to ${r.least} at ${r.at}`); assert.equal(r.built, 0, id + ': a tree stands on a doorstep'); assert.ok(r.homes > 20);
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
  const todo = Object.entries(cases).filter(([n]) => n.includes(process.argv[2] || ''));   // four at a time: every case builds a 3D town, and more than that starve one another
  try { await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) { const [n, f] = todo.shift(); try { await f(browser); console.log('passed', n); } catch (e) { bad++; console.log('FAILED', n, '\n ', String(e.message).slice(0, 600)); } } })); } finally { await browser.close(); }
  if (bad) process.exit(1);
})();
