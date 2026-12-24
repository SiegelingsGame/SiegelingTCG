// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright. An argument runs matching checks only.
// The local maps behind the regional pages: ink from a real walk, what blank paper must never tell, bought maps, layout, the dock.
// The API is mocked. The regional pages have their own check, tests/campaign-region-map-check.cjs.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const serverRooms = require('./campaign-server-rooms.cjs');
const names = { fire: 'Emberfall', ice: 'Frostveil', wind: 'Zephyr Reach', earth: 'Rootwild', water: 'Tideglass', electric: 'Stormspire',
  metal: 'Ironhold', poison: 'Venomfen', light: 'Dawnhaven', shadow: 'Gloamwood', psychic: 'Dreamfold', undead: 'Hollow March' };
const lands = Object.keys(names), core = ['fire', 'ice', 'wind', 'earth'], caves = ['hollow-gaze', 'cinder-maw', 'frozen-gullet', 'mossroot', 'whisper-hollow'];
const places = ['sanctuary', 'wildlands', ...lands, ...caves], STORE = 'sieglingsCampaignWalked:local-map';

function makeRun({ unlocked = lands, ...rest } = {}) {
  const area = rest.area || 'wildlands';
  return { token: 'local-map', phase: 'WORLD', area, interior: null, playerName: 'Squire', gold: 10, level: 1, rooms: serverRooms(area), starterId: 'sundile', roster: [], rosterCards: [], maps: [], lootedChests: [],
    wilds: { 'hollow-gaze': [{ id: 'zz-wild', name: 'Zzwild', element: 'EARTH' }] },
    unlockedLandIds: unlocked, ralliedLandIds: [], clearedRivalLandIds: [], akharUnlocked: false,
    lands: lands.map(id => ({ id, name: names[id], elements: [id.toUpperCase()], unlocked: unlocked.includes(id), rallied: false, rivalCleared: false })),
    sigils: lands.map(id => ({ element: id.toUpperCase(), landId: id, landName: names[id], earned: false, templeName: 'Zztemple ' + id, templeStep: 0, templeSteps: 4, templeNext: 'LOCKED', legendary: { id: 'zz-' + id, name: 'Zzyzx' } })),
    opening: { knight: 'Ser Airek', landId: 'wind', landName: 'Zephyr Reach', element: 'WIND', rallyTarget: 2 }, story: { sparDone: true, homeLandId: 'wind', knightingsSeen: [] }, ...rest };
}
const LEFT = '[data-dock-left]:visible', GO = '[data-act-btn]:visible', FAB = '.sn-fab';

async function walk(browser, run, { size = [390, 844], motion = 'reduce', dpr = 1, hd = 0, at = [1000, 1000], init = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, hasTouch: size[0] < 1000, reducedMotion: motion }), page = await ctx.newPage();
  const t = { page, ctx, run, sent: [], errors: [] };
  page.on('pageerror', e => t.errors.push(e.stack));
  await page.addInitScript(({ token, area, at }) => {
    localStorage.setItem('sieglingsCampaignToken', token);
    localStorage.setItem('sieglingsPaperMap', JSON.stringify({ token, unfolded: true }));
    if (!sessionStorage.getItem('sieglingsAdventureBattleLocation')) sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token, area, player: { x: at[0], y: at[1], facing: 'down' }, at: Date.now() }));
    window.__said = []; const P = CanvasRenderingContext2D.prototype;
    ['fillText', 'strokeText', 'measureText'].forEach(k => { const was = P[k]; P[k] = function (s) { __said.push(String(s)); return was.apply(this, arguments); }; });
  }, { token: run.token, area: run.interior || run.area, at });
  if (init) await page.addInitScript(init);
  await page.route('**/js/campaign-adventure-map.js?*', async route => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + '\n(function(){var p=CampaignAdventureMap.prototype,l=p.load;p.load=function(){window.__walk=this;return l.apply(this,arguments);};})();' });
  });
  await page.route('**/api/**', route => { const url = route.request().url().replace(/.*\/api/, '/api'); if (/\/(enter-land|area)$/.test(url)) t.sent.push(url); return route.fulfill({ json: url.includes('/options') ? { starters: [] } : t.run }); });
  t.ready = () => page.waitForFunction(() => window.__walk && window.__walk.active, null, { timeout: 90000 });
  await page.goto(origin + '/campaign.html?hd=' + hd, { waitUntil: 'domcontentloaded' }); await t.ready();
  // Bob is set down before his first frame, and only a frame records ground.
  t.stepped = () => page.waitForFunction(() => window.__walk && __walk.active && CampaignWalked.of(__walk.token, __walk.area).any, null, { timeout: 90000 });
  t.world = async () => { await page.click(FAB); await page.click('.cm-fan-btn.is-map'); await page.waitForSelector('#cpmDialog', { state: 'visible' }); };
  t.region = async id => { await page.click(`[data-place=${id}]`); await page.waitForFunction(() => CampaignRegionMap.isOpen() && !CampaignRegionMap.moving(), null, { polling: 30 }); };
  t.flanks = () => page.evaluate(() => [...document.querySelectorAll('.cm-walk-dock .sn-flank')].filter(f => f.getClientRects().length).map(f => f.querySelector('span').textContent + (f.classList.contains('is-idle') ? ' idle' : '')));
  t.spots = () => page.evaluate(() => CampaignLocalMap.model().spots.map(s => s.name));
  t.walked = area => page.evaluate(([k, a]) => { CampaignWalked.flush(); const q = JSON.parse(localStorage.getItem(k) || 'null'); return q && q.areas[a] ? [...atob(q.areas[a].b)].reduce((n, c) => { c = c.charCodeAt(0); while (c) { n += c & 1; c >>= 1; } return n; }, 0) : 0; }, [STORE, area]);
  t.done = async () => { assert.deepEqual(t.errors, [], 'JavaScript errors'); await ctx.close(); };
  return t;
}
/** Any place laid out with any save, without the server or the way there. `bob` in map px. */
const lay = async (t, run, id, bob, near) => { if (!(await t.page.isVisible('#cpmDialog'))) await t.world(); return t.page.evaluate(([run, id, bob, near]) => {
  let sheet = document.querySelector('#zzSheet');
  if (!sheet) { sheet = document.querySelector('.cpm-sheet').cloneNode(true); sheet.id = 'zzSheet'; document.querySelector('.cpm-sheet').parentNode.appendChild(sheet); document.querySelector('.cpm-sheet').style.display = 'none'; sheet.querySelectorAll('.crm,.clm').forEach(e => e.remove()); }
  __said.length = 0;
  return CampaignLocalMap.enter({ sheet, run, id, name: 'The page', calm: true, onPick(k) { window.__pick = k; }, where: () => bob ? { id, px: bob[0], py: bob[1], x: 0, y: 0, facing: 'left', near: near || [] } : null });
}, [run, id, bob, near]); };
/** Everything the page could tell anyone. */
const told = t => t.page.evaluate(() => { const r = document.querySelector('#zzSheet .clm'); return [r.innerText, r.textContent, ...[...r.querySelectorAll('*')].flatMap(e => [...e.attributes].map(a => a.value)), ...__said].join('\n'); });
const ink = (t, run, id, paths) => t.page.evaluate(([run, id, paths]) => {
  const D = CampaignRooms.doors[id], cave = D && D.cave, A = cave ? { id, cave: CampaignRooms.caveLayout(id) } : CampaignAdventureMap.describeArea({ ...run, area: id, currentLand: { name: 'x' } });
  if (cave) { A.width = A.cave.width; A.height = A.cave.height; }
  (paths || [[A.cave ? A.cave.exit : id === 'wildlands' ? [2500, 3000] : id === 'sanctuary' ? [720, 900] : A.atlas.pins.G]]).forEach(p => p.forEach(q => CampaignWalked.step(run.token, A, q[0], q[1])));
}, [run, id, paths]);
/** A patch of the drawn paper around a map point (no outskirts), as rgba bytes. */
const patch = (t, x, y, r = 5) => t.page.evaluate(([x, y, r]) => { const V = CampaignLocalMap.view(), M = CampaignLocalMap.model(), c = document.querySelector('#zzSheet .clm canvas, .cpm-sheet .clm canvas'), a = Math.round(((x + M.pad.l) * V.s + V.ox) * V.dpr), b = Math.round(((y + M.pad.t) * V.s + V.oy) * V.dpr); return [...c.getContext('2d').getImageData(a - r, b - r, r * 2, r * 2).data].join(); }, [x, y, r]);

const checks = {
  async 'a real walk leaves ink, the ink is what the map shows, and both survive a reload'(b) {
    for (const hd of [0, 1]) {
      const run = makeRun({ area: 'wildlands', unlocked: core }), t = await walk(b, run, { hd, at: [2500, 3400] }), p = t.page;
      await t.stepped(); const before = await t.walked('wildlands'); assert.ok(before > 60, 'the ground he starts on');
      await p.keyboard.down('ArrowUp');
      await p.waitForFunction(() => __walk.player.y < 3000, null, { timeout: 60000, polling: 50 });
      await p.keyboard.up('ArrowUp');
      const after = await t.walked('wildlands'), spot = await p.evaluate(() => [__walk.player.x, __walk.player.y]);
      assert.ok(after > before + 50, `ink follows: ${before} then ${after}`);
      const known = () => p.evaluate(() => { const M = CampaignLocalMap.model(), k = (x, y) => M.known(x + M.pad.l, y + M.pad.t); return [k(2500, 3400), k(2500, 3000), k(2500, 2000), k(1400, 3200), M.owned, M.blank]; });
      await t.world(); await t.region('wildlands'); await p.click(GO);
      assert.deepEqual(await known(), [true, true, false, false, false, false]);
      const bob = await p.evaluate(() => { const M = CampaignLocalMap.model(); return [M.bob.x - M.pad.l, M.bob.y - M.pad.t, M.bob.facing]; });
      assert.ok(Math.hypot(bob[0] - spot[0], bob[1] - spot[1]) < 60 && bob[2] === 'up', 'Bob where he stands, facing as he does');
      await p.reload({ waitUntil: 'domcontentloaded' }); await t.ready();
      assert.ok(await t.walked('wildlands') >= after, 'kept');
      await t.world(); await t.region('wildlands'); await p.click(GO);
      assert.deepEqual(await known(), [true, true, false, false, false, false], 'the same after a reload');
      assert.ok((await p.evaluate(k => localStorage.getItem(k).length, STORE)) < 4000, 'small');
      await t.done();
    }
  },

  async 'full, blocked or damaged storage costs only the ink'(b) {
    const full = () => { const was = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^sieglingsCampaignWalked/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return was.call(this, k, v); }; };
    const blocked = () => { ['getItem', 'setItem'].forEach(n => { const was = Storage.prototype[n]; Storage.prototype[n] = function (k) { if (/^sieglingsCampaignWalked/.test(k)) throw new DOMException('no', 'SecurityError'); return was.apply(this, arguments); }; }); };
    for (const init of [full, blocked]) {
      const t = await walk(b, makeRun({ area: 'fire' }), { init, at: [1100, 2050] }), p = t.page;
      await p.evaluate(() => { __walk.player.y -= 200; }); await p.waitForTimeout(2600);
      await t.world(); await t.region('fire'); await p.click(GO);
      assert.equal(await p.evaluate(() => CampaignLocalMap.model().blank), false, 'this visit still has its ink');
      await t.done();
    }
    // One damaged record goes; the rest stay. A place that has changed size starts again. Only a few runs are kept.
    const good = Buffer.alloc(Math.ceil(55 * 55 / 8), 255).toString('base64');
    for (const [name, value, want] of [['not JSON', '{"v":1,"are', [false, false]], ['wrong kind', '[7]', [false, false]], ['null areas', '{"v":1,"areas":{"fire":null,"ice":{"w":55,"h":55,"b":"' + good + '"}}}', [false, true]],
      ['short and not base64', JSON.stringify({ areas: { fire: { w: 55, h: 55, b: 'AAAA' }, ice: { w: 55, h: 55, b: good } } }), [false, true]], ['huge', JSON.stringify({ areas: { fire: { w: 9e9, h: 9e9, b: '' }, ice: { w: 55, h: 55, b: '%%%' } } }), [false, false]],
      ['another size', JSON.stringify({ areas: { fire: { w: 40, h: 40, b: Buffer.alloc(200, 255).toString('base64') }, ice: { w: 55, h: 55, b: good } } }), [false, true]]]) {
      const t = await walk(b, makeRun(), { init: `if (!sessionStorage.zz) { sessionStorage.zz = 1; localStorage.setItem('${STORE}', ${JSON.stringify(value)}); for (let i = 0; i < 6; i++) localStorage.setItem('sieglingsCampaignWalked:old' + i, JSON.stringify({ t: i, areas: {} })); }` });
      assert.deepEqual(await t.page.evaluate(() => ['fire', 'ice'].map(id => CampaignWalked.of('local-map', { id, width: 2200, height: 2200, atlas: {} }).any)), want, name);
      await t.stepped(); assert.ok(await t.walked('wildlands') > 60, name + ': new ink is written over it');
      if (name === 'not JSON') assert.ok(await t.page.evaluate(() => Object.keys(localStorage).filter(k => /^sieglingsCampaignWalked/.test(k)).length) <= 7);
      await t.done();
    }
    const t = await walk(b, makeRun(), { init: "for (let i = 0; i < 6; i++) localStorage.setItem('sieglingsCampaignWalked:old' + i, JSON.stringify({ t: i, areas: {} }));" });
    await t.stepped(); await t.walked('wildlands');
    assert.deepEqual(await t.page.evaluate(() => Object.keys(localStorage).filter(k => /^sieglingsCampaignWalked/.test(k)).sort()), [STORE, 'sieglingsCampaignWalked:old4', 'sieglingsCampaignWalked:old5'], 'the newest runs only');
    await t.done();
  },

  async 'blank paper names its main landmark and nothing else, in any form'(b) {
    const t = await walk(b, makeRun());
    const main = { sanctuary: 'The Arena', wildlands: 'Signpost' };
    for (const id of places) {
      await lay(t, makeRun({ maps: [id] }), id); const every = await t.spots();
      await lay(t, makeRun({ token: 'nowhere-yet' }), id);
      const want = main[id] || names[id] || 'Cave mouth', seen = await t.spots(), text = await told(t);
      assert.deepEqual(seen, [want], id);
      assert.ok(every.length > (caves.includes(id) ? 3 : 6), id + ' has more to hide');
      for (const hidden of every) if (hidden !== want) assert.ok(!text.includes(hidden), `${id} tells ${hidden}`);
      if (!caves.includes(id)) assert.ok(!/Zztemple|chest/i.test(text), id); else assert.ok(!/Treasure|Opened|emptied|Still shut/.test(text), id);
    }
    // Half walked: exactly the doors on known ground, and the count told aloud is only of those.
    await ink(t, makeRun(), 'fire'); await lay(t, makeRun(), 'fire');
    const half = await t.page.evaluate(() => { const M = CampaignLocalMap.model(); return [M.spots.length, M.spots.every(s => s.main || M.walked((s.at || [s.x])[0], (s.at || [0, s.y])[1])), document.querySelector('#zzSheet .clm-spots').getAttribute('aria-label'), document.querySelectorAll('#zzSheet .clm-spot').length]; });
    assert.ok(half[0] >= 2 && half[1]); assert.equal(half[3], half[0]); assert.match(half[2], new RegExp(`${half[0]} places\\.$`));
    assert.ok(!(await told(t)).includes('Zztemple fire'));
    await t.done();
  },

  async 'unwalked ground is the same blank paper whatever stands on it, walked ground is inked, bought ground is printed'(b) {
    const t = await walk(b, makeRun());
    // The temple's square of fire's town, first with its real temple step and then with none: hidden differences must not reach the paper.
    const look = async (run, x, y) => { await lay(t, run, 'fire'); return patch(t, x, y, 9); };
    const pins = await t.page.evaluate(() => CampaignAdventureMap.describeArea({ token: 'x', area: 'fire', currentLand: { name: 'x' }, rooms: [], ralliedLandIds: [], clearedRivalLandIds: [], cityKnights: [], story: {} }).atlas.pins);
    const [x, y] = [pins.D[0], pins.D[1] - 20], spread = s => { const v = s.split(',').map(Number); let lo = 255, hi = 0; v.forEach((c, i) => { if (i % 4 === 0) { lo = Math.min(lo, c); hi = Math.max(hi, c); } }); return hi - lo; };
    const blank = await look(makeRun(), x, y), bought = await look(makeRun({ maps: ['fire'] }), x, y);
    assert.ok(spread(blank) < 45, 'plain paper: ' + spread(blank)); assert.ok(spread(bought) > 70, 'a temple: ' + spread(bought));
    await ink(t, makeRun(), 'fire', [[[pins.D[0], pins.D[1] + 60]]]);
    assert.notEqual(await look(makeRun(), x, y), blank, 'inked once walked');
    await t.done();
  },

  async 'a bought map shows every door, cave, hamlet and chest, and an opened chest open'(b) {
    const t = await walk(b, makeRun());
    for (const id of lands) { await lay(t, makeRun({ maps: [id] }), id); assert.deepEqual((await t.spots()).slice().sort(), ['Shop', 'Roadside Trader', 'Siegeling Broker', 'The Wildlands', 'House', 'Zztemple ' + id, names[id]].sort(), id); }
    await lay(t, makeRun({ maps: ['wildlands'] }), 'wildlands');
    const kinds = await t.page.evaluate(() => CampaignLocalMap.model().spots.reduce((n, s) => { n[s.kind] = (n[s.kind] || 0) + 1; return n; }, {}));
    assert.deepEqual([kinds.cave, kinds.realm, kinds.sanctuary, kinds.village, kinds.signpost], [5, 4, 1, 12, 1]); assert.ok(kinds.meadow >= 3);
    for (const id of caves) {
      const C = await t.page.evaluate(id => CampaignRooms.caveLayout(id), id), draw = async loot => { await lay(t, makeRun({ maps: [id], lootedChests: loot }), id); return [await t.spots(), await patch(t, C.chests[1].x, C.chests[1].y, 8)]; };
      const [shut, a] = await draw([]), [open, z] = await draw([C.chests[1].id]);
      assert.deepEqual(shut, ['Cave mouth', ...C.chests.map(() => 'Treasure chest')], id); assert.equal(C.chests.length, 3);
      assert.deepEqual(open.filter(n => n === 'Opened chest').length, 1, id); assert.notEqual(a, z, id + ': the lid is drawn up');
    }
    // Where Bob is, the server names the doors: each town's own, as CampaignPlaces has them.
    const java = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main/java/com/sieglings/campaign/CampaignPlaces.java'), 'utf8');
    for (const id of lands) {
      const [shop, , , , resident] = serverRooms.cities[id]; assert.ok(java.includes(`new City("${id}", "${shop}"`) && java.includes(`"${resident}", ${serverRooms.cities[id][5]})`), id + ' as on the server');
      await lay(t, makeRun({ area: id, maps: [id] }), id); const said = await t.spots(); assert.ok(said.includes(shop) && said.includes(resident + '’s House'), id + ': ' + said);
    }
    // Sanctuary's own map, and that a map bought is of its own place only.
    await lay(t, makeRun({ maps: ['sanctuary'] }), 'sanctuary'); assert.equal((await t.spots()).length, 8);
    await lay(t, makeRun({ maps: ['sanctuary'] }), 'ice'); assert.deepEqual(await t.spots(), ['Frostveil']);
    await t.done();
  },

  async 'the map is the ground he walks: streets, doors and cave walls agree with the walk'(b) {
    const t = await walk(b, makeRun());
    const bad = await t.page.evaluate(([places, run, rooms]) => {
      const out = [];
      places.forEach(id => {
        const M = CampaignLocalMapArt.model({ ...run, maps: [id], area: id }, id, {}), D = CampaignRooms.doors[id];
        if (M.kind === 'cave') { const C = CampaignRooms.caveLayout(id); if (JSON.stringify(M.area.cave.path) !== JSON.stringify(C.path) || M.spots.filter(s => s.kind === 'chest').some(s => !C.chests.some(c => c.x === s.x && c.id === s.key))) out.push(id); return; }
        // Every door a map shows opens in the walk at that very step.
        const A = CampaignAdventureMap.describeArea({ ...run, area: id, currentLand: { name: 'x' }, rooms: rooms[id] }), doors = A.actors.filter(a => a.portal || a.doorway || a.villageGate || a.act === 'enter-room');
        if (M.area.atlas) M.area.roads.forEach(r => { if (!A.roads.some(q => q[0][0] + M.pad.l === r[0][0] && q[0][1] + M.pad.t === r[0][1])) out.push(id + ' road ' + r[0]); });
        M.spots.filter(s => /^(shop|broker|trader|home|cave|village|gate|forge|lodge|provisions)$/.test(s.kind)).forEach(s => { const x = s.x - M.pad.l, y = s.y - M.pad.t; if (!doors.some(d => Math.hypot(d.x - x, d.y - y) < 190)) out.push(id + ' ' + s.key + ' ' + [x, y]); });
        if (M.ink.w * 40 !== Math.ceil(M.W / 40) * 40 || CampaignWalked.of(run.token, A).w !== M.ink.w) out.push(id + ' counts tiles from another corner');
        const T = M.spots.find(s => s.kind === 'temple'); if (M.area.atlas && Math.hypot(T.x - A.atlas.pins.D[0], T.y - A.atlas.pins.D[1]) > 190) out.push(id + ' temple');
      });
      return out;
    }, [places, makeRun(), Object.fromEntries(places.map(id => [id, serverRooms(id)]))]);
    assert.deepEqual(bad, []);
    await t.done();
  },

  async 'people stand only near Bob, and never on the map of a place he is not in'(b) {
    const t = await walk(b, makeRun()), near = [{ name: 'Zznear', kind: 'person', x: 1100, y: 1900 }, { name: 'Zzfar', kind: 'person', x: 1100, y: 1100 }];
    for (const maps of [[], ['fire']]) {
      await lay(t, makeRun({ maps }), 'fire', [1100, 2000], near); let text = await told(t);
      assert.ok(text.includes('Zznear') && !text.includes('Zzfar'), 'near only, bought or not');
      await lay(t, makeRun({ maps }), 'fire', null, near); text = await told(t); assert.ok(!/Zznear|Zzfar/.test(text));
    }
    await lay(t, makeRun({ maps: lands, cityKnights: [{ id: 'k', name: 'Zzknight' }], challengers: [{ id: 'c', name: 'Zzchallenger' }] }), 'ice');
    assert.ok(!/Zzknight|Zzchallenger|Airek|Tweeg/.test(await told(t)));
    await t.done();
  },

  async 'opened and closed from the dock; nothing floats over the page'(b) {
    const t = await walk(b, makeRun({ area: 'fire', unlocked: core, maps: ['fire', 'wildlands'] }), { at: [1100, 2050], motion: 'no-preference' }), p = t.page, title = () => p.textContent('#cpmTitle');
    await t.world(); await t.region('fire');
    assert.deepEqual(await t.flanks(), ['Back', 'Local map']);
    await p.click(GO); assert.deepEqual([await title(), await t.flanks()], ['Emberfall', ['Back', 'Find Bob']]);
    await p.waitForFunction(() => CampaignLocalMap.paints > 0, null, { polling: 30 });
    await p.click('.cpm-sheet', { position: { x: 8, y: 8 } });
    const shop = await p.evaluate(() => { const r = document.querySelector('.clm-spot[data-spot=shop]').getBoundingClientRect(); return [r.x + r.width / 2, r.bottom - 12]; });
    await p.touchscreen.tap(...shop); assert.equal(await p.textContent('.cpm-words h3'), 'Coalbright Supply');
    assert.equal(t.sent.length, 0);
    await p.click(LEFT); assert.deepEqual([await p.evaluate(() => [CampaignLocalMap.isOpen(), CampaignRegionMap.isOpen()]), await t.flanks()], [[false, true], ['Back', 'Local map']]);
    // From a landmark, on that landmark; travel is still one press away with nothing chosen.
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    await t.region('wildlands'); assert.deepEqual(await t.flanks(), ['Back', 'Travel']);
    await p.click('[data-spot=mossroot]', { force: true }); assert.deepEqual(await t.flanks(), ['Back', 'Cave map']);
    await p.click(GO); assert.deepEqual([await title(), await p.evaluate(() => CampaignLocalMap.model().bob || null)], ['Mossroot Cavern', null]); assert.deepEqual(await t.flanks(), ['Back', 'Travel']);
    assert.ok(!/chest/i.test(await p.evaluate(() => [...document.querySelectorAll('.cpm-slip, .cpm-head, .clm')].map(e => e.outerHTML).join())), 'an unwalked cave keeps its chests to itself');
    await p.click(LEFT); assert.deepEqual([await title(), await t.flanks()], ['The Wildlands', ['Back', 'Cave map']]);
    // The Wildlands' own map leads to its caves, and Back returns to it.
    await p.evaluate(() => document.querySelector('.crm-spot[data-kind=realm], .crm-spot[data-kind=sanctuary]').click()); assert.deepEqual(await t.flanks(), ['Back', 'Local map']);
    await p.click(GO); await p.waitForFunction(() => CampaignLocalMap.paints > 2, null, { polling: 30 });
    await p.evaluate(() => { const b = document.querySelector('.clm-spot[data-spot=cinder-maw]'); b.focus(); }); await p.keyboard.press('Enter'); assert.deepEqual(await t.flanks(), ['Back', 'Cave map']);
    await p.click(GO); assert.equal(await title(), 'Cinder Maw'); await p.click(LEFT); assert.deepEqual([await title(), await p.evaluate(() => CampaignLocalMap.id())], ['The Wildlands', 'wildlands']);
    await p.keyboard.press('Escape'); assert.deepEqual(await p.evaluate(() => [CampaignLocalMap.isOpen(), CampaignRegionMap.isOpen()]), [false, true]);
    // No button but the spots, the spots' page and the dock.
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.cpm button')].filter(e => e.checkVisibility({ visibilityProperty: true }) && !e.matches('.crm-spot,.clm-spot,.cpm-quest')).map(e => e.className).join()), '');
    // Sealed realms have none.
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 }); await t.region('water');
    assert.ok(!(await t.flanks()).some(f => /map/i.test(f))); assert.equal(await p.evaluate(() => CampaignLocalMap.has({ lands: [{ id: 'water' }] }, 'water')), false);
    await t.done();
  },

  async 'in a cave the map opens on the cave, with Bob in it, and will not travel'(b) {
    const run = makeRun({ area: 'wildlands', interior: 'hollow-gaze', unlocked: core }), t = await walk(b, run, { at: [440, 780] }), p = t.page;
    assert.equal(await p.evaluate(() => __walk.area.cave ? __walk.area.id : ''), 'hollow-gaze');
    await t.world(); await t.region('wildlands'); assert.deepEqual(await t.flanks(), ['Back', 'Cave map']);
    await p.click(GO); assert.equal(await p.textContent('#cpmTitle'), 'Hollow Gaze Cave');
    assert.ok(await p.evaluate(() => { const M = CampaignLocalMap.model(); return M.bob && Math.hypot(M.bob.x - __walk.player.x, M.bob.y - __walk.player.y) < 2; }));
    await p.click(LEFT); await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    await t.region('fire'); assert.deepEqual(await t.flanks(), ['Back', 'Inside idle']); await p.click(GO, { force: true });
    assert.match(await p.textContent('.cpm-status'), /Step outside before you travel/); assert.equal(t.sent.length, 0);
    await t.done();
  },

  async 'keyboard: opens on the spot it came from, arrows move, the choice is heard'(b) {
    const t = await walk(b, makeRun({ area: 'fire', maps: ['fire'] }), { at: [1100, 2050] }), p = t.page, on = () => p.evaluate(() => document.activeElement.dataset.spot);
    await t.world(); await t.region('fire'); await p.focus('.crm-spot[data-spot=broker]'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => CampaignLocalMap.isOpen()), true);
    await p.focus('.clm-spot[data-spot=gate]'); await p.keyboard.press('ArrowUp'); assert.notEqual(await on(), 'gate');
    await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true');
    assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /^.+\. .+\. .+/);
    await p.keyboard.press('Enter'); assert.ok(await p.evaluate(() => document.activeElement.matches('[data-act-btn]')));
    for (let i = 0; i < 12; i++) { const was = await p.evaluateHandle(() => document.activeElement); await p.keyboard.press('Tab'); assert.ok(await p.evaluate(e => document.activeElement !== e, was), 'Tab moves on'); assert.ok(await p.evaluate(() => !document.activeElement.closest('.crm')), 'never into the page beneath'); }
    await t.done();
  },

  async 'every place fits every screen: no overlap, room for a finger, the page never scrolls'(b) {
    for (const size of [[390, 844], [375, 553], [320, 568], [844, 390], [667, 375], [1920, 1080]]) {
      const t = await walk(b, makeRun(), { size }); await t.world();
      const run = makeRun({ maps: places });
      for (const id of places) {
        await lay(t, run, id, id === 'wildlands' ? [2500, 2100] : null);
        const r = await t.page.evaluate(() => {
          const V = CampaignLocalMap.view(), box = e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; }, map = box(document.querySelector('#zzSheet .clm-map')), tags = [...document.querySelectorAll('#zzSheet .clm-tag')], b = tags.map(box), out = [];
          b.forEach((a, i) => { if (a[0] < map[0] - 1 || a[1] < map[1] - 1 || a[2] > map[2] + 1 || a[3] > map[3] + 1) out.push('off paper ' + tags[i].textContent); b.slice(i + 1).forEach((c, k) => { if (a[0] < c[2] - .5 && c[0] < a[2] - .5 && a[1] < c[3] - .5 && c[1] < a[3] - .5) out.push(tags[i].textContent + ' x ' + tags[i + 1 + k].textContent); }); if (tags[i].scrollWidth > tags[i].clientWidth + 1) out.push('cut ' + tags[i].textContent); });
          document.querySelectorAll('#zzSheet .clm-spot').forEach(e => { const q = e.getBoundingClientRect(); if (q.width < 43.9 || q.height < 43.9) out.push('small ' + e.dataset.spot); });
          const d = document.scrollingElement, px = document.querySelector('#zzSheet .clm canvas');
          return { out, bare: document.querySelectorAll('#zzSheet .clm-spot').length - tags.length, all: tags.length, scroll: d.scrollHeight - innerHeight > 1 || d.scrollWidth - innerWidth > 1, mega: px.width * px.height / 1e6 };
        });
        assert.deepEqual(r.out, [], id + ' ' + size); assert.ok(!r.scroll, id + ' scrolls the page'); assert.ok(r.mega < 3.4, 'memory ' + r.mega);
        assert.ok(r.bare <= (id === 'wildlands' ? 4 : 0), `${id} ${size}: ${r.bare} spots without a name on paper`);
      }
      await t.done();
    }
  },

  async 'a tap finds the thing under it, for every named spot'(b) {
    const t = await walk(b, makeRun()); await t.world();
    for (const id of places) {
      await lay(t, makeRun({ maps: [id] }), id);
      const miss = await t.page.evaluate(() => { const m = document.querySelector('#zzSheet .clm-map'); return [...document.querySelectorAll('#zzSheet .clm-spot')].filter(b => { if (!b.firstChild) return false; const q = b.firstChild.getBoundingClientRect(); window.__pick = null; m.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: q.x + q.width / 2, clientY: q.y + q.height / 2 })); return window.__pick !== b.dataset.spot; }).map(b => b.dataset.spot); });
      assert.deepEqual(miss, [], id);
    }
    await t.done();
  },

  async 'nothing is drawn at rest, opening is smooth, and closing gives the memory back'(b) {
    const t = await walk(b, makeRun({ area: 'wildlands', maps: ['wildlands'] }), { motion: 'no-preference', at: [2500, 2100], dpr: 2 }), p = t.page;
    await t.world(); await t.region('wildlands');
    const worst = await p.evaluate(() => new Promise(done => { let last = performance.now(), most = 0, n = 0; CampaignPaperMap.act(); (function f() { const now = performance.now(); if (n++) most = Math.max(most, now - last); last = now; if (CampaignLocalMap.paints && n > 8 || n > 400) done([most, n]); else requestAnimationFrame(f); })(); }));
    console.log('    longest frame while the Wildlands is drawn:', worst[0].toFixed(0) + 'ms over', worst[1], 'frames');
    assert.ok(worst[0] < 200, 'a frame of ' + worst[0]);
    const rest = await p.evaluate(() => new Promise(done => { const a = [CampaignLocalMap.frames, CampaignLocalMap.paints, CampaignPaperMap.frames]; setTimeout(() => done([a, [CampaignLocalMap.frames, CampaignLocalMap.paints, CampaignPaperMap.frames]]), 700); }));
    assert.deepEqual(rest[0], rest[1]);
    await p.click(LEFT); await p.waitForFunction(() => !CampaignLocalMap.there()); assert.deepEqual(await p.evaluate(() => { const c = document.querySelector('.clm canvas'); return [c.width, c.height, document.querySelectorAll('.clm-spot').length]; }), [1, 1, 0]);
    await t.done();
  }
};

/** Shared with the camera and corner map checks: the same page, runs and runner. */
async function runAll(checks) {
  const only = process.argv[2], browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let failed = 0;
  for (const [name, check] of Object.entries(checks)) {
    if (only && !name.includes(only)) continue;
    const at = Date.now();
    try { await check(browser); console.log('ok   ' + name + ' (' + ((Date.now() - at) / 1000).toFixed(0) + 's)'); } catch (e) { failed++; console.log('FAIL ' + name + '\n' + (e.stack || e)); }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
}
module.exports = { makeRun, walk, runAll, lands, core, caves, LEFT, GO, FAB };
if (require.main === module) runAll(checks);
