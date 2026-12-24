// Serve src/main/resources/static locally, then run with CAMPAIGN_TEST_URL and Playwright.
// A place saved before the scenery changed (a battle return) must never leave Bob inside something. Every solid roadside
// thing, a landmark, houses, water and a pocket are saved into, in the 3D view and in the flat one. The API is mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';

const run = (area, interior) => ({ token: 'spots', area, interior: interior || null, phase: 'WORLD', playerName: 'Squire', gold: 1, level: 1, rooms: [], starterId: 'sundile', roster: [], story: { sparDone: true },
  unlockedLandIds: [area], ralliedLandIds: [], clearedRivalLandIds: [], lands: [], wilds: { wildlands: [] }, placeQuests: [], currentLand: { name: area, templeName: 'Temple', templeNext: 'SIEGE' } });

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  for (const flat of [true, false]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), errors = []; p.on('pageerror', e => errors.push(e.message));
    // The first save goes through the real page, as a battle return does.
    await p.addInitScript(() => { localStorage.setItem('sieglingsCampaignToken', 'spots'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'spots', area: 'wildlands', player: { x: 2416, y: 3800, facing: 'down' }, at: Date.now() })); });
    await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\n{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;window.__host=a[0];return l.apply(this,a)}}' }); });
    await p.route('**/api/**', r => r.fulfill({ json: r.request().url().includes('/options') ? { starters: [] } : run('wildlands') }));
    await p.goto(origin + '/campaign.html' + (flat ? '?hd=0' : '')); await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 60000 });
    const out = await p.evaluate(({ runs, flat }) => {
      const m = __m, bad = [], far = [], T = 40; let n = 0;
      m.enable(false);
      const reach = {};
      /** Everywhere Bob can walk to from this area's own entrance, on a fine grid. */
      const land = () => reach[m.area.id] || (reach[m.area.id] = (() => {
        const b = m.walkBounds(m.area), D = 10, got = new Set(), [sx, sy] = m.area.spawn, q = [[Math.round(sx / D) * D, Math.round(sy / D) * D]]; got.add(q[0].join());
        for (let i = 0; i < q.length; i++) for (const [dx, dy] of [[D, 0], [-D, 0], [0, D], [0, -D]]) { const x = q[i][0] + dx, y = q[i][1] + dy, k = x + ',' + y; if (got.has(k) || x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1 || m.blocked(x, y)) continue; got.add(k); q.push([x, y]); }
        return got; })());
      const check = (what, near) => {
        const { x, y } = m.player, saved = near; n++;
        if (m.blocked(x, y)) { bad.push(what + ': still inside something'); return; }
        const g = land(); let ok = false; for (let i = -1; i <= 1 && !ok; i++) for (let j = -1; j <= 1; j++) if (g.has((Math.round(x / 10) + i) * 10 + ',' + (Math.round(y / 10) + j) * 10)) { ok = true; break; }
        if (!ok) bad.push(what + ': freed into somewhere he cannot have walked to');
        // near where he was: about as near as any ground he could have walked to
        const d = Math.hypot(x - saved[0], y - saved[1]); let least = 1e9; g.forEach(k => { const [a, b] = k.split(','); least = Math.min(least, Math.hypot(a - saved[0], b - saved[1])); }); far.push(d);
        if (d > least + 30) bad.push(`${what}: moved ${Math.round(d)} px when ${Math.round(least)} would do`);
        // and he can really walk
        const at = { ...m.player }; let moved = 0; for (const [k, dx, dy] of [['ArrowLeft', -1, 0], ['ArrowRight', 1, 0], ['ArrowUp', 0, -1], ['ArrowDown', 0, 1]]) { if (!m.blocked(at.x + dx * 12, at.y + dy * 12)) moved++; }
        if (!moved) bad.push(what + ': cannot take a step');
      };
      check('beside the orchard, through the page', [2416, 3800]);
      const put = (r, x, y, what) => { m.load(__host, r, null, { x, y, facing: 'down', atlas: 1 }); check(what, [x, y]); };
      const wild = runs.wildlands; m.load(__host, wild, null, null);
      m.area.props.filter(q => q.r || q.rect).slice().forEach(q => put(wild, q.x, q.y - (q.rect ? 40 : 0), 'Wildlands ' + (q.kind || q.realm || q.cave)));
      [[2400, 1780, 'the boat'], [3908, 3404, 'the root arch'], [900, 3420, 'open land']].forEach(([x, y, w]) => put(wild, x, y, 'Wildlands ' + w));
      for (const id of ['fire', 'shadow', 'metal', 'sanctuary']) {
        const r = runs[id]; m.load(__host, r, null, null); const spots = [];
        const [b, step] = [{ x0: 40, y0: 40, x1: m.area.width - 40, y1: m.area.height - 40 }, 170];
        // every blocked place on a coarse grid inside a walkable cell or, in Sanctuary, inside the town
        for (let y = b.y0; y < b.y1; y += step) for (let x = b.x0; x < b.x1; x += step) if (m.blocked(x, y)) { const code = m.area.atlas && m.area.atlas.grid[Math.floor(y / 200)]?.[Math.floor(x / 200)]; if (!m.area.atlas || (code && code !== '#' && code !== 'K' && code !== 'S')) spots.push([x, y]); }
        spots.forEach(([x, y]) => put(r, x, y, id + ' ' + Math.round(x) + ',' + Math.round(y)));
      }
      // open ground is left exactly where it was saved
      m.load(__host, wild, null, { x: 2500, y: 3640, facing: 'up' }); if (m.player.x !== 2500 || m.player.y !== 3640) bad.push('an open spot was moved');
      return { bad, n, worst: Math.round(Math.max(...far)) };
    }, { runs: Object.fromEntries(['wildlands', 'fire', 'shadow', 'metal', 'sanctuary'].map(a => [a, run(a)])), flat });
    const say = flat ? 'flat' : '3D';
    if (out.bad.length || errors.length) { failed++; console.log('FAILED', say, out.bad.length, 'of', out.n, '\n  ' + out.bad.concat(errors).slice(0, 12).join('\n  ')); }
    else console.log('passed', say + ':', out.n, 'saved spots, freed at most', out.worst, 'px away');
    await p.close();
  }
  await browser.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
