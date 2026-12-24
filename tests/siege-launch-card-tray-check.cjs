// The Siegeling and SiegeKnight sheet on Siege's saved-runs page docks on the S.
//
//   node tests/siege-launch-card-tray-check.cjs            (OUT=dir for screenshots)
//
// It used to be a centred pop-up over a blurred page. It opens on a short view
// (portrait, Health, Speed, item) with Full details | Close on the wings; Full
// details shows every move and Back returns to the short view.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const STATIC = path.join(path.dirname(__dirname), 'src', 'main', 'resources', 'static');
const OUT = process.env.OUT;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const ART = '/img/siegelings-icon-256.webp';
const move = (name, i) => ({ name, element: 'FIRE', effect: 'DAMAGE', value: 5 + i, actionCost: i % 4, target: 'ENEMY', description: 'Deal damage' });
const member = (name, id) => ({ id, name, element: 'FIRE', sourceCardId: id, side: 'PLAYER', hp: 90, maxHp: 93, speed: 12, alive: true, level: 4,
  xpInLevel: 4, xpSpan: 10, artUrl: ART, statuses: [], evolvesTo: 'Dracolord',
  item: { id: 'evolution-sigil', name: 'Evolution Sigil', icon: '✦', effect: 'Evolves to the next stage at battle start' },
  // Four plain Embers and one changed at the Smith; two Sparks; two others.
  cards: ['Embers', 'Embers', 'Embers ★ +', 'Spark', 'Embers', 'Spark', 'Embers', 'Wildfire', 'Pyro-blast'].map(name => move(name, name.length % 4)) });
const RUN = { token: 't', status: 'ACTIVE', mode: 'STANDARD', slot: 'EXPEDITION', gold: 33, deckSize: 22, currentNodeId: 4, land: { id: 'emberfall', name: 'Emberfall Reach' },
  stats: { nodesCleared: 5, bossKills: 0, enemiesDefeated: 11 }, inventory: [], map: [{ id: 4, row: 2, col: 1, type: 'BATTLE', cleared: false }],
  knight: { id: 'k', name: 'Squire Bob', element: 'NEUTRAL', hp: 41, maxHp: 46, level: 2, artUrl: ART, passive: 'Musters an extra Siegeling: choose 2 starting Siegelings instead of 1.', activeSpec: move('Pep Talk', 2) },
  party: [member('Dracoil', 'dracoil'), member('Tortank (Breaker)', 'tortank')] };

const probe = () => {
  const card = document.getElementById('unitModalCard'), vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const r = card.getBoundingClientRect(), fab = document.querySelector('.sn-fab').getBoundingClientRect();
  return { open: vis(card), docked: card.classList.contains('is-detail-tray'), view: card.dataset.view,
    wings: [...document.querySelectorAll('.sn-dock .sn-flank')].filter(vis).map(e => e.textContent.trim()),
    text: card.innerText.replace(/\s+/g, ' '), moves: [...card.querySelectorAll('.um-card')].filter(vis).length,
    stats: [...card.querySelectorAll('.um-brief-stats span')].filter(vis).map(e => e.textContent).join(),
    x: vis(document.getElementById('unitModalClose')), top: r.top, h: r.height, left: r.left, right: r.right, bottom: r.bottom, fabTop: fab.top, fabMid: fab.top + fab.height / 2,
    wide: card.scrollWidth > card.clientWidth + 1, screen: document.body.dataset.screen };
};

(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const server = http.createServer((q, s) => {
    const f = path.join(STATIC, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(STATIC) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  let fails = 0;
  await Promise.all([[390, 844], [320, 568], [844, 390], [820, 1180], [1440, 900]].map(async ([width, height]) => {
    const at = `${width}x${height}`, ok = (c, m, d) => { if (!c) fails++; console.log(`${at} ${c ? 'ok  ' : 'FAIL'} ${m}${c ? '' : ' ' + JSON.stringify(d)}`); };
    const page = await browser.newPage({ viewport: { width, height } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(run => {
      const real = window.fetch;
      window.fetch = (u, o) => String(u).includes('/api/siege/run/active')
        ? Promise.resolve(new Response(JSON.stringify({ runs: [run], run }), { headers: { 'Content-Type': 'application/json' } }))
        : String(u).includes('/api/') ? new Promise(() => {}) : real(u, o);
    }, RUN);
    const shot = n => OUT ? page.screenshot({ path: path.join(OUT, `${at}-${n}.png`) }) : null;
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}/adventure.html`);
      await page.waitForSelector('#resumeSaves .party-chip'); await page.waitForTimeout(3200);
      const chips = page.locator('#resumeSaves .party-chip:visible');
      const wingsBefore = (await page.evaluate(probe)).wings;
      await chips.nth(1).click(); await page.waitForTimeout(450);
      let s = await page.evaluate(probe); await shot('siegeling');
      ok(s.open && s.docked && s.view === 'simple', 'a Siegeling opens in the tray, short view', s);
      ok(/Dracoil/.test(s.text) && s.stats === 'Health,Speed' && /Evolution Sigil/.test(s.text) && !s.moves, 'short view: name, Health, Speed, item, no moves', s);
      ok(s.wings.join('|') === 'Full details|Close' && !s.x, 'wings read Full details | Close', s);
      ok(s.top >= 0 && s.left >= 0 && s.right <= width && !s.wide && s.bottom < s.fabMid, 'it fits and rests on the dock', s);
      ok(s.h < Math.max(300, height * .4), 'it is short', s);
      await page.click('#launchDetailFullBtn'); await page.waitForTimeout(250);
      s = await page.evaluate(probe); await shot('full');
      ok(s.view === 'full' && s.moves === 5 && /Moves · 9/i.test(s.text) && s.top >= 0 && !s.wide && s.wings[0] === '‹ Back', 'Full details lists 9 moves on 5 rows and fits', s);
      const rows = await page.evaluate(() => [...document.querySelectorAll('#unitModalCard .um-card')].map(c => [c.querySelector('.um-card-name').textContent.trim(), (c.querySelector('.um-count') || {}).textContent || '', c.classList.contains('is-modified'), (c.querySelector('.um-upgrade-tag') || {}).textContent || '']));
      ok(JSON.stringify(rows.map(r => [r[0].replace(/^\W+(?=[A-Z])/, ''), ...r.slice(1)])) === JSON.stringify([['Embers', '×4', false, ''], ['Embers ★ +', '', true, 'Upgraded'], ['Spark', '×2', false, ''], ['Wildfire', '', false, ''], ['Pyro-blast', '', false, '']]), 'copies share a row with a count; the changed one stands alone, marked', rows);
      await page.evaluate(() => { const c = document.getElementById('unitModalCard'); c.scrollTop = 9999; });
      const last = await page.evaluate(() => { const c = [...document.querySelectorAll('#unitModalCard .um-card')].pop().getBoundingClientRect(), d = document.getElementById('launchDetailFullBtn').getBoundingClientRect(); return [c.bottom, d.top]; });
      ok(last[0] <= last[1] + 2, 'the last move scrolls clear of the wings', last);
      await page.click('#launchDetailFullBtn'); s = await page.evaluate(probe);
      ok(s.view === 'simple', 'Back returns to the short view', s);
      await page.click('#launchDetailCloseBtn'); await page.waitForTimeout(200); s = await page.evaluate(probe);
      ok(!s.open && s.wings.join() === wingsBefore.join() && s.screen === 'resumeScreen', 'Close gives the page its own wings back', s);
      await chips.nth(0).click(); await page.waitForTimeout(450); s = await page.evaluate(probe); await shot('knight');
      ok(s.open && s.view === 'simple' && /Musters an extra/.test(s.text) && !s.moves, 'the SiegeKnight opens the same way', s);
      await page.mouse.click(width / 2, 6); await page.waitForTimeout(200);
      ok(!(await page.evaluate(probe)).open, 'a tap on the page closes it');
      await chips.nth(1).click(); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      ok(!(await page.evaluate(probe)).open, 'Escape closes it');
      await chips.nth(1).click(); await page.waitForTimeout(200);
      await page.setViewportSize({ width: height, height: width }); await page.waitForTimeout(500); s = await page.evaluate(probe); await shot('turned');
      ok(s.open && s.docked && s.top >= 0 && s.wings.length === 2, 'it stays docked when the screen turns', s);
      await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
      await page.click('.sn-fab'); await page.waitForTimeout(500);
      ok(!(await page.evaluate(probe)).open, 'the S closes it');
      ok(!errors.length, 'no script errors', errors);
    } catch (e) { fails++; console.log(`${at} FAIL ${e.message.slice(0, 300)}`); await shot('fail'); }
    await page.close();
  }));
  await browser.close(); server.close();
  console.log(fails ? `${fails} failure(s)` : 'all checks passed'); process.exit(fails ? 1 : 0);
})();
