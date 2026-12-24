// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright. An argument runs matching checks only.
// The regional pages behind the paper world map: what they list, what they must never tell, layout, travel, keyboard, rest.
// The API is mocked. `node tests/campaign-paper-map-check.cjs` covers the world map itself.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const names = { fire: 'Emberfall', ice: 'Frostveil', wind: 'Zephyr Reach', earth: 'Rootwild', water: 'Tideglass', electric: 'Stormspire',
  metal: 'Ironhold', poison: 'Venomfen', light: 'Dawnhaven', shadow: 'Gloamwood', psychic: 'Dreamfold', undead: 'Hollow March' };
const temples = { fire: 'Cinder Temple', ice: 'Glacier Temple', wind: 'Skyspire Temple', earth: 'Rootheart Temple', water: 'Conch Vault', electric: 'Thunder Relay Tower',
  metal: 'Iron Foundry Depths', poison: 'Glassroot Conservatory', light: 'Temple of the First Lantern', shadow: 'The Unlit Archive', psychic: 'The Folded Observatory', undead: 'Crypt of the Last Watch' };
const ids = Object.keys(names), core = ['fire', 'ice', 'wind', 'earth'], far = ids.filter(i => !core.includes(i));
const rooms = [['provisions', 'Sunleaf Provisions', 'sanctuary'], ['forge', 'Ember & Anvil', 'sanctuary'], ['lodge', 'Scout Lodge', 'sanctuary'], ['hollow-gaze', 'Hollow Gaze Cave', 'wildlands'],
  ['cinder-maw', 'Cinder Maw', 'wildlands'], ['frozen-gullet', 'Frozen Gullet', 'wildlands'], ['mossroot', 'Mossroot Cavern', 'wildlands'], ['whisper-hollow', 'Whisper Hollow', 'wildlands']]
  .map(([id, name, area]) => ({ id, name, area, keeper: 'Keeper' }));

function makeRun({ unlocked = core, rallied = [], rival = [], sigils = [], story = {}, step = 0, next = 'LOCKED', ...rest } = {}) {
  return { token: 'region-map', phase: 'WORLD', area: 'wildlands', interior: null, playerName: 'Squire', gold: 10, level: 1, rooms, starterId: 'sundile', roster: [], rosterCards: [], wilds: {},
    unlockedLandIds: unlocked, ralliedLandIds: rallied, clearedRivalLandIds: rival, akharUnlocked: false,
    lands: ids.map(id => ({ id, name: names[id], elements: [id.toUpperCase()], unlocked: unlocked.includes(id), rallied: rallied.includes(id), rivalCleared: rival.includes(id) })),
    // As the server sends it: all twelve temples and Legendaries, the sealed ones too. The names are nonsense so a leak cannot hide.
    sigils: ids.map(id => ({ element: id.toUpperCase(), landId: id, landName: names[id], earned: sigils.includes(id), templeName: temples[id], templeStep: step, templeSteps: 4, templeNext: next, legendary: { id: 'zz-' + id, name: 'Zzyzx' + id } })),
    opening: { knight: 'Ser Airek', landId: 'wind', landName: 'Zephyr Reach', element: 'WIND', rallyTarget: 2 }, story: { sparDone: true, homeLandId: 'wind', knightingsSeen: [], ...story }, ...rest };
}
const all = o => makeRun({ unlocked: ids, ...o });
const LEFT = '[data-dock-left]:visible', GO = '[data-act-btn]:visible', FAB = '.sn-fab';

async function walk(browser, run, { size = [390, 844], motion = 'reduce', dpr = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, hasTouch: size[0] < 1000, reducedMotion: motion }), page = await ctx.newPage();
  const t = { page, run, sent: [], errors: [], reply: null };
  page.on('pageerror', e => t.errors.push(e.stack));
  await page.addInitScript(({ token, area }) => {
    localStorage.setItem('sieglingsCampaignToken', token);
    if (!localStorage.getItem('sieglingsPaperMap')) localStorage.setItem('sieglingsPaperMap', JSON.stringify({ token, unfolded: true }));
    sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token, area, player: { x: 1000, y: 1000, facing: 'down' }, at: Date.now() }));
    // Everything the page draws or measures as text is kept, for the leak check.
    window.__said = []; const P = CanvasRenderingContext2D.prototype;
    ['fillText', 'strokeText', 'measureText'].forEach(k => { const was = P[k]; P[k] = function (s) { __said.push(String(s)); return was.apply(this, arguments); }; });
  }, { token: run.token, area: run.area });
  await page.route('**/js/campaign-adventure-map.js?*', async route => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + '\n(function(){var p=CampaignAdventureMap.prototype,l=p.load;p.load=function(){window.__walk=this;return l.apply(this,arguments);};})();' });
  });
  await page.route('**/api/**', async route => {
    const url = route.request().url().replace(/.*\/api/, '/api');
    if (/\/(enter-land|area)$/.test(url)) {
      const body = JSON.parse(route.request().postData()), id = body.landId || body.area;
      t.sent.push([url, body]);
      if (t.reply) return t.reply(route);
      t.run = { ...t.run, area: id, phase: body.landId ? 'LAND' : 'WORLD' };
      return route.fulfill({ json: t.run });
    }
    return route.fulfill({ json: url.includes('/options') ? { starters: [] } : t.run });
  });
  await page.goto(origin + '/campaign.html?hd=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__walk && window.__walk.active, null, { timeout: 60000 });
  t.world = async () => { await page.click(FAB); await page.click('.cm-fan-btn.is-map'); await page.waitForSelector('#cpmDialog', { state: 'visible' }); };
  t.region = async id => { await page.click(`[data-place=${id}]`); await page.waitForFunction(() => CampaignRegionMap.isOpen() && !CampaignRegionMap.moving(), null, { polling: 30 }); };
  t.title = () => page.textContent('.cpm-words h3');
  t.flanks = () => page.evaluate(() => [...document.querySelectorAll('.cm-walk-dock .sn-flank')].filter(f => f.getClientRects().length).map(f => f.querySelector('span').textContent + (f.classList.contains('is-idle') ? ' idle' : '')));
  t.focus = () => page.evaluate(() => { const e = document.activeElement; return e.dataset.spot || e.dataset.place || (e.matches('.crm-spots') ? 'page' : e.matches('[data-act-btn]') ? 'right' : e.matches('[data-dock-left]') ? 'left' : e.className); });
  t.done = async () => { assert.deepEqual(t.errors, [], 'JavaScript errors'); await ctx.close(); };
  return t;
}
const table = (t, run, id) => t.page.evaluate(([run, id]) => CampaignRegionMap.points(run, id).map(p => ({ key: p.key, kind: p.kind, name: p.name, line: p.line, x: p.x, y: p.y, state: p.state })), [run, id]);
/** The page laid out and shown with any save, without the server. */
const show = (t, run, id) => t.page.evaluate(([run, id]) => { if (CampaignPaperMap.isOpen()) CampaignPaperMap.close(); CampaignPaperMap.init({ getRun: () => run, blocked: () => '', objective: () => ({ id, text: 'Go.' }), onOpen() {}, onClose() {}, banner() {} }); CampaignPaperMap.open(); document.querySelector(`[data-place=${id}]`).click(); }, [run, id]);

const checks = {
  async 'the table lists what is really there, wherever Bob is'(b) {
    const t = await walk(b, makeRun());
    for (const id of ids) {
      const p = await table(t, all({ rival: core }), id), keys = p.map(q => q.key).sort(), want = ['broker', 'gate', 'home', 'knight', 'shop', 'temple', 'trader'].concat(far.includes(id) ? ['rival'] : []).sort();
      assert.deepEqual(keys, want, id);
      assert.equal(p.find(q => q.key === 'temple').name, temples[id]);
      assert.ok(p.every(q => q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1), id + ' on the page');
      assert.equal(p.find(q => q.key === 'knight').name, { fire: 'Pyla', ice: 'Glacia', wind: 'Airek', earth: 'Tweeg' }[id] || 'SiegeKnight', 'no name is made up for a knight who has none');
      const inside = await table(t, all({ area: id, phase: 'LAND', rival: core }), id);
      assert.deepEqual(inside.map(q => [q.key, q.x, q.y]), p.map(q => [q.key, q.x, q.y]), id + ' reads the same from inside');
    }
    assert.deepEqual((await table(t, makeRun(), 'sanctuary')).map(q => q.key).sort(), ['arena', 'broker', 'forge', 'gate', 'home', 'lodge', 'provisions', 'trader']);
    const wild = await table(t, makeRun(), 'wildlands');
    assert.deepEqual(wild.filter(q => q.kind === 'realm').map(q => q.key).sort(), [...core].sort());
    assert.ok(['sanctuary', 'caravan', 'mossroot'].every(k => wild.some(q => q.key === k)));
    // The doors tell the truth at each stage.
    const door = async o => { const q = (await table(t, makeRun(o), 'earth')).find(q => q.key === 'temple'); return [q.state, q.line]; };
    assert.deepEqual(await door({}), ['shut', 'The doors open once the realm is rallied.']);
    assert.deepEqual(await door({ rallied: ['earth'], next: 'ARENA', step: 1 }), ['open1', 'Trial 2 of 4: Arena.']);
    assert.deepEqual(await door({ rallied: ['earth'], next: 'LEGENDARY', step: 3 }), ['open4', 'Zzyzxearth waits inside.']);
    assert.deepEqual(await door({ rallied: ['earth'], sigils: ['earth'], next: 'DONE', step: 4 }), ['done', 'The Sigil is yours.']);
    assert.ok(!(await table(t, all({ rival: ['water'] }), 'water')).some(q => q.key === 'rival'), 'a beaten rival has gone');
    await t.done();
  },

  async 'unbuilt scenery is never named'(b) {
    const t = await walk(b, makeRun());
    // Tokens Bob cannot use, by the atlas's own names for them.
    const r = await t.page.evaluate(([run, ids]) => ids.map(id => {
      const A = CampaignAdventureMap.describeArea({ ...run, area: id, rooms: [] }).atlas.names, bad = ['M', 'Q', 'R', 'P', 'X', 'B', 'T', 'U'].map(k => A[k]).filter(Boolean);
      return [bad.length, CampaignRegionMap.points(run, id).filter(p => bad.some(n => (p.name + ' ' + p.line).includes(n))).map(p => p.name)];
    }), [all(), ids]);
    r.forEach(([n, hit]) => { assert.ok(n >= 4, 'the names are still where this check looks'); assert.deepEqual(hit, []); });
    const text = (await table(t, makeRun(), 'sanctuary')).map(p => p.name + p.line).join();
    assert.ok(!/fountain|challenger/i.test(text));
    await t.done();
  },

  async 'a sealed page gives nothing away'(b) {
    const t = await walk(b, makeRun()); await t.world();
    let plan = null;
    for (const id of far) {
      await t.page.evaluate(() => { __said.length = 0; const g = CanvasRenderingContext2D.prototype; if (!window.__moves) { window.__moves = []; } });
      await t.region(id);
      const s = await t.page.evaluate(() => { const d = document.querySelector('#cpmDialog'), M = CampaignRegionMap.plan(); let attrs = ''; d.querySelectorAll('*').forEach(e => { for (const a of e.attributes) attrs += ' ' + a.value; });
        return { all: d.textContent + attrs + __said.join(' '), spots: d.querySelectorAll('.crm-spot').length, plan: JSON.stringify([M.at, M.list, M.hero]), kind: d.querySelector('.cpm-status').textContent, sealed: CampaignRegionMap.sealed() }; });
      assert.ok(s.sealed && s.spots === 0, id);
      assert.ok(!/Zzyzx/.test(s.all) && !Object.values(temples).some(n => s.all.includes(n)), id + ' names its temple or Legendary');
      assert.match(s.kind, /^Sealed\./);
      if (plan) assert.equal(s.plan, plan, 'the same press-out sheet for all'); plan = s.plan;
      assert.deepEqual(await t.flanks(), ['Back', 'Sealed idle']);
      await t.page.click('.crm-spots', { position: { x: 150, y: 200 } }); assert.equal(await t.title(), names[id]);
      await t.page.click(LEFT);
    }
    // And it is not even handed the run.
    const got = await t.page.evaluate(() => { const was = CampaignRegionMap.seal; let keys; CampaignRegionMap.seal = o => { keys = Object.keys(o).sort(); return was(o); }; document.querySelector('[data-place=water]').click(); CampaignRegionMap.seal = was; return keys; });
    assert.ok(!got.includes('run') && !got.includes('next') && !got.includes('where'), String(got));
    await t.done();
  },

  async 'names, targets and compass at every size'(b) {
    const sizes = [[390, 844], [375, 553], [320, 568], [844, 390], [667, 375], [1920, 1080]];
    await Promise.all([0, 1, 2].map(async lane => {
      for (const size of sizes.filter((s, i) => i % 3 === lane)) {
        const t = await walk(b, makeRun(), { size });
        for (const id of [...ids, 'sanctuary', 'wildlands']) {
          await show(t, all(), id);
          const r = await t.page.evaluate(() => {
            const box = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, n: e.dataset.spot || e.textContent }; }, sheet = box(document.querySelector('.cpm-sheet')), M = CampaignRegionMap.plan();
            const spots = [...document.querySelectorAll('.crm-spot')], hit = (a, c) => a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1, B = spots.map(box), T = [...document.querySelectorAll('.crm-tag')].map(box), bad = [];
            B.forEach((a, i) => { if (a.r - a.l < 43.9 || a.b - a.t < 43.9) bad.push('small ' + a.n); if (a.l < sheet.l - 1 || a.r > sheet.r + 1 || a.t < sheet.t - 1 || a.b > sheet.b + 1) bad.push('off page ' + a.n); B.slice(i + 1).forEach(c => { if (hit(a, c)) bad.push(a.n + ' on ' + c.n); }); });
            T.forEach((a, i) => { if (a.l < sheet.l - 1 || a.r > sheet.r + 1) bad.push('name off page ' + a.n); T.slice(i + 1).forEach(c => { if (hit(a, c)) bad.push('name ' + a.n + ' on ' + c.n); }); });
            document.querySelectorAll('.crm-tag').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) bad.push('cut ' + e.textContent); if (parseFloat(getComputedStyle(e).fontSize) < 10.99) bad.push('tiny ' + e.textContent); });
            M.list.forEach((p, i) => M.list.slice(i + 1).forEach(q => ['x', 'y'].forEach(k => { const d = p[k] - q[k]; if (Math.abs(d) >= 2 / 11 - 1e-6 && Math.sign(M.at[p.key][k] - M.at[q.key][k]) !== Math.sign(d)) bad.push('compass ' + k + ' ' + p.key + '/' + q.key); })));
            const d = document.scrollingElement, c = document.querySelector('#cpmDialog');
            if (d.scrollHeight > innerHeight || d.scrollWidth > innerWidth || c.scrollHeight > c.clientHeight) bad.push('scrolls');
            const must = ['knight', 'temple', 'arena', 'gate'].filter(k => M.at[k] && !M.at[k].lines.length); if (must.length) bad.push('unnamed ' + must);
            return { bad, spots: B.length, list: M.list.length, lost: (M.hamlets || []).length };
          });
          assert.deepEqual(r.bad, [], size.join('x') + ' ' + id); assert.equal(r.spots, r.list); assert.ok(!r.lost || id === 'wildlands' && Math.min(...size) < 400, 'only the smallest Wildlands page may leave hamlets as scenery: ' + size + ' ' + id);
        }
        await t.done();
      }
    }));
  },

  async 'one tap opens, Travel works from the first frame, Back keeps the place'(b) {
    const t = await walk(b, makeRun({ unlocked: [...core, 'water'] }), { motion: 'no-preference' }), p = t.page;
    await t.world(); await p.waitForTimeout(400);
    const early = await p.evaluate(() => new Promise(done => { document.querySelector('[data-place=water]').click(); setTimeout(() => { const moving = CampaignRegionMap.moving(), title = document.querySelector('#cpmTitle').textContent; [...document.querySelectorAll('[data-act-btn]')].find(e => e.getClientRects().length).click(); done([moving, title, CampaignRegionMap.isOpen()]); }, 50); }));
    assert.deepEqual(early, [true, 'Tideglass', false], 'mid-opening; the journey is drawn on the world map');
    await p.waitForFunction(() => !CampaignPaperMap.isOpen(), null, { polling: 50 });
    assert.deepEqual(t.sent, [['/api/campaign/enter-land', { landId: 'water' }]]);
    await p.waitForFunction(() => window.__walk.active && document.body.dataset.screen === 'land');
    // Bob is here now: no second Travel, and the page says so. Back returns to the world with the choice and focus kept.
    await t.world(); await t.region('water');
    assert.deepEqual(await t.flanks(), ['Back', 'You’re here idle']);
    await p.click(GO, { force: true }); assert.equal(t.sent.length, 1); assert.match(await p.textContent('.cpm-status'), /^You are here\./);
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 }); await t.region('sanctuary');
    await p.click('[data-spot=forge]');
    assert.deepEqual([await t.title(), await t.flanks()], ['Ember & Anvil', ['Back', 'Travel']]);
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    assert.deepEqual([await t.title(), await t.focus(), await p.textContent('#cpmTitle'), await p.isVisible('.cpm-places')], ['Sanctuary City', 'sanctuary', 'World Map', true]);
    assert.equal(await p.evaluate(() => document.querySelectorAll('.crm button').length), 0);
    // A refusal leaves the player on the world map, told why, and able to try again.
    t.reply = r => r.fulfill({ status: 400, json: { error: 'The road is blocked.', message: 'The road is blocked.' } });
    await t.region('sanctuary'); await p.click(GO); await p.waitForSelector('.cpm-slip.is-error');
    assert.deepEqual([await p.textContent('.cpm-status'), await t.flanks(), await p.evaluate(() => CampaignRegionMap.isOpen())], ['The road is blocked.', ['Back', 'Try again'], false]);
    await p.click(FAB); await t.world(); assert.equal(await p.textContent('#cpmTitle'), 'World Map', 'reopening starts at the world map');
    await t.done();
  },

  async 'the slip tells about a landmark, and the goal points at one'(b) {
    const t = await walk(b, makeRun({ rallied: ['wind', 'earth'], rival: ['wind', 'earth'], sigils: ['wind'], next: 'SIEGE' })), p = t.page;
    await t.world();
    const before = await p.evaluate(() => document.querySelector('.cpm-sheet').clientHeight);
    await t.region('earth');
    assert.deepEqual([await t.title(), await p.isVisible('.cpm-track')], ['Rootwild', true]);
    await p.click('[data-spot=temple]');
    assert.deepEqual([await t.title(), await p.isVisible('.cpm-track'), await p.textContent('.cpm-status')], ['Rootheart Temple', false, 'Trial 1 of 4: Siege.']);
    assert.ok(await p.evaluate(() => { const c = document.querySelector('.cpm-shot'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n > c.width * c.height * .15; }), 'with its own picture');
    assert.equal(await p.evaluate(() => document.querySelector('.cpm-sheet').clientHeight), before, 'choosing never resizes the page');
    await p.click('.crm-spots', { position: { x: 8, y: 8 } }); assert.equal(await t.title(), 'Rootwild', 'open ground lets go');
    // The Next flag stands by one real landmark, or none.
    const flag = async run => { await show(t, run, 'earth'); return p.evaluate(() => { const e = document.querySelector('.crm-next'); return e && e.isConnected ? e.parentNode.dataset.spot : null; }); };
    assert.equal(await flag(makeRun({ rallied: ['earth'], rival: ['earth'], next: 'SIEGE' })), 'temple');
    assert.equal(await flag(makeRun()), null, 'never a guess');
    // Nothing here repeats the dock.
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.crm button')].filter(e => !e.matches('.crm-spot')).length), 0);
    await t.done();
  },

  async 'keyboard and spoken names'(b) {
    const t = await walk(b, makeRun(), { size: [1280, 720] }), p = t.page;
    await t.world(); await p.focus('[data-place=earth]'); await p.keyboard.press('Enter');
    const first = await t.focus(); assert.ok(['temple', 'home', 'knight', 'broker'].includes(first), 'on the first landmark, not lost: ' + first);
    const seen = new Set([first]);
    for (let i = 0; i < 4; i++) for (const k of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowDown']) { await p.keyboard.press(k); seen.add(await t.focus()); }
    assert.equal(seen.size, 7, 'arrows reach every landmark: ' + [...seen]);
    const ring = []; for (let i = 0; i < 11; i++) { await p.keyboard.press('Tab'); ring.push(await t.focus()); }
    assert.ok(ring.includes('left') && ring.includes('right') && new Set(ring).size >= 10 && !ring.some(r => /cm-|sn-site/.test(r) && !/sn-fab/.test(r)), 'Tab stays in the page and the dock: ' + ring);
    await p.focus('[data-spot=shop]'); await p.keyboard.press('Enter'); assert.equal(await t.title(), 'Shop'); assert.equal(await p.getAttribute('[data-spot=shop]', 'aria-pressed'), 'true');
    await p.keyboard.press('Enter'); assert.equal(await t.focus(), 'right', 'a second Enter steps to the action');
    await p.keyboard.press('Escape'); assert.deepEqual([await t.focus(), await p.evaluate(() => [CampaignPaperMap.isOpen(), CampaignRegionMap.isOpen()])], ['earth', [true, false]], 'Escape is one step back');
    await p.keyboard.press('Enter'); await p.keyboard.press('m'); assert.equal(await p.evaluate(() => CampaignPaperMap.isOpen()), false, 'M puts everything away');
    const said = await p.evaluate(run => { CampaignPaperMap.open(); document.querySelector('[data-place=earth]').click(); return [document.querySelector('.crm-spots').getAttribute('aria-label'), ...[...document.querySelectorAll('.crm-spot')].map(e => e.getAttribute('aria-label'))].concat([...document.querySelectorAll('.crm canvas')].map(e => e.getAttribute('aria-hidden'))); });
    assert.match(said[0], /^Map of Rootwild\. 7 places/); assert.equal(new Set(said.slice(1, 8)).size, 7); assert.ok(said.slice(1, 8).every(s => /\. .+\. .+\./.test(s)), said.join('|')); assert.deepEqual(said.slice(8), ['true', 'true']);
    await t.done();
  },

  async 'rest, reduced motion, turning and memory'(b) {
    const still = await walk(b, makeRun()); await still.world();
    assert.equal(await still.page.evaluate(() => { document.querySelector('[data-place=earth]').click(); return CampaignRegionMap.moving(); }), false, 'reduced motion opens at once'); await still.done();
    const t = await walk(b, makeRun(), { motion: 'no-preference', dpr: 2 }), p = t.page;
    await t.world(); await p.waitForTimeout(500); await t.region('earth'); await p.waitForTimeout(600);
    const drew = await p.evaluate(async () => { const a = [CampaignRegionMap.frames, CampaignPaperMap.frames]; await new Promise(r => setTimeout(r, 400)); return [CampaignRegionMap.frames - a[0], CampaignPaperMap.frames - a[1]]; });
    assert.deepEqual(drew, [0, 0], 'nothing draws at rest');
    // Frame by frame: the tapped landmark is only ever in one place, and the world stays folded until the page covers it.
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    const left = await p.evaluate(() => {
      const real = window.requestAnimationFrame; let q = [], now = 5000; window.requestAnimationFrame = f => q.push(f);
      const c = document.querySelector('.cpm-stage'), ink = () => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; }, out = [ink()];
      document.querySelector('[data-place=earth]').click(); for (let i = 0; i < 16; i++) { now += 17; const go = q; q = []; go.forEach(f => f(now)); out.push(ink()); }
      window.requestAnimationFrame = real; q.forEach(f => real(f)); return out;
    });
    assert.ok(left[1] < left[0] && left.slice(14).every(n => n < left[0] * .1), 'the world lies down and stays down: ' + left);
    await p.waitForFunction(() => !CampaignRegionMap.moving(), null, { polling: 30 });
    await p.click('[data-spot=broker]');
    for (const [w, h] of [[844, 390], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForFunction(() => { const s = document.querySelector('.cpm-sheet'), M = CampaignRegionMap.plan(), c = document.querySelector('.crm-stage'); return M && M.w === Math.floor(s.clientWidth) && M.h === Math.floor(s.clientHeight) && c.width === M.w * 2; }, null, { polling: 50 });
      assert.deepEqual([await t.title(), await p.getAttribute('[data-spot=broker]', 'aria-pressed')], ['Siegeling Broker', 'true'], 'the choice survives the turn');
    }
    // Turned mid-opening, then Back after another turn: no error and a world map that fits.
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    await p.evaluate(() => document.querySelector('[data-place=ice]').click()); await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForFunction(() => { const M = CampaignRegionMap.plan(); return M && M.w === Math.floor(document.querySelector('.cpm-sheet').clientWidth) && !CampaignRegionMap.moving(); }, null, { polling: 50 });
    await p.click(LEFT); await p.waitForFunction(() => { const s = document.querySelector('.cpm-sheet'), c = document.querySelector('.cpm-stage'); return !CampaignRegionMap.isOpen() && Math.abs(c.clientWidth - Math.floor(s.clientWidth)) < 2 && c.width >= c.clientWidth; }, null, { polling: 50 });
    // Shut pages hold no pixels, however many were opened.
    for (const id of ['fire', 'earth', 'sanctuary', 'water']) { await t.region(id); await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 }); }
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.crm canvas')].map(c => c.width * c.height).concat(document.querySelectorAll('.crm').length)), [1, 1, 1]);
    await t.done();
  },

  async 'the two finished pages are drawn, lit and different'(b) {
    const t = await walk(b, makeRun(), { size: [390, 844] }), p = t.page;
    const pic = () => p.evaluate(() => { const c = document.createElement('canvas'); c.width = 24; c.height = 32; const g = c.getContext('2d'); document.querySelectorAll('.crm canvas').forEach(e => g.drawImage(e, 0, 0, 24, 32)); return [...g.getImageData(0, 0, 24, 32).data]; });
    const apart = (a, c) => a.reduce((s, v, i) => s + Math.abs(v - c[i]), 0) / a.length;
    await show(t, makeRun(), 'earth'); await p.waitForTimeout(300); const root = await pic();
    await p.evaluate(() => { const A = CampaignPaperMapArt, b = A.pieces.banner, l = A.landmark; window.__art = []; A.pieces.banner = function () { __art.push('banner'); return b.apply(this, arguments); }; A.landmark = function (id, px, mode) { __art.push(id + ' ' + mode); return l.apply(this, arguments); }; });
    const drawn = async () => { const a = await p.evaluate(() => { __art.length = 0; CampaignRegionMap.choose('knight'); CampaignRegionMap.shot('knight', 60, 60, 1); return __art; }); return a.sort().join(); };
    assert.equal(await drawn(), 'earth open', 'no banner before the realm is won');
    await show(t, makeRun({ rallied: ['earth'], next: 'SIEGE' }), 'earth'); await p.waitForTimeout(300); const won = await pic();
    assert.equal(await drawn(), 'banner,earth lit', 'lit windows and a banner after');
    await show(t, makeRun(), 'sanctuary'); await p.waitForTimeout(300); const city = await pic();
    await show(t, makeRun(), 'water'); await p.waitForTimeout(300); const blank = await pic();
    assert.ok(apart(root, won) > .5, 'a rallied realm looks rallied: ' + apart(root, won)); assert.ok(apart(root, city) > 15 && apart(city, blank) > 15 && apart(root, blank) > 15);
    assert.ok(await p.evaluate(() => ['earth', 'sanctuary'].every(id => ['tall', 'wide'].every(s => Object.keys(CampaignRegionMapArt.seeds(id, s)).length >= 7))), 'both are composed by hand, both ways up');
    await t.done();
  }
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const queue = Object.entries(checks).filter(([n]) => !process.argv[2] || n.includes(process.argv[2])), started = Date.now();
  let failed = 0;
  try {
    await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = queue.shift());) { try { await job[1](browser); console.log('PASS  ' + job[0]); } catch (e) { failed++; console.error('FAIL  ' + job[0] + '\n' + e.stack); } } }));
  } finally { await browser.close(); }
  console.log((failed ? failed + ' failed' : 'All region map checks passed') + ' in ' + Math.round((Date.now() - started) / 1000) + 's');
  process.exitCode = failed ? 1 : 0;
})();
