// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// The SiegelinQ menu: eight buttons under the World Map, and Siegelings and items in one tray. The API is mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const SHOTS = process.env.SCREEN_DIR;
const FAB = '.sn-fab', LEFT = '[data-dock-left]:visible', RIGHT = '[data-act-btn]:visible';

const ids = ['fire', 'earth', 'ice', 'wind', 'water', 'metal', 'electric', 'poison', 'light', 'shadow', 'psychic', 'undead'];
const NAMES = ['Cacty', 'Emberling', 'Frostpup', 'Galewing', 'Tidefin', 'Ironclad Bulwark', 'Voltmouse', 'Sporeling', 'Sundile', 'Duskmoth', 'Mindling', 'Gravewisp', 'Mossback', 'Cinderfox', 'Snowhare', 'Breezekit'];
function makeRun(n = 16, rest) {
  const rosterCards = NAMES.slice(0, n).map((name, i) => ({ id: 'c' + i, name, element: ids[(i + 1) % 12].toUpperCase(), rarity: ['COMMON', 'RARE', 'EPIC'][i % 3], health: 15 + i, speed: 3 + i % 5, card: { moves: [{ name: 'Tackle', description: 'Deals 3 damage.' }], notches: [1, 2] } }));
  return { token: 't', phase: 'WORLD', area: 'sanctuary', gold: 20, level: 1, playerName: 'Squire Bob', starterId: 'c0', starterElement: 'EARTH', followerId: 'c0',
    roster: rosterCards.map(c => c.id), rosterCards, arenaPreset: [{ cardId: 'c0' }].map(q => q.cardId), arenaPartyMax: 5, siegeSquad: [null, 'c0', null], siegeSquadMax: 3,
    items: ['charm', 'charm', 'fang', 'veil', 'boots'], equipped: { c2: 'crown' }, itemDefs: [
      { id: 'charm', name: 'Leaf Charm', icon: '🍀', effect: '+3 Health in Arena battles.', rarity: 'COMMON' }, { id: 'fang', name: 'Ember Fang', icon: '🔥', effect: 'The first attack deals 2 more damage.', rarity: 'RARE' },
      { id: 'veil', name: 'Moon Veil', icon: '🌙', effect: 'Ignores the first hit of each battle.', rarity: 'EPIC' }, { id: 'boots', name: 'Swift Boots', icon: '👢', effect: '+2 Speed.', rarity: 'COMMON' }, { id: 'crown', name: 'Frost Crown', icon: '👑', effect: '+1 ice energy each round.', rarity: 'EPIC' }],
    rooms: [], placeQuests: [], journal: [], wilds: {}, unlockedLandIds: [], ralliedLandIds: [], clearedRivalLandIds: [], akharUnlocked: false, lands: [],
    sigils: ids.map(id => ({ element: id.toUpperCase(), landId: id, landName: id, earned: id === 'fire', templeName: id })), story: { sparDone: true, knightingsSeen: [] }, ...rest };
}

async function walk(b, run, [width, height]) {
  const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), page = await ctx.newPage();
  const t = { page, run, sent: [], errors: [], fail: false };
  page.on('pageerror', e => t.errors.push(e.stack));
  await page.addInitScript(() => {
    localStorage.setItem('sieglingsCampaignToken', 't');
    sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 't', area: 'sanctuary', player: { x: 1000, y: 1000, facing: 'down' }, at: Date.now() }));
  });
  await page.route('**/js/campaign-adventure-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n(function(){var p=CampaignAdventureMap.prototype,l=p.load;p.load=function(){window.__walk=this;return l.apply(this,arguments);};})();' }); });
  await page.route('**/api/**', async r => {
    const url = r.request().url().replace(/.*\/api/, '/api'), body = r.request().postData() && JSON.parse(r.request().postData());
    if (/\/(equip|follower|squad)$/.test(url)) {
      t.sent.push([url, body]);
      if (t.fail) return r.fulfill({ status: 400, json: { error: 'You do not have that item.', message: 'You do not have that item.' } });
      const q = structuredClone(t.run);
      if (url.endsWith('follower')) { q.followerId = body.cardId; q.lastMessage = 'Now following.'; }
      else if (url.endsWith('squad')) q.siegeSquad = body.slots;
      else { if (q.equipped[body.cardId]) q.items.push(q.equipped[body.cardId]); delete q.equipped[body.cardId]; if (body.itemId) { q.items.splice(q.items.indexOf(body.itemId), 1); q.equipped[body.cardId] = body.itemId; } q.lastMessage = 'Done.'; }
      t.run = q;
    }
    return r.fulfill({ json: url.includes('/options') ? { starters: [] } : url.includes('/codex') ? { entries: [], caught: 0, seen: 0, total: 0 } : t.run });
  });
  await page.goto(origin + '/campaign.html?hd=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__walk && window.__walk.active, null, { timeout: 60000 });
  t.fan = async () => { await page.click(FAB); await page.waitForSelector('.cm-fan-btn.is-map', { state: 'visible' });
    // The buttons spring in one after another: measure the menu once they have landed.
    await page.waitForFunction(() => !document.querySelector('#cmMenu').getAnimations({ subtree: true }).some(q => q.playState === 'running' && q.effect.getTiming().iterations !== Infinity)); };
  t.open = async id => { await t.fan(); await page.click(`.cm-fan-btn.is-${id}`); };
  t.text = q => page.locator(q).innerText();
  t.shot = async n => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${width}-${n}.png` }); } };
  t.done = async () => { assert.deepEqual(t.errors, []); await ctx.close(); };
  return t;
}

const cases = {
  async 'the menu is the map and eight buttons'(b) {
    const t = await walk(b, makeRun(), [390, 844]); await t.fan(); await t.shot('menu');
    assert.deepEqual(await t.page.$$eval('.cm-fan-btn b', l => l.map(e => e.textContent)), ['World Map', 'SiegelinQ', 'ArenaTeam', 'SiegeSquad', 'Squire', 'CoDex', 'Journal', 'Music', 'Settings']);
    const rows = await t.page.$$eval('.cm-fan-btn:not(.is-map)', l => l.map(e => Math.round(e.getBoundingClientRect().top)));
    assert.deepEqual([...new Set(rows)].map(y => rows.filter(q => q === y).length), [4, 4]);
    assert.equal(await t.text('.is-siegelinq em'), '16'); assert.equal(await t.text('.is-journal em'), '1/12');
    assert.match(await t.text(RIGHT), /Main Menu/); await t.page.click(RIGHT);   // the hub is still one tap away
    await t.page.waitForFunction(() => document.body.className.includes('sn-') || document.querySelector('.sn-shield-open, .sn-overlay:not([hidden])')); await t.done();
  },
  async 'a star sets the follower, in place'(b) {
    const t = await walk(b, makeRun(), [390, 844]), p = t.page; await t.open('siegelinq'); await t.shot('siegelinq');
    assert.deepEqual(await p.$$eval('.cm-tab', l => l.map(e => e.textContent)), ['Siegelings', 'Items']);
    const on = () => p.$$eval('[data-follow][aria-pressed=true]', l => l.map(e => e.dataset.follow)); assert.deepEqual(await on(), ['c0']);
    await p.locator('[data-follow="c13"]').scrollIntoViewIfNeeded(); const at = await p.$eval('#cmMenuBody', e => e.scrollTop); assert(at > 50, 'the list scrolls');
    await p.click('[data-follow="c13"]'); await p.waitForFunction(() => document.querySelector('[data-follow="c13"]').classList.contains('is-on'));
    assert.deepEqual(await on(), ['c13']); assert.equal(await p.$eval('#cmMenuBody', e => e.scrollTop), at, 'the list keeps its place');
    assert.equal(await p.evaluate(() => __walk.follower && __walk.follower.id), 'c13', 'the world shows it too');
    await p.click('[data-follow="c13"]'); assert.deepEqual(t.sent.map(q => q[1]), [{ cardId: 'c13' }], 'its own star again asks nothing');
    await p.click('[data-panel="mon:c13"]'); assert.match(await t.text('#cmMenuTitle'), /Cinderfox/i); await p.click(LEFT); assert(await p.isVisible('.cm-linq-list')); await t.done();
  },
  async 'an item is two taps to give and one to take back'(b) {
    const t = await walk(b, makeRun(), [390, 844]), p = t.page; await t.open('siegelinq'); await p.click('.cm-tab:nth-child(2)'); await t.shot('items');
    await p.click('[data-panel="give:fang"]'); assert.match(await t.text('#cmMenuTitle'), /Give Ember Fang/i); await t.shot('give');
    await p.click(LEFT); assert(await p.isVisible('[data-panel="give:fang"]'), 'Back returns to the items'); await p.click('[data-panel="give:fang"]');
    await p.click('[data-equip="fang"][data-for="c2"]'); await p.waitForSelector('[data-equip=""][data-for="c2"]');
    assert.match(await t.text('[data-equip=""][data-for="c2"]'), /Ember Fang[\s\S]*Frostpup/); assert(await p.isVisible('[data-panel="give:crown"]'), 'the crown it held came back');
    await p.click('[data-equip=""][data-for="c2"]'); await p.waitForSelector('[data-equip=""][data-for="c2"]', { state: 'detached' }); assert(await p.isVisible('[data-panel="give:fang"]'));
    assert.deepEqual(t.sent.map(q => q[1]), [{ cardId: 'c2', itemId: 'fang' }, { cardId: 'c2', itemId: null }]);
    await p.click('.cm-tab:nth-child(1)'); await p.click('[data-panel="mon:c4"]'); await p.click('[data-equip="veil"]'); await p.waitForFunction(() => /Take back/.test(document.querySelector('.cm-detail').textContent)); assert.match(await t.text('#cmMenuTitle'), /Tidefin/i, 'giving from a Siegeling stays with it');
    t.fail = true; await p.click('[data-equip="boots"]'); await p.waitForFunction(() => /do not have/.test(document.body.innerText)); await t.done();
  },
  async 'one Siegeling and no items'(b) {
    const t = await walk(b, makeRun(1, { items: [], equipped: {} }), [390, 844]); await t.open('siegelinq'); await t.shot('siegelinq-first');
    assert.equal(await t.page.locator('.cm-linq-mon').count(), 1); await t.page.click('.cm-tab:nth-child(2)'); assert.match(await t.text('#cmMenuBody'), /No spare items/); await t.done();
  },
  async 'the Journal holds quests, sigils and the log'(b) {
    const t = await walk(b, makeRun(), [320, 568]), p = t.page; await t.open('journal'); assert.deepEqual(await p.$$eval('.cm-tab', l => l.map(e => e.textContent)), ['Quests', 'Sigils', 'Log']);
    await p.click('.cm-tab:nth-child(2)'); assert.equal(await p.locator('.cm-sigil').count(), 12); await t.shot('sigils');
    const r = await p.evaluate(() => { const a = document.querySelector('.cm-menu-tabs').getBoundingClientRect(), q = document.querySelector('.cm-tray').getBoundingClientRect(); return a.left >= q.left && a.right <= q.right && [...document.querySelectorAll('.cm-tab')].every(e => e.scrollWidth <= e.clientWidth); }); assert(r, 'tabs fit');
    await p.click(LEFT); assert(await p.isVisible('.cm-fan')); await t.done();
  },
  async 'the HUD shows both teams and opens them'(b) {
    const teams = { siegeSquad: ['c4', 'c8', 'c1'], arenaPreset: ['c4', 'c8', 'c1', 'c5', 'c9'] };
    const t = await walk(b, makeRun(16, teams), [390, 844]), p = t.page; await t.shot('hud-shared');
    const list = q => p.$$eval(q, l => l.map(e => e.dataset.hudMon));
    assert.deepEqual(await list('.cm-hud-card'), teams.siegeSquad); assert.deepEqual(await list('.cm-hud-mate'), ['c5', 'c9'], 'only the other two');
    assert.equal(await p.locator('.cm-hud-mark').count(), 3);
    await p.click('.cm-hud-card[data-hud-mon="c8"]'); assert.match(await t.text('#cmMenuTitle'), /Sundile/i); assert.match(await t.text('.cm-teams'), /Center slot[\s\S]*On the team/); await t.shot('hud-detail');
    await p.click('.cm-team[data-panel=squad]'); await p.click(LEFT); assert.match(await t.text('#cmMenuTitle'), /Sundile/i, 'Back retraces');
    await p.click(LEFT); assert(!await p.isVisible('#cmMenu'), 'Back again is the walk'); assert.equal(await p.evaluate(() => __walk.active), true);
    await p.click('.cm-hud-mate[data-hud-mon="c9"]'); assert.match(await t.text('#cmMenuTitle'), /Duskmoth/i);
    await p.click('.cm-team[data-panel=squad]'); await p.click('[data-squad-slot="0"]'); await p.click('[data-squad-pick="c2"]'); await p.click(RIGHT);
    await p.waitForSelector('#cmMenu', { state: 'hidden' }); assert.deepEqual(t.sent.pop()[1], { slots: ['c2', 'c8', 'c1'] });
    assert.deepEqual(await list('.cm-hud-card'), ['c2', 'c8', 'c1']); assert.deepEqual(await list('.cm-hud-mate'), teams.arenaPreset, 'teams differ: the whole ArenaTeam'); await t.shot('hud-differ');
    await p.click('.cm-hud-tag'); await p.waitForFunction(() => document.body.dataset.screen === 'preset'); await p.click('#cmPresetBack'); await p.waitForFunction(() => document.body.dataset.screen !== 'preset');
    await t.open('siegelinq'); await p.click('[data-panel="mon:c4"]'); await p.click(LEFT); assert(await p.isVisible('.cm-linq-list'), 'from the tray, Back is the list'); await t.done();
    const one = await walk(b, makeRun(1, { items: [], equipped: {} }), [390, 844]); await one.shot('hud-first'); assert.equal(await one.page.locator('.cm-hud-card').count(), 1); assert.equal(await one.page.locator('.cm-hud-mate').count(), 0); await one.done();
    const wide = await walk(b, makeRun(16, teams), [390, 844]); const w = await wide.page.$$eval('.cm-hud-card, .cm-hud-mate', l => l.map(e => Math.round(e.getBoundingClientRect().width)));
    assert.deepEqual(w, [72, 72, 72, 34, 34], 'the cards keep their size, the Arena faces are small'); await wide.done();
    for (const size of [[320, 568], [375, 553], [390, 844], [667, 375], [844, 390], [768, 1024], [1920, 1080]]) {
      const u = await walk(b, makeRun(16, { ...teams, siegeSquad: ['c2', 'c8', 'c1'] }), size); await u.shot('hud');
      const r = await u.page.evaluate(() => { const box = e => e.getBoundingClientRect(), hit = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
        const all = [...document.querySelectorAll('.cm-hud-card, .cm-hud-tag, .cm-hud-mate')].map(box), others = [...document.querySelectorAll('.cm-road-hud, .cm-hud-mini, .cm-road-stick, .cm-walk-dock')].map(box).filter(q => q.width);
        return { n: all.length, clash: all.filter((a, i) => others.some(o => hit(a, o)) || all.some((c, j) => j > i && hit(a, c))).length, off: all.filter(a => a.left < 0 || a.right > innerWidth).length, small: all.filter(a => Math.min(a.width, a.height) < 24).length }; });
      assert.deepEqual(r, { n: 9, clash: 0, off: 0, small: 0 }, size + ''); await u.done();
    }
  },
  async 'it fits every size'(b) {
    for (const size of [[320, 568], [375, 553], [390, 844], [667, 375], [844, 390], [768, 1024], [1920, 1080]]) {
      const t = await walk(b, makeRun(), size), p = t.page; await t.fan(); await t.shot('menu');
      const fan = await p.evaluate(() => { const e = document.querySelector('#cmMenuBody'); return [e.scrollHeight - e.clientHeight, [...document.querySelectorAll('.cm-fan-btn b')].filter(q => q.scrollWidth > q.clientWidth).map(q => q.textContent)]; });
      assert(fan[0] <= 1, size + ': the menu scrolls ' + fan); assert.deepEqual(fan[1], [], size + ': names cut');
      await p.click('.is-siegelinq');
      for (const [name, go] of [['siegelinq'], ['items', '.cm-tab:nth-child(2)'], ['give', '[data-panel="give:veil"]']]) {
        if (go) await p.click(go); await t.shot(name);
        const r = await p.evaluate(() => { const box = e => e.getBoundingClientRect(), tray = box(document.querySelector('.cm-tray')), body = document.querySelector('#cmMenuBody'), all = [...body.querySelectorAll('button')];
          return { small: all.filter(e => box(e).height < 43.5 || box(e).width < 43.5).length, body: body.clientHeight, row: box(body.querySelector('.cm-linq-mon, .cm-item')).height, side: tray.left >= 0 && tray.right <= innerWidth && tray.top >= 0, wide: Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth),
            star: [...document.querySelectorAll('.cm-linq-star')].some(e => { const a = box(e.firstElementChild), c = box(e.parentElement.querySelector('b')), d = box(e.parentElement); return a.bottom > c.top || a.right > d.right || a.top < d.top; }) }; });
        assert(!r.small && r.body >= r.row * 1.2 && r.side && r.wide <= 0 && !r.star, size + ' ' + name + ' ' + JSON.stringify(r));
      }
      await t.done();
    }
  },
};

(async () => {
  const only = process.argv[2], b = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}); let failed = 0;
  for (const n of Object.keys(cases).filter(n => !only || n.includes(only))) try { await cases[n](b); console.log('passed', n); } catch (e) { failed++; console.log('FAILED', n, '\n ', String(e.message).slice(0, 700)); }
  await b.close(); process.exit(failed ? 1 : 0);
})();
