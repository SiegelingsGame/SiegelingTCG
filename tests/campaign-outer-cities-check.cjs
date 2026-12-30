// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
// The Outer Knight towns from the #1412 Outer plates. Their Knight and rival keep the old Realm City behaviour.
// `node campaign-outer-cities-check.cjs elder` walks the four Elder towns by the same rules.
const outerRealms = {
  water: ['Tideglass', 'Conch Vault', 'squire-bob', [8,5], [2,5]],
  metal: ['Ironhold', 'Iron Foundry Depths', 'squire-bob', [6,3], [1,5]],
  electric: ['Stormspire', 'Thunder Relay Tower', 'squire-bob', [6,7], [3,7]],
  poison: ['Venomfen', 'Glassroot Conservatory', 'squire-bob', [8,5], [1,3]]
};
const elderRealms = {
  light: ['Dawnhaven', 'Temple of the First Lantern', 'squire-bob', [6,3], [3,3]],
  shadow: ['Gloamwood', 'The Unlit Archive', 'squire-bob', [9,5], [3,7]],
  psychic: ['Dreamfold', 'The Folded Observatory', 'squire-bob', [8,5], [3,3]],
  undead: ['Hollow March', 'Crypt of the Last Watch', 'squire-bob', [8,5], [1,1]]
};
const realms = process.argv[2] === 'elder' ? elderRealms : outerRealms;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const roadKeys = new Set(), colors = new Set();
    for (const [area, [city, temple, knight, cityPin, templePin]] of Object.entries(realms)) {
      for (const mode of ['phone', 'flat', 'desktop']) {
        const flat = mode === 'flat';
        const page = await browser.newPage({ ...(mode === 'desktop' ? { viewport: { width: 1280, height: 720 } } : devices['iPhone 13']), reducedMotion: 'reduce' });
        const errors = [];
        page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load')) console.error(m.text()); });
        page.on('pageerror', err => { errors.push(err.message); console.error(err.stack); });
        const run = { token: 'outer-city-fixture', area, phase: 'WORLD', playerName: 'Squire', gold: 10, level: 1,
          rooms: ['shop','broker','trader','home','temple'].map(kind => ({ id: area + '-' + kind, area, kind, name: kind, keeper: 'Test' })),
          starterId: 'sundile', roster: [], story: { sparDone: true }, unlockedLandIds: [area], ralliedLandIds: [area],
          clearedRivalLandIds: [], lands: [], wilds: {}, currentLand: { name: city, templeName: temple, templeNext: 'SIEGE' } };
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
        await page.waitForFunction(() => window.__cityTestMap?.active && window.__cityTestMap?.area, null, { timeout: 30000 }).catch(async e => { console.error(await page.evaluate(() => ({map: !!window.__cityTestMap, body: document.body.innerText.slice(0,1000)}))); throw e; });
        const result = await page.evaluate(({ run, flat }) => {
          const m = window.__cityTestMap;
          const layout = m.area;
          const locked = CampaignAdventureMap.describeArea({ ...run, ralliedLandIds: [] });
          const actors = Object.fromEntries(layout.actors.map(a => [a.act, a]));
          actors.temple = layout.actors.find(a => a.landmark);   // the landmark is the temple, and its door leads to the hall
          const points = Object.fromEntries(['talk', 'temple', 'woods', 'rival'].map(act => {
            const p = m.actorPosition(actors[act]);
            return [act, [p.x, p.y]];
          }));
          // Find routes with the real player collision radius. Then move with the real joystick-vector handler.
          const reached = [], triggered = [];
          const start = { ...m.player };
          const pins = layout.atlas.pins, grid = layout.atlas.grid;
          m.onInteract = act => triggered.push(act);
          function route(target) {
            const delta = 8, queue = [[m.player.x, m.player.y, -1]], visited = new Set();
            let pick = -1;
            for (let i = 0; i < queue.length; i++) {
              const [x, y] = queue[i];
              if (Math.hypot(x - target[0], y - target[1]) < 11) { pick = i; break; }
              for (const [u,v] of [[delta,0],[-delta,0],[0,delta],[0,-delta]]) {
                const nx = x + u, ny = y + v, key = nx + ',' + ny;
                if (nx < 22 || nx > layout.width-22 || ny < 22 || ny > layout.height-22 || visited.has(key) || m.blocked(nx, ny)) continue;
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
          for (const act of ['talk','temple','woods','rival']) {
            Object.assign(m.player, start);
            m.step(0);
            const candidates = act === 'talk' || act === 'rival' ? [points[act], [points[act][0], points[act][1]+32], [points[act][0]-32, points[act][1]+32]] : [points[act]];
            const ramp = act === 'temple' && m.hd && m.doorFor(actors.temple).ramp;
            // Up a temple's steps a push is steered, so he goes to their foot and pushes on until he is at the door.
            const climb = () => {
              const pad = m.padFor(m.area), foot = m.world3d.rampSpot(ramp, 0, ramp.foot + .45);
              if (!route([foot[0] * 40 - pad.l, foot[1] * 40 - pad.t])) return false;
              m.stick = [0, -1]; for (let i = 0; i < 80 && Math.hypot(m.player.x - points.temple[0], m.player.y - points.temple[1]) > 14; i++) { m.step(.03); m.walkThroughDoors(); }
              m.stick = [0, 0]; m.step(0);
              return Math.hypot(m.player.x - points.temple[0], m.player.y - points.temple[1]) < 16;
            };
            const ok = ramp ? climb() : candidates.some(route);
            reached.push([act, ok, m.near?.act]);
            if (flat && ok && (m.near?.act === act || act === 'temple' && m.near?.landmark) && act !== 'rival') m.tryInteract();
          }
          const visits = layout.actors.filter(a => a.act === 'enter-room' && !a.landmark).map(door => {
            Object.assign(m.player, start);
            const at = m.actorPosition(door);
            const ok = route([at.x, at.y]);
            const room = CampaignAdventureMap.describeArea({ ...run, interior: door.roomId });
            const keeper = room.actors.find(a => a.act === 'room-keeper');
            return ok && m.near?.roomId === door.roomId && !m.blocked(door.x, door.y + 28) &&
              room.indoor && room.actors.some(a => a.act === 'leave-room') && keeper?.kind === door.kind &&
              CampaignDialogue.trees[door.kind === 'home' ? door.roomId : 'city-' + door.kind] ? door.kind : 'unreachable';
          });
          const isShut = [m.blocked(...pins.K),m.blocked(...pins.S)];
          // Prove that gate collision is the same in HD and flat, and the cache stays isolated.
          Object.assign(m.player, start);
          const cacheReachable = route(pins.X);
          const optional = ['C','T','U','M','Q','R','P','B'].map(k=>{
            Object.assign(m.player,start);
            return [k,route(pins[k])];
          });
          Object.assign(m.player, {x:pins.C[0],y:pins.C[1]+32,facing:'up'});
          m.cameraReset = true; m.paint();
          const world = m.world3d;
          // The painted land is part of the soft ground: flush sheets that cast nothing (tiles and one plane if the shader fails).
          const sheets = []; world?.scene.traverse(o => o.name === 'soft-ground' && sheets.push(o));
          const flatGround = sheets.length > 0 && sheets[0].material.userData.uniforms.gSheetOn.value === 1 &&
            sheets.every(o => !o.castShadow && o.position.y < .01 && Array.from(o.geometry.attributes.position.array).every((v, i) => i % 3 !== 1 || v < .01));
          const bridges = !!world?.scene.getObjectByName('atlas-bridge-props');
          return { heading: layout.name, active: !!m.hd, roads: JSON.stringify(layout.roads), trees: layout.trees?.length,
            color: world?.L.cityStyle?.banner, kit: !!world?.L.paperHouses, setts: !!world?.L.fineSetts,
            noTempleBeforeRally: locked.actors.find(a => a.landmark).act === 'temple-shut' && !locked.actors.some(a => a.act === 'temple' || a.kind === 'temple'),
            arena: layout.props.filter(p => p.art === 'arena').map(({x,y})=>[x,y]),
            visits, houses: layout.props.filter(p => p.art === 'house' && p.service).map(p => p.service),
            temple: [actors.temple.x, actors.temple.y, actors.temple.label],
            knight: actors.talk.person, rival: actors.rival?.person, cleared: CampaignAdventureMap.describeArea({ ...run, clearedRivalLandIds: [run.area] }).actors.some(a => a.act === 'rival'), gate: [actors.woods.x, actors.woods.y],
            hall: (h => h.indoor && !!h.hall && h.actors.some(a => a.act === 'temple' && a.altar) && h.actors.some(a => a.act === 'leave-room'))(CampaignAdventureMap.describeArea({ ...run, interior: run.area + '-temple' })), temples: layout.props.filter(p => p.art === 'arena' && p.atlasTemple).length,
            reached, triggered, points, motion: world?._popPending, pins, grid,
            optional, isShut, cacheReachable, start, crest: !!world?.scene.getObjectByName('atlas-crest-'+run.area),
            saved: m.snapshot().player, flatGround, bridges };
        }, { run, flat });
        const tag = `${city} / ${mode}`;
        assert.deepEqual(errors, [], tag + ' JavaScript errors');
        assert.equal(result.heading, city, tag);
        assert.equal(result.active, !flat, tag + ' rendering mode');
        assert.equal(result.knight, knight, tag + ' knight');
        assert.equal(result.rival, 'veteran-duelist', tag + ' realm rival before it is beaten');
        assert.equal(result.cleared, false, tag + ' no rival after it is beaten');
        const c = ([r,c])=>[(c+.5)*200,(r+.5)*200];
        assert.equal(result.arena.length,1,tag+' city arena');
        assert.deepEqual(result.houses.sort(), ['broker','home','shop','trader'], tag + ' service buildings');
        assert.deepEqual(result.visits.sort(), result.houses, tag + ' walkable shops and home');
        assert.deepEqual(result.pins.G,c([10,5]),tag+' south entrance');
        assert.deepEqual(result.pins.C,c(cityPin),tag+' original city marker');
        assert.deepEqual(result.pins.D,c(templePin),tag+' original dungeon tile');
        assert.equal(result.temple[2],temple); assert(result.hall && result.temples === 1, tag + ' the landmark is the temple, with a hall inside');
        assert.deepEqual(result.isShut,[true,true],tag+' separate gates');
        assert.equal(result.cacheReachable,false,tag+' return cache unreachable');
        assert(result.optional.every(([,open])=>open), tag+' first-visit roads '+JSON.stringify(result.optional));
        assert.deepEqual([result.start.x,result.start.y],[1100,2066],tag+' stale save migrated to south entrance');
        assert.equal(result.saved.atlas,1,tag+' new positioning persisted');
        assert(result.noTempleBeforeRally, tag + ' temple still locked');
        assert(result.trees > 0, tag + ' authored trees');
        assert(result.reached.every(([act,ok,near]) => ok && near === (act === 'temple' ? 'enter-room' : act)), tag + ' walkable key routes: ' + JSON.stringify(result));
        for (const act of ['temple','woods']) assert(result.triggered.includes(act === 'temple' ? 'enter-room' : act), tag + ' usable ' + act + ': ' + JSON.stringify(result));
        if (!flat) {
          assert(result.crest,tag+' unique elemental emblem');
          assert(result.flatGround && result.bridges,tag+' flush ground and separate bridge props');
          assert(result.kit && result.setts && result.color, tag + ' uses the paper kit and palette');
          assert.equal(result.motion, false, tag + ' respects reduced motion');
          colors.add(result.color);
        }
        roadKeys.add(result.roads);
        if (process.env.OUTER_CITY_SCREENSHOTS && mode === 'phone') await page.screenshot({ path: `${process.env.OUTER_CITY_SCREENSHOTS}/${area}.png` });
        await page.close();
        console.log(tag + ' passed');
      }
    }
    assert.equal(roadKeys.size, 4);
    assert.equal(colors.size, 4);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
