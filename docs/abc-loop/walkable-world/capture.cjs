// Same-camera captures of every walkable Adventure place, so rounds can be compared like for like.
// Serve src/main/resources/static, then: node capture.cjs <outDir> [WxH] [comma-separated shot names]
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8765';
const [out, size = '390x844', only] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const REALMS = ['fire', 'earth', 'ice', 'wind', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];
const KINDS = ['shop', 'broker', 'trader', 'home'];
// at: 'spawn', 'city' (the realm's city seal, or the middle of the square in the Elder cities, which have no pins) or [x, y] in map pixels.
const ELDER_CENTRE = [560, 520];
const shots = [
  ...[['spawn', 'spawn'], ['south', [2500, 3900]], ['cross', [2700, 2500]], ['ice-road', [2500, 700]], ['wind-road', [900, 2100]],
    ['fire-road', [4200, 2100]], ['village', [2900, 3720]], ['cave', [600, 3450]],
    ...(only && only.includes('open') ? [['open-a', [1500, 3000]], ['open-b', [3600, 3000]], ['open-c', [1700, 1500]], ['open-d', [900, 3000]], ['open-e', [3500, 1300]], ['open-ice', [2000, 560]], ['open-wind', [700, 1700]], ['open-fire', [4300, 1700]], ['open-earth', [4500, 3000]], ['open-sanctuary', [2000, 3700]], ['open-caravan', [3700, 1000]]] : [])].map(([n, at]) => ['wildlands-' + n, { area: 'wildlands' }, at]),
  ['sanctuary-spawn', { area: 'sanctuary' }, 'spawn'], ['sanctuary-plaza', { area: 'sanctuary' }, 'centre'],
  ...REALMS.flatMap(r => [[r + '-spawn', { area: r }, 'spawn'], [r + '-city', { area: r }, 'city']]),
  // every room type in every realm, on request only (names start 'room-')
  ...(only && only.includes('room-') ? ['sanctuary', ...REALMS].flatMap(r => KINDS.filter(k => r !== 'sanctuary' || k !== 'shop').map(k => ['room-' + k + '-' + r, { area: r, interior: r + '-' + k }, 'spawn'])) : []),
  ...['provisions', 'forge', 'lodge'].map(id => ['in-' + id, { area: 'sanctuary', interior: id }, 'spawn']),
  ...KINDS.map((k, i) => ['in-' + k + '-' + REALMS[i], { area: REALMS[i], interior: REALMS[i] + '-' + k }, 'spawn']),
  ...KINDS.map((k, i) => ['in-' + k + '-' + REALMS[i + 4], { area: REALMS[i + 4], interior: REALMS[i + 4] + '-' + k }, 'spawn']),
  ...(only && only.includes('hamlet-') ? ['dewmoor', 'fernhollow', 'crossgate', 'windrow', 'pinecrest', 'ashgrove', 'tinker', 'harrow', 'mossbank', 'galemoor', 'cinderrest', 'frostpine'] : ['dewmoor', 'windrow', 'pinecrest', 'ashgrove']).map(id => ['hamlet-' + id, { area: 'wildlands', interior: id }, 'spawn']),
  // EXTRA=shadow:900:1500,fire:700:1200 stands Bob anywhere (area, then map pixels)
  ...(process.env.EXTRA || '').split(',').filter(Boolean).map(e => e.split(':')).map(([a, x, y]) => ['at-' + [a, x, y].filter(Boolean).join('-'), { area: a }, y ? [+x, +y] : x]),   // or a pin's letter, fire:D for the temple
  ['cave-hollow-gaze', { area: 'wildlands', interior: 'hollow-gaze' }, 'spawn']
].filter(([n]) => !fs.existsSync(path.join(out, n + '.png')))   // resumable: delete a picture to retake it
  .filter(([n]) => !only || only.split(',').some(o => n.includes(o)));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = {}, queue = shots.slice();
  await Promise.all([0, 1].map(async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin + '/campaign-area-fixture.html?area=fire', { waitUntil: 'load' });
    await page.waitForFunction(() => window.w3 && window.CampaignRooms);
    // Stop the fixture's own loop: each shot draws a fixed number of frames instead.
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    for (let shot; (shot = queue.shift());) {
      const [name, where, at] = shot;
      errors.length = 0;
      report[name] = await page.evaluate(async ({ where, at, KINDS, ELDER_CENTRE, ZOOM }) => {
        const run = { token: 'capture', gold: 120, ralliedLandIds: [], clearedRivalLandIds: [], placeQuests: [], cityKnights: [], roster: [], rosterCards: [], story: {}, unlockedLandIds: [], lands: [], currentLand: { name: where.area },
          wilds: { wildlands: [] }, rooms: KINDS.filter(k => k !== 'shop' || where.area !== 'sanctuary').map(k => ({ id: where.area + '-' + k, area: where.area, kind: k, name: k, keeper: 'Keeper' }))
            .concat(where.area === 'sanctuary' ? ['provisions', 'forge', 'lodge'].map(id => ({ id, area: 'sanctuary', name: id })) : []), ...where };
        window.__run = run;
        const area = CampaignAdventureMap.describeArea(run);
        area.width = area.width || 1120; area.height = area.height || 820;
        const t0 = performance.now();
        // The same choice campaign-hd-map.js makes.
        w3[area.cave ? 'loadCave' : area.indoor ? 'loadInterior' : 'loadArea'](area, { noPopUp: true });   // without this the stills catch buildings half folded
        if (ZOOM) w3.camZoom = ZOOM;
        w3.inkScene();   // the fold lines players see; the game draws them after every load
        const load = Math.round(performance.now() - t0);
        const pins = area.atlas && area.atlas.pins;
        const S = 40, origin = w3.origin || { x: 0, z: 0 };   // AREA_PX in campaign-world3d.js
        let p = at === 'city' ? (pins && (pins.C || pins.city)) || ELDER_CENTRE : at === 'centre' ? [area.width / 2, area.height * .55] : at === 'spawn' ? null : pins && pins[at] ? [pins[at][0], pins[at][1] + 40] : at;
        if (p && at === 'city' && !Array.isArray(p)) p = [p.x, p.y];
        const pos = p ? { x: p[0] / S + origin.x, z: p[1] / S + origin.z } : { x: w3.spawn.x, z: w3.spawn.z };
        const info = w3.renderer && w3.renderer.info;
        if (info) info.autoReset = false;   // the ink post pass would otherwise hide the scene's own counts
        for (let i = 0; i < 6; i++) {
          if (info) info.reset();
          w3._shadowTick = 3;   // so the counted frame always includes the shadow pass
          w3.resize(); w3.frame({ ...pos, dir: 'up', walking: false, frame: 0, nearId: null });
          await new Promise(r => setTimeout(r, 200));
        }
        const all = { calls: info.render.calls, triangles: info.render.triangles };
        // The camera's own pass, without the shadow map or the ink post pass.
        info.reset(); w3.renderer.shadowMap.needsUpdate = false;
        w3.renderer.setRenderTarget(w3.rt); w3.renderer.render(w3.scene, w3.camera); w3.renderer.setRenderTarget(null);
        const main = { calls: info.render.calls, triangles: info.render.triangles };
        const seen = new Set(); let bytes = 0, points = 0;   // all textures on materials, with their smaller mip copies
        w3.scene.traverse(o => {
          if (o.isPointLight) points++;
          [].concat(o.material || []).forEach(m => Object.values(m).concat(Object.values((m.userData && m.userData.uniforms) || {}).map(u => u.value)).forEach(t => {
            if (!t || !t.isTexture || !t.image || seen.has(t.uuid) || !t.image.width) return;
            seen.add(t.uuid); bytes += t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1);
          }));
        });
        w3.frame({ ...pos, dir: 'up', walking: false, frame: 0, nearId: null });
        return { load, mainDraws: main.calls, mainTris: main.triangles, allDraws: all.calls, allTris: all.triangles, texMB: +(bytes / 1048576).toFixed(1), points,
          textures: info && info.memory.textures, geometries: info && info.memory.geometries };
      }, { where, at, KINDS, ELDER_CENTRE, ZOOM: +process.env.ZOOM || 0 }).catch(e => ({ error: e.message.split('\n').slice(0, 4).join(' ') }));
      if (errors.length) report[name].pageErrors = errors.slice();
      await page.screenshot({ path: path.join(out, name + '.png') });
    }
  }));
  await browser.close();
  fs.writeFileSync(path.join(out, 'report-' + Date.now() + '.json'), JSON.stringify(report, null, 1));
  console.log(Object.entries(report).map(([n, r]) => n + ' ' + JSON.stringify(r)).join('\n'));
})();
