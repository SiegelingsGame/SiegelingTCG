// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// The paper look of the walkable world: soft ground and regions, lit rooms, Elder cities, emblems, the fallbacks and the
// drawing budget. Name part of a case to run only that one.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
// All twelve take about 90 seconds; CITIES=light,fire looks at those alone.
const CITIES = (process.env.CITIES || 'fire,earth,ice,wind,water,metal,electric,poison,light,shadow,psychic,undead').split(',');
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
        const foot = new THREE.Vector3(at.x, .8, at.z).project(w3.camera), cy = Math.round((1 - foot.y) / 2 * px.length / w), mid = Math.round((1 + foot.x) / 2 * 390), box = (x0, x1) => { const v = []; for (let y = cy - 18; y < cy + 18; y++) for (let x = x0; x < x1; x++) v.push(grey(px[y * w + x])); return v.sort((a, b) => a - b); };
        const bob = box(mid - 15, mid + 15), side = box(mid - 65, mid - 30); out[id] = Math.max(Math.abs(bob[Math.floor(bob.length * .04)] - side[side.length >> 1]), Math.abs(bob[Math.floor(bob.length * .96)] - side[side.length >> 1]));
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
      assert(r.main <= 70 && r.all <= 100 && r.mb <= 12 && r.tris <= 11000, `${r.id} budget: ${r.main}/${r.all} draws, ${r.tris} triangles, ${r.mb.toFixed(1)} MB`);
      assert(r.window && r.furniture, r.id + ' has its window and furniture');
    }
    assert.equal(new Set(rooms.filter(r => /^fire-|^sanct|^prov|^forge|^lodge/.test(r.id)).map(r => r.arts.split(',').filter(a => !/^(pillar|post)$/.test(a)).join())).size, 6, 'four room plans and two of the Sanctuary\'s own (Provisions shares the shop\'s)');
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

  // (an emblem may lose a corner to the Knight who stands at its rim, never to scenery)
  async 'cities look like their realm, carry its emblem and fit the budget'(b) {
    const p = await world(b);
    const cities = await p.evaluate(ids => ids.map(id => { try {
      const PINK = new THREE.MeshBasicMaterial({ color: '#ff00ff' }), gl = w3.renderer;
      /** Share of these meshes' whole outline that reaches the screen past everything else. */
      const uncovered = meshes => {
        const was = meshes.map(m => m.material), kids = meshes.flatMap(m => m.children.filter(c => c.isLineSegments)); meshes.forEach(m => { m.material = PINK; }); kids.forEach(k => { k.visible = false; });
        const count = () => { gl.setRenderTarget(w3.rt); gl.clear(); gl.render(w3.scene, w3.camera); const w = w3.rt.width, h = w3.rt.height, d = new Uint8Array(w * h * 4); gl.readRenderTargetPixels(w3.rt, 0, 0, w, h, d); gl.setRenderTarget(null); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 30 && d[i + 2] > 240) n++; return n; };
        const fog = w3.scene.fog, bg = w3.scene.background; w3.scene.fog = null; const seen = count(), hid = [];
        w3.scene.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !meshes.includes(o) && o.visible) { hid.push(o); if (o.material) { o.userData.mat = o.material; o.layers.disable(0); } } });
        const W = w3.rt.width, H = w3.rt.height; w3.camera.setViewOffset(W, H, -W / 2, -H / 2, W * 2, H * 2); const all = count() * 4; w3.camera.clearViewOffset();
        hid.forEach(o => o.layers.enable(0)); meshes.forEach((m, i) => { m.material = was[i]; }); kids.forEach(k => { k.visible = true; }); w3.scene.fog = fog; w3.scene.background = bg; return seen / all;
      };
      const signs = []; for (const won of [[], [id]]) { show(makeRun(id, null, { ralliedLandIds: won })); signs.push([!!w3.scene.getObjectByName('won-sign'), place.props.some(q => q.art === 'won-sign')]); }
      const discs = []; w3.scene.traverse(o => { if (o.name === 'emblem-disc') discs.push(o.material.map === w3._emblemTex(id)); });
      const [cx, cy] = place.atlas.pins.C; at = { x: cx / 40, z: cy / 40 }; const c = cost(), mark = w3.scene.getObjectByName('landmark-' + id), crest = w3.scene.getObjectByName('atlas-crest-' + id); if (!mark || !crest) return { id, broke: 'no ' + (mark ? 'floor emblem' : 'landmark') }; const who = [w3.actors.player, w3.actors.follower].filter(Boolean).flatMap(a => [a.mesh, a.shadow]).filter(Boolean);
      w3.camPos = null; w3.frame({ ...at, dir: 'up' }); w3.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mark), top = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2).project(w3.camera), was = who.map(m => m.visible); who.forEach(m => { m.visible = false; });
      const land = uncovered([mark]), seal = uncovered([crest]); who.forEach((m, i) => { m.visible = was[i]; });
      at = { x: cx / 40, z: (cy + 60) / 40 }; const { px } = pixels(100);
      return { id, mean: [0, 1, 2].map(k => px.reduce((s, q) => s + q[k], 0) / px.length), crest: crest?.material.map === w3._emblemTex(id), discs, ...c, signs, land, seal, top: [top.x, top.y], names: place.atlas.names };
    } catch (e) { return { id, broke: e.message }; } }), CITIES);
    assert.deepEqual(cities.filter(c => c.broke).map(c => `${c.id} has lost its city look (${c.broke})`), []);
    // Elder districts, exactly as the owner approved them (region-layouts.json in draft PR 1412).
    const ELDER = {
      light: ['Dawnhaven', 'Sunstep', 'Bell Terrace', 'Gleam Quarry', 'Temple of the First Lantern', 'Prism Mosaics', 'A Light Through the Window', 'First Light Circuit', 'Moonless Cloister'],
      shadow: ['Gloamwood', 'Wickshade', 'Nightmarket', 'Veilbreak Woods', 'The Unlit Archive', 'Lantern Hide and Seek', 'Three Familiar Shadows', 'Moving Cover', 'Sunshaft Archives'],
      psychic: ['Dreamfold', 'Glasswake', 'Pillowcross', 'Fractured Gallery', 'The Folded Observatory', 'Dream Tile Match', 'The Letter With No Address', 'False Paths', 'Locked Memory Annex'],
      undead: ['Hollow March', 'Bellrest', 'Lantern Barrow', 'March of Mounds', 'Crypt of the Last Watch', 'Grave Bell Ensemble', 'The Watch That Never Ended', 'Chimes of the Watch', 'Names Beneath the Bell'] };
    console.log('  landmark / emblem uncovered:', cities.map(c => `${c.id} ${Math.round(c.land * 100)}/${Math.round(c.seal * 100)}`).join(', ')); console.log('  worst cost:', ['main', 'all', 'tris', 'mb'].map(k => k + ' ' + Math.round(Math.max(...cities.map(c => c[k])) * 10) / 10).join(', '));
    cities.forEach((x, i) => {
      assert(x.crest && x.discs.length >= 1 && x.discs.every(Boolean), `${x.id}: floor seal and landmark temple share one emblem`);
      assert(x.main <= 170 && x.all <= 340 && x.tris <= 50000 && x.mb <= 50, `${x.id} budget: ${x.main}/${x.all} draws, ${x.tris} triangles, ${x.mb.toFixed(1)} MB`);
      assert(x.land >= .6 && Math.abs(x.top[0]) < 1 && x.top[1] < 1, `${x.id}: the landmark from the seal, ${(x.land * 100).toFixed(0)}% uncovered, top at ${x.top.map(v => v.toFixed(2))}`);
      assert(x.seal >= .9, `${x.id}: the emblem is ${(x.seal * 100).toFixed(0)}% uncovered`);
      assert.deepEqual(x.signs, [[false, false], [true, true]], x.id + ': the sign goes up only when the realm is won, in both views');
      if (ELDER[x.id]) assert.deepEqual('CTUBDMQRX'.split('').map(k => x.names[k]), ELDER[x.id], x.id + ' prints the approved names');
      cities.slice(i + 1).forEach(y => { const d = Math.hypot(...x.mean.map((v, k) => v - y.mean[k])); assert(d > 9, `${x.id} and ${y.id} look alike (${d.toFixed(0)})`); });
    });
    assert.deepEqual(p.errors, []);
  },

  async 'long names fit on a small phone'(b) {
    const NAMES = ['Cinder Temple', 'Rootheart Temple', 'Conch Vault', 'Iron Foundry Depths', 'Thunder Relay Tower', 'Glassroot Conservatory', 'Temple of the First Lantern', 'The Unlit Archive', 'The Folded Observatory', 'Crypt of the Last Watch',
      'A Light Through the Window', 'The Letter With No Address', 'The Watch That Never Ended', 'Three Familiar Shadows'];
    for (const [width, height] of [[320, 568], [390, 844]]) {
      const p = await b.newPage({ viewport: { width, height }, reducedMotion: 'reduce' }), errors = []; p.on('pageerror', e => errors.push(e.message));
      const run = { token: 'fit', area: 'light', phase: 'WORLD', playerName: 'Squire', gold: 1, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true }, unlockedLandIds: ['light'], ralliedLandIds: ['light'], clearedRivalLandIds: ['light'], lands: [], wilds: {}, currentLand: { name: 'Dawnhaven', templeName: 'Temple of the First Lantern', templeNext: 'SIEGE' } };
      await p.addInitScript(() => { localStorage.setItem('sieglingsCampaignToken', 'fit'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'fit', area: 'light', player: { x: 560, y: 639, facing: 'up' }, at: Date.now() })); });
      await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}}' }); });
      await p.route('**/api/**', r => r.fulfill({ json: r.request().url().includes('/options') ? { starters: [] } : run }));
      await p.goto(origin + '/campaign.html'); await p.waitForFunction(() => window.__m?.active && __m.hd && __m.area, null, { timeout: 30000 });
      const bad = await p.evaluate(async names => {
        const m = __m, t = m.area.actors.find(a => a.act === 'temple'), bad = [], tag = [...document.querySelectorAll('.cm-w3-tag')].find(e => e.textContent.includes(t.label)), rest = () => new Promise(r => setTimeout(r, 80));
        if (!tag) return ['the temple door has no name']; m.onInteract = () => 0; m.player.x = t.x; m.player.y = t.y + 30; for (let i = 0; i < 12; i++) await rest();
        for (const n of names) {
          tag.querySelector('b').textContent = n; m.near = null; m.step(.001); await rest(); const q = tag.getBoundingClientRect(); if (q.left < 2 || q.right > innerWidth - 2) bad.push(`${n}: door label ${Math.round(q.left)} to ${Math.round(q.right)}`);
        }
        const act = [...document.querySelectorAll('[data-act-btn]')].find(e => e.offsetWidth), words = [...act.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.length > 3);
        words.forEach(e => { if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) bad.push('the button cuts "' + e.textContent + '"'); }); if (!/Enter temple/.test(act.textContent)) bad.push('button: ' + act.textContent);
        // the place's own name, with the minimap open, and the gold beside or under it
        const place = document.querySelector('.cm-hud-top .cm-road-hud strong'), gold = document.querySelector('.cm-hud-top .cm-road-hud span'), was = place.textContent;
        for (const n of ['Emberfall', 'Dawnhaven', 'Hollow March', 'The Wildlands']) { place.textContent = n; const A = place.getBoundingClientRect(), B = gold.getBoundingClientRect(); if (place.scrollWidth > place.clientWidth || A.right > innerWidth || (A.right > B.left + 1 && A.bottom > B.top + 2 && B.width) || document.documentElement.classList.contains('cm-no-minimap')) bad.push('place name cut: ' + n + ' ' + [A.right, B.left, A.bottom, B.top].map(Math.round)); } place.textContent = was;
        // walking past, every shown name is whole
        for (const [x, y] of [[560, 639], [420, 560], [700, 560], [560, 520], [300, 700]]) { if (m.blocked(x, y)) continue; m.player.x = x; m.player.y = y; for (let i = 0; i < 8; i++) await rest();
          document.querySelectorAll('.cm-w3-tag').forEach(e => { const q = e.getBoundingClientRect(), mid = (q.left + q.right) / 2; if (+e.style.opacity > .3 && mid > 0 && mid < innerWidth && q.bottom > 0 && q.top < innerHeight && (q.left < 0 || q.right > innerWidth)) bad.push('cut at the edge: ' + e.textContent); }); }
        return bad;
      }, NAMES);
      assert.deepEqual(bad, [], width + ' wide'); assert.deepEqual(errors, []); await p.close();
    }
  },

  async 'every road has something to walk to, and nothing new is in the way'(b) {
    const p = await world(b);
    const r = await p.evaluate(() => {
      // The page has no roads list of its own; ask for the area as the map does.
      const run = makeRun('wildlands', null, { ralliedLandIds: [] }), a = CampaignAdventureMap.describeArea(run), out = { runs: {}, far: [], differ: [], offRoad: [] };
      show(run); const O = w3.origin, drawn = []; w3.scene.traverse(o => { if (o.name === 'wayside') drawn.push([(o.position.x - O.x) * 40, (o.position.z - O.z) * 40]); });   // what really stands there, not the list it came from
      if (drawn.length !== a.props.filter(q => q.art === 'wayside').length) out.differ.push('3D draws ' + drawn.length + ' things of the flat view\'s list');
      const spots = drawn.concat(CampaignRooms.villages.map(v => [v.x, v.y]), a.actors.filter(q => ['travel', 'exit', 'realms'].includes(q.act) || CampaignRooms.doors[q.roomId]?.cave).map(q => [q.x, q.y]), [[1150, 450], [4300, 3900], [1650, 250]]);
      // A phone at Bob shows 3.6 tiles to each side at his row, 8 up the road and 5 back down it.
      const seen = (x, y) => spots.some(s => Math.abs(s[0] - x) < 144 && s[1] - y > -320 && s[1] - y < 200);
      const names = ['Sanctuary to Frostveil', 'Crossroads to Zephyr Reach', 'Crossroads to Emberfall', 'Fork to Rootwild', 'Ice road to Caravan'];
      a.roads.forEach((road, i) => { let run = 0, worst = 0, len = 0; for (let k = 1; k < road.length; k++) { const [x0, y0] = road[k - 1], [x1, y1] = road[k], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 20); for (let t = 0; t < n; t++) { const x = x0 + (x1 - x0) * t / n, y = y0 + (y1 - y0) * t / n; if (y > 4126 || y < 320 || x < 330 || x > 4670) continue; len += .5; run = seen(x, y) ? 0 : run + .5; worst = Math.max(worst, run); } } out.runs[names[i]] = [Math.round(len), worst]; });
      const flat = (x, y) => CampaignAdventureMap.prototype.blocked.call({ area: a }, x, y), solid3 = (x, y) => w3.isBlocked(x / 40 + O.x, y / 40 + O.z);
      const segs = a.roads.flatMap(q => q.slice(1).map((e, i) => [q[i], e])), dist = (x, y) => Math.min(...segs.map(([s, e]) => { const dx = e[0] - s[0], dy = e[1] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t); }));
      a.props.filter(q => q.r || q.rect).forEach(q => {
        const n = q.kind || q.realm || q.cave;
        if (!flat(q.x, q.y) || !solid3(q.x, q.y)) out.differ.push(n + ' ' + q.x + ',' + q.y);
        if (q.r) for (let k = 0; k < 16; k++) { const c = Math.cos(k / 8 * 3.1416), s = Math.sin(k / 8 * 3.1416), e = q.r + 8; if (!flat(q.x + c * e, q.y + s * e) || !solid3(q.x + c * e, q.y + s * e)) out.differ.push(n + ' edge'); }
        if (q.art === 'wayside' && dist(q.x, q.y) - q.r < 52) out.offRoad.push(n + ' ' + q.x + ',' + q.y + ' ' + Math.round(dist(q.x, q.y) - q.r));
      });
      // every place, person and quest can still be walked to in both views
      const everyone = CampaignAdventureMap.describeArea({ ...run, placeQuests: ['missing-supplies', 'trail-beacon', 'sunleaf-seeds', 'pinecrest-lantern', 'ashgrove-ore', 'rival-watch'].map(id => ({ id, stage: 'ACTIVE' })) }).actors;
      for (const [name, blocked] of [['flat', flat], ['3D', solid3]]) {
        const D = 20, W = Math.ceil(a.width / D), H = Math.ceil(a.height / D), got = new Uint8Array(W * H), q = [[125, 200]]; got[200 * W + 125] = 1;
        for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = q[i][0] + dx, y = q[i][1] + dy; if (x < 1 || y < 1 || x >= W || y >= H || got[y * W + x] || blocked(x * D, y * D)) continue; got[y * W + x] = 1; q.push([x, y]); }
        everyone.forEach(t => { const reach = t.portal ? 60 : 45; let ok = false; for (let y = Math.floor((t.y - reach) / D); y <= (t.y + reach) / D && !ok; y++) for (let x = Math.floor((t.x - reach) / D); x <= (t.x + reach) / D; x++) if (got[y * W + x] && Math.hypot(x * D - t.x, y * D - t.y) <= reach) { ok = true; break; } if (!ok) out.far.push(name + ': ' + t.label); });
      }
      out.cost = [[2500, 3640], [2500, 2700], [2500, 2140], [2500, 420], [330, 2160], [4670, 2160], [4200, 3580], [3600, 1150], [3300, 3040], [600, 3430], [1400, 1000]].map(([x, y]) => { at = { x: x / 40 + O.x, z: y / 40 + O.z }; const c = cost(); return { at: x + ',' + y, ...c }; });
      return out;
    });
    console.log('  longest empty stretch, tiles:', JSON.stringify(r.runs)); console.log('  worst cost:', ['main', 'all', 'tris', 'mb'].map(k => k + ' ' + Math.round(Math.max(...r.cost.map(c => c[k])) * 10) / 10).join(', '));
    for (const [road, [, run]] of Object.entries(r.runs)) assert(run <= 14, `${road}: ${run} tiles with nothing to see`);
    assert.deepEqual(r.offRoad, [], 'nothing stands on a road'); assert.deepEqual(r.differ, [], 'both views stop Bob at the same new things'); assert.deepEqual(r.far, [], 'everything can be walked to');
    r.cost.forEach(c => assert(c.main <= 100 && c.all <= 170 && c.tris <= 72000 && c.mb <= 33, `Wildlands budget at ${c.at}: ${c.main}/${c.all} draws, ${c.tris} triangles, ${c.mb.toFixed(1)} MB`));
    assert.deepEqual(p.errors, []);
  },

  async 'twelve hamlets, each its own, outside and in'(b) {
    const p = await world(b);
    const r = await p.evaluate(() => CampaignRooms.villages.map(v => {
      const a = show(makeRun('wildlands', v.id)), flat = (x, y) => CampaignAdventureMap.prototype.blocked.call({ area: a }, x, y), bad = [];
      const props = a.props.filter(q => q.art === 'wayside'); props.forEach(q => { if (!flat(q.x, q.y) || !w3.isBlocked(q.x / 40, q.y / 40)) bad.push(q.kind + ' can be walked through'); });
      for (const [name, blocked] of [['flat', flat], ['3D', (x, y) => w3.isBlocked(x / 40, y / 40)]]) {
        const got = new Set(['64,98']), q = [[64, 98]]; while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (x + dx < 3 || y + dy < 3 || x + dx > 125 || y + dy > 109 || got.has(k) || blocked((x + dx) * 10, (y + dy) * 10)) continue; got.add(k); q.push([x + dx, y + dy]); } }
        a.actors.forEach(t => { if (![...got].some(k => { const [x, y] = k.split(',').map(Number); return Math.hypot(x * 10 - t.x, y * 10 - t.y) < 45; })) bad.push(name + ' cannot reach ' + t.label); });
        [a.spawn, CampaignRooms.room({ ...makeRun('wildlands', v.id), villageSave: v.id }).spawn].forEach(s => { if (blocked(...s)) bad.push(name + ' arrival is blocked'); });
      }
      at = { x: 16, z: 16 }; const c = cost(), { px } = pixels(60); return { id: v.id, bad, ...c, mean: [0, 1, 2].map(k => px.reduce((s, q) => s + q[k], 0) / px.length), look: CampaignWayside.HAMLETS[v.id].trade + JSON.stringify(CampaignWayside.hamletStyle(v.id).roof) };
    }));
    console.log('  worst cost:', ['main', 'all', 'tris', 'mb'].map(k => k + ' ' + Math.round(Math.max(...r.map(c => c[k])) * 10) / 10).join(', '));
    r.forEach(h => { assert.deepEqual(h.bad, [], h.id); assert(h.main <= 90 && h.all <= 160 && h.tris <= 60000 && h.mb <= 16, `${h.id} budget: ${h.main}/${h.all} draws, ${h.tris} triangles, ${h.mb.toFixed(1)} MB`); });
    assert.equal(new Set(r.map(h => h.look)).size, 12, 'no two hamlets share a trade and a roof'); assert.deepEqual(p.errors, []);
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

module.exports = { world, origin };
if (require.main === module) (async () => {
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
