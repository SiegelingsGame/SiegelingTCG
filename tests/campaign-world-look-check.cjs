// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// The paper look of the walkable world: soft ground and regions, lit rooms, Elder cities, emblems, the fallbacks and the
// drawing budget. Name part of a case to run only that one.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 };

/** The 3D world alone, one still frame at a time. show(run, where) loads a place and draws one frame. */
async function world(browser, view = PHONE) {
  const page = await browser.newPage(view);
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(origin + '/campaign-area-fixture.html?area=metal');
  await page.waitForFunction(() => window.w3 && window.CampaignRooms);
  await page.addScriptTag({ url: '/js/campaign-paper-map-art.js' });
  await page.evaluate(() => {
    window.makeRun = (area, interior, rest) => ({ token: 't', area, interior: interior || null, gold: 1, ralliedLandIds: [area], clearedRivalLandIds: [], placeQuests: [], story: {},
      currentLand: { name: area }, wilds: { wildlands: [] }, rooms: ['shop', 'broker', 'trader', 'home'].map(kind => ({ id: area + '-' + kind, area, kind, name: kind, keeper: 'Keeper' })), ...rest });
    window.show = (run, at) => {
      const a = CampaignAdventureMap.describeArea(run); a.width = a.width || 1120; a.height = a.height || 820;
      w3[a.cave ? 'loadCave' : a.indoor ? 'loadInterior' : 'loadArea'](a, {}); w3.inkScene();
      window.place = a; window.at = at ? { x: at[0] / 40 + w3.origin.x, z: at[1] / 40 + w3.origin.z } : { x: w3.spawn.x, z: w3.spawn.z };
      draw(); return a;
    };
    window.draw = () => { w3.resize(); w3.camPos = null; w3._shadowTick = 3; w3.frame({ ...window.at, dir: 'up', walking: false, frame: 0, nearId: null }); };
    /** The picture as rows of [r, g, b], w across. */
    window.pixels = w => { draw(); const s = w3.renderer.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * s.height / s.width);
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(s, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, out = [];
      for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]); return { w: c.width, h: c.height, px: out }; };
    window.cost = () => { draw(); const info = w3.renderer.info; info.autoReset = false; info.reset(); w3._shadowTick = 3; w3.frame({ ...window.at, dir: 'up', walking: false, frame: 0, nearId: null });
      const all = info.render.calls; info.reset(); w3.renderer.shadowMap.needsUpdate = false; w3.renderer.setRenderTarget(w3.rt); w3.renderer.render(w3.scene, w3.camera); w3.renderer.setRenderTarget(null);
      const main = info.render.calls, tris = info.render.triangles, seen = new Set(); info.autoReset = true; let bytes = 0;
      w3.scene.traverse(o => [].concat(o.material || []).forEach(m => Object.values(m).concat(Object.values(m.userData?.uniforms || {}).map(u => u.value)).forEach(t => {
        if (!t?.isTexture || !t.image?.width || seen.has(t.uuid)) return; seen.add(t.uuid); bytes += t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1); })));
      return { all, main, tris, mb: bytes / 1048576 }; };
    window.hexDist = (rgb, hex) => { const n = parseInt(hex.slice(1), 16); return Math.hypot(rgb[0] - (n >> 16), rgb[1] - (n >> 8 & 255), rgb[2] - (n & 255)); };
  });
  return page;
}
const GATES = { ice: [2500, 320], wind: [330, 2100], fire: [4670, 2100], earth: [4200, 3520], sanctuary: [2500, 4126] };

const cases = {
  async 'the land takes each realm\'s own colour'(b) {
    const p = await world(b);
    const r = await p.evaluate(GATES => {
      const G = CampaignWorldGround, STOCK = CampaignPaperMapArt.STOCK, near = {};
      for (const [id, [x, y]] of Object.entries(GATES)) {
        const w = G.weights(x, y), c = [0, 0, 0];
        w.forEach((v, i) => { const n = parseInt((G.REGIONS[i] || G.HOME).ground.slice(1), 16); c[0] += v * (n >> 16); c[1] += v * (n >> 8 & 255); c[2] += v * (n & 255); });
        // the honey stock is Sanctuary's own yard; outside its walls the land is Wildlands meadow leaning to it
        near[id] = Object.keys(STOCK).filter(k => ['wildlands', ...Object.keys(GATES)].includes(k)).sort((a, b) => hexDist(c, STOCK[a][0]) - hexDist(c, STOCK[b][0]))[0];
      }
      const grid = run => { show(run); return w3.kinds.join() + Array.from(w3.solid).join('') + w3.circles.length; };
      const soft = grid(makeRun('wildlands')), sheets = w3.scene.children.filter(o => o.name === 'soft-ground').length;
      const looks = {}; for (const id in GATES) { at = { x: GATES[id][0] / 40 + w3.origin.x, z: GATES[id][1] / 40 + w3.origin.z }; draw(); looks[id] = w3.sun.color.getHexString() + w3.scene.fog.color.getHexString(); }
      G.forceTiles = true; const tiles = grid(makeRun('wildlands')); const forced = !w3._soft; G.forceTiles = false;
      G.breakShader = 'this is not a shader;'; const errors = console.error; console.error = () => 0; const broken = grid(makeRun('wildlands')); console.error = errors;
      const refused = !w3._soft && !w3.scene.getObjectByName('soft-ground'), drawn = new Set(pixels(60).px.map(String)).size; G.breakShader = '';
      show(makeRun('wildlands')); return { near, same: soft === tiles && soft === broken, sheets, forced, refused, drawn, back: !!w3._soft, looks: new Set(Object.values(looks)).size };
    }, GATES);
    assert.deepEqual(r.near, { ice: 'ice', wind: 'wind', fire: 'fire', earth: 'earth', sanctuary: 'wildlands' }, 'ground at each gate against the paper map\'s stock');
    assert.equal(r.looks, 5, 'light differs at the five gates');
    assert(r.sheets > 10, 'soft ground is drawn');
    assert(r.same, 'collision and tiles are the same whatever draws the ground');
    assert(r.forced && r.refused && r.drawn > 200, 'a refused shader falls back to tiles: ' + JSON.stringify(r));
    assert(r.back, 'and the soft ground returns');
    assert.deepEqual(p.errors, []);
  },

  async 'Bob stands out from the ground'(b) {
    const p = await world(b);
    const worst = await p.evaluate(GATES => {
      const grey = c => c[0] * .299 + c[1] * .587 + c[2] * .114, out = {};
      show(makeRun('wildlands'));
      for (const id in GATES) {   // his cream outline and dark hair against the ground beside him
        at = { x: GATES[id][0] / 40 + w3.origin.x, z: GATES[id][1] / 40 + w3.origin.z + (id === 'ice' ? 6 : id === 'sanctuary' ? -5 : 3) }; const { w, px } = pixels(390);
        const cy = Math.round(px.length / w * .47), box = (x0, x1) => { const v = []; for (let y = cy - 18; y < cy + 18; y++) for (let x = x0; x < x1; x++) v.push(grey(px[y * w + x])); return v.sort((a, b) => a - b); };
        const bob = box(180, 210), side = box(130, 165); out[id] = Math.max(Math.abs(bob[Math.floor(bob.length * .04)] - side[side.length >> 1]), Math.abs(bob[Math.floor(bob.length * .96)] - side[side.length >> 1]));
      }
      return out;
    }, GATES);
    for (const [id, v] of Object.entries(worst)) assert(v > 60, `${id}: grey difference ${v.toFixed(0)}`);
  },

  async 'rooms are lit, framed and inside the budget'(b) {
    const p = await world(b);
    const rooms = await p.evaluate(() => {
      const out = [], kinds = ['shop', 'broker', 'trader', 'home'];
      const list = ['fire', 'earth', 'ice', 'wind', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'].map((r, i) => [r, r + '-' + kinds[i % 4]])
        .concat([['sanctuary', 'provisions'], ['sanctuary', 'forge'], ['sanctuary', 'lodge'], ['fire', 'fire-broker'], ['fire', 'fire-trader'], ['fire', 'fire-home']]);
      for (const [area, id] of list) {
        show(makeRun(area, id)); const { px } = pixels(130), c = cost();
        const mean = [0, 1, 2].map(k => px.reduce((s, q) => s + q[k], 0) / px.length);
        out.push({ id, area, dark: px.filter(q => q[0] * .299 + q[1] * .587 + q[2] * .114 < 40).length / px.length, mean, ...c,
          arts: place.props.map(q => q.art).sort().join(), window: !!w3.scene.getObjectByName('room-window'), furniture: !!w3.scene.getObjectByName('room-furniture') });
      }
      return out;
    });
    for (const r of rooms) {
      assert(r.dark < (r.area === 'shadow' ? .15 : .08), `${r.id}: ${(r.dark * 100).toFixed(1)}% near black`);
      assert(r.main <= 70 && r.all <= 100 && r.mb <= 12 && r.tris <= 7000, `${r.id} budget: ${r.main}/${r.all} draws, ${r.tris} triangles, ${r.mb.toFixed(1)} MB`);
      assert(r.window && r.furniture, r.id + ' has its window and furniture');
    }
    assert.equal(new Set(rooms.filter(r => /^fire-|^sanct|^prov|^forge|^lodge/.test(r.id)).map(r => r.arts)).size, 6, 'four room plans and two of the Sanctuary\'s own (Provisions shares the shop\'s)');
    const realms = rooms.slice(0, 12), close = [];
    realms.forEach((x, i) => realms.slice(i + 1).forEach(y => { const d = Math.hypot(...x.mean.map((v, k) => v - y.mean[k])); if (d < 9) close.push(`${x.id} ~ ${y.id} ${d.toFixed(1)}`); }));
    assert(close.length === 0, 'realms told apart by colour alone: ' + close.join('; '));
    assert.deepEqual(p.errors, []);
  },

  async 'both views collide alike and every room can be used'(b) {
    const p = await world(b);
    const bad = await p.evaluate(() => {
      const bad = [], areas = ['sanctuary', 'fire', 'shadow'];
      for (const area of areas) for (const id of (area === 'sanctuary' ? ['provisions', 'forge', 'lodge'] : ['shop', 'broker', 'trader', 'home'].map(k => area + '-' + k))) {
        const a = show(makeRun(area, id, { cityKnights: ['pyla', 'tweeg', 'glacia'] })), flat = (x, y) => CampaignAdventureMap.prototype.blocked.call({ area: a }, x, y);
        for (let y = 100; y <= 600; y += 6) for (let x = 60; x <= 580; x += 6) if (flat(x, y) !== w3.isBlocked(x / 40, y / 40)) { bad.push(`${id}: ${x},${y} differs`); y = 999; break; }
        // walk out from the door mat in 8 px steps
        const seen = new Set(['320,500']), queue = [[320, 500]];
        while (queue.length) { const [x, y] = queue.pop(); for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) { const k = (x + dx) + ',' + (y + dy); if (!seen.has(k) && !flat(x + dx, y + dy)) { seen.add(k); queue.push([x + dx, y + dy]); } } }
        const near = (x, y, r) => [...seen].some(k => { const [a, b] = k.split(',').map(Number); return Math.hypot(a - x, b - y) <= r; });
        for (const act of a.actors) if (!near(act.x, act.y, 14)) bad.push(`${id}: cannot reach ${act.label}`);
        CampaignRooms.knightExit.forEach(([x, y]) => { if (y < 572 && flat(x, y)) bad.push(`${id}: the Knight's way out is blocked at ${x},${y}`); });
        // no pocket Bob could be left standing in, apart from behind the counter
        for (const d of w3.doors) if (w3.isBlocked(d.x, d.z)) bad.push(`${id}: the door's trigger is inside something`);
      }
      return bad;
    });
    assert.deepEqual(bad, []);
  },

  async 'cities look like their realm, carry its emblem and fit the budget'(b) {
    const p = await world(b);
    const cities = await p.evaluate(names => ['light', 'shadow', 'psychic', 'undead', 'fire', 'water'].map(id => {
      show(makeRun(id));
      const discs = []; w3.scene.traverse(o => { if (o.name === 'emblem-disc') discs.push(o.material.map === w3._emblemTex(id)); });
      const [cx, cy] = place.atlas.pins.C; at = { x: cx / 40, z: (cy + 60) / 40 }; const { px } = pixels(100);
      return { id, mean: [0, 1, 2].map(k => px.reduce((s, q) => s + q[k], 0) / px.length), crest: w3.scene.getObjectByName('atlas-crest-' + id)?.material.map === w3._emblemTex(id), discs, ...cost(),
        printed: names.filter(n => JSON.stringify(place).includes(n)) };
    }), ['Sunstep', 'Bell Terrace', 'Gleam Quarry', 'First Lantern', 'Unlit Archive', 'Nightmarket', 'Wickshade', 'Veilbreak', 'Folded Observatory', 'Glasswake', 'Pillowcross', 'Fractured Gallery', 'Lantern Barrow', 'Bellrest', 'March of Mounds', 'Last Watch']);
    cities.forEach((x, i) => {
      assert(x.crest && x.discs.length >= 2 && x.discs.every(Boolean), `${x.id}: floor seal, arena and temple share one emblem`);
      assert(x.main <= 180 && x.all <= 340 && x.tris <= 50000 && x.mb <= 50, `${x.id} budget: ${x.main}/${x.all} draws, ${x.tris} triangles, ${x.mb.toFixed(1)} MB`);
      assert.deepEqual(x.printed, [], x.id + ' prints none of the draft\'s unapproved names');
      cities.slice(i + 1).forEach(y => { const d = Math.hypot(...x.mean.map((v, k) => v - y.mean[k])); assert(d > 18, `${x.id} and ${y.id} look alike (${d.toFixed(0)})`); });
    });
    assert.deepEqual(p.errors, []);
  },

  async 'twelve clear emblems, and nothing leaks between places'(b) {
    const p = await world(b);
    const r = await p.evaluate(() => {
      const ids = Object.keys(CampaignEmblems.INKS), shots = ids.map(id => { const c = document.createElement('canvas'); c.width = c.height = 44; const g = c.getContext('2d'); g.fillStyle = '#bbb'; g.fillRect(0, 0, 44, 44); CampaignEmblems.paint(g, 22, 22, 21, id); return g.getImageData(0, 0, 44, 44).data; });
      let least = 1e9; shots.forEach((a, i) => shots.slice(i + 1).forEach(c => { let d = 0; for (let k = 0; k < a.length; k += 4) d += Math.abs(a[k] - c[k]) + Math.abs(a[k + 1] - c[k + 1]) + Math.abs(a[k + 2] - c[k + 2]); least = Math.min(least, d / (a.length / 4)); }));
      const walk = () => { ['light', 'fire-shop', 'wildlands', 'psychic-home', 'metal'].forEach(id => { const [area, kind] = id.split('-'); show(makeRun(area, kind && id)); }); const m = w3.renderer.info.memory; return [m.textures, m.geometries]; };
      walk(); return { n: ids.length, least, first: walk(), last: walk() };
    });
    assert.equal(r.n, 12); assert(r.least > 25, 'two emblems are too alike at 44px: ' + r.least);
    assert(r.last[0] <= r.first[0] + 2 && r.last[1] <= r.first[1] + 2, `memory after five more places: ${r.first} to ${r.last}`);
  },
};

(async () => {
  const only = process.argv[2], names = Object.keys(cases).filter(n => !only || n.includes(only));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  for (const n of names) {
    const t = Date.now();
    try { await cases[n](browser); console.log('passed', n, ((Date.now() - t) / 1000).toFixed(1) + 's'); } catch (e) { failed++; console.log('FAILED', n, '\n  ', e.message); }
    for (const c of browser.contexts()) await c.close();
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
