// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const realms = {
  fire: ['Emberfall', 'Cinder Temple', 'pyla'],
  ice: ['Frostveil', 'Glacier Temple', 'glacia'],
  earth: ['Rootwild', 'Rootheart Temple', 'tweeg'],
  wind: ['Zephyr Reach', 'Skyspire Temple', 'ser-airek']
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const roadKeys = new Set(), colors = new Set();
    for (const [area, [city, temple, knight]] of Object.entries(realms)) {
      for (const mode of ['phone', 'flat', 'desktop']) {
        const flat = mode === 'flat';
        const page = await browser.newPage({ ...(mode === 'desktop' ? { viewport: { width: 1280, height: 720 } } : devices['iPhone 13']), reducedMotion: 'reduce' });
        const errors = [];
        page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load')) console.error(m.text()); });
        page.on('pageerror', err => { errors.push(err.message); console.error(err.stack); });
        const run = { token: 'core-city-fixture', area, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1,
          starterId: 'sundile', roster: [], story: { sparDone: true }, unlockedLandIds: [area], ralliedLandIds: [area],
          clearedRivalLandIds: [area], lands: [], wilds: {}, currentLand: { name: city, templeName: temple, templeNext: 'SIEGE' } };
        await page.addInitScript(({ token, area }) => {
          localStorage.setItem('sieglingsCampaignToken', token);
          sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({
            token, area, player: { x: 560, y: 639, facing: 'up' }, at: Date.now()
          }));
        }, run);
        await page.route('**/js/campaign-hd-map.js?*', async route => {
          const response = await route.fetch();
          await route.fulfill({ response, body: (await response.text()) + '\n' +
            'const loadCityTest = CampaignAdventureMap.prototype.load;' +
            'CampaignAdventureMap.prototype.load = function (...args) { window.__cityTestMap = this; return loadCityTest.apply(this, args); };' });
        });
        await page.route('**/api/**', route => route.fulfill({
          json: route.request().url().includes('/options') ? { starters: [] } : run
        }));
        await page.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.__cityTestMap?.active && window.__cityTestMap?.area, null, { timeout: 12000 }).catch(async e => { console.error(await page.evaluate(() => ({map: !!window.__cityTestMap, body: document.body.innerText.slice(0,1000)}))); throw e; });
        const result = await page.evaluate(({ run, flat }) => {
          const m = window.__cityTestMap;
          const layout = m.area;
          const locked = CampaignAdventureMap.describeArea({ ...run, ralliedLandIds: [] });
          const actors = Object.fromEntries(layout.actors.map(a => [a.act, a]));
          const points = Object.fromEntries(['talk', 'temple', 'woods'].map(act => {
            const p = m.actorPosition(actors[act]);
            return [act, [p.x, p.y]];
          }));
          // Find routes with the real player collision radius. Then move with the real joystick-vector handler.
          const reached = [], triggered = [];
          const start = { ...m.player };
          m.onInteract = act => triggered.push(act);
          function route(target) {
            const delta = 8, queue = [[m.player.x, m.player.y, -1]], visited = new Set();
            let pick = -1;
            for (let i = 0; i < queue.length; i++) {
              const [x, y] = queue[i];
              if (Math.hypot(x - target[0], y - target[1]) < 11) { pick = i; break; }
              for (const [u,v] of [[delta,0],[-delta,0],[0,delta],[0,-delta]]) {
                const nx = x + u, ny = y + v, key = nx + ',' + ny;
                if (nx < 45 || nx > 1070 || ny < 22 || ny > 795 || visited.has(key) || m.blocked(nx, ny)) continue;
                visited.add(key); queue.push([nx,ny,i]);
              }
            }
            if (pick < 0) return false;
            const path = [];
            for (let i = pick; queue[i][2] >= 0; i = queue[i][2]) path.push(queue[i]);
            for (const [x,y] of path.reverse()) {
              const dx = x - m.player.x, dy = y - m.player.y;
              const mag = Math.hypot(dx,dy);
              if (!mag) continue;
              m.stick = [dx / mag, dy / mag];
              m.step(mag / (m.speed || 215));
              m.walkThroughDoors?.();
            }
            m.stick = [0,0]; m.step(0);
            return Math.hypot(m.player.x - target[0], m.player.y - target[1]) < 12;
          }
          for (const act of ['talk','temple','woods']) {
            Object.assign(m.player, start);
            m.step(0);
            const candidates = act === 'talk' ? [points[act], [points[act][0], points[act][1]+32], [points[act][0]-32, points[act][1]+32]] : [points[act]];
            const ok = candidates.some(route);
            reached.push([act, ok, m.near?.act]);
            if (flat && ok && m.near?.act === act) m.tryInteract();
          }
          Object.assign(m.player, { x: 560, y: 515, facing: "up" });
          m.cameraReset = true; m.paint();
          const world = m.world3d;
          return { heading: layout.name, active: !!m.hd, roads: JSON.stringify(layout.roads), trees: layout.trees?.length,
            color: world?.L.cityStyle?.banner, kit: !!world?.L.paperHouses, setts: !!world?.L.fineSetts,
            noTempleBeforeRally: !locked.actors.some(a => a.act === 'temple'),
            arena: layout.props.filter(p => p.art === 'arena').map(({x,y})=>[x,y]),
            houses: layout.props.filter(p => p.art === 'house').map(({x,y})=>[x,y]),
            temple: [actors.temple.x, actors.temple.y, actors.temple.label],
            knight: actors.talk.person, gate: [actors.woods.x, actors.woods.y],
            reached, triggered, points, motion: world?._popPending };
        }, { run, flat });
        const tag = `${city} / ${mode}`;
        assert.deepEqual(errors, [], tag + ' JavaScript errors');
        assert.equal(result.heading, city, tag);
        assert.equal(result.active, !flat, tag + ' rendering mode');
        assert.equal(result.knight, knight, tag + ' knight');
        assert.deepEqual(result.arena, [[560,192]], tag + ' arena stays put');
        assert.deepEqual(result.houses, [[388,326],[372,590],[755,591]], tag + ' houses stay put');
        assert.deepEqual(result.gate, [560,748], tag + ' gate stays put');
        assert.deepEqual(result.temple, [745,352,temple], tag + ' temple stays put');
        assert(result.noTempleBeforeRally, tag + ' temple still locked');
        assert(result.trees > 0, tag + ' authored trees');
        assert(result.reached.every(([act,ok,near]) => ok && near === act), tag + ' walkable key routes: ' + JSON.stringify(result));
        for (const act of ['temple','woods']) assert(result.triggered.includes(act), tag + ' usable ' + act + ': ' + JSON.stringify(result));
        if (!flat) {
          assert(result.kit && result.setts && result.color, tag + ' uses the paper kit and palette');
          assert.equal(result.motion, false, tag + ' respects reduced motion');
          colors.add(result.color);
        }
        roadKeys.add(result.roads);
        if (process.env.CORE_CITY_SCREENSHOTS && mode === 'phone') await page.screenshot({ path: `${process.env.CORE_CITY_SCREENSHOTS}/${area}.png` });
        await page.close();
        console.log(tag + ' passed');
      }
    }
    assert.equal(roadKeys.size, 4);
    assert.equal(colors.size, 4);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
