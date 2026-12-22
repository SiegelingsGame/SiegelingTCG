// Guards the Siege map HUD on portrait phones.
//
//   node tests/siege-map-hud-portrait-check.cjs
//
// The map's controls live on the shield FAB's dock at every size (it began as a
// portrait guard, hence the name). What this pins down, on a worst-case run:
//   1. Bag, the knight and Warband are on screen, on top, and at least 44px, at
//      every size and after a rotation. (The bug that started this file was an
//      Items button drawn past the right edge.)
//   2. The Warband tray lists the whole team, the rental included.
//   3. Turning the phone never strands the map: the current card stays on screen
//      and the page itself never scrolls.
// State is injected. The rules of the map are checked against a real server in
// siege-map-navigation-check.cjs.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

const ROOT = path.dirname(__dirname);
const STATIC = path.join(ROOT, 'src', 'main', 'resources', 'static');
const OUT = path.join(ROOT, 'output', 'web-game', 'siege-map-hud-portrait');
const PORT = 8957;

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
                '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

const ART = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="200">' +
  '<ellipse cx="60" cy="100" rx="48" ry="96" fill="#7fd0a0"/></svg>');

const VIEWPORTS = [
  { name: 'phone-portrait-390x844', width: 390, height: 844, portrait: true },
  { name: 'phone-portrait-360x740', width: 360, height: 740, portrait: true },
  { name: 'phone-portrait-320x568', width: 320, height: 568, portrait: true },
  { name: 'phone-landscape-844x390', width: 844, height: 390 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 }
];

function member(id, name, el, hp, maxHp) {
  return { id, name, element: el, hp, maxHp, alive: true, shield: 0, speed: 9,
           position: 0, level: 3, xpInLevel: 8, xpSpan: 40, artUrl: ART, cards: [],
           size: 'MEDIUM', sourceCardId: id };
}

// The worst case the HUD must hold: full 3-strong warband + knight + a rental,
// on a Battlegrounds run (the extra mode badge) with a checkpoint saved (the
// longest deck/save chip) and an extractable team (the extra button).
const MERC = Object.assign(member('merc-shellnaut', 'Shellnaut (Merc)', 'WATER', 136, 143),
                           { merc: true });
const RUN = {
  token: 't', status: 'ACTIVE', gold: 148, mode: 'ENDLESS', slot: 'BATTLEGROUNDS',
  tier: 1, checkpoint: true, deckSize: 21, canExtract: true, extractable: true,
  party: [member('a1', 'Generoot', 'EARTH', 137, 137),
          member('a2', 'Pursula', 'LIGHT', 81, 81),
          member('a3', 'Spoutyl', 'WATER', 107, 107)],
  mercenary: MERC,
  knight: { id: 'k1', name: 'Ser Airek', element: 'EARTH', hp: 48, maxHp: 48, artUrl: ART },
  // Deep enough (8 rows, 4 lanes) that the map overflows in both orientations —
  // a short map would hide the rotation bug this guards.
  map: (() => {
    const out = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < (row % 2 ? 3 : 4); col++) {
        const id = `n${row}-${col}`;
        out.push({ id, label: 'Skirmish', type: row === 7 ? 'BOSS' : 'BATTLE', row, col,
                   cleared: row < 3, current: row === 3 && col === 1,
                   reachable: row === 4, visited: row < 3,
                   next: row === 7 ? [] : [`n${row + 1}-0`] });
      }
    }
    return out;
  })(),
  currentNodeId: 'n3-1', inventory: [], knightBag: [], deckList: [], items: []
};

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'adventure.html';
    const file = path.join(STATIC, rel);
    if (!file.startsWith(STATIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('nope'); return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(resolve => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

function probe() {
  const vw = innerWidth, vh = innerHeight;
  const seen = sel => {
    const n = document.querySelector(sel);
    if (!n) return { ok: false, why: 'missing' };
    const b = n.getBoundingClientRect();
    const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    const inside = b.left >= -0.5 && b.right <= vw + 0.5 && b.top >= -0.5 && b.bottom <= vh + 0.5;
    const hit = !!top && (top === n || n.contains(top));
    return { ok: inside && hit && b.width >= 44 && b.height >= 44,
             why: `${Math.round(b.width)}x${Math.round(b.height)} inside=${inside} hit=${hit}` };
  };
  const scroll = document.getElementById('mapScroll').getBoundingClientRect();
  const cur = document.querySelector('.map-node-g.current').getBoundingClientRect();
  const x = cur.left + cur.width / 2, y = cur.top + cur.height / 2;
  return {
    pageOverflow: document.documentElement.scrollWidth > vw || document.documentElement.scrollHeight > vh,
    docked: document.body.classList.contains('siege-fab'),
    bag: seen('#sfabItemsBtn'), knight: seen('.sn-fab'), warband: seen('#sfabKeyBtn'),
    bars: document.querySelectorAll('#sfabWarbandHp > *').length,
    gold: document.getElementById('sfabGold').textContent,
    currentInView: x > scroll.left && x < scroll.right && y > scroll.top && y < scroll.bottom
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const failures = [];

  for (const vp of VIEWPORTS) {
    const check = (cond, msg) => { if (!cond) failures.push(`[${vp.name}] ${msg}`); };
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript((r) => {
      localStorage.setItem('siegeToken', 't');
      const orig = window.fetch;
      const json = v => Promise.resolve({ ok: true, status: 200,
        json: () => Promise.resolve(JSON.parse(JSON.stringify(v))) });
      window.fetch = (url, opts) => {
        const u = String(url);
        if (u.indexOf('/api/siege/') < 0) return orig(url, opts);
        if (u.indexOf('/run/active') >= 0) return json({ runs: [r] });
        return json(r);
      };
    }, RUN);
    await page.goto(`http://127.0.0.1:${PORT}/adventure.html?v=check`, { waitUntil: 'load' });
    await page.waitForSelector('#resumeContinueBtn', { timeout: 15000 });
    await page.click('#resumeContinueBtn');
    await page.waitForTimeout(600);

    const m = await page.evaluate(probe);
    await page.screenshot({ path: path.join(OUT, vp.name + '-map.png') });
    console.log(`== ${vp.name}: ` + JSON.stringify(m));
    const docked = (at, c) => {
      c(at.docked, 'the map is docked on the FAB');
      ['bag', 'knight', 'warband'].forEach(k => c(at[k].ok, `${k} is on screen, on top and 44px+ (${at[k].why})`));
      c(at.currentInView, 'the current card is on screen');
      c(!at.pageOverflow, 'the page itself never scrolls');
    };
    docked(m, check);
    check(m.bars === 5, `the Warband wing carries a health bar for each of the five (got ${m.bars})`);
    check(/148/.test(m.gold), `the dock shows the purse (got ${m.gold})`);

    await page.click('#sfabKeyBtn');
    await page.waitForTimeout(350);
    const names = await page.locator('.sfab-wrow').allTextContents();
    check(names.length === 5, `the tray lists knight, 3 warband and the rental (got ${names.length})`);
    check(names.some(n => /Shellnaut/.test(n)), 'the rental is named in the tray');
    await page.click('#detailCloseBtn');
    await page.waitForTimeout(350);

    // --- Rotation: landscape, back, then a taller portrait.
    const rotations = [
      { w: vp.height, h: vp.width, label: 'rotated' },
      { w: vp.width, h: vp.height, label: 'back' },
      { w: vp.width, h: Math.round(vp.height * 1.2), label: 'taller' }
    ];
    for (const r of rotations) {
      await page.setViewportSize({ width: r.w, height: r.h });
      await page.waitForTimeout(450); // 150ms flip debounce + the 30ms scroll tick
      const after = await page.evaluate(probe);
      docked(after, (cond, msg) => { if (!cond) failures.push(`[${vp.name} -> ${r.label} ${r.w}x${r.h}] ${msg}`); });
    }
    check(errors.length === 0, `page errors: ${errors.slice(0, 2).join(' | ')}`);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.close();
  }

  await browser.close();
  server.close();
  if (failures.length) { console.error('\nFAILURES:\n' + failures.map(f => ' - ' + f).join('\n')); process.exit(1); }
  console.log('\nAll map dock checks passed.');
})().catch(e => { console.error(e); process.exit(1); });
