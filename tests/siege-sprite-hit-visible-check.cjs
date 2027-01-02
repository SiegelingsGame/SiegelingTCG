// A struck animated Siegeling must stay on screen for the whole hit (Siege).
// Two ways it used to vanish, both checked here at a phone size:
//  1. a pose strip was first requested by the hit itself, so the cell was empty
//     until it arrived: strips are served late and the cell's pixels counted;
//  2. the one-shot poses ended one cell past their last frame, which a
//     compositor can hold for a frame or two: the end value must be a real frame.
//
//   node tests/siege-sprite-hit-visible-check.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

const ROOT = path.dirname(__dirname);
const STATIC = path.join(ROOT, 'src', 'main', 'resources', 'static');
const PORT = Number(process.env.PORT || 8957);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
                '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
                '.webp': 'image/webp' };
const LATE_MS = 9000;

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'adventure.html';
    const file = path.join(STATIC, rel);
    if (!file.startsWith(STATIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('nope'); return;
    }
    // Every strip but idle arrives late, as on a phone's first battle.
    const late = /\/sprites\/.*-(walk|attack|cheer|hurt|fainted)\.webp$/.test(rel) ? LATE_MS : 0;
    setTimeout(() => {
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
    }, late);
  });
  return new Promise(resolve => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

function unit(id, name, el, hp, maxHp, extra) {
  return Object.assign({
    id, name, element: el, hp, maxHp, alive: hp > 0, shield: 0, speed: 8,
    position: 0, side: 'PLAYER', statuses: [], attackBuff: 0, level: 3,
    xpInLevel: 10, xpSpan: 40, size: 'SMALL', artUrl: null, cards: []
  }, extra || {});
}
const BEFORE = {
  token: 't', gold: 40, party: [], knight: null, map: [], currentNodeId: 'n1',
  battle: {
    phase: 'PLAYER_INPUT', roundNumber: 2, actionPoints: 5, maxActionPoints: 5,
    playerActsFirst: true, playerSpeed: 20, enemySpeed: 14, leadId: 'a1',
    deckCount: 12, discardCount: 4, hand: [], log: ['Battle joined.'], turnLog: [],
    events: [], targetedPositions: [],
    knight: { id: 'k1', name: 'Ser Airek', element: 'EARTH', hp: 44, maxHp: 44, charge: 4, ultCost: 20 },
    allies: [
      unit('a1', 'Acorn A', 'EARTH', 40, 40, { position: 0 }),
      unit('a2', 'Acorn B', 'EARTH', 8, 40, { position: 1 })
    ],
    enemies: [unit('e1', 'Raydile', 'ELECTRIC', 70, 70, { side: 'ENEMY', position: 0 })]
  }
};
const vit = (id, hp, maxHp, alive) => [{ id, hp, maxHp, shield: 0, alive: alive !== false }];
const AFTER = JSON.parse(JSON.stringify(BEFORE));
AFTER.battle.enemies[0].hp = 42;
AFTER.battle.allies[1].hp = 3;
AFTER.battle.events = [
  { type: 'card', sourceId: 'a1', name: 'Seed Cannon', element: 'EARTH' },
  { type: 'hit', sourceId: 'a1', targetId: 'e1', amount: 28, element: 'EARTH', ko: false, vitals: vit('e1', 42, 70) },
  { type: 'enemyAct', sourceId: 'e1', name: 'Sparkbite', element: 'ELECTRIC' },
  { type: 'hit', sourceId: 'e1', targetId: 'a2', amount: 9, element: 'ELECTRIC', ko: false, vitals: vit('a2', 3, 40) }
];
[BEFORE, AFTER].forEach(s => s.battle.allies.forEach(u => { u.displayCardId = 'raydile'; u.name = 'Raydile'; }));

(async () => {
  const server = await serve();
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const failures = [];
  const check = (c, msg) => { if (c) console.log('  ok  ' + msg); else { failures.push(msg); console.log('  BAD ' + msg); } };
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(([before, after]) => {
    localStorage.setItem('siegeToken', 't');
    const orig = window.fetch;
    const json = v => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(v))) });
    window.fetch = (url, opts) => {
      const u = String(url);
      if (u.indexOf('/api/siege/') < 0) return orig(url, opts);
      if (u.indexOf('/run/active') >= 0) return json({ runs: [Object.assign({ status: 'ACTIVE' }, before)] });
      return json(u.indexOf('end-turn') >= 0 ? after : Object.assign({ status: 'ACTIVE' }, before));
    };
  }, [BEFORE, AFTER]);
  await page.goto(`http://127.0.0.1:${PORT}/adventure.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#resumeContinueBtn', { timeout: 15000 });
  await page.click('#resumeContinueBtn');
  await page.waitForSelector('.sprite[data-id="a2"] .sp-anim', { timeout: 15000 });
  await page.waitForTimeout(1600);

  // Only the figure is left painted, on a flat ground, so any pixel is the unit.
  await page.addStyleTag({ content: 'body.solo *{visibility:hidden !important;} body.solo .sprite[data-id="a2"] .sp-anim-strip{visibility:visible !important;} body.solo, html{background:#00f !important;} body.solo .sp-art{filter:none !important;}' });
  await page.evaluate(() => document.body.classList.add('solo'));
  const box = await page.evaluate(() => {
    const r = document.querySelector('.sprite[data-id="a2"] .sp-anim').getBoundingClientRect();
    return { x: Math.max(0, r.x), y: r.y, width: Math.min(r.width, 390 - Math.max(0, r.x)), height: r.height };
  });
  const painted = async () => {
    const png = await page.screenshot({ clip: box });
    return page.evaluate(async b64 => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 40) n++;
      return n / (d.length / 4);
    }, png.toString('base64'));
  };
  const idle = await painted();
  check(idle > 0.1, `idle figure is measurable (${idle.toFixed(3)})`);

  // Resolves from the class change itself: the pose only lasts 480ms.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('the unit was never struck')), 10000);
    new MutationObserver(() => {
      if (document.querySelector('.sprite[data-id="a2"].hurt')) { clearTimeout(t); resolve(); }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    document.getElementById('endTurnBtn').click();
  }));
  const hit = await painted();
  check(hit > idle * 0.5, `figure still painted at impact with its strip not loaded (${hit.toFixed(3)})`);

  // Once the strips are in, the unit that was already on the field gets them.
  await page.waitForTimeout(LATE_MS);
  for (const [cls, pose] of [['hurt', 'hurt'], ['firing', 'attack'], ['dead', 'fainted'], ['healed', 'cheer'], ['swap-spin', 'walk']]) {
    const r = await page.evaluate(cls => {
      const n = document.querySelector('.sprite[data-id="a2"]');
      n.classList.add(cls);
      const s = n.querySelector('.sp-anim-strip'), a = s.getAnimations()[0];
      const cs = getComputedStyle(s), bg = cs.backgroundImage;
      a.effect.updateTiming({ iterations: 1, fill: 'forwards' });
      a.finish();
      const frame = -new DOMMatrix(cs.transform).m41 / s.parentNode.clientWidth;
      const count = s.offsetWidth / s.parentNode.clientWidth;
      a.cancel(); n.classList.remove(cls);
      return { bg, frame, count: Math.round(count) };
    }, cls);
    check(r.bg.includes('-' + pose + '.webp'), `.${cls} shows the ${pose} strip once loaded`);
    check(Math.abs(r.frame - (r.count - 1)) < 0.05, `${pose} ends on its last frame (${r.frame.toFixed(2)} of 0-${r.count - 1})`);
  }
  await browser.close(); server.close();
  if (failures.length) { console.log('\nFAIL\n' + failures.join('\n')); process.exit(1); }
  console.log('\nall checks passed');
})().catch(e => { console.error(e); process.exit(1); });
