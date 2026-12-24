// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// The paper world map: opening, place states, travel requests, failure, keyboard and small sizes. The API is mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const names = { fire: 'Emberfall', ice: 'Frostveil', wind: 'Zephyr Reach', earth: 'Rootwild', water: 'Tideglass', electric: 'Stormspire',
  metal: 'Ironhold', poison: 'Venomfen', light: 'Dawnhaven', shadow: 'Gloamwood', psychic: 'Dreamfold', undead: 'Hollow March' };
const TEMPLES = { fire: 'Cinder Temple', ice: 'Glacier Temple', wind: 'Skyspire Temple', earth: 'Rootheart Temple', water: 'Conch Vault', electric: 'Thunder Relay Tower',
  metal: 'Iron Foundry Depths', poison: 'Glassroot Conservatory', light: 'Temple of the First Lantern', shadow: 'The Unlit Archive', psychic: 'The Folded Observatory', undead: 'Crypt of the Last Watch' };
const serverRooms = require('./campaign-server-rooms.cjs');
const ids = Object.keys(names), core = ['fire', 'ice', 'wind', 'earth'];

function makeRun({ unlocked = core, rallied = [], rival = [], sigils = [], story = {}, ...rest } = {}) {
  return { token: 'paper-map', phase: 'WORLD', area: 'wildlands', interior: null, playerName: 'Squire', gold: 10, level: 1, rooms: serverRooms(rest.area || 'wildlands'), starterId: 'sundile',
    roster: [], rosterCards: [], wilds: {}, unlockedLandIds: unlocked, ralliedLandIds: rallied, clearedRivalLandIds: rival, akharUnlocked: false,
    lands: ids.map(id => ({ id, name: names[id], elements: [id.toUpperCase()], unlocked: unlocked.includes(id), rallied: rallied.includes(id), rivalCleared: rival.includes(id) })),
    sigils: ids.map(id => ({ element: id.toUpperCase(), landId: id, landName: names[id], earned: sigils.includes(id), templeName: TEMPLES[id] })),
    opening: { knight: 'Ser Airek', landId: 'wind', landName: 'Zephyr Reach', element: 'WIND', rallyTarget: 2 },
    story: { sparDone: true, homeLandId: 'wind', knightingsSeen: [], ...story }, ...rest };
}
// The map has no buttons of its own for these: they are the walking dock's flanks, either side of the shield.
const LEFT = '[data-dock-left]:visible', GO = '[data-act-btn]:visible', FAB = '.sn-fab';
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** A walking page. `flat` skips the 3D renderer, which this map does not touch, to keep the check quick. */
async function walk(browser, run, { context = PHONE, motion = 'reduce', hd = false, seed = null } = {}) {
  const ctx = await browser.newContext({ ...context, reducedMotion: motion });
  const page = await ctx.newPage();
  const t = { page, run, sent: [], errors: [], reply: null };
  page.on('pageerror', e => t.errors.push(e.stack));
  await page.addInitScript(({ token, area, seed }) => {
    localStorage.setItem('sieglingsCampaignToken', token);
    if (seed && !localStorage.getItem('sieglingsPaperMap')) localStorage.setItem('sieglingsPaperMap', JSON.stringify({ token, ...seed }));
    // Coming back from a battle is the one entry that skips the title screen.
    sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token, area, player: { x: 1000, y: 1000, facing: 'down' }, at: Date.now() }));
  }, { token: run.token, area: run.area, seed });
  await page.route('**/js/campaign-adventure-map.js?*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\n(function(){var p=CampaignAdventureMap.prototype,l=p.load;p.load=function(){window.__walk=this;return l.apply(this,arguments);};})();' });
  });
  await page.route('**/api/**', async route => {
    const url = route.request().url().replace(/.*\/api/, '/api');
    if (/\/(enter-land|area)$/.test(url)) {
      const body = JSON.parse(route.request().postData());
      t.sent.push([url, body]);
      if (t.reply) return t.reply(route, body);
      const id = body.landId || body.area;
      t.run = { ...t.run, area: id, phase: body.landId ? 'LAND' : 'WORLD', interior: null, rooms: serverRooms(id) };
      return route.fulfill({ json: t.run });
    }
    return route.fulfill({ json: url.includes('/options') ? { starters: [] } : t.run });
  });
  await page.goto(origin + '/campaign.html' + (hd ? '' : '?hd=0'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__walk && window.__walk.active, null, { timeout: 60000 });
  t.fan = async () => { await page.click(FAB); await page.waitForSelector('.cm-fan-btn.is-map', { state: 'visible' }); };
  t.open = async () => { await t.fan(); await page.click('.cm-fan-btn.is-map'); await page.waitForSelector('#cpmDialog', { state: 'visible' }); };
  // Changed on purpose when regional pages arrived: one tap now chooses a place AND opens its page (campaign-region-map-check.cjs
  // covers those). Back returns here with the place still chosen, which is the state these checks are about.
  t.pick = async id => { await page.click(`[data-place=${id}]`); await page.click(LEFT); await page.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 }); };
  t.flanks = () => page.evaluate(() => [...document.querySelectorAll('.cm-walk-dock .sn-flank')].filter(f => f.getClientRects().length).map(f => f.querySelector('span').textContent + (f.classList.contains('is-gold') ? ' gold' : '') + (f.classList.contains('is-idle') ? ' idle' : '')));
  t.isOpen = () => page.evaluate(() => CampaignPaperMap.isOpen());
  t.closed = () => page.waitForFunction(() => !CampaignPaperMap.isOpen(), null, { polling: 50 });
  t.status = () => page.textContent('.cpm-status');
  t.done = async () => { assert.deepEqual(t.errors, [], 'JavaScript errors'); await ctx.close(); };
  return t;
}

const checks = {
  async 'fourteen places and every state'(b) {
    const t = await walk(b, makeRun());
    assert.equal(await t.page.$('#cmWorldOverlay'), null, 'the old tile grid is gone');
    await t.open();
    const s = await t.page.evaluate(({ ids, run }) => {
      const kind = (over, id, seen, next) => { const p = CampaignPaperMap.placeState({ ...run, ...over }, id, seen || [], next); return [p.kind, p.go, p.sigil, p.next].join(' '); };
      const land = o => ({ lands: [{ id: 'ice', name: 'Frostveil', elements: ['ICE'], ...o }], sigils: [] }), far = o => ({ lands: [{ id: 'water', elements: ['WATER'], ...o }], sigils: [] });
      return { places: [...document.querySelectorAll('.cpm-place')].map(p => p.dataset.place), kinds: Object.fromEntries(ids.map(id => [id, document.querySelector(`[data-place=${id}]`).dataset.kind])),
        words: document.querySelector('[data-place=wildlands]').getAttribute('aria-label'), next: document.querySelector('.is-next').dataset.place, goal: document.querySelector('.cpm-quest span').textContent,
        unit: [kind(land({}), 'ice'), kind(land({ unlocked: true }), 'ice'), kind(land({ unlocked: true }), 'ice', ['ice']), kind(land({ unlocked: true, rivalCleared: true }), 'ice'), kind(land({ rallied: true }), 'ice', [], 'ice'),
          kind({ ...land({ unlocked: true }), sigils: [{ landId: 'ice', earned: true }] }, 'ice'), kind({ ...land({ unlocked: true }), area: 'ice' }, 'ice'), kind(far({ unlocked: true }), 'water'), kind({ lands: [] }, 'water'), kind({}, 'sanctuary')] };
    }, { ids, run: t.run });
    assert.equal(s.places.length, 14);
    assert.deepEqual(s.places.slice().sort(), [...ids, 'sanctuary', 'wildlands'].sort(), 'no realm is missing');
    ids.forEach(id => assert.equal(s.kinds[id], core.includes(id) ? 'open' : 'sealed', id));
    assert.deepEqual(s.unit, ['sealed none false false', 'open road false false', 'open travel false false', 'knight road false false', 'rallied travel false true',
      'open travel true false', 'open stay false false', 'open travel false false', 'sealed none false false', 'open travel false false']);
    assert.equal(s.words, 'The Wildlands, open, you are here');
    assert.equal(s.next, 'wind');
    assert.match(s.goal, /rally 2 more Wind/);
    // A sealed realm explains itself and offers nothing.
    await t.pick('water');
    assert.match(await t.status(), /^Sealed\./);
    assert.deepEqual(await t.flanks(), ['Back', 'Sealed idle']);
    // A core realm nobody has walked to shows its road and sends nothing, even with its rival beaten from afar.
    await t.page.click('[data-place=ice]');
    assert.deepEqual(await t.flanks(), ['Back', 'Show road gold']);
    await t.page.click(GO);
    await t.closed();
    assert.match(await t.page.textContent('.cm-bob-say-line'), /Frostveil lies north/);
    assert.deepEqual(t.sent, []);
    await t.done();
  },

  async 'objectives light one place, or none'(b) {
    const t = await walk(b, makeRun({ rallied: ['wind', 'fire'], sigils: ['wind'] }));
    const cases = [
      [{ rallied: ['wind', 'fire'], sigils: ['wind'] }, 'fire', /Cinder Temple/],
      [{ rallied: ['wind'], sigils: ['wind'] }, null, /1\/4.*Choose your next realm/],
      [{ rallied: ['wind', 'fire', 'ice'], sigils: ['wind'] }, null, /1\/4/],
      [{ rallied: ['wind', 'fire'], sigils: ['wind', 'fire'] }, 'fire', /Show Lady Pyla your Sigil/],
      [{ rallied: core, sigils: core, story: { ceremonyReady: true, knightingsSeen: ['fire', 'ice', 'earth'] } }, 'wind', /four Sigils to Ser Airek/],
      [{ rallied: core, sigils: core, story: { questOneComplete: true, outerNext: 'TRAINING' } }, 'wildlands', /caves/],
      [{ rallied: core, sigils: core, story: { questOneComplete: true, outerNext: 'SIEGE' } }, 'sanctuary', /Outer trials/],
      [{ rallied: core, sigils: core, story: { questOneComplete: true, outerNext: 'DONE', actOneComplete: true, act2: { next: 'LORD' } } }, 'sanctuary', /next chapter/]
    ];
    for (const [over, id, text] of cases) {
      t.run = makeRun(over);
      await t.page.reload(); // state comes from the server, as after any beat
      await t.page.waitForFunction(() => window.__walk && window.__walk.active, null, { timeout: 60000 });
      await t.open();
      const got = await t.page.evaluate(() => [(CampaignPaperMap.isOpen() && document.querySelector('.cpm-quest span').textContent), [...document.querySelectorAll('.cpm-place')].filter(p => / your next goal/.test(p.getAttribute('aria-label'))).map(p => p.dataset.place)]);
      assert.match(got[0], text);
      assert.deepEqual(got[1], id ? [id] : [], got[0]);
    }
    await t.done();
  },

  async 'travel sends one request to the right address'(b) {
    const t = await walk(b, makeRun({ unlocked: [...core, 'water'] }));
    await t.open();
    await t.page.click('[data-place=water]');
    await t.page.dblclick(GO);
    await t.closed();
    assert.deepEqual(t.sent, [['/api/campaign/enter-land', { landId: 'water' }]]);
    await t.page.waitForFunction(() => document.body.dataset.screen === 'land' && window.__walk.active);
    // Now inside a realm: the map opens there too, and a hub is reached through /area.
    await t.open();
    assert.equal(await t.page.getAttribute('[data-place=water]', 'aria-label'), 'Tideglass, water realm, open, you are here');
    assert.deepEqual(await t.flanks(), ['Back', 'Pick a place idle']);
    await t.page.click(GO, { force: true });
    assert.equal(t.sent.length, 1, 'the idle flank asks for nothing');
    assert.match(await t.status(), /Tap a place/);
    await t.page.click('[data-place=sanctuary]');
    await t.page.click(GO);
    await t.closed();
    assert.deepEqual(t.sent[1], ['/api/campaign/area', { area: 'sanctuary' }]);
    await t.page.waitForFunction(() => document.body.dataset.screen === 'world' && window.__walk.active);
    // The Wildlands gate Bob arrives at still depends on where he came from.
    await t.open(); await t.page.click('[data-place=wildlands]'); await t.page.click(GO); await t.closed();
    assert.equal(t.sent.length, 3);
    assert.ok(t.sent.every(([url, body]) => url.endsWith('/area') ? ['sanctuary', 'wildlands'].includes(body.area) : ids.includes(body.landId)), 'a realm id never goes to /area');
    await t.done();
  },

  async 'refusal and lost connection keep the map open'(b) {
    const t = await walk(b, makeRun({ unlocked: [...core, 'water'] }));
    await t.open();
    await t.page.click('[data-place=water]');
    t.reply = route => route.fulfill({ status: 400, json: { error: 'Tideglass is still sealed.', message: 'Tideglass is still sealed.' } });
    await t.page.click(GO);
    await t.page.waitForSelector('.cpm-slip.is-error');
    assert.match(await t.status(), /Tideglass is still sealed\./);
    assert.equal(await t.isOpen(), true);
    assert.equal(await t.page.evaluate(() => document.activeElement.querySelector('span').textContent), 'Try again');
    t.reply = route => route.abort();
    await t.page.click(GO);
    await t.page.waitForFunction(() => /Check your connection/.test(document.querySelector('.cpm-status').textContent));
    t.reply = null;
    await t.page.click(GO);
    await t.closed();
    assert.equal(t.sent.length, 3);
    assert.equal(await t.page.evaluate(() => document.body.dataset.screen), 'land');
    await t.done();
  },

  async 'the journey can be skipped, and rests without drawing'(b) {
    const t = await walk(b, makeRun({ unlocked: [...core, 'water'] }), { motion: 'no-preference' });
    await t.fan();   // asked in the same turn as the tap: a busy machine can be past the covers by the next message
    assert.equal(await t.page.evaluate(() => { document.querySelector('.cm-fan-btn.is-map').click(); return document.querySelector('.cpm-doors').getClientRects().length > 0; }), true, 'the covers open the first time');
    await t.page.mouse.click(200, 300);
    assert.equal(await t.page.isVisible('.cpm-doors'), false, 'any tap skips them');
    await t.page.click('[data-place=water]');
    await t.page.waitForTimeout(700);
    const rest = await t.page.evaluate(async () => { const a = CampaignPaperMap.frames; await new Promise(r => setTimeout(r, 400)); return CampaignPaperMap.frames - a; });
    assert.equal(rest, 0, 'no frames at rest');
    let release; const gate = new Promise(r => { release = r; });
    const landed = { ...t.run, area: 'water', phase: 'LAND' };
    t.reply = async route => { await gate; t.run = landed; await route.fulfill({ json: landed }); };
    await t.page.click(GO);
    assert.deepEqual(await t.flanks(), ['Close', 'Skip']);
    await t.page.click(GO);
    assert.deepEqual(await t.flanks(), ['Close', 'Travelling idle']);
    await t.page.mouse.click(195, 350); await t.page.click(LEFT, { force: true }); await t.page.click(FAB);
    assert.equal(await t.isOpen(), true, 'skipping the hop still waits for the server');
    release();
    await t.closed();
    assert.equal(t.sent.length, 1, 'skipping never asks twice');
    // Reopening: no covers, one dialog, the page painted once per state.
    await t.page.waitForFunction(() => window.__walk.active);
    for (let i = 0; i < 10; i++) { await t.open(); assert.equal(await t.page.isVisible('.cpm-doors'), false); await t.page.click(FAB); await t.closed(); }
    const kept = await t.page.evaluate(() => [document.querySelectorAll('.cpm').length, document.querySelectorAll('.cpm canvas').length, CampaignPaperMap.paints]);
    assert.deepEqual(kept, [1, 5, 1]);   // ground, stage and slip, and since the regional pages their own ground and stage (one pixel each while shut)
    await t.done();
  },

  async 'keyboard, focus and the world behind'(b) {
    const t = await walk(b, makeRun(), { context: { viewport: { width: 1280, height: 720 } } }), p = t.page;
    const place = () => p.evaluate(() => document.activeElement.dataset.place);
    await p.focus(FAB); await p.keyboard.press('Enter'); await p.focus('.cm-fan-btn.is-map'); await p.keyboard.press('Enter');
    await p.waitForSelector('#cpmDialog', { state: 'visible' });
    assert.equal(await place(), 'wildlands', 'focus starts where Bob stands');
    assert.equal(await p.evaluate(() => window.__walk.active), false, 'the walk is paused');
    for (const [key, id] of [['ArrowLeft', 'wind'], ['ArrowRight', 'wildlands'], ['ArrowRight', 'fire'], ['ArrowLeft', 'wildlands'], ['ArrowUp', 'ice'], ['ArrowDown', 'wildlands'], ['ArrowDown', 'sanctuary']]) {
      await p.keyboard.press(key); assert.equal(await place(), id, key);
    }
    assert.equal(await p.textContent('.cpm-words h3'), 'Sanctuary City');
    // Once round: the goal, fourteen places, then the dock as it reads on screen, and never the world behind.
    const spot = () => p.evaluate(() => { const e = document.activeElement; return e.closest('#cpmDialog') ? 'page' : e.matches('[data-dock-left]') ? 'left' : e.matches('.sn-fab') ? 'shield' : e.matches('[data-act-btn]') ? 'right' : 'LOST ' + e.className; });
    const ring = []; for (let i = 0; i < 18; i++) { await p.keyboard.press('Tab'); ring.push(await spot()); }
    assert.equal(ring.join(' ').replace(/(page ?)+/g, 'page ').replace(/^page left shield right page $/, 'ok'), 'ok', ring.join(' '));
    assert.equal(await place(), 'sanctuary', 'Tab comes back to where it began');
    await p.focus(LEFT); await p.keyboard.press('Shift+Tab'); assert.equal(await spot(), 'page');
    assert.deepEqual(await p.evaluate(() => ['#cmStage', '#cmSanctuaryStage', '.cm-hud-top', '.cm-walk-dock', '#cpmDialog'].map(q => { const all = [...document.querySelectorAll(q)]; return all.length && all.every(e => !!e.closest('[inert]')); })), [true, true, true, false, false], 'the world is out of reach, the dock is not');
    await p.keyboard.press('Escape');
    assert.equal(await t.isOpen(), false);
    assert.equal(await spot(), 'shield', 'focus returns to the shield, the fan it came from being shut');
    assert.deepEqual(await p.evaluate(() => [window.__walk.active, document.querySelectorAll('[inert]').length]), [true, 0]);
    await p.keyboard.press('m'); assert.equal(await t.isOpen(), true); await p.keyboard.press('m'); assert.equal(await t.isOpen(), false, 'M closes it');
    await p.evaluate(() => window.__walk.onInteract('realms')); assert.equal(await t.isOpen(), true, 'the Caravan opens the same map'); await p.keyboard.press('Escape');
    // Blocked while the walk itself is stopped, and in a room, where travelling would throw Bob out unasked.
    await p.evaluate(() => window.__walk.enable(false)); await p.keyboard.press('m'); assert.equal(await t.isOpen(), false);
    assert.deepEqual(t.sent, []);
    await t.done();
  },

  async 'in a room Bob says to step outside'(b) {
    const room = { id: 'sanctuary-shop', area: 'sanctuary', kind: 'shop', name: 'Shop', keeper: 'Mira' };
    const t = await walk(b, makeRun({ area: 'sanctuary', interior: room.id, rooms: [room] }));
    await t.fan(); await t.page.click('.cm-fan-btn.is-map');
    assert.equal(await t.isOpen(), false);
    assert.equal(await t.page.textContent('.cm-bob-say-line'), 'Step outside to read the map.');
    await t.page.evaluate(() => { document.querySelector('.cm-bob-say-line').textContent = ''; });
    await t.page.keyboard.press('m');
    assert.equal(await t.isOpen(), false);
    assert.equal(await t.page.textContent('.cm-bob-say-line'), 'Step outside to read the map.');
    await t.done();
  },

  async 'the shield dock drives the map'(b) {
    const t = await walk(b, makeRun({ unlocked: [...core, 'water'] })), p = t.page;
    // Bob settles for a moment after arriving, and the right flank with him: read it once it has held still.
    await p.waitForFunction(() => { const now = [...document.querySelectorAll('.cm-walk-dock .sn-flank')].map(f => f.className + f.textContent).join(); const same = window.__held === now; window.__held = now; return same; }, null, { polling: 400 });
    const face = () => p.getAttribute(FAB, 'aria-label'), walking = await t.flanks(), shut = await face();
    assert.equal(await p.$('.cpm-open-btn'), null, 'no second way in floating on the HUD');
    // From the fan: Back steps from a chosen place to Bob's, then to the fan it came from.
    await t.open();
    assert.deepEqual(await t.flanks(), ['Back', 'Pick a place idle']);
    await t.pick('water');
    assert.deepEqual(await t.flanks(), ['Back', 'Travel gold']);
    assert.equal(await p.getAttribute(GO, 'aria-label'), 'Travel to Tideglass');
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#cpmDialog button')].filter(x => !x.matches('.cpm-place, .cpm-quest')).length), 0, 'nothing on the page repeats a flank');
    await p.click(LEFT);
    assert.equal(await p.textContent('.cpm-words h3'), 'The Wildlands');
    await p.click(LEFT);
    assert.equal(await t.isOpen(), false);
    assert.equal(await p.isVisible('.cm-fan'), true, 'Back returns to the fan');
    assert.equal(await p.evaluate(() => document.activeElement.className), 'cm-fan-btn is-map');
    await p.click(FAB);
    assert.deepEqual(await t.flanks(), walking);
    // From the keyboard shortcut there is no fan behind it, so the left flank closes.
    await p.keyboard.press('m');
    assert.deepEqual(await t.flanks(), ['Close', 'Pick a place idle']);
    assert.equal(await p.getAttribute(GO, 'aria-disabled'), 'true');
    await p.click(LEFT);
    assert.deepEqual([await t.isOpen(), await p.isVisible('.cm-fan'), await p.evaluate(() => __walk.active)], [false, false, true]);
    assert.deepEqual(await t.flanks(), walking);
    assert.equal(await p.getAttribute(GO, 'aria-disabled'), null);
    // The shield puts the map away as it does any tray, and says so.
    await t.open();
    assert.equal(await face(), 'Close the map');
    await p.click(FAB);
    assert.deepEqual([await t.isOpen(), await p.isVisible('.cm-fan'), await face()], [false, false, shut]);
    // Holding it still opens the site menu, over the map; Escape then closes only that.
    await t.open(); await t.pick('water');
    const at = await p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, FAB);
    await p.mouse.move(...at); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.up();   // the hold is 350ms with reduced motion
    await p.waitForFunction(() => document.querySelector('.sn-root').dataset.state === 'open');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => document.querySelector('.sn-root').dataset.state === 'closed');
    assert.deepEqual([await t.isOpen(), await p.textContent('.cpm-words h3'), await p.evaluate(() => __walk.active)], [true, 'Tideglass', false]);
    assert.equal(await face(), 'Close the map');
    await t.pick('ice'); await p.click(LEFT);
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => document.querySelectorAll('[inert]:not(.sn-root *)').length), 0);
    // A slow road can be left: Close works again, and Bob still arrives.
    let release; const gate = new Promise(r => { release = r; });
    t.reply = async (route) => { await gate; t.run = { ...t.run, area: 'water', phase: 'LAND' }; await route.fulfill({ json: t.run }); };
    await p.evaluate(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms === 12000 ? 60 : ms, ...a); });
    await t.open(); await p.click('[data-place=water]'); await p.click(GO);
    await p.waitForFunction(() => /slow today/.test(document.querySelector('.cpm-status').textContent));
    await p.click(LEFT);
    assert.equal(await t.isOpen(), false);
    release();
    await p.waitForFunction(() => document.body.dataset.screen === 'land');
    assert.equal(t.sent.length, 1);
    await t.done();
  },

  async 'a shop sells maps, and the server says which'(b) {
    const maps = [['sanctuary', 'Sanctuary City', 10], ['wildlands', 'The Wildlands', 25], ['hollow-gaze', 'Hollow Gaze Cave', 15]].map(([areaId, name, price]) => ({ areaId, name, price, owned: false }));
    for (const [w, h] of [[390, 844], [320, 568], [844, 390], [1920, 1080]]) {
      const t = await walk(b, makeRun({ area: 'sanctuary', interior: 'provisions', gold: 20, maps: [], mapStock: maps, visitedAreas: ['sanctuary', 'wildlands', 'hollow-gaze'], itemDefs: [] }), { context: { viewport: { width: w, height: h } } }), p = t.page;
      await p.route('**/api/campaign/room/buy-map', async route => {
        const { areaId } = JSON.parse(route.request().postData()); t.sent.push(areaId);
        t.run = { ...t.run, gold: 5, maps: [areaId], mapStock: maps.map(m => ({ ...m, owned: m.areaId === areaId })), lastMessage: 'Bought the map of Hollow Gaze Cave for 15 gold.' };
        await route.fulfill({ json: t.run });
      });
      await t.fan();
      const rows = () => p.evaluate(() => [...document.querySelectorAll('.cm-room-map')].map(r => [r.querySelector('b').textContent, r.querySelector('small').textContent, r.lastElementChild.textContent + (r.lastElementChild.disabled ? ' off' : '')]));
      await p.evaluate(() => { const x = document.createElement('button'); x.dataset.panel = 'room:provisions'; document.getElementById('cmMenuBody').append(x); x.click(); });
      assert.deepEqual(await rows(), [['Map of Sanctuary City', 'Every street and door', 'Buy · 10 gold'], ['Map of the Wildlands', 'Every road, hamlet and meadow', 'Buy · 25 gold off'], ['Map of Hollow Gaze Cave', 'Every chamber and chest', 'Buy · 15 gold']]);
      const fit = await p.evaluate(() => { const c = document.getElementById('cmMenuBody'), box = c.getBoundingClientRect(); return { side: c.scrollWidth - c.clientWidth, page: document.documentElement.scrollHeight - innerHeight, small: [...document.querySelectorAll('.cm-room-map button')].filter(x => x.offsetHeight < 44).length, cut: [...document.querySelectorAll('.cm-room-map')].filter(r => r.scrollWidth > r.clientWidth || [...r.querySelectorAll('div')].some(d => d.scrollWidth > d.clientWidth) || r.getBoundingClientRect().right > box.right + 1).length }; });
      assert.deepEqual(fit, { side: 0, page: 0, small: 0, cut: 0 }, w + 'x' + h);
      await p.click('[data-room-map=hollow-gaze]'); await p.waitForSelector('.cm-room-owned');
      assert.deepEqual(t.sent, ['hollow-gaze']); assert.deepEqual((await rows()).map(r => r[2]), ['Buy · 10 gold off', 'Buy · 25 gold off', 'Owned']);
      assert.equal(await p.textContent('.cm-room-result'), t.run.lastMessage);
      await t.done();
    }
  },

  async 'where Bob has been comes with him to another phone'(b) {
    // A fresh device: only the server knows. Water has been visited, metal's map bought, light is just open.
    const far = ['water', 'metal', 'light'], t = await walk(b, makeRun({ unlocked: [...core, ...far], visitedAreas: ['sanctuary', 'wildlands', 'ice', 'water', 'metal'], maps: ['metal'] })), p = t.page;
    const said = () => p.evaluate(run => ['water', 'metal', 'light'].map(id => CampaignRegionMap.stage(run, id, JSON.parse(localStorage.sieglingsPaperMap).visited.includes(id))), t.run);
    assert.deepEqual(await said(), ['visited', 'full', 'open']);
    await t.open(); await p.click('[data-place=ice]'); assert.ok((await t.flanks())[1].startsWith('Travel'), 'a core realm he has walked to is a journey, not a road'); await t.done();
    // And this device's own list still counts when the server's is short.
    const own = await walk(b, makeRun({ unlocked: [...core, 'light'], visitedAreas: ['sanctuary'] }), { seed: { visited: ['light'] } });
    assert.deepEqual(await own.page.evaluate(() => JSON.parse(localStorage.sieglingsPaperMap).visited), ['light', 'wildlands', 'sanctuary']); await own.done();
  },

  async 'the fan holds the map at every size'(b) {
    await Promise.all([[320, 568], [390, 844], [844, 390], [1366, 768]].map(async ([w, h]) => {
      const t = await walk(b, makeRun(), { context: { viewport: { width: w, height: h } } });
      for (const akharUnlocked of [false, true]) {
        await t.page.evaluate(() => 0);
        t.run = { ...t.run, akharUnlocked };
        if (akharUnlocked) { await t.page.reload(); await t.page.waitForFunction(() => window.__walk && window.__walk.active, null, { timeout: 60000 }); }
        await t.fan(); await t.page.evaluate(() => Promise.all(document.querySelector('.cm-tray').getAnimations({ subtree: true }).filter(q => isFinite(q.effect.getComputedTiming().endTime)).map(q => q.finished)));   // measured at rest, however slow the machine: a fade in progress adds up to 6px
        const r = await t.page.evaluate(() => { const body = document.querySelector('#cmMenuBody'), all = [...document.querySelectorAll('.cm-fan-btn')].map(e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; });
          const m = document.querySelector('.is-map').getBoundingClientRect(), last = all[all.length - 1], fan = document.querySelector('.cm-fan').getBoundingClientRect();
          return { over: all.some((a, i) => all.slice(i + 1).some(c => a[0] < c[2] - 1 && c[0] < a[2] - 1 && a[1] < c[3] - 1 && c[1] < a[3] - 1)), map: [m.width, m.height], ragged: Math.round(fan.right - last[2]), cut: [...document.querySelectorAll('.cm-fan-btn b')].filter(e => e.scrollWidth > e.clientWidth).length, hidden: body.scrollHeight - body.clientHeight, top: m.top - body.getBoundingClientRect().top, akhar: !!document.querySelector('.is-akhar') }; });
        assert.equal(r.akhar, akharUnlocked);
        assert.ok(await t.page.$('.is-map .cm-fan-ico svg'), 'the World Map button shows a map, not the ring that means gold');
        assert.ok(!r.over && r.map[0] > 120 && r.map[1] >= 44 && r.ragged === 0 && r.top >= 0, w + 'x' + h + ' ' + JSON.stringify(r));
        if (w > 360) assert.equal(r.cut, 0, w + 'x' + h + ' names whole');   // at 320 three were already shortened
        assert.ok(r.hidden <= 0, w + 'x' + h + ' no scrolling needed ' + JSON.stringify(r));
      }
      await t.done();
    }));
  },

  async 'the 3D world: open, dock and close'(b) {
    const t = await walk(b, makeRun(), { hd: true });
    await t.open(); await t.page.click(LEFT); await t.page.click(FAB);
    assert.equal(await t.page.evaluate(() => window.__walk.active), true);
    await t.done();
  }
};

/** Drives the map with its own runs and no server, so one page can show every kind of save. Records what is drawn. */
async function stage(browser, w, h, motion = 'reduce', dpr = 1) {
  const t = await walk(browser, makeRun(), { context: { viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: w < 1000 }, motion });
  await t.page.evaluate(() => {
    const art = CampaignPaperMapArt, m = window.__map = { drawn: [], sent: 0 };
    ['banner', 'pennant', 'foil', 'seal', 'glider'].forEach(k => { const was = art.pieces[k]; if (was) art.pieces[k] = function (g, x, y, r) { m.drawn.push([k, x, y, r]); return was.apply(this, arguments); }; });
    m.show = (run, goal, text) => {
      if (CampaignPaperMap.isOpen()) CampaignPaperMap.close();
      m.drawn.length = 0;
      CampaignPaperMap.init({ getRun: () => run, blocked: () => '', objective: () => (goal || text ? { id: goal || null, text: text || 'Go.' } : null), onOpen() {}, onClose() {}, banner() {},
        travel: () => { m.sent++; return new Promise((yes, no) => { m.yes = yes; m.no = no; }); }, arrive: (id, r) => { m.arrived = id; } });
      return CampaignPaperMap.open();
    };
    /** Boxes, in page pixels, of the marks in the last full frame. */
    m.marks = () => {
      const o = document.querySelector('.cpm-stage').getBoundingClientRect();
      m.drawn.length = 0; CampaignPaperMap.redraw();
      return m.drawn.map(([k, x, y, r]) => { x += o.left; y += o.top; const b = k === 'banner' ? [r * .7, r * .16, r * 1.6] : k === 'pennant' ? null : [r * 1.05, r * 1.05, r * 1.05];
        return b ? { k, l: x - b[0], r: x + b[0], t: y - b[1], b: y + b[2] } : { k, l: x - 2 * r, r: x + 18 * r, t: y - 26 * r, b: y + 2 * r }; });
    };
  });
  return t;
}
const LONG_GOAL = 'Travel to Zephyr Reach and rally 2 more Wind Siegelings (0/2).';
const LONG_STATUS = ['The road is blocked for the moment. Check your connection and try again.', 'The road is slow today. You can close the map; Bob will still arrive.', 'Sealed. Beating an open realm’s rival can open the way to others.'];
const saves = {
  sealed: makeRun({ unlocked: [], opening: null }), fresh: makeRun(),
  mixed: makeRun({ unlocked: [...core, 'water', 'light', 'shadow'], rallied: ['wind', 'ice', 'light'], rival: ['wind', 'ice', 'fire', 'water', 'light'], sigils: ['wind'] }),
  beaten: makeRun({ unlocked: ids, rival: ids }), rallied: makeRun({ unlocked: ids, rallied: ids, rival: ids }), done: makeRun({ unlocked: ids, rallied: ids, rival: ids, sigils: ids, area: 'fire' })
};

for (const [w, h] of [[390, 844], [390, 664], [360, 640], [375, 553], [320, 568], [844, 390], [667, 375], [768, 1024], [1366, 768], [1920, 1080], [412, 915], [360, 800], [740, 360], [932, 430], [1024, 768]]) {
  checks['fits ' + w + 'x' + h] = async b => {
    const t = await stage(b, w, h);
    const heights = new Set();
    for (const [name, run] of Object.entries(saves)) for (const pick of ['wildlands', 'undead']) {
      await t.page.evaluate(([run, goal]) => __map.show(run, 'ice', goal), [run, LONG_GOAL]);
      await t.pick(pick);
      const m = await t.page.evaluate(() => {
        const box = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, n: e.textContent || e.className }; };
        const root = document.querySelector('#cpmDialog'), seen = e => e.offsetParent && !e.hidden, all = s => [...root.querySelectorAll(s)].filter(seen);
        const text = all('*').filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && !e.closest('.cpm-sr'));
        return { w: innerWidth, h: innerHeight, scroll: [document.scrollingElement.scrollHeight - innerHeight, root.scrollHeight - root.clientHeight, root.scrollWidth - root.clientWidth],
          buttons: all('button').concat([...document.querySelectorAll('.cm-walk-dock .sn-flank, .sn-fab')].filter(e => e.getClientRects().length)).map(box),
          dock: Math.min(...[...document.querySelectorAll('.cm-walk-dock .sn-flank, .sn-fab')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().top)), foot: Math.max(box(root.querySelector('.cpm-sheet')).b, box(root.querySelector('.cpm-slip')).b),
          blocked: [...document.querySelectorAll('.cm-walk-dock .sn-flank, .sn-fab')].filter(e => e.getClientRects().length).filter(e => { const q = e.getBoundingClientRect(), hit = document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2); return !hit || !e.contains(hit); }).map(e => e.className), tags: all('.cpm-tag').map(box), sheet: box(root.querySelector('.cpm-sheet')), marks: __map.marks(),
          small: text.map(e => [parseFloat(getComputedStyle(e).fontSize), e.className || e.tagName]).filter(v => v[0] < 10.99),
          page: root.querySelector('.cpm-sheet').clientHeight,
          missed: all('.cpm-place').filter(p => { const q = p.querySelector('.cpm-tag').getBoundingClientRect(), hit = document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2); return !hit || hit.closest('.cpm-place') !== p; }).map(p => p.dataset.place),
          cut: all('.cpm-words h3, .cpm-kind, .cpm-status, .cpm-quest span, .cpm-quest').concat([...document.querySelectorAll('.cm-walk-dock .sn-flank span')]).filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2).map(e => e.className || e.tagName) };
      });
      const at = name + ', ' + pick + ': ', hit = (a, c, g = 0) => a.l < c.r - g && c.l < a.r - g && a.t < c.b - g && c.t < a.b - g, inside = (a, c) => a.l >= c.l - 1 && a.t >= c.t - 1 && a.r <= c.r + 1 && a.b <= c.b + 1;
      assert.ok(m.scroll.every(v => v <= 0), at + 'no scrolling ' + m.scroll);
      assert.deepEqual(m.small, [], at + 'no text under 11px');
      assert.deepEqual(m.missed, [], at + 'a tap on a name reaches that place');
      assert.deepEqual(m.cut, [], at + 'no cut-off text');
      m.buttons.forEach(q => { assert.ok(q.r - q.l >= 43.9 && q.b - q.t >= 43.9, at + 'target size: ' + q.n); assert.ok(inside(q, { l: 0, t: 0, r: m.w, b: m.h }), at + 'on screen: ' + q.n); });
      heights.add(m.page);
      assert.equal(m.buttons.length, 18, at + 'goal, fourteen places, two flanks and the shield');
      assert.ok(m.foot <= m.dock + .5, at + 'the page ends above the dock: ' + m.foot + ' / ' + m.dock); assert.deepEqual(m.blocked, [], at + 'the dock can be pressed');
      assert.equal(m.tags.length, 14);
      m.tags.forEach((a, i) => { assert.ok(inside(a, m.sheet), at + 'name inside the page: ' + a.n); m.tags.slice(i + 1).forEach(c => assert.ok(!hit(a, c, 1), at + a.n + ' overlaps ' + c.n)); });
      // Every seal, pennant, banner and stamp is whole: clear of all names and of each other.
      const count = k => m.marks.filter(q => q.k === k).length, want = { sealed: ['seal', 12], fresh: ['seal', 8], mixed: ['banner', 3], beaten: ['pennant', 12], rallied: ['banner', 12], done: ['foil', 12] }[name];
      assert.equal(count(want[0]), want[1], at + want[0] + 's drawn');
      m.marks.forEach((a, i) => { assert.ok(inside(a, m.sheet), at + a.k + ' inside the page'); m.tags.forEach(c => assert.ok(!hit(a, c, 1), at + a.k + ' under ' + c.n)); m.marks.slice(i + 1).forEach(c => assert.ok(!hit(a, c, 1), at + a.k + ' over ' + c.k + ' ' + JSON.stringify([a, c]))); });
    }
    // The Next flag covers nobody else, wherever the story points.
    const covered = await t.page.evaluate(([run, ids]) => ids.flatMap(id => {
      __map.show(run, id);
      const f = document.querySelector('.cpm-next').getBoundingClientRect(), hit = c => f.left < c.right - 1 && c.left < f.right - 1 && f.top < c.bottom - 1 && c.top < f.bottom - 1;
      if (run.area === id) return f.width ? [id + ' flagged where Bob stands'] : [];
      const names = [...document.querySelectorAll('.cpm-place')].filter(p => p.dataset.place !== id && hit(p.querySelector('.cpm-tag').getBoundingClientRect())).map(p => id + ' flag over ' + p.dataset.place);
      const own = document.querySelector(`[data-place=${id}] .cpm-tag`).getBoundingClientRect();
      if (f.left < own.right && own.left < f.right && Math.min(f.bottom, own.bottom) - Math.max(f.top, own.top) > 4) names.push(id + ' flag over its own name');
      // It hangs by its own name, not a neighbour's.
      const gap = c => Math.max(0, c.left - f.right, f.left - c.right) + Math.max(0, c.top - f.bottom, f.top - c.bottom);
      document.querySelectorAll('.cpm-place').forEach(p => { if (p.dataset.place !== id && gap(p.querySelector('.cpm-tag').getBoundingClientRect()) <= gap(own)) names.push(id + ' flag closer to ' + p.dataset.place); });
      return names.concat(__map.marks().filter(k => hit({ left: k.l, right: k.r, top: k.t, bottom: k.b })).map(k => id + ' flag over a ' + k.k));
    }), [{ ...saves.done, area: 'water' }, [...core, 'sanctuary', 'wildlands']]); // the story only ever points at the core realms and hubs
    assert.deepEqual(covered, []);
    assert.equal(heights.size, 1, 'choosing a place never resizes the page: ' + [...heights]);
    // Every temple's goal, by the names the server sends, is read whole; a place with nothing to win keeps its words centred.
    const goals = await t.page.evaluate(([run, temples, names]) => {
      const bad = [];
      Object.keys(temples).forEach(id => {
        __map.show(run, id, 'Take on ' + temples[id] + ' in ' + names[id] + '.');
        const q = document.querySelector('.cpm-quest'), s = q.querySelector('span'), d = document.querySelector('#cpmDialog');
        if (s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().bottom > q.getBoundingClientRect().bottom || d.scrollHeight > d.clientHeight) bad.push(temples[id]);
      });
      document.querySelector('[data-place=sanctuary]').click(); CampaignPaperMap.back();
      const slip = document.querySelector('.cpm-slip').getBoundingClientRect(), shot = document.querySelector('.cpm-shot').getBoundingClientRect(), words = document.querySelector('.cpm-words').getBoundingClientRect();
      if (words.height < 30) bad.push('the slip lost its words');
      if (words.left > shot.right - 2 && Math.abs((words.top + words.bottom) - (slip.top + slip.bottom)) > 8) bad.push('the slip is lopsided');
      return bad;
    }, [saves.mixed, TEMPLES, names]);
    assert.deepEqual(goals, []);
    await t.page.evaluate(([run, goal]) => __map.show(run, 'ice', goal), [saves.mixed, LONG_GOAL]); await t.pick('undead');
    // The longest goal with the longest news, in the slip as a failure shows it.
    for (const text of LONG_STATUS) {
      const r = await t.page.evaluate(text => {
        const q = s => document.querySelector(s), st = q('.cpm-status'); st.textContent = text;
        const box = e => e.getBoundingClientRect(), slip = box(q('.cpm-slip')), words = box(q('.cpm-words')), track = box(q('.cpm-track')), dock = box(q('.sn-fab'));
        return { cut: st.scrollHeight - st.clientHeight, dock: dock.top - slip.bottom, slip: slip.bottom - track.bottom, over: track.top - words.bottom };
      }, text);
      assert.ok(r.cut <= 1 && r.dock >= -.5 && r.slip >= 0 && r.over >= -1, 'slip holds "' + text + '" ' + JSON.stringify(r));
    }
    await t.done();
  };
}

checks['short pages, and one emblem everywhere'] = async b => {
  // How much of each landmark (its middle, where the building is) lies under some other place's name. It was up to 23% before landmarks gave way.
  for (const [w, h] of [[844, 390], [667, 375]]) {
    const t = await stage(b, w, h);
    const r = await t.page.evaluate(run => {
      __map.show(run);
      const o = document.querySelector('.cpm-stage').getBoundingClientRect(), A = CampaignPaperMapArt, L = A.layout(o.width, o.height);
      const tags = [...document.querySelectorAll('.cpm-place')].map(p => ({ id: p.dataset.place, q: p.querySelector('.cpm-tag').getBoundingClientRect() })), out = {};
      A.PLACES.forEach(p => { const s = A.sizeOf(p.id, L), x = o.left + L.at[p.id].x, y = o.top + L.at[p.id].y, l = x - s * .3, r = x + s * .3, t = y - s * .56, b = y + s * .1; let under = 0;
        tags.forEach(k => { if (k.id !== p.id) under += Math.max(0, Math.min(r, k.q.right) - Math.max(l, k.q.left)) * Math.max(0, Math.min(b, k.q.bottom) - Math.max(t, k.q.top)); }); out[p.id] = Math.round(under / ((r - l) * (b - t)) * 100); });
      return out;
    }, saves.done);
    console.log('  under a neighbour\'s name at ' + w + 'x' + h + ', percent: ' + JSON.stringify(r));
    assert.ok(Object.values(r).every(v => v <= 12), JSON.stringify(r)); await t.done();
  }
  const t = await stage(b, 390, 844), ids12 = await t.page.evaluate(run => {
    const E = CampaignEmblems, was = E.paint, got = new Set(); E.paint = function (g, x, y, r, id) { got.add(id); return was.apply(this, arguments); };
    __map.show(run); __map.marks(); E.paint = was; return [...got].sort();
  }, saves.done);
  assert.deepEqual(ids12, [...ids].sort(), 'each Sigil stamp is the notch emblem its city wears'); await t.done();
};

checks['nothing is sliced at the page edge'] = async b => {
  await Promise.all([[390, 844], [320, 568], [844, 390], [1366, 768]].map(async ([w, h]) => {
    const t = await stage(b, w, h);
    for (const goal of ['light', 'wind', 'fire', 'poison', 'sanctuary', 'shadow', 'psychic', 'undead']) {
      const r = await t.page.evaluate(([run, goal]) => {
        __map.show(run, goal); document.querySelector(`[data-place=${goal}]`).click(); CampaignPaperMap.back();
        const edge = (s, bad) => { const c = document.querySelector(s), g = c.getContext('2d'), W = c.width, H = c.height; return [['left', 0, 0, 1, H], ['right', W - 1, 0, 1, H], ['top', 0, 0, W, 1], ['bottom', 0, H - 1, W, 1]].filter(e => { const d = g.getImageData(e[1], e[2], e[3], e[4]).data; for (let i = 0; i < d.length; i += 4) if (bad(d[i], d[i + 1], d[i + 2], d[i + 3])) return true; }).map(e => s + ' ' + e[0]); };
        return edge('.cpm-stage', (r, g, b, a) => a > 60).concat(edge('.cpm-ground', (r, g, b, a) => a > 200 && Math.min(r, g, b) > 225));
      }, [saves.done, goal]);
      assert.deepEqual(r, [], w + 'x' + h + ' ' + goal);
    }
    // The page's corners are bare card, not a stray scrap of sea.
    const corners = await t.page.evaluate(() => {
      const c = document.querySelector('.cpm-ground'), b = CampaignPaperMapArt.layout(c.clientWidth, c.clientHeight), k = c.width / c.clientWidth, g = c.getContext('2d'), n = 3 * b.u;
      return [[b.book.x + 1, b.book.y + b.book.h - n], [b.book.x + b.book.w - n, b.book.y + b.book.h - n]].map(p => { const d = g.getImageData(p[0] * k, p[1] * k, Math.max(1, (n - 1) * k), Math.max(1, (n - 1) * k)).data; let blue = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 25) blue++; return blue; });
    });
    assert.deepEqual(corners, [0, 0], w + 'x' + h + ' blue in a corner');
    await t.done();
  }));
  // While the covers are shut no light leaks out beside them.
  const t = await stage(b, 390, 844, 'no-preference');
  const lit = await t.page.evaluate(run => {
    let next; const real = window.requestAnimationFrame; window.requestAnimationFrame = f => { next = f; return 1; };
    __map.show(run, 'wind');
    const ink = () => { const c = document.querySelector('.cpm-stage'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
    const step = ms => { const f = next; f(1000 + ms); return ink(); };
    const out = [step(0), step(60), step(840)]; window.requestAnimationFrame = real; return out;
  }, saves.fresh);
  assert.deepEqual(lit.slice(0, 2), [0, 0], 'the stage is empty behind shut covers');
  assert.ok(lit[2] > 1000, 'and stands up as they open');
  await t.done();
};

/** After any turn of the phone: canvases match their boxes, and the drawn way matches the new page. */
async function settled(t, from, to) {
  await t.page.waitForFunction(() => { const s = document.querySelector('.cpm-sheet'), c = document.querySelector('.cpm-stage'); return Math.abs(c.width - Math.floor(s.clientWidth) * Math.min(2, devicePixelRatio)) <= 2 && Math.abs(c.clientHeight - Math.floor(s.clientHeight)) <= 2; }, null, { polling: 50, timeout: 8000 }).catch(async e => { throw new Error('the page did not refit: ' + JSON.stringify(await t.page.evaluate(() => { const s = document.querySelector('.cpm-sheet'), c = document.querySelector('.cpm-stage'); return [innerWidth, innerHeight, CampaignPaperMap.isOpen(), s.clientWidth, s.clientHeight, c.width, c.height]; })) + t.errors); });
  await t.page.waitForTimeout(80);
  const r = await t.page.evaluate(([from, to]) => {
    const c = document.querySelector('.cpm-shot'), st = document.querySelector('.cpm-stage'), L = CampaignPaperMapArt.layout(st.clientWidth, st.clientHeight), g = st.getContext('2d'), pts = [];
    const places = Object.keys(L.at).filter(id => { const b = document.querySelector(`[data-place=${id}]`); return Math.abs(parseFloat(b.style.left) + parseFloat(b.style.width) / 2 - L.at[id].x) > 1; });
    let line = null;
    if (from) { // redraw one frame and catch the start of the trail
      const mv = g.moveTo; g.moveTo = function (x, y) { pts.push([x, y]); return mv.call(g, x, y); };
      __map.repaint(); delete g.moveTo;
      const way = CampaignPaperMapArt.route(L, from, to).pts, a = way[0]; line = pts.some(p => Math.hypot(p[0] - a[0], p[1] - a[1]) < 1.5);
    }
    return { shot: [c.width - c.clientWidth * Math.min(2, devicePixelRatio), c.height - c.clientHeight * Math.min(2, devicePixelRatio)], places, line };
  }, [from, to]);
  assert.ok(r.shot.every(v => Math.abs(v) <= 1), 'the slip picture is redrawn, not stretched: ' + r.shot);

  assert.deepEqual(r.places, [], 'buttons moved with the page');
  if (from) assert.equal(r.line, true, 'the trail starts at ' + from + ' on the new page');
}
checks['turning the phone: chosen, refused and first opening'] = async b => {
  const t = await stage(b, 390, 844, 'no-preference', 2), turn = land => t.page.setViewportSize(land ? { width: 844, height: 390 } : { width: 390, height: 844 });
  await t.page.evaluate(run => __map.show(run, 'ice'), saves.mixed);
  await turn(true); // while the covers are still opening
  await settled(t);
  await t.page.waitForSelector('.cpm-doors', { state: 'hidden' });
  await t.pick('water');
  const held = () => t.page.evaluate(() => [document.querySelector('.cpm-words h3').textContent, document.querySelector('.cpm-status').textContent, document.querySelector('[aria-pressed=true]').dataset.place, document.activeElement.dataset.place || document.activeElement.className]);
  const before = await held();
  for (const land of [false, true, false]) { await turn(land); await settled(t); assert.deepEqual(await held(), before, 'choice, words and focus stay'); }
  await t.page.click(GO);
  await t.page.evaluate(() => __map.no(new Error('Tideglass is still sealed.')));
  await t.page.waitForSelector('.cpm-slip.is-error');
  await turn(true); await settled(t);
  assert.equal(await t.status(), 'Tideglass is still sealed.');
  await turn(false); await settled(t);
  // Turned while shut: the next opening fits the new shape.
  await t.page.click(FAB); await turn(true);
  await t.page.evaluate(run => __map.show(run, 'ice'), saves.mixed); await settled(t);
  await t.done();
};
checks['turning the phone during a journey'] = async b => {
  await Promise.all(['ice', 'water'].map(async to => { // one walked, one flown
    const t = await stage(b, 390, 844, 'no-preference', 2), turn = land => t.page.setViewportSize(land ? { width: 844, height: 390 } : { width: 390, height: 844 });
    // Frames by hand, so "half way" is half way on a slow machine too.
    await t.page.evaluate(run => { window.__q = []; window.requestAnimationFrame = f => __q.push(f); window.cancelAnimationFrame = () => {}; let now = 1000; __map.step = ms => { now += ms; const q = __q.splice(0); q.forEach(f => f(now)); }; __map.repaint = () => { CampaignPaperMap.redraw(); }; __map.show(run, null, 'Go.'); __map.step(0); __map.step(2000); }, saves.mixed);
    await t.page.click(`[data-place=${to}]`);
    await t.page.evaluate(() => __map.step(2000));
    await t.page.evaluate(() => { CampaignPaperMap.act(); __map.step(0); __map.step(400); });
    await turn(true); await settled(t, 'wildlands', to);
    await t.page.evaluate(() => __map.step(200));
    await turn(false); await settled(t, 'wildlands', to);
    // Landed, still waiting for the server: Bob stays at the far end through another turn.
    await t.page.evaluate(() => { __map.step(3000); });
    await turn(true); await settled(t, 'wildlands', to);
    if (to === 'water') assert.ok(await t.page.evaluate(() => { const st = document.querySelector('.cpm-stage'), L = CampaignPaperMapArt.layout(st.clientWidth, st.clientHeight); __map.drawn.length = 0; __map.repaint(); const g = __map.drawn.find(d => d[0] === 'glider'); return g && Math.hypot(g[1] - L.at.water.x, g[2] - L.at.water.y) < 2; }), 'the glider waits at Tideglass');
    assert.equal(await t.isOpen(), true);
    await t.page.evaluate(() => __map.yes({ token: 'paper-map' }));
    await t.closed();
    assert.deepEqual(await t.page.evaluate(() => [__map.sent, __map.arrived]), [1, to]);
    await t.done();
  }));
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const queue = Object.entries(checks).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
  let failed = 0;
  const started = Date.now();
  try {
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let job; (job = queue.shift());) {
        try { await job[1](browser); console.log('PASS  ' + job[0]); }
        catch (e) { failed++; console.error('FAIL  ' + job[0] + '\n' + e.stack); }
      }
    }));
  } finally { await browser.close(); }
  console.log((failed ? failed + ' failed' : 'All paper map checks passed') + ' in ' + Math.round((Date.now() - started) / 1000) + 's');
  process.exitCode = failed ? 1 : 0;
})();
