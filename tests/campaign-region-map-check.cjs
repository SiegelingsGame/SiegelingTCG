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
const serverRooms = require('./campaign-server-rooms.cjs');

function makeRun({ unlocked = core, rallied = [], rival = [], sigils = [], story = {}, step = 0, next = 'LOCKED', ...rest } = {}) {
  return { token: 'region-map', phase: 'WORLD', area: 'wildlands', interior: null, playerName: 'Squire', gold: 10, level: 1, rooms: serverRooms(rest.area || 'wildlands'), starterId: 'sundile', roster: [], rosterCards: [], wilds: {},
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
      t.run = { ...t.run, area: id, phase: body.landId ? 'LAND' : 'WORLD', rooms: serverRooms(id) };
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
let shown = 0;
const show = (t, run, id, visited = []) => t.page.evaluate(([run, id, visited]) => { if (CampaignPaperMap.isOpen()) CampaignPaperMap.close(); localStorage.setItem('sieglingsPaperMap', JSON.stringify({ token: run.token, unfolded: true, visited })); CampaignPaperMap.init({ getRun: () => run, blocked: () => '', objective: () => ({ id, text: 'Go.' }), onOpen() {}, onClose() {}, banner() {} }); CampaignPaperMap.open(); document.querySelector(`[data-place=${id}]`).click(); }, [{ ...run, token: run.token + shown++ }, id, visited]);
/** The four steps of a page that fills in, as saves: what is unlocked, where Bob has been, what is won. */
const steps = { open: id => [all(), []], visited: id => [all(), [id]], full: id => [all({ rallied: [id] }), [id]] };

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
    assert.deepEqual(wild.filter(q => q.kind === 'sign').map(q => q.key).sort(), [...core, 'sanctuary'].sort());
    assert.ok(['caravan', 'mossroot'].every(k => wild.some(q => q.key === k)));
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
        return { all: d.textContent + attrs + __said.join(' '), spots: d.querySelectorAll('.crm-spot').length, plan: JSON.stringify([M.at, M.list, Object.keys(M).sort(), CampaignRegionMapArt.blankCast(M, 'x').map(c => c.key)]), own: M.hero.x - M.c.x, kind: d.querySelector('.cpm-status').textContent, sealed: CampaignRegionMap.sealed() }; });
      assert.ok(s.sealed && s.spots === 0, id);
      assert.ok(!/Zzyzx/.test(s.all) && !Object.values(temples).some(n => s.all.includes(n)), id + ' names its temple or Legendary');
      assert.match(s.kind, /^Sealed\./);
      // Its coast is on the world map already. Everything else is the same for all eight.
      assert.ok(Math.abs(s.own) < 1e-6, id + ': the landmark stands in the middle, not on a real plan'); if (plan) assert.equal(s.plan, plan, 'the same press-out sheet for all'); plan = s.plan;
      assert.deepEqual(await t.flanks(), ['World map', 'Sealed idle']);
      await t.page.click('.crm-spots', { position: { x: 150, y: 200 } }); assert.equal(await t.title(), names[id]);
      await t.page.click(LEFT);
    }
    // And it is not even handed the run.
    const got = await t.page.evaluate(() => { const was = CampaignRegionMap.seal; let keys; CampaignRegionMap.seal = o => { keys = Object.keys(o).sort(); return was(o); }; document.querySelector('[data-place=water]').click(); CampaignRegionMap.seal = was; return keys; });
    assert.ok(!got.includes('run') && !got.includes('next') && !got.includes('where'), String(got));
    await t.done();
  },

  async 'an Outer or Elder page fills in step by step'(b) {
    const t = await walk(b, makeRun()), p = t.page;
    const look = () => p.evaluate(() => { const d = document.querySelector('.crm'), M = CampaignRegionMap.plan(); let attrs = ''; d.querySelectorAll('*').forEach(e => { for (const a of e.attributes) attrs += ' ' + a.value; });
      const whole = document.querySelector('#cpmDialog'); let every = whole.textContent; whole.querySelectorAll('*').forEach(e => { for (const a of e.attributes) every += ' ' + a.value; });
      return { page: d.textContent + attrs + ' ' + __said.join(' '), all: every + __said.join(' '), plan: JSON.stringify([M.list, Object.keys(M.at)]), cast: CampaignRegionMapArt.cast(M).map(c => c.key + '/' + c.kind + '/' + c.landmark), keys: M.list.map(q => q.key), size: [...new Set([...document.querySelectorAll('[data-kind=blank]')].map(e => e.offsetWidth + 'x' + e.offsetHeight))], at: Object.fromEntries(M.list.map((q, n) => [n, [M.at[q.key].x, M.at[q.key].y]])), next: (document.querySelector('.crm-next') || {}).isConnected }; });
    const open = async (save, id, been) => { await p.evaluate(() => { __said.length = 0; }); await show(t, save, id, been); return look(); };
    const services = ['Siegeling Broker', 'Roadside Trader', 'House', 'Realm rival', 'SiegeKnight', 'Broker', 'Trader', 'Shop'];
    for (const id of far) {
      const town = await p.evaluate(([run, id]) => { const a = CampaignAdventureMap.describeArea({ ...run, area: id, rooms: [] }).atlas.names; return ['M', 'Q', 'R', 'X', 'B', 'T', 'U'].map(k => a[k]).filter(Boolean); }, [all(), id]);
      const secret = [temples[id], 'Zzyzx', ...temples[id].split(' ').filter(w => w.length > 6), ...town];
      const a = await open(...steps.open(id).toSpliced(1, 0, id)), v = await open(...steps.visited(id).toSpliced(1, 0, id)), f = await open(...steps.full(id).toSpliced(1, 0, id));
      // From the road: a landmark under the town's own name, the way back, and six blanks that all look and say the same.
      assert.deepEqual(a.keys.filter(k => !/^blank/.test(k)).sort(), ['gate', 'landmark'], id); assert.equal(a.keys.length, 8);
      assert.deepEqual([...secret, ...services].filter(n => a.page.includes(n) || a.plan.includes(n)), [], id + ' from the road'); assert.deepEqual(secret.filter(n => a.all.includes(n)), []);
      assert.deepEqual(a.cast.filter(c => !/^blank\d+\/blank/.test(c)).sort(), ['gate/gate/undefined', 'hero/undefined/' + id], id + ' draws only what is known');
      assert.equal(a.size.length, 1, id + ': a blank gives nothing away by its size: ' + a.size);
      // Walked: the whole town, and no word that its landmark is a temple.
      assert.deepEqual(v.keys.filter(k => !/^blank/.test(k)).sort(), ['broker', 'gate', 'home', 'knight', 'landmark', 'rival', 'shop', 'trader'], id); assert.equal(v.keys.length, 8);
      assert.deepEqual(secret.filter(n => v.all.includes(n) || v.plan.includes(n)), [], id + ' visited'); assert.ok(!/temple/i.test(v.page + v.plan + v.cast), id + ' does not say what is missing');
      // Whole: the temple by name, and nothing already printed has moved.
      assert.ok(f.keys.includes('temple') && f.page.includes(temples[id]) && !f.keys.some(k => /^blank/.test(k)), id); assert.deepEqual(town.filter(n => f.page.includes(n)), []);
      // (Exactly, at every size. Only the Next flag, which hangs under a name and needs its room, may shift a page.)
      const drift = await p.evaluate(([run, id]) => { const R = CampaignRegionMap, real = R.points(run, id), bad = []; [[378, 547], [363, 285], [308, 300], [348, 343], [582, 310], [405, 295], [1450, 978]].forEach(([w, h]) => { const at = ['open', 'visited', 'full'].map(s => { const l = R.printed(real, s, 'A town'), M = R.lay(id, real, l, w, h, null); return l.map(q => M.at[q.key].x + ',' + M.at[q.key].y).join(' '); }); if (new Set(at).size > 1) bad.push([w, h, at]); }); return bad; }, [all(), id]);
      assert.deepEqual(drift, [], id + ' moves as it fills in');
      // The place slip and a tapped blank keep quiet too.
      if (id === 'water') { await open(...steps.visited(id).toSpliced(1, 0, id)); await p.click('[data-spot=landmark]'); assert.deepEqual([await t.title(), await p.textContent('.cpm-status')], [names[id], 'Its doors are shut for now.']); }
    }
    // Each way to the next step, and the one switch for a bought map: it prints the temple, doors still shut.
    const at = o => p.evaluate(([run, id, been]) => CampaignRegionMap.stage(run, id, been), o);
    assert.deepEqual([await at([all(), 'water', false]), await at([all(), 'water', true]), await at([all({ area: 'water' }), 'water', false]), await at([all({ rival: ['water'] }), 'water', false]), await at([all({ rallied: ['water'] }), 'water', false])], ['open', 'visited', 'visited', 'visited', 'full']);
    for (const id of [...core, 'sanctuary', 'wildlands']) assert.equal(await at([all(), id, false]), 'full', id + ' stays fully drawn');
    assert.equal(await p.evaluate(run => CampaignRegionMap.mapBought(run, 'water'), all()), false, 'nobody sells a map yet');
    await p.evaluate(() => { window.__was = CampaignRegionMap.mapBought; CampaignRegionMap.mapBought = (run, id) => id === 'metal'; });
    const bought = await open(all(), 'metal', []); assert.ok(bought.keys.includes('temple') && bought.page.includes(temples.metal) && /The doors open once the realm is rallied/.test(bought.page), 'a bought map prints it all');
    assert.ok(!(await open(all(), 'poison', [])).keys.includes('temple'), 'but only its own town');
    await p.evaluate(() => { CampaignRegionMap.mapBought = window.__was; });
    // Bob's own walk fills it in: the memory the world map keeps is the one the page reads.
    const w = await walk(b, makeRun({ unlocked: [...core, 'water'] })); await w.world(); await w.region('water'); const n = () => w.page.evaluate(() => document.querySelectorAll('[data-kind=blank]').length);
    assert.equal(await n(), 6); await w.page.click(GO); await w.page.waitForFunction(() => !CampaignPaperMap.isOpen(), null, { polling: 50 }); await w.page.waitForFunction(() => window.__walk.active && document.body.dataset.screen === 'land'); await w.world(); await w.region('water'); assert.equal(await n(), 0, 'he has been here now');
    await w.done(); await t.done();
  },

  async 'names, targets and compass at every size'(b) {
    const sizes = [[390, 844], [375, 553], [320, 568], [844, 390], [667, 375], [1920, 1080]];
    await Promise.all([0, 1, 2].map(async lane => {
      for (const size of sizes.filter((s, i) => i % 3 === lane)) {
        const t = await walk(b, makeRun(), { size });
        for (const [id, step] of [...core, 'sanctuary', 'wildlands'].map(i => [i, 'full']).concat(far.flatMap(i => Object.keys(steps).map(s => [i, s])))) {
          { const [save, been] = steps[step](id); await show(t, save, id, been); }
          const r = await t.page.evaluate(() => {
            const box = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, n: e.dataset.spot || e.textContent }; }, sheet = box(document.querySelector('.cpm-sheet')), M = CampaignRegionMap.plan();
            const spots = [...document.querySelectorAll('.crm-spot')], hit = (a, c) => a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1, B = spots.map(box), T = [...document.querySelectorAll('.crm-tag')].map(box), bad = [];
            B.forEach((a, i) => { if (a.r - a.l < 43.9 || a.b - a.t < 43.9) bad.push('small ' + a.n); if (a.l < sheet.l - 1 || a.r > sheet.r + 1 || a.t < sheet.t - 1 || a.b > sheet.b + 1) bad.push('off page ' + a.n); B.slice(i + 1).forEach(c => { if (hit(a, c)) bad.push(a.n + ' on ' + c.n); }); });
            T.forEach((a, i) => { if (a.l < sheet.l - 1 || a.r > sheet.r + 1) bad.push('name off page ' + a.n); T.slice(i + 1).forEach(c => { if (hit(a, c)) bad.push('name ' + a.n + ' on ' + c.n); }); });
            document.querySelectorAll('.crm-tag').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) bad.push('cut ' + e.textContent); if (parseFloat(getComputedStyle(e).fontSize) < 10.99) bad.push('tiny ' + e.textContent); });
            M.list.forEach((p, i) => M.list.slice(i + 1).forEach(q => p.kind !== 'sign' && q.kind !== 'sign' && ['x', 'y'].forEach(k => { const d = p[k] - q[k]; if (Math.abs(d) >= 2 / 11 - 1e-6 && Math.sign(M.at[p.key][k] - M.at[q.key][k]) !== Math.sign(d)) bad.push('compass ' + k + ' ' + p.key + '/' + q.key); })));
            const d = document.scrollingElement, c = document.querySelector('#cpmDialog');
            if (d.scrollHeight > innerHeight || d.scrollWidth > innerWidth || c.scrollHeight > c.clientHeight) bad.push('scrolls');
            // With a name or without one, a spot can be tapped where it is drawn and it says what it is.
            M.list.forEach(p => { const e = document.querySelector('.crm-spot[data-spot="' + p.key + '"]'), q = e.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!e.getAttribute('aria-label').startsWith(p.name + '. ') || !e.contains(top)) bad.push('out of reach ' + p.key); });
            const must = ['knight', 'landmark', 'temple', 'arena', 'gate'].filter(k => M.at[k] && !M.at[k].lines.length); if (must.length) bad.push('unnamed ' + must);
            if (M.mid) Object.keys(M.at).forEach(k => { const a = M.at[k], m = M.mid; if (Math.abs(a.x - m.x) < (a.bw + 84 * M.U) / 2 - 1 && a.y - a.up < m.y + m.down - 1 && m.y - m.up < a.y + a.down - 1) bad.push('signpost under ' + k); });
            return { bad, spots: B.length, list: M.list.length, lost: (M.hamlets || []).length };
          });
          assert.deepEqual(r.bad, [], size.join('x') + ' ' + id + ' ' + step); assert.equal(r.spots, r.list); assert.ok(!r.lost || id === 'wildlands' && Math.min(...size) < 400, 'only the smallest Wildlands page may leave hamlets as scenery: ' + size + ' ' + id);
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
    // Bob is here now: no second Travel; the dock offers the map of where he stands instead (tests/campaign-local-map-check.cjs). Back returns to the world with the choice and focus kept.
    await t.world(); await t.region('water');
    assert.deepEqual(await t.flanks(), ['World map', 'Local map']); assert.match(await p.textContent('.cpm-status'), /^You are here\./);
    await p.click(GO); assert.equal(t.sent.length, 1); await p.click(LEFT);
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 }); await t.region('sanctuary');
    await p.click('[data-spot=forge]');
    assert.deepEqual([await t.title(), await t.flanks()], ['Ember & Anvil', ['World map', 'Local map']]);
    await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    assert.deepEqual([await t.title(), await t.focus(), await p.textContent('#cpmTitle'), await p.isVisible('.cpm-places')], ['Sanctuary City', 'sanctuary', 'World Map', true]);
    assert.equal(await p.evaluate(() => document.querySelectorAll('.crm button').length), 0);
    // A refusal leaves the player on the world map, told why, and able to try again.
    t.reply = r => r.fulfill({ status: 400, json: { error: 'The road is blocked.', message: 'The road is blocked.' } });
    await t.region('sanctuary'); await p.click(GO); await p.waitForSelector('.cpm-slip.is-error');
    assert.deepEqual([await p.textContent('.cpm-status'), await t.flanks(), await p.evaluate(() => CampaignRegionMap.isOpen())], ['The road is blocked.', ['Menu', 'Try again'], false]);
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
      document.querySelector('[data-place=earth]').click(); for (let i = 0; i < 34; i++) { now += 17; const go = q; q = []; go.forEach(f => f(now)); out.push(ink()); }
      window.requestAnimationFrame = real; q.forEach(f => real(f)); return out;
    });
    const down = left.findIndex(n => n < left[0] * .1); assert.ok(left[1] < left[0] && down > 0 && down < 26 && left.every((n, i) => !i || n <= left[i - 1] + 40), 'the world lies down and stays down: ' + left);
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

  async 'every page is drawn, lit and different'(b) {
    const t = await walk(b, makeRun(), { size: [390, 844] }), p = t.page, done = [...ids, 'sanctuary', 'wildlands'], open = {};
    const pic = async (run, id) => { await show(t, run, id, [id]); await p.waitForTimeout(250); return p.evaluate(() => { const c = document.createElement('canvas'); c.width = 24; c.height = 32; const g = c.getContext('2d'); document.querySelectorAll('.crm canvas').forEach(e => g.drawImage(e, 0, 0, 24, 32)); return [...g.getImageData(0, 0, 24, 32).data]; }); };
    const apart = (a, c) => a.reduce((s, v, i) => s + Math.abs(v - c[i]), 0) / a.length;
    await p.evaluate(() => { const A = CampaignPaperMapArt, b = A.pieces.banner, l = A.landmark; window.__art = []; A.pieces.banner = function () { __art.push('banner'); return b.apply(this, arguments); }; A.landmark = function (id, px, mode) { __art.push(id + ' ' + mode); return l.apply(this, arguments); }; });
    const drawn = async () => { const a = await p.evaluate(() => { __art.length = 0; const key = CampaignRegionMap.plan().at.temple ? 'temple' : 'landmark'; CampaignRegionMap.choose(key); CampaignRegionMap.shot(key, 60, 60, 1); return __art; }); return a.sort().join(); };
    for (const id of done) {
      open[id] = await pic(all({ rival: [id] }), id);
      if (!ids.includes(id)) continue;
      assert.equal(await drawn(), id + ' open', 'no banner before the realm is won');
      const won = await pic(all({ rallied: [id], rival: [id] }), id);
      assert.equal(await drawn(), 'banner,' + id + ' lit', 'lit windows and a banner after');
      const most = Math.max(...open[id].map((v, i) => Math.abs(v - won[i]))); assert.ok(most > 25, id + ' looks rallied: ' + most);   // the banner and lit windows, on one landmark
    }
    const pages = Object.keys(open);
    pages.forEach((a, i) => pages.slice(i + 1).forEach(c => assert.ok(apart(open[a], open[c]) > 15, a + ' and ' + c + ' look alike: ' + apart(open[a], open[c]))));
    assert.deepEqual(await p.evaluate(done => done.filter(id => !CampaignRegionMapArt.finished[id] || !['tall', 'wide'].every(s => Object.keys(CampaignRegionMapArt.seeds(id, s)).length >= (id === 'wildlands' ? 6 : 7))), done), [], 'each composed by hand, both ways up');
    await t.done();
  },

  async 'each realm builds in its own shapes'(b) {
    const t = await walk(b, makeRun(), { size: [390, 844] });
    // Shapes only: a recoloured shed has the same black shadow. All twelve towns, against each other.
    const r = await t.page.evaluate(([run, ids]) => {
      const A = CampaignRegionMapArt, S = 40, mask = (M, c) => {
        const k = document.createElement('canvas'); k.width = k.height = S; const g = k.getContext('2d'), a = A.sprite(M, c, 2, true); g.drawImage(a.canvas, 0, 0, S, S);
        const d = g.getImageData(0, 0, S, S).data, o = []; for (let i = 3; i < d.length; i += 4) o.push(d[i] > 90 ? 1 : 0); return o; };
      const far = (a, c) => { let both = 0, any = 0; a.forEach((v, i) => { both += v & c[i]; any += v | c[i]; }); return 1 - both / any; }, out = [], plan = id => { const M = CampaignRegionMap.arrange(id, CampaignRegionMap.points(run, id), 364, 590, null); return [M, A.cast(M)]; };
      const towns = ids.map(id => [id, ...plan(id)]);
      ['shop', 'broker', 'trader', 'home', 'gate'].forEach(kind => { const m = towns.map(([id, M, C]) => [id, mask(M, C.find(c => c.key === kind))]); m.forEach((a, i) => m.slice(i + 1).forEach(c => out.push([far(a[1], c[1]), kind + ' ' + a[0] + '/' + c[0]]))); });
      const [M, C] = plan('wildlands'), caves = C.filter(c => c.kind === 'cave').map(c => { const k = document.createElement('canvas'); k.width = k.height = 12; const g = k.getContext('2d'); g.drawImage(A.sprite(M, c, 2, true).canvas, 0, 0, 12, 12); return [c.key, [...g.getImageData(0, 0, 12, 12).data]]; });
      const alike = []; caves.forEach((a, i) => caves.slice(i + 1).forEach(c => { const d = a[1].reduce((s, v, n) => s + Math.abs(v - c[1][n]), 0) / a[1].length; if (d < 9) alike.push(a[0] + '/' + c[0] + ' ' + d); }));
      const moves = id => { const n = {}; plan(id)[1].forEach(c => { const w = ['pull', 'fold', 'fan', 'fly', 'slide', 'turn', 'swing'].find(k => c[k]); if (w) { const way = w + (c[w] < 0 ? '-' : ''); n[way] = (n[way] || 0) + 1; } }); return Object.keys(n).sort().map(k => k + ' x' + n[k]).join(); };
      return { near: out.filter(q => q[0] < .12), pairs: out.length, least: out.sort((a, c) => a[0] - c[0]).slice(0, 5), caves: caves.length, alike, flaps: C.filter(c => c.fold).map(c => c.key).sort(), moves: [...ids, 'wildlands'].map(moves) };
    }, [all({ rallied: ids }), ids]);
    assert.deepEqual(r.near, [], 'same cut-out, other paint'); assert.equal(r.caves, 10); assert.deepEqual(r.alike, []);
    assert.deepEqual(r.flaps, ['flap-earth', 'flap-fire', 'flap-ice', 'flap-sanctuary', 'flap-wind'], 'one neighbouring island folds out for each road');
    assert.equal(r.pairs, 5 * 66, 'every pair of towns, five buildings each (the temple is the landmark)'); if (process.env.SHAPES) console.log(r.least, r.moves);
    assert.ok(r.moves.every(m => m) && new Set(r.moves).size === 13, 'every page moves its own way: ' + r.moves.join(' | '));
    await t.done();
  },

  async 'houses stand inside the wall, and Bob is easy to find'(b) {
    for (const size of [[320, 568], [390, 844], [844, 390]]) {
      const t = await walk(b, makeRun({ area: 'sanctuary' }), { size }), p = t.page; await t.world(); await t.region('sanctuary');
      const r = await p.evaluate(() => {
        const M = CampaignRegionMap.plan(), R = CampaignRegionMapArt.ring(M), B = M.bob, d = Math.min(devicePixelRatio, 2);
        const low = x => CampaignRegionMapArt.wallTop(R, x); if (!(low(M.at.home.x) > R.y)) throw new Error('no wall to compare with');
        const c = document.querySelector('.crm-stage'), w = Math.round(60 * d), px = c.getContext('2d').getImageData(Math.round((B.x - 30) * d), Math.round((B.y - B.h - 26) * d), w, Math.round((B.h + 36) * d)).data; let gold = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 240 && px[i + 1] > 185 && px[i + 1] < 225 && px[i + 2] < 90) gold++;
        const names = Object.keys(M.at).filter(k => { const s = M.at[k], t = B.y - B.h - 14; return s.lines.length && Math.abs(s.x - B.x) < s.lw / 2 + 6 && B.y > s.y + 2 && t < s.y + s.lh - 2; });
        return { over: Object.keys(M.at).filter(k => k !== 'gate' && (M.at[k].y + M.at[k].lh * .6 > low(M.at[k].x) + 1 || !CampaignRegionMapArt.within(R, M.at[k].x, M.at[k].y - 10 * M.U, 0))), tall: B.h, gold: gold / d / d, names };
      });
      assert.deepEqual(r.over, [], size + ' on the wall'); assert.ok(r.tall >= 33 && r.gold > 60, size + ' Bob is ' + r.tall + 'px tall with ' + r.gold + 'px of gold'); assert.deepEqual(r.names, [], size + ' over a name');
      await t.done();
    }
  },

  async 'a path joins Sanctuary’s south gate to its bridge, on the grass outside the wall'(b) {
    for (const size of [[390, 844], [375, 553], [320, 568], [844, 390], [667, 375], [1920, 1080]]) {
      const t = await walk(b, makeRun(), { size }); await show(t, makeRun(), 'sanctuary'); await t.page.waitForFunction(() => !CampaignRegionMap.moving() && CampaignRegionMap.plan().streets);
      const r = await t.page.evaluate(() => {
        const M = CampaignRegionMap.plan(), A = CampaignRegionMapArt, K = CampaignPaperMapArt.kit, R = A.ring(M), road = M.streets.off[0], w = A.ways(M)[0], n = road.length, g = M.at.gate; let wet = 0, under = 0, seen = 0;
        road.forEach((q, i) => { if (i < n * .12 || i > n - 3) return; seen++; if (!K.inside(M.land, q[0], q[1])) wet++; if (A.within(R, q[0], q[1], -1.5 * M.U)) under++; });
        return { roads: M.streets.off.length, start: Math.hypot(road[0][0] - g.x, road[0][1] - g.y) / M.U, end: Math.hypot(road[n - 1][0] - w.shore[0], road[n - 1][1] - w.shore[1]) / M.U, wet: wet / seen, under: under / seen };
      });
      const at = size.join('x') + ' ' + JSON.stringify(r); if (process.env.PATHS) console.log(at);
      assert.ok(r.roads === 1 && r.start < 12 && r.end < 12 && r.wet < .04 && r.under < .12, at); await t.done();
    }
  },

  async 'the Wildlands keep their roads, wagons and hamlets on dry land'(b) {
    for (const size of [[390, 844], [375, 553], [320, 568], [844, 390], [667, 375], [1920, 1080]]) {
      const t = await walk(b, all(), { size }); await show(t, all(), 'wildlands'); await t.page.waitForFunction(() => !CampaignRegionMap.moving() && CampaignRegionMap.plan().streets);
      const r = await t.page.evaluate(() => {
        const K = CampaignPaperMapArt.kit, M = CampaignRegionMap.plan(), A = CampaignRegionMapArt, land = M.land, ways = A.ways(M).filter(w => !w.trail), out = { wet: 0, far: 0 };
        const span = (x, y, p, q) => { const a = q[0] - p[0], b = q[1] - p[1], n = Math.max(0, Math.min(1, ((x - p[0]) * a + (y - p[1]) * b) / (a * a + b * b || 1))); return Math.hypot(x - p[0] - a * n, y - p[1] - b * n); };
        const shore = (x, y) => Math.min(...land.map((p, i) => span(x, y, p, land[(i + 1) % land.length]))), bridge = (x, y) => Math.min(...ways.map(w => Math.min(...w.out.slice(1).map((q, i) => span(x, y, w.out[i], q)))));
        // Every road, looked at each 2 px. At its very end it may touch the bridge it meets.
        M.streets.main.forEach(road => { for (let i = 1; i < road.length; i++) { const a = road[i - 1], c = road[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]); for (let d = 0; d < l; d += 2) { const x = a[0] + (c[0] - a[0]) * d / l, y = a[1] + (c[1] - a[1]) * d / l; if (!K.inside(land, x, y)) { out.wet += 2; out.far = Math.max(out.far, shore(x, y)); } } } });
        // One crossing each: one road, and only one, comes down to the foot of each bridge.
        out.feet = ways.map(w => [w.from, M.streets.main.filter(r => [r[0], r[r.length - 1]].some(e => Math.hypot(e[0] - w.shore[0], e[1] - w.shore[1]) < .1)).length]).filter(f => f[1] !== 1);
        out.roads = M.streets.main.length; out.real = M.list.area.roads.length;
        const cast = A.cast(M).filter(c => /^cart|cart$/.test(c.key) && !c.hero || (M.hamlets || M.list).some(p => p.kind === 'village' && p.key === c.key)), wide = 12 * M.U;
        out.hamlets = cast.filter(c => !/^cart/.test(c.key)).length; out.carts = cast.length - out.hamlets;
        out.sunk = cast.filter(c => [-wide, 0, wide].some(d => !K.inside(land, c.x + d, c.y))).map(c => c.key); out.onBridge = cast.filter(c => bridge(c.x, c.y) < 12 * M.U).map(c => c.key);
        // A direction sign stands on this side at the foot of its own bridge, no nearer another's.
        const off = (w, a) => Math.hypot(w.shore[0] - a.x, w.shore[1] - a.y);
        out.stray = ways.filter(w => { const a = M.at[w.from]; return !K.inside(land, a.x, a.y) || (off(w, a) > a.bw / 2 + a.up + 44 * M.u || Math.min(...ways.map(q => off(q, a))) < off(w, a) - 14 * M.u); }).map(w => [w.from, Math.round(off(w, M.at[w.from]))]);
        return out;
      });
      const at = size.join('x') + ' ' + JSON.stringify(r); if (process.env.ROADS) console.log(at);
      assert.ok(r.far <= 4 && r.wet <= 16, 'a road in the sea: ' + at); assert.deepEqual(r.feet, [], 'not one crossing each: ' + at); assert.equal(r.roads, r.real, 'as many roads as there are: ' + at);
      assert.deepEqual([r.sunk, r.onBridge], [[], []], 'in the water or on a bridge: ' + at); assert.ok(r.hamlets >= 4 && r.carts >= 1, 'nothing to look at: ' + at);
      assert.deepEqual(r.stray, [], 'away from its bridge: ' + at);
      await t.done();
    }
  },

  async 'every page is the same island as on the world map'(b) {
    const all14 = [...ids, 'sanctuary', 'wildlands'];
    for (const size of [[390, 844], [320, 568], [844, 390], [1920, 1080]]) {
      // The smallest page at a real phone's density: at 1 the cut edge there is half a pixel wide and the probe reads noise.
      const t = await walk(b, makeRun(), { size, dpr: size[0] === 320 ? 2 : 1 }); await t.world();
      for (const id of all14) {
        // Sealed at one size, seen from the road at another, whole at the rest: the coast is the same at every step.
        const step = size[0] === 320 ? 'open' : size[0] === 844 ? 'sealed' : 'full', [save, been] = step === 'sealed' ? [makeRun(), []] : steps[step](id); await show(t, save, id, been);
        const r = await t.page.evaluate(id => {
          const A = CampaignPaperMapArt, M = CampaignRegionMap.plan(), c = document.querySelector('.crm-ground'), W = A.coasts(A.layout(M.w, M.h))[id], d = c.width / M.w, px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          const norm = q => { const x = q.map(p => p[0]), y = q.map(p => p[1]), l = Math.min(...x), t = Math.min(...y), k = Math.max(Math.max(...x) - l, Math.max(...y) - t); return q.map(p => [(p[0] - l) / k, (p[1] - t) / k]); };
          const a = norm(W.pts), z = norm(M.land), off = Math.max(...a.map((p, i) => Math.hypot(p[0] - z[i][0], p[1] - z[i][1])));
          // The cut edge is cream: is it really printed along that line, and not along one a little bigger or smaller?
          const lum = (x, y) => { const i = (Math.round(y * d) * c.width + Math.round(x * d)) * 4; return px[i] + px[i + 1] + px[i + 2]; };
          const along = s => { let hit = 0, n = 0; M.land.forEach((p, i) => { const q = M.land[(i + 1) % M.land.length], x = M.c.x + ((p[0] + q[0]) / 2 - M.c.x) * s, y = M.c.y + ((p[1] + q[1]) / 2 - M.c.y) * s, r = Math.hypot(x - M.c.x, y - M.c.y), ux = (x - M.c.x) / r, uy = (y - M.c.y) / r; let best = 0; for (let e = -1.6; e <= 1.6; e += .4) best = Math.max(best, lum(x + ux * e * M.u, y + uy * e * M.u)); n++; if (best > lum(x + ux * 7 * M.u, y + uy * 7 * M.u) + 45) hit++; }); return hit / n; };
          const L = A.layout(M.w, M.h), sides = CampaignRegionMapArt.ways(M).map(w => { const from = L.at[w.from], me = W.c, u = Math.atan2(from.y - me.y, from.x - me.x), v = Math.atan2(w.shore[1] - M.c.y, w.shore[0] - M.c.x); return Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v))); });
          const feet = Object.keys(M.at).filter(k => !A.kit.inside(M.land, M.at[k].x, M.at[k].y));
          return { off, edge: along(1), near: [along(.9), along(1.1)], sides, feet, box: [Math.max(...M.land.map(p => p[0])) - Math.min(...M.land.map(p => p[0])), M.sheet.w, Math.max(...M.land.map(p => p[1])) - Math.min(...M.land.map(p => p[1])), M.sheet.h] };
        }, id);
        // Just inside Sanctuary's coast runs its own pale wall, so only the line outside tells there.
        const at = size.join('x') + ' ' + id + ' ' + JSON.stringify(r); if (process.env.COASTS) console.log(at);
        assert.ok(r.off < .004, 'another shape: ' + at); assert.ok(r.edge > .55 && r.edge > Math.max(id === 'sanctuary' ? 0 : r.near[0], r.near[1]) + .15, 'the coast is not printed there: ' + at);
        assert.ok(r.sides.length >= 1 && r.sides.every(a => a < 1.05), 'a bridge on the wrong side: ' + at); assert.deepEqual(r.feet, [], 'in the sea: ' + at);
        assert.ok(r.box[0] / r.box[1] > (id === 'wildlands' && size[0] > 1000 ? .66 : .85) || r.box[2] / r.box[3] > .8, 'small on its page: ' + at);   // the wide Wildlands stand back for the coasts beside them
      }
      await t.done();
    }
  },

  async 'the island itself travels from the world map'(b) {
    const t = await walk(b, makeRun(), { size: [390, 844], motion: 'no-preference' }), p = t.page; await t.world(); await p.waitForTimeout(500);
    for (const id of ['earth', 'light']) {
      const r = await p.evaluate(async id => {
        const real = window.requestAnimationFrame; let q = [], now = 5000; window.requestAnimationFrame = f => q.push(f); document.querySelector('[data-place=' + id + ']').click();
        const g = document.querySelector('.crm-ground'), out = [], A = CampaignPaperMapArt; let M;
        for (let i = 0; i < 140 && CampaignRegionMap.moving(); i++) { now += 17; const go = q; q = []; go.forEach(f => f(now)); M = CampaignRegionMap.plan(); if (+g.style.opacity > 0 && g.style.transform) { const m = new DOMMatrix(getComputedStyle(g).transform), o = getComputedStyle(g).transformOrigin; out.push([m.a, m.a * M.c.x + m.e, m.a * M.c.y + m.f, o, !!g.style.clipPath]); } }
        const W = A.coasts(M.L)[id]; window.requestAnimationFrame = real; q.forEach(f => real(f)); return { out, s: M.field.s, from: [W.c.x, W.c.y], to: [M.c.x, M.c.y] };
      }, id);
      const a = r.out[0], z = r.out[r.out.length - 1], way = Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]);
      assert.ok(r.out.length > 8 && a[3] === '0px 0px' && a[4], id + ' starts as a bare island: ' + JSON.stringify(a));
      assert.ok(a[0] * r.s > .95 && a[0] * r.s < 1.35 && Math.hypot(a[1] - r.from[0], a[2] - r.from[1]) < way * .25 + 1, id + ' starts where the world map has it: ' + JSON.stringify([a, r.from, r.s]));
      assert.ok(r.out.every((q, i) => !i || q[0] >= r.out[i - 1][0] - 1e-6 && q[0] < r.out[i - 1][0] * 1.45), id + ' grows without a jump'); assert.ok(z[0] > .97, 'and arrives: ' + z);
      await p.waitForFunction(() => !CampaignRegionMap.moving(), null, { polling: 30 }); await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    }
    await t.done();
  },

  async 'a spot can be listed without being printed'(b) {
    const t = await walk(b, makeRun(), { size: [390, 844] });
    const r = await t.page.evaluate(run => {
      const R = CampaignRegionMap, A = CampaignRegionMapArt, real = R.points(run, 'water'), list = real.map((p, i) => p.kind === 'gate' || p.kind === 'temple' ? p : R.unprinted(p, i)); list.area = real.area;
      const M = R.arrange('water', list, 364, 590, null), C = A.cast(M).filter(c => /^blank/.test(c.key)), hidden = real.filter(p => p.kind !== 'gate' && p.kind !== 'temple');
      const grey = C.map(c => { const s = A.sprite(M, c, 2, true).canvas, d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data; let most = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) most = Math.max(most, Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])); return most; });
      const text = JSON.stringify([list.filter(p => p.kind === 'blank'), Object.entries(M.at).filter(e => /^blank/.test(e[0])), C.map(c => [c.key, c.kind, c.spot])]);
      return { n: C.length, all: hidden.length, clash: M.clash, leaks: hidden.filter(p => [p.name, p.line].some(s => text.includes(s)) || new RegExp('"' + p.kind + '"').test(text)).map(p => p.key), grey: Math.max(...grey) };
    }, makeRun({ unlocked: [...core, 'water'] }));
    assert.deepEqual([r.n, r.clash, r.leaks], [r.all, 0, []]); assert.ok(r.n >= 5 && r.grey < 110, 'bare card, no paint: ' + JSON.stringify(r));
    await t.done();
  },

  async 'a page seen before opens in half a second'(b) {
    const t = await walk(b, makeRun(), { size: [390, 844], motion: 'no-preference' }), p = t.page; await t.world(); await p.waitForTimeout(500);
    // Counted in frames of a clock of our own, so a busy machine cannot change the answer: one ground step is still one frame.
    const r = await p.evaluate(ids => {
      const real = window.requestAnimationFrame, clock = performance.now; let q = [], now = 5000; window.requestAnimationFrame = f => q.push(f); performance.now = () => now;
      const run = f => { let n = 0; while (!f() && n++ < 200) { now += 1000 / 60; const go = q; q = []; go.forEach(h => h(now)); } return Math.round(n * 1000 / 60); }, out = [];
      ids.forEach(id => { for (let i = 0; i < 2; i++) { document.querySelector('[data-place=' + id + ']').click(); const open = run(() => CampaignRegionMap.isOpen() && !CampaignRegionMap.moving()); CampaignPaperMap.back(); const back = run(() => !CampaignRegionMap.isOpen()); if (i) out.push([id, open, back]); } });
      window.requestAnimationFrame = real; performance.now = clock; q.forEach(f => real(f)); return out;
    }, [...core, 'sanctuary', 'wildlands']);
    if (process.env.OPENS) console.log(r.join(' | ')); assert.ok(r.every(q => q[1] > 200 && q[1] <= 535 && q[2] <= 420), 'a repeat is a wait: ' + r.join(' | '));
    await t.done();
  },

  async 'the ground is printed a step to a frame'(b) {
    const t = await walk(b, makeRun({ unlocked: [...core, ...far.slice(1)], rallied: far.slice(1) }), { motion: 'no-preference' }), p = t.page; await t.world(); await p.waitForTimeout(500);
    for (const id of ['earth', 'fire', 'ice', 'wind', 'wildlands', 'sanctuary', 'water', ...far.slice(1)]) {
      const r = await p.evaluate(id => {
        const A = CampaignRegionMapArt, name = id === 'water' ? 'blankGround' : 'ground', was = A[name], real = window.requestAnimationFrame; let q = [], now = 5000, ran = 0, all = 0; const per = [];
        A[name] = function () { const s = was.apply(this, arguments); all = s.length; return s.map(f => () => { ran++; f(); }); }; window.requestAnimationFrame = f => q.push(f);
        document.querySelector('[data-place=' + id + ']').click(); per.push(ran);
        for (let i = 0; i < 40 && ran < all; i++) { const b4 = ran; now += 17; const go = q; q = []; go.forEach(f => f(now)); per.push(ran - b4); }
        window.requestAnimationFrame = real; A[name] = was; q.forEach(f => real(f)); return { all, most: Math.max(...per), ran };
      }, id);
      assert.ok(r.all >= (/water|wind/.test(id) ? 6 : far.includes(id) ? 8 : 11) && r.ran === r.all && r.most === 1, id + ' ' + JSON.stringify(r));
      await p.waitForFunction(() => !CampaignRegionMap.moving(), null, { polling: 30 }); await p.click(LEFT); await p.waitForFunction(() => !CampaignRegionMap.isOpen(), null, { polling: 30 });
    }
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
