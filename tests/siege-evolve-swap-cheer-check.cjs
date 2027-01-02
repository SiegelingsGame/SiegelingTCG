// Siege battle moments: evolving, trading places, and cheering (adventure.js).
// The server's reply already holds the evolved form and the traded notches, so
// the old form and old order must stay on screen until their events play.
//
//   node tests/siege-evolve-swap-cheer-check.cjs      (screenshots in output/)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

const ROOT = path.dirname(__dirname);
const STATIC = path.join(ROOT, 'src', 'main', 'resources', 'static');
const OUT = path.join(ROOT, 'output', 'web-game', 'siege-evolve-swap-cheer');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const clone = v => JSON.parse(JSON.stringify(v));

function unit(id, name, el, pos, extra) {
  return Object.assign({ id, name, element: el, hp: 50, maxHp: 50, alive: true, shield: 0, speed: 8, position: pos,
    side: 'PLAYER', statuses: [], attackBuff: 0, level: 1, xpInLevel: 1, xpSpan: 40, size: 'SMALL', artUrl: null,
    cards: [], displayCardId: name.toLowerCase(), hasEvolution: true, evoGauge: 5, evoGaugeMax: 5, evoReady: true }, extra);
}
const BASE = { token: 't', status: 'ACTIVE', gold: 40, party: [], knight: null, map: [], currentNodeId: 'n1',
  battle: { phase: 'PLAYER_INPUT', roundNumber: 2, actionPoints: 5, maxActionPoints: 5, playerActsFirst: true,
    playerSpeed: 20, enemySpeed: 14, deckCount: 12, discardCount: 4, hand: [], log: [], turnLog: [], events: [],
    targetedPositions: [],
    knight: { id: 'k1', name: 'Ser Airek', element: 'EARTH', hp: 44, maxHp: 44, charge: 4, ultCost: 20 },
    // The third ally is static art: it has to move and cheer without a sheet.
    allies: [unit('a1', 'Spoutyl', 'WATER', 0), unit('a2', 'Sundile', 'FIRE', 1),
      unit('a3', 'Applehead', 'EARTH', 2, { displayCardId: null, artUrl: '/img/siegelings/applehead.webp', evoReady: false, evoGauge: 1 })],
    enemies: [unit('e1', 'Emberfox', 'FIRE', 0, { side: 'ENEMY', hp: 5 }), unit('e2', 'Emberfox', 'FIRE', 1, { side: 'ENEMY' })] } };
const vit = (id, hp, maxHp) => [{ id, hp, maxHp, shield: 0, alive: hp > 0 }];

function evolved() {
  const s = clone(BASE);
  s.battle.allies[0] = unit('a1', 'Droxyl', 'WATER', 0, { hp: 78, maxHp: 78, size: 'MEDIUM', evoReady: false, evoGauge: 0 });
  s.battle.events = [{ type: 'evolve', targetId: 'a1', from: 'Spoutyl', to: 'Droxyl', element: 'WATER', vitals: vit('a1', 78, 78) }];
  return s;
}
function swapped() {
  const s = clone(BASE), l = s.battle.allies;
  l[0].position = 2; l[2].position = 0; s.battle.allies = [l[2], l[1], l[0]];
  s.battle.events = [{ type: 'swapStart', aId: 'a1', bId: 'a3' }, { type: 'swap', aId: 'a1', bId: 'a3' }];
  return s;
}
function knockout() {
  const s = clone(BASE);
  s.battle.enemies[0].hp = 0; s.battle.enemies[0].alive = false;
  s.battle.events = [{ type: 'hit', sourceId: 'a2', targetId: 'e1', amount: 9, element: 'FIRE', ko: true, vitals: vit('e1', 0, 50) }];
  return s;
}
function knightCharged() {
  const s = clone(BASE); s.battle.knight.charge = 20;
  s.battle.events = [{ type: 'apCharge', amount: 5, total: 20 }];
  return s;
}
const ultBase = clone(BASE);
Object.assign(ultBase.battle.allies[1], { hasEvolution: false, hasSignature: true });
const knightBase = clone(BASE);
Object.assign(knightBase.battle.knight, { charge: 20, ultReady: true });

const failures = [];
function server() {
  const s = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    const file = path.join(STATIC, rel);
    if (!file.startsWith(STATIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(r => s.listen(0, '127.0.0.1', () => r(s)));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await server(), browser = await chromium.launch();
  const views = [[390, 844, false], [1920, 1080, false], [390, 844, true]];
  for (const [width, height, reduced] of views) {
    const tag = `${width}x${height}${reduced ? '-reduced' : ''}`;
    const check = (ok, msg) => { console.log((ok ? '  ok  ' : '  BAD ') + msg); if (!ok) failures.push(`[${tag}] ${msg}`); };
    const scene = async (name, before, after, shots, body) => {
      console.log(`\n== ${tag} ${name}`);
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.addInitScript(([b, a]) => {
        localStorage.setItem('siegeToken', 't');
        const orig = window.fetch, json = v => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(v))) });
        window.fetch = (url, o) => {
          const u = String(url);
          if (!u.includes('/api/siege/')) return orig(url, o);
          if (u.includes('/run/active')) return json({ runs: [b] });
          return json(u.includes('end-turn') ? a : b);
        };
      }, [before, after || before]);
      await page.goto(`http://127.0.0.1:${srv.address().port}/adventure.html`);
      await page.click('#resumeContinueBtn');
      await page.waitForSelector('.sprite[data-id="a1"]');
      await page.waitForTimeout(1500);
      // Records what the line looked like on every frame from the tap onward.
      await page.evaluate(go => {
        window.__log = []; const t0 = performance.now(); window.__t0 = t0;
        (function step() {
          window.__log.push({ t: performance.now() - t0, units: [...document.querySelectorAll('.sprite[data-id]')].map(n => ({
            id: n.dataset.id, cls: n.className, name: n.querySelector('.sp-name').textContent, x: n.getBoundingClientRect().left,
            notch: (n.querySelector('.sp-notch') || {}).textContent, plate: +getComputedStyle(n.querySelector('.sp-plate')).opacity })) });
          requestAnimationFrame(step);
        })();
        if (go) document.getElementById('endTurnBtn').click();
      }, !!after);
      for (const at of shots) {
        await page.waitForFunction(ms => performance.now() - window.__t0 >= ms, at);
        await page.screenshot({ path: path.join(OUT, `${tag}-${name}-${at}.png`) });
      }
      const log = await page.evaluate(() => window.__log);
      const at = (id, f) => log.map(l => Object.assign({ t: l.t }, l.units.find(u => u.id === id))).filter(f || (() => true));
      await body(at, page);
      const left = await page.evaluate(() => ({ fx: document.querySelectorAll('.evo-fx,.evo-sil,.sp-dust,.evo-focus,.evo-star,.face-left,.swapping').length, w: document.documentElement.scrollWidth }));
      check(left.fx === 0, `nothing left behind (${left.fx})`);
      check(left.w <= width && !errors.length, `no overflow or page errors ${errors.slice(0, 2)}`);
      await page.close();
    };

    await scene('evolve', BASE, evolved(), [700, 1200, 1350, 1680, 1850, 2050, 2700, 4800], at => {
      const first = at('a1', u => /Droxyl/.test(u.name))[0];
      check(reduced ? first : first.t > 800, `old form stays until the morph (${first && Math.round(first.t)}ms)`);
      if (!reduced) {
        check(at('a1', u => /evo-gather/.test(u.cls)).length > 10 && at('a1', u => /evo-reveal/.test(u.cls)).length > 10, 'gathers, then bursts into the new form');
      }
      check(at('a2', u => /cheer-now/.test(u.cls)).length > 10, 'the team cheers the new form');
    });
    await scene('swap', BASE, swapped(), [250, 650, 850, 1100, 2400], at => {
      const a = at('a1'), c = at('a3'), x0 = a[0].x, x1 = a[a.length - 1].x;
      check(x1 > x0 && c[c.length - 1].x < c[0].x, `they end in each other's place (${Math.round(x0)} to ${Math.round(x1)})`);
      check(a[0].notch === '1' && a[a.length - 1].notch === '3', 'notch numbers follow');
      const mid = new Set(a.filter(u => u.x > x0 + 20 && u.x < x1 - 20).map(u => Math.round(u.x)));
      check(reduced ? mid.size === 0 : mid.size >= 8, `travel is drawn (${mid.size} positions between)`);
      const jump = Math.max(...a.slice(1).map((u, i) => Math.abs(u.x - a[i].x) / Math.max(16, u.t - a[i].t)));
      if (!reduced) check(jump < 4, `no jump (${jump.toFixed(2)} px/ms at most, longest frame ${Math.round(Math.max(...a.slice(1).map((u, i) => u.t - a[i].t)))}ms)`);
    });
    await scene('knockout', BASE, knockout(), [1000, 1300, 3600], at => {
      for (const id of ['a1', 'a2', 'a3']) {
        const c = at(id, u => /cheer-now/.test(u.cls));
        check(c.length && c[c.length - 1].t - c[0].t > 1300, `${id} cheers the knockout through the re-render`);
      }
      check(!at('e2', u => /cheer-now/.test(u.cls)).length, 'the other foe does not');
    });
    await scene('knight-ult', BASE, knightCharged(), [600, 3000], at =>
      check(['a1', 'a2', 'a3'].every(id => at(id, u => /cheer-now/.test(u.cls)).length), "filling the knight's Ultimate makes the team cheer"));
    await scene('signature-ready', ultBase, null, [6500], at => {
      check(at('a2', u => /cheer-now/.test(u.cls)).length, 'a Siegeling with its Ultimate ready keeps cheering');
      check(!at('a1', u => /cheer-now/.test(u.cls)).length, 'one that is only ready to evolve does not');
    });
    await scene('knight-ready', knightBase, null, [6500], at =>
      check(at('a1', u => /cheer-now/.test(u.cls)).length, "the team keeps cheering while the knight's Ultimate is ready"));
  }
  await browser.close(); srv.close();
  if (failures.length) { console.log('\nFAIL\n' + failures.join('\n')); process.exit(1); }
  console.log('\nall checks passed');
})().catch(e => { console.error(e); process.exit(1); });
