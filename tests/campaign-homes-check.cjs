// Doors you can see Bob walk through: the temples' steps, and the homes on a town's blocks.
// `node tests/campaign-homes-check.cjs [part of a case's name]`
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const H = require('../src/main/resources/static/js/campaign-homes.js');
const base = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8080';
const TOWNS = ['fire', 'ice', 'wind', 'earth', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];
const SOFT = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function open(b, area, more = {}, flat) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), errors = []; p.on('pageerror', e => errors.push(e.message));
  const run = { token: 'homes', area, phase: 'WORLD', playerName: 'Squire', gold: 30, level: 1, starterId: 'sundile', roster: [], story: { sparDone: true }, unlockedLandIds: ['fire', 'ice', 'wind', 'earth'], ralliedLandIds: [area],
    clearedRivalLandIds: ['fire', 'ice', 'wind', 'earth'], lands: [], wilds: {}, currentLand: { id: area, name: area, templeName: 'Temple', templeNext: 'SIEGE' },
    rooms: [{ id: area + '-temple', area, kind: 'temple', name: 'Temple', keeper: '' }], interior: null, ...more };
  const calls = [];
  await p.addInitScript(area => { localStorage.setItem('sieglingsCampaignToken', 'homes'); if (!sessionStorage.length) sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'homes', area, player: { x: 1100, y: 1900, facing: 'up', atlas: 1 }, at: Date.now() })); }, area);
  await p.route('**/api/**', r => {
    const u = r.request().url();
    if (u.endsWith('/api/campaign/room')) { const id = r.request().postDataJSON().roomId; calls.push(id); if (run.refuse) return r.fulfill({ status: 400, json: { message: 'That door is not in this area.' } }); run.interior = id; }
    return r.fulfill({ json: u.includes('/options') ? { starters: [] } : run });
  });
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: await q.text() + '\n;(()=>{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}})();' }); });
  await p.goto(base + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
  return { p, errors, calls, run };
}

const cases = {
  async 'the server knows a home by its door'() {
    const java = fs.readFileSync(path.join(__dirname, '../src/main/java/com/sieglings/campaign/CampaignPlaces.java'), 'utf8');
    const rule = new RegExp('^' + /HOUSE = [^"]*"([^"]+)"/.exec(java)[1] + '$');
    for (const t of TOWNS) { assert.ok(rule.test(t + '-house-1') && rule.test(t + '-house-99')); assert.ok(java.includes('new City("' + t + '"')); }
    assert.equal(H.parse('fire-home'), null); assert.equal(H.parse('wildlands-house-1'), null);
    assert.ok(rule.test('sanctuary-house-28') && H.parse('sanctuary-house-28') && java.includes('new City("sanctuary"'), 'Sanctuary City has its own rows');
  },
  async 'every household has a room it fits in, and its own things to say'() {
    const trees = H.trees(), said = new Set();
    for (const [name, plan] of Object.entries(H.PLANS)) {
      const hit = (x, y) => x < 90 || x > 550 || y < 136 || y > 572 || plan.props.some(p => Math.abs(x - p.x) < p.w / 2 + 8 && y > p.y - p.d && y < p.y + 9);
      assert.ok(!hit(...plan.who), name + ': nobody can stand there');
      for (let y = 380; y < 560; y += 10) assert.ok(!hit(320, y), name + ': the way to the door is blocked at ' + y);
    }
    for (const t of TOWNS) for (let n = 1; n < 70; n++) { const h = H.home(t, n); assert.ok(H.PLANS[h.plan] && trees[h.tree], t + n); }
    for (const [id, t] of Object.entries(trees)) for (const n of Object.values(t.nodes)) { assert.ok(!said.has(n.say), id + ' says what another says'); said.add(n.say); }
    for (const t of TOWNS) { const near = Array.from({ length: 50 }, (_, i) => H.home(t, i + 1).tree); assert.equal(new Set(near).size, 50, t + ' repeats a household within fifty doors'); }
  },
  async 'a push at any front door goes in, and only a push at it'(b) {
    const { p, errors } = await open(b, 'fire', {}, true);
    const towns = await p.evaluate(TOWNS => TOWNS.map(area => {
      const m = __m, run = { ...m.run, area, currentLand: { id: area, name: area }, rooms: [] }; m.load(m.root.parentNode, run, null, null, {});
      m.active = true; const got = []; m.onInteract = (act, a) => { got.push(a.roomId || act); return true; };
      const stuck = [];
      m.area.homes.forEach(h => {
        got.length = 0; m.player.x = h.x - 40; m.player.y = h.y + 16; m.stick = [1, 0]; for (let i = 0; i < 8; i++) m.step(.04);
        if (got.includes(h.roomId)) stuck.push(h.roomId + ' took him in as he passed');
        m.player.x = h.x; m.player.y = h.y + 28; m.stick = [0, -1]; got.length = 0; for (let i = 0; i < 6 && !got.length; i++) m.step(.04);
        if (got[0] !== h.roomId) stuck.push(h.roomId + ' → ' + got[0]);
      });
      // and there is a way to each from the gate
      const G = 20, seen = new Set(), key = (x, y) => x + ',' + y, [sx, sy] = m.area.spawn.map(v => Math.round(v / G)), todo = [[sx, sy]]; seen.add(key(sx, sy));
      for (const [x, y] of todo) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(x + i, y + j); if (!seen.has(k) && !m.blocked((x + i) * G, (y + j) * G)) { seen.add(k); todo.push([x + i, y + j]); } }
      m.area.homes.forEach(h => { if (![0, 1].some(a => [1, 2].some(b => seen.has(key(Math.floor(h.x / G) + a, Math.floor(h.y / G) + b))))) stuck.push(h.roomId + ' cannot be reached'); });
      return { area, n: m.area.homes.length, ids: new Set(m.area.homes.map(h => h.roomId)).size, stuck };
    }), TOWNS);
    for (const t of towns) { assert.ok(t.n >= 14, t.area + ' has ' + t.n + ' homes'); assert.equal(t.ids, t.n); assert.deepEqual(t.stuck, [], t.area); }
    console.log('   homes:', towns.map(t => t.area + ' ' + t.n).join(', ')); assert.deepEqual(errors, []); await p.close();
  },
  async 'in at a door, a talk, and out again to the same step'(b) {
    const { p, errors, calls, run } = await open(b, 'fire');
    const door = await p.evaluate(() => { const h = __m.area.homes.find(h => !CampaignHomes.home('fire', CampaignHomes.parse(h.roomId).n).empty); __m.player.x = h.x + 20; __m.player.y = h.y + 40; __m.player.facing = 'down'; __m.step(0); return h; });
    assert.equal(await p.evaluate(() => __m.near?.roomId), door.roomId); await p.keyboard.press('e');
    await p.waitForFunction(id => __m.area.id === id && __m.active, door.roomId, { timeout: 25000 }); assert.deepEqual(calls, [door.roomId]);
    const spot = await p.evaluate(() => { const a = __m.area.actors.find(a => a.act === 'room-keeper'), at = __m.actorPosition(a); __m.player.x = at.x; __m.player.y = at.y; const shut = __m.blocked(at.x, at.y); __m.step(0); return { shut, near: __m.near?.act }; });
    assert.deepEqual(spot, { shut: false, near: 'room-keeper' }); await p.keyboard.press('e');
    const talk = await p.evaluate(() => JSON.parse(render_game_to_text()).dialogue); assert.ok(talk.text.length > 10); await p.keyboard.press('Escape');
    if (process.env.SHOT) { await p.waitForTimeout(1200); await p.screenshot({ path: process.env.SHOT + '/in.png' }); }
    await p.evaluate(() => __m.onInteract('leave-room', { act: 'leave-room' }));
    await p.waitForFunction(() => __m.area.id === 'fire' && __m.active && !__m.path, null, { timeout: 25000 });
    const out = await p.evaluate(() => ({ x: __m.player.x, y: __m.player.y })); assert.ok(Math.abs(out.x - door.x) < 3 && Math.abs(out.y - door.y - 16) < 3, JSON.stringify([out, door]));
    run.refuse = true; await p.evaluate(id => __m.onInteract('enter-room', __m.area.homes.find(h => h.roomId === id)), door.roomId);   // the server says no: he is back on the step
    await p.waitForFunction(n => __m.active && !__m.path && !__m.doorstep && __m.player.y > n + 10, door.y, { timeout: 8000 }); assert.equal(calls.length, 3);
    assert.deepEqual(errors, []); await p.close();
  },
  async 'into the temple hall by its steps, and down them again'(b) {
    const { p, errors, calls } = await open(b, 'wind');
    const foot = await p.evaluate(() => { const m = __m, a = m.area.actors.find(a => a.landmark), r = m.doorFor(a).ramp, pad = m.padFor(m.area), f = m.world3d.rampSpot(r, 0, r.foot + .5); m.player.x = f[0] * 40 - pad.l; m.player.y = f[1] * 40 - pad.t; m.step(0); return [m.player.x, m.player.y]; });
    await p.keyboard.down('ArrowUp'); await p.waitForFunction(() => __m.area.id === 'wind-temple' && __m.active, null, { timeout: 40000 }); await p.keyboard.up('ArrowUp');
    assert.deepEqual(calls, ['wind-temple']);
    await p.evaluate(() => __m.onInteract('leave-room', { act: 'leave-room' }));
    await p.waitForFunction(() => __m.area.id === 'wind' && __m.active && !__m.path, null, { timeout: 40000 }); await p.waitForTimeout(600);
    const out = await p.evaluate(() => [__m.player.x, __m.player.y, __m.world3d.groundY((__m.player.x + __m.padFor(__m.area).l) / 40, (__m.player.y + __m.padFor(__m.area).t) / 40), __m.blocked(__m.player.x, __m.player.y)]);
    assert.ok(Math.hypot(out[0] - foot[0], out[1] - foot[1]) < 8 && out[2] < .02 && !out[3], JSON.stringify([foot, out])); assert.equal(calls.length, 2, 'he stays out');
    assert.deepEqual(errors, []); await p.close();
  }
};
// Three towns to a case: three.js without a graphics card is slow.
for (let i = 0; i < 12; i += 3) cases['the temple steps carry him to the door: ' + TOWNS.slice(i, i + 3).join(', ')] = async b => {
  for (const area of TOWNS.slice(i, i + 3)) {
    const { p, errors } = await open(b, area);
    const got = await p.evaluate(() => {
      const m = __m, w = m.world3d, pad = m.padFor(m.area), a = m.area.actors.find(a => a.landmark), door = m.doorFor(a), r = door.ramp, put = (u, v) => { const q = w.rampSpot(r, u, v); m.player.x = q[0] * 40 - pad.l; m.player.y = q[1] * 40 - pad.t; };
      const y = () => w.groundY((m.player.x + pad.l) / 40, (m.player.y + pad.t) / 40), out = { door: r.steps.at(-1)[1] * r.k, climbs: [] }; let went = null; m.onInteract = (act, q) => { went = q; return true; };
      m.active = true;
      for (const u of [-.25, 0, .25]) {   // straight up the screen, however the temple is turned
        put(u, r.foot + .3); m.armDoors(); door.armed = true; went = null; m.stick = [0, -1]; m.pointer = 1; const from = y(); let last = from, drop = false, i = 0;
        for (; i < 90 && !went; i++) { m.step(.04); if (y() < last - .001) drop = 'climb ' + [i, last, y()]; last = y(); m.walkThroughDoors(); }
        if (went) { m.stick = [0, 0]; const id = went; went = null; m.goIn(id, () => { went = id; }); for (i = 0; i < 60 && m.path; i++) { m.step(.04); if (y() < last - .001) drop = 'in ' + [i, last, y(), m.player.x, m.player.y, JSON.stringify(m.path), door.approachX * 40 - pad.l, door.approachZ * 40 - pad.t]; last = y(); } m.doorstep = null; }   // the last stride is his own
        out.climbs.push({ from, top: last, drop, went: went && went.label });
      }
      m.stick = [0, 1]; for (let i = 0; i < 60; i++) m.step(.04); out.down = y();
      { // the foot of the steps joins the street
        const f = w.rampSpot(r, 0, r.foot + .3), G = 8, sx = m.area.spawn[0], sy = m.area.spawn[1], seen = new Set([sx + ',' + sy]), q = [[sx, sy]]; let near = 1e9;
        for (const [x, y] of q) { near = Math.min(near, Math.hypot(x + pad.l - f[0] * 40, y + pad.t - f[1] * 40)); for (const [i, j] of [[G, 0], [-G, 0], [0, G], [0, -G]]) { const k = (x + i) + ',' + (y + j); if (!seen.has(k) && x + i > 0 && y + j > 0 && x + i < m.area.width && y + j < m.area.height && !m.blocked(x + i, y + j)) { seen.add(k); q.push([x + i, y + j]); } } }
        out.street = near; }
      // the button, from beside the steps: he goes round to them
      put(2.9, .4); went = null; m.stick = [0, 0]; let done = 0; m.goIn(a, () => { done++; }); let n = 0; while (m.path && n++ < 200) m.step(.04);
      out.button = { done, top: y() }; m.backOut(); out.back = m.blocked(m.player.x, m.player.y); m.comeOut(a); out.first = y(); n = 0; while (m.path && n++ < 200) m.step(.04); out.out = y(); out.free = !m.blocked(m.player.x, m.player.y);
      out.shut = m.area.homes.filter(h => m.blocked(h.x, h.y + 16) || !m.blocked(h.x, h.y - 20)).map(h => h.roomId);   // the street in 3D agrees with the flat one
      return out;
    });
    assert.deepEqual(got.shut, [], area); assert.ok(got.street < 12, area + ': no way from the gate to the foot of the steps ' + got.street);
    for (const c of got.climbs) assert.ok(c.from === 0 && !c.drop && c.went && Math.abs(c.top - got.door) < .12, area + JSON.stringify(got));
    assert.ok(got.down < .02 && got.button.done === 1 && Math.abs(got.button.top - got.door) < .05 && !got.back && Math.abs(got.first - got.door) < .05 && got.out < .02 && got.free, area + JSON.stringify(got));
    assert.deepEqual(errors, []); await p.close();
  }
};

(async () => {
  const only = process.argv[2] || '', names = Object.keys(cases).filter(n => n.includes(only)); let failed = 0;
  const b = await require(process.env.PLAYWRIGHT_MODULE || 'playwright').chromium.launch({ args: SOFT }), queue = names.slice();
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const n = queue.shift(); try { await cases[n](b); console.log('passed', n); } catch (e) { failed++; console.log('FAILED', n, '\n  ', e.message); } } }));
  await b.close(); process.exitCode = failed ? 1 : 0;
})();
