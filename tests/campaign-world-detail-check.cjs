// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// The finer look of the walkable world: paving without seams, Gloamwood in layers, land outside every gate, grouped open
// country, what notices Bob, emblems in their notch's colours. Name part of a case to run only that one.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { world, origin } = require('./campaign-world-look-check.cjs');
const CITY = ['fire', 'earth', 'ice', 'wind', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];

/** In the page: Lab colours, calm area (no edge within a small square) and pictures of chosen meshes. */
async function tools(p) {
  await p.evaluate(() => {
    window.lab = c => { const f = c.map(v => { v /= 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; }), g = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
      const x = g((.4124 * f[0] + .3576 * f[1] + .1805 * f[2]) / .9505), y = g(.2126 * f[0] + .7152 * f[1] + .0722 * f[2]), z = g((.0193 * f[0] + .1192 * f[1] + .9505 * f[2]) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
    window.gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    /** Share of the rows from `from` (0 to 1) down that is calm, and the biggest calm rectangle, as docs/abc-loop/walkable-world/calm.py. */
    window.calm = from => {
      const { w, h, px } = pixels(195), L = px.map(lab).map(q => [q[0] * 2.55, q[1], q[2]]), y0 = Math.floor(h * from), flat = []; let n = 0;
      // light smoothing, as the script's, so paper grain is not read as an edge
      const S = L.map((q, i) => { const x = i % w, y = Math.floor(i / w), t = [0, 0, 0]; let k = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (x + a < 0 || y + b < 0 || x + a >= w || y + b >= h) continue; const v = L[(y + b) * w + x + a], u = a && b ? 1 : a || b ? 2 : 4; k += u; for (let c = 0; c < 3; c++) t[c] += v[c] * u; } return t.map(v => v / k); });
      for (let y = y0; y < h; y++) for (let x = 0; x < w; x++) { const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3]; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { if (x + a < 0 || y + b < 0 || x + a >= w || y + b >= h) continue; const v = S[(y + b) * w + x + a]; for (let c = 0; c < 3; c++) { if (v[c] < lo[c]) lo[c] = v[c]; if (v[c] > hi[c]) hi[c] = v[c]; } } const q = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < 9; flat.push(q); n += q; }
      const col = Array(w).fill(0); let best = 0;
      for (let i = 0; i < flat.length; i += w) { for (let x = 0; x < w; x++) col[x] = flat[i + x] ? col[x] + 1 : 0; for (let x = 0; x < w; x++) { let m = col[x]; for (let e = x; e < w && m; e++) { m = Math.min(m, col[e]); best = Math.max(best, m * (e - x + 1)); } } }
      return [n / flat.length, best / flat.length];
    };
    /** Mean Lab colour of the parts of these meshes that can be seen; every mesh keeps its own shading. */
    window.colourOf = pick => {
      const { px } = pixels(195), was = [], PINK = new THREE.MeshBasicMaterial({ color: '#ff00ff', fog: false });
      w3.scene.traverse(o => { if (o.isMesh && pick(o)) { was.push([o, o.material]); o.material = PINK; } });
      const got = pixels(195).px, t = [0, 0, 0]; let n = 0; was.forEach(([o, m]) => { o.material = m; });
      got.forEach((q, i) => { if (Math.hypot(q[0] - px[i][0], q[1] - px[i][1], q[2] - px[i][2]) > 30 && q[0] - q[1] > 90 && q[2] - q[1] > 60) { const c = lab(px[i]); n++; for (let k = 0; k < 3; k++) t[k] += c[k]; } });
      return { n, lab: t.map(v => v / n) };
    };
  });
}

// Lab distance from the ground at Gloamwood's seal. Mean colours, light and dark sides together.
const LAYERS = { landmark: 35, trees: 20, paving: 28 };

const cases = {
  async 'the paving has no seam'(b) {
    const p = await world(b); await tools(p);
    const r = await p.evaluate(ids => ids.concat('sanctuary').map(id => {
      const run = makeRun(id, null, id === 'sanctuary' ? { rooms: [] } : {}); show(run); const m = w3.scene.getObjectByName('paving'), c = m.material.map.image, w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
      const step = (a, b) => Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]), sum = (n, f) => { let s = 0; for (let i = 0; i < n; i++) s += f(i); return s / n; };
      // The change from one line of dots to the next: across the sheet's edge it may be no sharper than its sharpest joint inside.
      const across = x => sum(h, y => step((y * w + x) * 4, (y * w + (x + w - 1) % w) * 4)), down = y => sum(w, x => step((y * w + x) * 4, ((y + h - 1) % h * w + x) * 4));
      let inX = 0, inY = 0; for (let k = 3; k < w - 2; k++) { inX = Math.max(inX, across(k)); inY = Math.max(inY, down(k)); }
      return { id, edge: Math.max(across(0) / inX, down(0) / inY) };
    }), CITY);
    console.log('  paving, step at the edge / sharpest inside, worst:', Math.max(...r.map(q => q.edge)).toFixed(2));
    r.forEach(q => assert(q.edge <= 1.1, `${q.id}: a seam every four tiles of paving (${q.edge.toFixed(2)} times the sharpest joint)`));
  },

  async 'Gloamwood reads in layers'(b) {
    const p = await world(b); await tools(p);
    const g = await p.evaluate(() => {
      show(makeRun('shadow')); const [cx, cy] = place.atlas.pins.C, out = {}; w3.scene.fog = null; const trees = new Set(w3.trees.flatMap(t => t.inst.map(i => i.mesh)));
      at = { x: cx / 40, z: (cy + 60) / 40 };
      out.ground = colourOf(o => o.name === 'soft-ground'); out.landmark = colourOf(o => o.name === 'landmark-shadow'); out.paving = colourOf(o => o.name === 'paving'); out.trees = colourOf(o => trees.has(o)); return out;
    });
    const far = k => { const a = g[k].lab, c = g.ground.lab; return Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]); };
    console.log('  Gloamwood, distance from the ground:', ['landmark', 'trees', 'paving'].map(k => k + ' ' + far(k).toFixed(1)).join(', '), 'paving lighter by', (g.paving.lab[0] - g.ground.lab[0]).toFixed(1));
    ['ground', 'landmark', 'trees', 'paving'].forEach(k => assert(g[k].n > 150, 'too little of the ' + k + ' in the picture to judge: ' + g[k].n));
    assert(far('landmark') >= LAYERS.landmark && far('trees') >= LAYERS.trees && far('paving') >= LAYERS.paving && g.paving.lab[0] - g.ground.lab[0] >= 10, 'Gloamwood sinks into one violet');
  },

  async 'land, a road and things to see outside every gate'(b) {
    const p = await world(b); await tools(p);
    const r = await p.evaluate(ids => {
      const list = ids.map(id => [id]).concat(CampaignRooms.villages.map(v => ['wildlands', v.id])), out = [];
      for (const [area, inside] of list) {
        show(makeRun(area, inside)); const s = w3.spawn, c = calm(2 / 3), box = w3.scene.getObjectByName('outside-gate'), id = inside || area; if (!box) { out.push({ id, none: true }); continue; }
        const v = new THREE.Vector3(), onScreen = g => { v.set(g.x, 0, g.z).project(w3.camera); return Math.abs(v.x) < .95 && Math.abs(v.y) < .95; };
        // the bottom edge must show land and road, at every size the game is played at: the picture's ground is looked up tile by tile
        const ray = new THREE.Raycaster(), edge = {}; for (const [w, h] of [[390, 844], [320, 568], [844, 390], [1920, 1080]]) { w3.camera.aspect = w / h; w3.camera.updateProjectionMatrix(); w3.camera.updateMatrixWorld(true); const land = []; for (let x = -1; x <= 1; x += .1) { ray.setFromCamera({ x, y: -.99 }, w3.camera); land.push(ray.intersectObject(w3.scene, true).length > 0); } edge[w + 'x' + h] = land.every(Boolean); }
        w3._size = null; out.push({ id, calm: c[0], big: c[1], groups: w3.apron.filter(onScreen).length, edge, city: !inside });
      }
      return out;
    }, CITY);
    for (const [name, list] of [['cities', r.filter(q => q.city)], ['hamlets', r.filter(q => !q.city)]]) console.log(`  ${name}, lower third: calm up to ${Math.round(Math.max(...list.map(q => q.calm)) * 100)}%, biggest calm ${(Math.max(...list.map(q => q.big)) * 100).toFixed(1)}%, fewest groups ${Math.min(...list.map(q => q.groups))}`);
    r.forEach(q => { assert(!q.none, q.id + ' has nothing outside its gate'); assert(q.groups >= 3, q.id + ': too little outside the gate: ' + q.groups); assert(q.calm <= (q.city ? .30 : .35) && q.big <= (q.city ? .06 : .07), `${q.id}: bare outside the gate: ${(q.calm * 100).toFixed(0)}% calm, biggest ${(q.big * 100).toFixed(1)}%`); for (const k in q.edge) assert(q.edge[k], `${q.id}: the land stops short at ${k}`); });
    assert.deepEqual(p.errors, []);
  },

  async 'open country in groups, with nothing new in the way'(b) {
    const p = await world(b); await tools(p);
    const r = await p.evaluate(() => {
      const run = makeRun('wildlands'), C = CampaignGroundCover, was = C.openLand, grid = () => w3.kinds.join() + Array.from(w3.solid).join('') + JSON.stringify(w3.circles), out = {}, time = [];
      C.openLand = () => []; show(run); const before = grid(); C.openLand = function (...a) { const t = performance.now(), v = was.apply(this, a); time.push(performance.now() - t); return v; };
      for (let i = 0; i < 4; i++) show(run); C.openLand = was; out.same = before === grid(); out.ms = Math.min(...time);
      const g = w3.cover, W = w3.mapW, H = w3.mapH, n = [], kinds = [], road = (x, z, d) => { for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) if (i * i + j * j <= d * d && w3.kinds[Math.floor(z + j) * W + Math.floor(x + i)] === 'road') return true; };
      let tris = 0; w3.scene.traverse(o => { if (o.name === 'ground-cover') tris += o.geometry.attributes.position.count / 3; }); out.per = tris / g.length;
      for (let z = 14; z < H - 12; z += 5) for (let x = 10; x < W - 10; x += 5) { if (w3.isBlocked(x, z) || road(x, z, 6)) continue; const v = g.filter(q => Math.abs(q.x - x) < 4.2 && q.z > z - 9 && q.z < z + 5.5); n.push(v.length); kinds.push(new Set(v.map(q => q.kind)).size); }
      const at_ = (a, f) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * f)]; out.n = [.05, .5, .95].map(f => at_(n, f)); out.kinds = [.05, .5].map(f => at_(kinds, f));
      const by = {}; g.forEach(q => { const k = q.kind + q.colour; (by[q.set] = by[q.set] || {})[k] = (by[q.set][k] || 0) + 1; }); out.top = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0])]));
      out.onRoad = g.filter(q => road(q.x, q.z, 0)).length;
      out.near = place.actors.filter(a => a.act !== 'travel').filter(a => g.some(q => q.kind === 'tall' && Math.hypot(q.x - w3.origin.x - a.x / 40, q.z - w3.origin.z - a.y / 40) < 1)).map(a => a.label);
      out.spots = [[1500, 3000], [3600, 3000], [1700, 1500], [900, 3000], [3500, 1300]].map(([x, y]) => { at = { x: x / 40 + w3.origin.x, z: y / 40 + w3.origin.z }; return { at: x + ',' + y, calm: calm(0), ...cost() }; });
      return out;
    });
    console.log('  groups on a screen, poorest / middle / richest:', r.n.join(' / ') + ', kinds', r.kinds.join(' / ') + `, ${Math.round(r.per)} triangles a group, ${r.ms.toFixed(0)} ms`); console.log('  C\'s five spots:', r.spots.map(s => `${Math.round(s.calm[0] * 100)}% (${(s.calm[1] * 100).toFixed(1)}%)`).join(', '));
    assert(r.same, 'the ground cover changed what stops Bob'); assert.equal(r.onRoad, 0, 'a group lies on a road'); assert.deepEqual(r.near, [], 'something tall stands in front of a person');
    assert(r.n[0] >= 3 && r.n[1] >= 6 && r.n[1] <= 8 && r.n[2] <= 11, 'groups on a screen: ' + r.n); assert(r.kinds[0] >= 2 && r.kinds[1] >= 3, 'kinds on a screen: ' + r.kinds); assert(r.per <= 170, 'triangles a group: ' + r.per);
    r.spots.forEach(s => assert(s.calm[0] <= .44 && s.calm[1] <= .04, `${s.at} is bare: ${(s.calm[0] * 100).toFixed(0)}% calm, biggest ${(s.calm[1] * 100).toFixed(1)}%`));
    r.spots.forEach(s => assert(s.main <= 80 && s.tris <= 60000 && s.mb <= 33, `budget at ${s.at}: ${s.main} draws, ${s.tris} triangles, ${s.mb} MB`));
    const sets = Object.entries(r.top); sets.forEach(([a, x], i) => sets.slice(i + 1).forEach(([c, y]) => assert(x.filter(k => y.includes(k)).length < 2, `${a} and ${c} are strewn alike`)));
    assert.deepEqual(p.errors, []);
  },

  async 'wild Siegelings and people stand clear of the ground cover'(b) {
    const p = await world(b);
    const r = await p.evaluate(async () => {
      const cards = ['sundile', 'fawny', 'cacty', 'breezee', 'frostag', 'squirebud'].map((id, i) => ({ id, name: 'Wild ' + i, rarity: 'COMMON' })); show(makeRun('wildlands', null, { wilds: { wildlands: cards } }));
      await new Promise(q => setTimeout(q, 4000)); const PINK = new THREE.MeshBasicMaterial({ color: '#ff00ff', fog: false, side: THREE.DoubleSide }), cover = []; w3.scene.traverse(o => { if (o.name === 'ground-cover') cover.push(o); });
      const out = [];
      draw(); for (const n of w3.npcs) {
        const m = n.a?.mesh; if (!m) { out.push([n.kind, 'no figure']); continue; } n.mesh = m; at = { x: m.position.x, z: m.position.z + 1.5 }; const was = m.material, bob = w3.actors.player; draw(); if (!m.visible) { out.push([n.kind, 'not drawn']); continue; }
        const count = () => { draw(); [bob, w3.actors.follower].filter(Boolean).forEach(a => { a.mesh.visible = a.shadow.visible = false; }); n.mesh.material = PINK; const g = w3.renderer; g.setRenderTarget(w3.rt); g.render(w3.scene, w3.camera); const w = w3.rt.width, h = w3.rt.height, d = new Uint8Array(w * h * 4); g.readRenderTargetPixels(w3.rt, 0, 0, w, h, d); g.setRenderTarget(null); n.mesh.material = was; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 30 && d[i + 2] > 240) k++; return k; };
        const seen = count(); cover.forEach(o => { o.visible = false; }); const all = count(); cover.forEach(o => { o.visible = true; }); out.push([n.kind || n.id, all, +(1 - seen / Math.max(1, all)).toFixed(3)]);
      }
      return out;
    });
    const ok = r.filter(q => q[1] > 100), wild = r.filter(q => q[0] === 'wild'); console.log('  drawn', ok.length, 'of', r.length, '- most hidden:', Math.max(...ok.map(q => q[2])), JSON.stringify([...new Set(r.map(q => q[0]))]), wild.length, 'wild');
    assert(ok.length >= 8, 'too few people to judge: ' + JSON.stringify(r)); ok.forEach(q => assert(q[2] <= .1, `${q[0]} is hidden by the ground cover: ${Math.round(q[2] * 100)}%`));
  },

  async 'no tree hides Bob'(b) {
    const p = await world(b);
    const r = await p.evaluate(() => {
      const bad = [], PINK = new THREE.MeshBasicMaterial({ color: '#ff00ff', fog: false }); let n = 0;
      for (const id of ['shadow', 'undead', 'wildlands']) {
        show(makeRun(id)); const own = w3.trees.filter(t => t.x > 1 && t.z > 3 && t.x < w3.mapW - 1 && t.z < w3.mapH - 1), step = Math.ceil(own.length / 25);
        own.forEach((t, i) => { if (i % step) return; for (const [dx, dz] of [[0, -.75], [.5, -1.1], [-.6, -1.6], [0, -2.2]]) {
          const x = t.x + dx, z = t.z + dz; if (w3.isBlocked(x, z)) continue; at = { x, z }; w3.camPos = null; w3.frame({ x, z, dir: 'up', walking: false, frame: 0, nearId: null });
          // how much of a tree still stands solid between the camera and his head: cast a ray to it
          const head = new THREE.Vector3(x, .75, z), from = w3.camera.position, ray = new THREE.Raycaster(from, head.clone().sub(from).normalize(), 0, from.distanceTo(head) - .2), solid = new Set(w3.trees.flatMap(q => q.inst.map(k => k.mesh))); w3.scene.updateMatrixWorld(true); n++;
          if (ray.intersectObjects([...solid], false).length) bad.push(id + ' ' + Math.round(t.x * 10) / 10 + ',' + Math.round(t.z * 10) / 10 + ' from ' + dx + ',' + dz); } });
      }
      return { n, bad };
    });
    console.log('  stood behind trees', r.n, 'times'); assert(r.n > 100); assert(r.bad.length <= r.n * .02, `${r.bad.length} of ${r.n} times a solid tree covered him: ${r.bad.slice(0, 5)}`);
  },

  async 'three landmarks notice Bob, and hold still when asked to'(b) {
    for (const calm of [false, true]) {
      const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: calm ? 'reduce' : 'no-preference' }); await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
      await p.goto(origin + '/campaign-area-fixture.html?area=metal'); await p.waitForFunction(() => window.w3 && window.CampaignRooms);
      const r = await p.evaluate(() => ['undead', 'fire', 'shadow', 'water'].map(id => {
        const a = CampaignAdventureMap.describeArea({ token: 't', area: id, interior: null, gold: 1, ralliedLandIds: [], clearedRivalLandIds: [], placeQuests: [], story: {}, currentLand: { name: id }, wilds: {}, rooms: [] }); w3.loadArea(a, {}); w3.resize(); w3.frame({ x: w3.spawn.x, z: w3.spawn.z, dir: 'up', walking: false, frame: 0, nearId: null });
        const M = w3.cityMoves, bob = w3.actors.player.mesh.position, door = M[0].door, look = () => M.map(m => m.g.visible ? [m.g.position.y, m.g.rotation.z, m.g.scale.x].map(v => v.toFixed(3)).join() : 'off').join(' ');
        const far = () => bob.set(door.x, 0, door.z + 8), near = () => bob.set(door.x, 0, door.z + 1), shot = t => { CampaignCity.step(w3, t * 1000); return look(); };
        const plain = {}; for (const t of [100, 100.2, 100.6, 102.5, 104.2, 109]) { far(); shot(50); plain[t] = shot(t); }   // the same moments with nobody near
        far(); shot(99); near(); const got = {}; got[100] = shot(100); for (const t of [100.2, 100.6, 102.5]) got[t] = shot(t); far(); shot(103); near(); shot(104); got[104.2] = shot(104.2); far(); shot(106); near(); shot(108.8); got[109] = shot(109);
        return { id, differs: Object.keys(plain).sort((a, b) => a - b).filter(t => plain[t] !== got[t]).join(), lit: got[102.5].split(' ').filter(q => q !== 'off').length };
      }));
      const get = id => r.find(q => q.id === id).differs;
      if (calm) { assert.equal(get('undead'), '', 'the bell must not nod'); assert.equal(get('fire'), '', 'the hearth must not puff'); assert.equal(get('shadow'), '100,100.2,100.6,102.5,104.2,109', 'the lanterns light at once and stay lit'); }
      else { assert.equal(get('undead'), '100.2,100.6,109', 'the bell nods once and then rests for eight seconds'); assert.equal(get('fire'), '100,100.2,100.6,109', 'one smoke ring, then a rest'); assert.equal(get('shadow'), '100.2,100.6,102.5,104.2,109', 'the lanterns swell and stay lit'); }
      assert.equal(get('water'), '', 'only three landmarks notice him'); await p.close();
    }
  },

  async 'a flat bridge is a boardwalk along its road'(b) {
    const p = await world(b);
    const r = await p.evaluate(ids => {
      const host = document.createElement('div'); host.style.cssText = 'width:390px;height:844px'; document.body.append(host); const m = new CampaignAdventureMap(() => {}, () => {});
      return ids.flatMap(id => {
        m.load(host, makeRun(id), null); m.paintTerrain(); const { atlas, width: W } = m.area, M = (m.terrain.width - W) / 2, P = W / 11, walk = q => !!q && !'#KS'.includes(q);
        return atlas.bridges.map(([y, x]) => {
          const east = walk(atlas.grid[y][x - 1]) && walk(atlas.grid[y][x + 1]), at = (along, over) => { const [dx, dy] = east ? [along, over] : [over, along];
            return [...m.terrainCtx.getImageData(Math.round((x + .5) * P + M + dx), Math.round((y + .5) * P + M + dy), 1, 1).data].slice(0, 3); };
          // a dark rail on each side of the road, and wood, not water, where Bob steps on and off
          return { at: `${id} ${y},${x}`, rails: [-47, 47].every(o => [-30, 0, 30].every(a => at(a, o)[0] < 125)), ends: [-42, 42].every(a => { const c = at(a, 0); return c[0] > c[2] + 30; }) };
        });
      });
    }, CITY);
    assert(r.length >= 20, 'every town has a bridge'); r.forEach(q => { assert(q.rails, q.at + ': no rail along the road'); assert(q.ends, q.at + ': water at the end of the boards'); });
  },

  async 'a flat town is one sheet, in its realm\'s colour'(b) {
    const p = await world(b); await tools(p);
    const r = await p.evaluate(ids => {
      const host = document.createElement('div'); host.style.cssText = 'width:390px;height:844px'; document.body.append(host); const m = new CampaignAdventureMap(() => {}, () => {});
      return ids.map(id => {
        m.load(host, makeRun(id), null); m.paintTerrain(); const { atlas, width: W, height: H } = m.area, g = m.terrainCtx, M = (m.terrain.width - W) / 2, P = W / 11;
        const mean = (x, y, w, h) => { const d = g.getImageData(x + M, y + M, w, h).data, t = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) t[k] += d[i + k]; return lab(t.map(v => v / d.length * 4)); };
        const base = lab([1, 3, 5].map(i => parseInt(CampaignAdventureMap.ATLAS_GROUND[id][0].slice(i, i + 2), 16))), walk = c => !!c && !'#KS'.includes(c), lots = atlas.lotCells.map(String);
        const page = [], lot = [], floor = [], river = id === 'ice' ? 6 : id === 'wind' ? 8 : -9;
        atlas.grid.forEach((row, y) => [...row].forEach((code, x) => { if (Math.abs(x - river) < 2) return; if (!walk(code)) (lots.includes(y + ',' + x) ? lot : page).push(mean((x + .3) * P, (y + .3) * P, P * .4, P * .4)); else if (code === '.') floor.push(mean((x + .04) * P, (y + .04) * P, P * .12, P * .12)); }));
        const rim = [.1, .3, .7, .9].map(f => mean(W * f - 30, H + 20, 60, 40)), sill = Math.max(...[.1, .25, .75, .9].map(f => gap(mean(W * f - 40, H - 14, 80, 12), mean(W * f - 40, H + 2, 80, 12))));
        const gx = atlas.pins.G[0], past = gap(mean(gx + 64, H - 40, 26, 20), mean(gx + 64, H + 50, 26, 20));   // the floor beside the road runs on
        const avg = l => [0, 1, 2].map(k => l.reduce((a, q) => a + q[k], 0) / l.length), far = l => gap(avg(l), base);
        return { id, page: far(page), lot: lot.length ? far(lot) : 0, rim: far(rim), floor: far(floor), sill, past };
      });
    }, CITY);
    const worst = k => r.reduce((a, q) => q[k] > a[k] ? q : a);
    console.log('  flat towns, distance from the realm\'s ground, worst:', ['page', 'lot', 'rim', 'floor', 'sill', 'past'].map(k => `${k} ${worst(k)[k].toFixed(1)} (${worst(k).id})`).join(', '));
    r.forEach(q => { ['page', 'lot', 'rim', 'floor'].forEach(k => assert(q[k] < 16, `${q.id}: the ${k} is another colour (${q[k].toFixed(1)})`)); assert(Math.max(q.sill, q.past) < 6, `${q.id}: a ruled line under the gate (${q.sill.toFixed(1)}, ${q.past.toFixed(1)})`); });
  },

  async 'a hamlet ends in no ruled line, and its paving stays on the road'(b) {
    const p = await world(b); await tools(p);
    const r = await p.evaluate(() => CampaignRooms.villages.map(v => {
      show(makeRun('wildlands', v.id)); const W = w3.mapW, H = w3.mapH, a = w3.apronRoad, sand = w3.kinds.slice((H - 2) * W, H * W).filter(k => k === 'sand').length;
      if (!a) return { id: v.id, sand, off: 99, agree: 0 };
      const drawn = CampaignWorldGround.roadAt(a.kinds, a.W, a.H), off = a.laid.flat().filter(q => drawn(q[0] - a.x, q[1] - a.z) < .5).length;
      // The sum is a copy of the shader's, so check it against the shader: the road painted flat pink, read back point by point.
      w3.scene.fog = null; const box = w3.scene.getObjectByName('outside-gate'), ground = box.children.find(o => o.name === 'soft-ground'), u = ground.material.userData.uniforms; at = { x: W / 2, z: H + 3 };
      w3.scene.traverse(o => { if (o.isMesh || o.isSprite || o.isPoints) o.visible = o.name === 'soft-ground' && o.parent === box; });
      const was = u.gRoad.value, pink = new THREE.DataTexture(new Uint8Array([255, 0, 255, 255]), 1, 1, THREE.RGBAFormat); pink.needsUpdate = true; u.gRoad.value = pink; const { w, h, px } = pixels(390); u.gRoad.value = was; pink.dispose();
      let n = 0, same = 0; const q = new THREE.Vector3();
      for (let x = -4; x < a.W - 16; x += .3) for (let z = .4; z < 8; z += .3) {
        const s = drawn(x - a.x + W / 2 - 4, z), on = s > .47; const near = Math.abs(s - .47); if (near < .05 || near > .3) continue; q.set(x + W / 2 - 4, 0, H + z).project(w3.camera); if (Math.abs(q.x) > .95 || Math.abs(q.y) > .95) continue;
        const c = px[Math.floor((1 - q.y) / 2 * h) * w + Math.floor((q.x + 1) / 2 * w)]; n++; if ((c[0] - c[1] > 40 && c[2] - c[1] > 40) === on) same++;
      }
      return { id: v.id, sand, off, agree: same / n, n, laid: a.laid.length };
    }));
    console.log('  hamlets: sum against the drawn road, worst', Math.min(...r.map(q => q.agree)).toFixed(3), 'of', Math.min(...r.map(q => q.n)), 'points; pieces laid', Math.min(...r.map(q => q.laid)), 'to', Math.max(...r.map(q => q.laid)));
    r.forEach(q => { assert.equal(q.sand, 0, q.id + ': sand runs up to the sill and stops in a ruled line'); assert.equal(q.off, 0, q.id + ': paving or wheel marks over the road\'s edge'); assert(q.agree > .93, q.id + ': roadAt no longer matches the shader (' + q.agree.toFixed(3) + ')'); });
  },

  async 'the quest crate is one drawing in both views, where it always was'(b) {
    const p = await world(b), v = 'dewmoor', quests = [['missing-supplies', 1450, 1850], ['sunleaf-seeds', 1980, 3560], ['ashgrove-ore', 3830, 1960], ['errand']];
    const r = await p.evaluate(([quests, v]) => {
      const host = document.createElement('div'); host.style.cssText = 'width:390px;height:844px'; document.body.append(host); const m = new CampaignAdventureMap(() => {}, () => {}), home = CampaignRooms.villages.find(q => q.id === v);
      return quests.map(([id, x = home.x - 160, y = home.y + 148]) => {
        const run = makeRun('wildlands', null, { placeQuests: [{ id, stage: 'ACTIVE', ...(id === 'errand' ? { objectiveLabel: 'Lost net', room: v } : {}) }] }); show(run);
        const X = x / 40 + w3.origin.x, Z = y / 40 + w3.origin.z, it = w3.buildings.find(q => q.id.startsWith('a-quest-find-')), cards = []; w3.scene.traverse(o => { if (o.userData.kind === 'parcel') cards.push([o.position.x, o.position.z]); });
        // the flat view must ask for the same drawing, at the same foot
        const asked = [], real = CampaignWayside.flat; CampaignWayside.flat = (g, q, fx, fy) => { if (q.kind === 'parcel') asked.push(1); return real(g, q, fx, fy); };
        m.load(host, run, null); m.player.x = x; m.player.y = y + 40; m.paint(); CampaignWayside.flat = real;
        const a = m.area.actors.find(q => q.objective === 'crate'); return { id, x: a.x - x, y: a.y - y, cards: cards.map(c => Math.hypot(c[0] - X, c[1] - Z)), circle: w3.circles.some(c => Math.hypot(c.x - X, c.z - Z) < .01 && Math.abs(c.r - .36) < .001), flat: asked.length, reach: it ? Math.hypot(it.approachX - X, it.approachZ - Z - .7) : 9 };
      });
    }, [quests, v]);
    console.log('  quest crates:', JSON.stringify(r));
    r.forEach(q => { assert(q.cards.length === 1 && q.cards[0] < .01 && q.flat === 1, q.id + ': not drawn once in each view'); assert(q.circle && !q.x && !q.y, q.id + ': moved, or no longer the same size underfoot'); assert(q.reach < .01, q.id + ': picked up from somewhere else'); });
  },

  async 'every place is put away when Bob leaves it'(b) {
    const p = await world(b);
    const r = await p.evaluate(async () => {
      const T = THREE.Texture.prototype, add = T.addEventListener, drop = T.removeEventListener, held = new Set(), out = [];   // three keeps one listener on every texture it has on the graphics card
      T.addEventListener = function (k, f) { if (k === 'dispose') held.add(this); return add.call(this, k, f); }; T.removeEventListener = function (k, f) { if (k === 'dispose') held.delete(this); return drop.call(this, k, f); };
      for (let i = 0; i < 5; i++) { for (const id of ['fire', 'light', 'shadow', 'ice']) { show(makeRun(id)); await new Promise(q => setTimeout(q, 150)); draw(); } out.push([held.size, w3.renderer.info.memory.textures, w3.renderer.info.memory.geometries]); }
      return out;
    });
    console.log('  textures held, on the card, shapes, after each round:', r.map(q => q.join('/')).join('  '));
    // The sprite sheets every place shares decode off the main thread, so they may take until the third round to all be in.
    [0, 1, 2].forEach(k => assert(r[4][k] <= r[2][k], 'something is left behind on every journey: ' + JSON.stringify(r)));
  },

  // The case above counts what the graphics card holds. This one asks whether the page itself lets go of a place Bob has left.
  async 'an old place can be forgotten'(b) {
    const p = await world(b), out = [], cdp = await p.context().newCDPSession(p);
    // Shape data lives outside the script heap, so ask for both; performance.memory is rounded in some browsers.
    const mb = async () => { const h = await cdp.send('Runtime.getHeapUsage'); assert(h.backingStorageSize > 0); return (h.usedSize + h.backingStorageSize) / 1048576; };
    await p.evaluate(() => {
      window.left = []; const make = w3._newScene;
      w3._newScene = function () { if (this.scene) left.push(new WeakRef(this.scene)); return make.apply(this, arguments); };
    });
    // Towns, rooms and a cave: a room draws no emblem of its own, so it shows whether the town's are let go. The last town
    // also asks for a picture that never comes, as a Knight's card art does when the player is offline.
    const LAP = [['fire'], ['shadow'], ['wildlands'], ['fire', 'fire-shop'], ['wildlands', 'dewmoor'], ['ice'], ['wildlands', 'hollow-gaze']];
    const forget = async () => { for (let k = 0; k < 4; k++) { await p.requestGC(); await p.waitForTimeout(50); } };
    // Load, clean up and look in separate calls: a place just read stays alive until its own call ends.
    for (let lap = 0; lap < 3; lap++) {
      for (const [area, inside] of LAP) {
        await p.evaluate(([a, n]) => { show(makeRun(a, n)); if (a === 'ice') w3._cutout('/img/not-there.webp', 3, 3, 1, 1); }, [area, inside || null]);
        await p.waitForTimeout(60);
      }
      await forget(); out.push([await p.evaluate(() => left.filter(r => r.deref()).length), await mb()]);
    }
    const shapes = await p.evaluate(async () => {
      show(makeRun('fire')); const n = [];
      for (let i = 0; i < 14; i++) { w3.setFollower(['sundile', 'fawny'][i % 2], { id: 'x', rarity: 'COMMON' }); await new Promise(q => setTimeout(q, 120)); draw(); n.push(w3.renderer.info.memory.geometries); }
      return n;
    });
    console.log('  old places alive / page MB after each lap:', out.map(q => q[0] + ' / ' + q[1].toFixed(1)).join(', '), '- shapes as the follower changes:', shapes.join(' '));
    assert.equal(out[2][0], 0, 'old places are still held: ' + out.map(q => q[0]));
    assert(out[2][1] - out[0][1] < 5, `the page grew ${(out[2][1] - out[0][1]).toFixed(1)} MB in two laps`);
    // The first swaps wait for sheets to decode; after that the count must stand still.
    assert(Math.max(...shapes.slice(10)) <= Math.max(...shapes.slice(4, 8)), 'a follower leaves its shape behind: ' + shapes);
  },

  async 'the real page forgets places too, and after a battle'(b) {
    const p = await b.newPage({ viewport: { width: 200, height: 420 } }), errors = [], cdp = await p.context().newCDPSession(p); p.on('pageerror', e => errors.push(e.message));
    let run = { token: 'memory', area: 'wildlands', interior: 'hollow-gaze', phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true }, lootedChests: [], ambushCleared: ['hollow-gaze'], unlockedLandIds: ['fire'],
      ralliedLandIds: [], clearedRivalLandIds: [], lands: [], currentLand: { name: 'Sanctuary', templeNext: 'SIEGE' }, wilds: { wildlands: [], cave: [{ id: 'wild-1', name: 'Wild 1' }] } };
    await p.addInitScript(() => {
      localStorage.setItem('sieglingsCampaignToken', 'memory');   // the first visit skips the title page as a battle return does; the later one is the page's own
      if (!sessionStorage.getItem('begun')) { sessionStorage.setItem('begun', '1'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'memory', area: 'hollow-gaze', player: { x: 560, y: 700, facing: 'up' }, at: Date.now() })); }
    });
    // Keep the map and what the page last gave it, so the laps below go through the page's own load.
    await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;window.__a=a;const w=this.world3d;if(w&&w.scene)(window.__left=window.__left||[]).push(new WeakRef(w.scene));return l.apply(this,a)}}' }); });
    await p.route('**/siege?campaign=1', r => r.fulfill({ contentType: 'text/html', body: '<title>battle</title>' }));
    await p.route('**/api/**', r => {
      const url = r.request().url(); if (url.includes('/options')) return r.fulfill({ json: { starters: [] } });
      if (url.endsWith('/wild/start')) run = { ...run, phase: 'WILD_BATTLE' }; if (url.endsWith('/settle')) run = { ...run, phase: 'WORLD' }; return r.fulfill({ json: run });
    });
    const open = async () => { await p.goto(origin + '/campaign.html'); await p.waitForFunction(() => window.__m?.active && __m.hd && __m.area?.id === 'hollow-gaze', null, { timeout: 30000 }); };
    const PLACES = [['fire'], ['shadow'], ['wildlands', 'dewmoor'], ['wildlands']], out = [];
    const laps = async n => {
      for (let i = 0; i < n; i++) {
        for (const [area, interior] of PLACES) { await p.evaluate(([area, interior]) => { __m.load(__a[0], { ...__a[1], area, interior, currentLand: { name: area } }, __a[2]); }, [area, interior || null]); await p.waitForTimeout(250); }
        for (let k = 0; k < 4; k++) { await p.requestGC(); await p.waitForTimeout(60); }
        const h = await cdp.send('Runtime.getHeapUsage'); out.push([await p.evaluate(() => __left.filter(r => { const s = r.deref(); return s && s !== __m.world3d.scene; }).length), (h.usedSize + h.backingStorageSize) / 1048576]);
      }
    };
    await open(); await laps(3);
    // Back into the cave, up to its Siegeling, off to the battle and home again.
    await p.evaluate(run => { __m.load(__a[0], run, __a[2]); const foe = __m.area.actors.find(a => a.act === 'wild-foe'); __m.player.x = foe.x; __m.player.y = foe.y + 14; __m.encounterDistance = 1e9; __m.stick = [0, 0]; __m.step(.001); __m.tryInteract(); }, run);
    await p.waitForURL('**/siege?campaign=1', { timeout: 15000 }); await open(); await laps(3);
    console.log('  old places alive / page MB after 4, 8, 12 places, then after a battle:', out.map(q => q[0] + ' / ' + q[1].toFixed(1)).join(', '));
    [2, 5].forEach(i => { assert.equal(out[i][0], 0, 'the page still holds old places: ' + out.map(q => q[0])); assert(out[i][1] - out[i - 2][1] < 5, 'the page grows: ' + out.map(q => q[1].toFixed(1))); });
    assert.deepEqual(errors.filter(e => !/^Transition was/.test(e)), []); await p.close();   // the browser's own note when a page is left mid fade
  },

  async 'emblems wear their own notch\'s colours'(b) {
    const p = await world(b); await tools(p);
    const r = await p.evaluate(async ids => {
      const seen = {}; for (const id of ids) { const im = new Image(); im.src = '/img/notches/notch-' + id + '.webp'; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data; seen[id] = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) seen[id].push(lab([d[i], d[i + 1], d[i + 2]])); }
      const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
      /** How far an emblem's three main inks are from colours really found in a notch. */
      const from = (ink, notch) => ['field', 'main', 'light'].reduce((s, k) => { const c = lab(hex(ink[k])), d = seen[notch].map(q => gap(q, c)).sort((a, b) => a - b); return s + d[Math.floor(d.length * .05)]; }, 0) / 3;
      return ids.map(id => { const all = ids.map(n => [n, from(CampaignEmblems.INKS[id], n)]).sort((a, b) => a[1] - b[1]); return { id, own: from(CampaignEmblems.INKS[id], id), best: all[0] }; });
    }, CITY);
    console.log('  distance to own notch:', r.map(q => q.id + ' ' + q.own.toFixed(0)).join(', '));
    // water's and ice's notches share their blues, so a hair's difference from the nearest is allowed
    r.forEach(q => assert(q.own <= 22 && q.own <= q.best[1] + 1.5, `${q.id} wears ${q.best[0]}'s colours (${q.own.toFixed(1)} from its own notch, ${q.best[1].toFixed(1)} from that)`));
  },
};

(async () => {
  const only = process.argv[2], browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let failed = 0;
  for (const n of Object.keys(cases).filter(n => !only || n.includes(only))) {
    const t = Date.now();
    try { await cases[n](browser); console.log('passed', n, ((Date.now() - t) / 1000).toFixed(1) + 's'); } catch (e) { failed++; console.log('FAILED', n, '\n  ', e.message); }
    for (const c of browser.contexts()) await c.close();
  }
  await browser.close(); process.exit(failed ? 1 : 0);
})();
