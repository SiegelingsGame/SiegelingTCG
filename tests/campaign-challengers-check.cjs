// Browser regression: both members share one campaign Arena request, dialogue and a formation intro.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assets = resolve(__dirname, '../src/main/resources/static');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp',
  '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const duo = { id: 'ferrykeepers', name: 'The Ferrykeepers', cleared: false, members: [
  { sprite: 'ferry-captain', name: 'Ferry Captain', line: 'Show us your team.', x: 2040, y: 2240 },
  { sprite: 'retired-ferryman', name: 'Retired Ferryman', line: 'We go in together.', x: 2090, y: 2265 }
] };
const run = { token: 'fixture-run', area: 'wildlands', phase: 'WORLD', gold: 10, level: 1, playerName: 'Squire',
  starterId: 'sundile', arenaPartyMax: 5, arenaPreset: ['sundile'], presetCells: { sundile: 1 },
  roster: [{ id: 'sundile', name: 'Sundile', element: 'FIRE', health: 12, speed: 5 }], story: { sparDone: true },
  unlockedLandIds: ['fire'], ralliedLandIds: [], clearedRivalLandIds: [], lands: [], challengers: [duo], wilds: { wildlands: [] } };
const server = createServer(async (req, res) => {
  try {
    const p = new URL(req.url, 'http://localhost').pathname;
    if (p === '/play') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><title>Battle Table fixture</title>'); }
    const filename = resolve(assets, '.' + p);
    if (!filename.startsWith(assets + sep)) throw new Error('Outside asset directory');
    const data = await readFile(filename);
    res.setHeader('Content-Type', types[extname(filename)] || 'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});

(async () => {
  let browser;
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const [i, viewport] of [{width: 390, height: 844}, {width: 1280, height: 720}].entries()) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
      const errors = [], battles = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(({ member, token }) => {
        if (!location.pathname.endsWith('campaign.html')) return;
        localStorage.setItem('sieglingsCampaignToken', token);
        sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({
          token, area: 'wildlands', player: { x: member.x, y: member.y + 22, facing: 'up' }, at: Date.now()
        }));
      }, { member: duo.members[i], token: run.token });
      await page.route('**/js/campaign-hd-map.js?*', async route => {
        const response = await route.fetch();
        const body = (await response.text()) + '\n' +
          'const originalLoad = CampaignAdventureMap.prototype.load;' +
          'CampaignAdventureMap.prototype.load = function (...args) { window.__challengerMap = this; return originalLoad.apply(this, args); };';
        await route.fulfill({ response, body });
      });
      await page.route('**/api/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/api/campaign/options') return route.fulfill({ json: { starters: [] } });
        if (path === '/api/campaign/arena/start') {
          battles.push(route.request().postDataJSON());
          return route.fulfill({ json: { ...run, soloToken: 'fixture-arena' } });
        }
        return route.fulfill({ json: run });
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/campaign.html`, {waitUntil: 'domcontentloaded'});
      await page.waitForFunction(() => {
        const m = window.__challengerMap;
        return m?.active && m.near?.act === 'challenger';
      }, null, {timeout: 30000});
      const status = await page.evaluate(() => {
        const m = window.__challengerMap;
        return {
          person: m.near.person,
          actors: m.area.actors.filter(a => a.act === 'challenger').map(a => a.challenger.id),
          hd: m.hd,
          travelerSkins: m.area.actors.filter(a => a.act === 'villager').map(a => a.sprite),
          npc: (m.world3d?.npcs || []).filter(n => ['ferry-captain', 'retired-ferryman', 'v-road-0'].includes(n.knightId))
            .map(n => [n.knightId, n.tex['down-idle'].userData.atlas])
        };
      });
      assert.deepEqual(status.actors, ['ferrykeepers', 'ferrykeepers']);
      assert.equal(status.person, duo.members[i].sprite);
      assert(status.hd, 'the modern WebGL map should be active');
      assert.equal(status.travelerSkins.length, 20);
      assert.equal(new Set(status.travelerSkins).size, 10);
      assert(status.travelerSkins.every(Boolean), 'no Wildlands villagers fall back to Bob');
      for (const [id, atlas] of status.npc) {
        assert(atlas.includes(`/challengers/${id === 'v-road-0' ? 'road-courier' : id}/`));
      }
      assert.equal(status.npc.length, 3);
      await page.evaluate(() => window.__challengerMap.tryInteract());
      const portrait = page.locator('.cm-talk-portrait img');
      await portrait.waitFor({state:'visible'});
      assert.match(await portrait.getAttribute('src'), /ferry-captain/);
      await page.getByRole('button', {name: /Hear their partner/}).click();
      await page.waitForFunction(() => {
        const img = document.querySelector('.cm-talk-portrait img');
        return !img.hidden && img.currentSrc.includes('retired-ferryman');
      });
      await page.getByRole('button', {name: /Battle the duo!/}).click();
      await page.waitForFunction(() => document.querySelector('#cmPreOpponent').naturalWidth > 0);
      assert.match(await page.locator('#cmPreTitle').textContent(), /The Ferrykeepers/);
      assert(await page.locator('#cmPreOpponent').isVisible());
      const [bounds, title] = await Promise.all([page.locator('#cmPreOpponent').boundingBox(), page.locator('#cmPreTitle').boundingBox()]);
      assert(bounds.x >= title.x + title.width - 1 && bounds.x + bounds.width <= viewport.width);
      if (process.env.CHALLENGER_SCREENSHOT && !i) await page.screenshot({path: process.env.CHALLENGER_SCREENSHOT});
      await Promise.all([page.waitForURL('**/play?campaign=1'), page.locator('#cmPresetSave').click()]);
      assert.equal(battles.length, 1);
      assert.equal(battles[0].kind, 'challenger');
      assert.equal(battles[0].challengerId, 'ferrykeepers');
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('Campaign challenger browser check: both duo members, distinct sprites and portraits, one Arena request, phone and desktop.');
  } finally { await browser?.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
