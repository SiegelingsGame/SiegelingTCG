// Checks the continue screen while Battlegrounds and Endless are Coming soon.
//
//   node tests/siege-resume-lone-check.cjs
//   CHROMIUM=/path/to/chrome OUT=/tmp/shots node tests/siege-resume-lone-check.cjs
//
// With one Adventure save, the screen used to show that save plus Start cards for
// the two closed modes, and the save's warband names were cut to one letter.
// Now the closed modes have no card, the save reads "Resume Siege" and takes the
// screen, and it shows whole names, levels, health and how far the run has come.
// A second save (here Battlegrounds) still gets its own plate with its mode name.
//
// Drives the real adventure.js boot path with a stubbed /api/siege/run/active.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

const ROOT = path.dirname(__dirname);
const STATIC = path.join(ROOT, 'src', 'main', 'resources', 'static');
const OUT = process.env.OUT || path.join(ROOT, 'output', 'web-game', 'siege-resume-lone');
const CHROMIUM = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
const PORT = 8953;

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
                '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
                '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

const ART = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="200">' +
  '<ellipse cx="60" cy="100" rx="48" ry="96" fill="#7fd0a0"/></svg>');

const VIEWPORTS = [
  { name: 'iphone13-390x844', width: 390, height: 844 },
  { name: 'iphonese-375x667', width: 375, height: 667 },
  { name: 'landscape-844x390', width: 844, height: 390 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 }
];

function member(name, element, id, hp, level) {
  return {
    id: id, name: name, element: element, sourceCardId: id, side: 'PLAYER',
    hp: hp, maxHp: hp + 12, speed: 9, alive: true,
    level: level, xpInLevel: 4, xpSpan: 10, artUrl: ART, statuses: [], cards: []
  };
}

const SIEGE = {
  token: 'tok-siege', status: 'ACTIVE', mode: 'STANDARD', slot: 'EXPEDITION',
  gold: 33, deckSize: 22, currentNodeId: 4,
  land: { id: 'emberfall', name: 'Emberfall Reach' },
  stats: { nodesCleared: 5, bossKills: 0, enemiesDefeated: 11, goldEarned: 120 },
  inventory: ['oak-charm', 'ember-shard'],
  map: [{ id: 4, row: 2, col: 1, type: 'BATTLE', cleared: false }],
  knight: { id: 'k', name: 'Ser Airek', element: 'EARTH', hp: 48, maxHp: 52, level: 5, xpInLevel: 3, xpSpan: 10, artUrl: ART },
  party: [member('Sundile', 'FIRE', 'sundile', 70, 4), member('Generoot', 'EARTH', 'generoot', 120, 3),
          member('Spoutyl', 'WATER', 'spoutyl', 96, 3), member('Stormcaller Breezee', 'WIND', 'breezee', 64, 2)]
};

const BG = {
  token: 'tok-bg', status: 'ACTIVE', mode: 'BATTLEGROUNDS', slot: 'BATTLEGROUNDS', battlegrounds: true,
  bgTier: 2, gold: 12, deckSize: 20, currentNodeId: 1,
  map: [{ id: 1, row: 0, col: 0, type: 'BATTLE', cleared: false }],
  knight: { id: 'k', name: 'Ser Airek', element: 'EARTH', hp: 44, maxHp: 44, level: 5, artUrl: ART },
  party: [member('Droxyl', 'WATER', 'droxyl', 94, 6)]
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

async function openResume(browser, vp, saves) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript((runs) => {
    const real = window.fetch;
    window.fetch = (url, opts) => {
      const u = String(url);
      if (u.includes('/api/siege/run/active')) {
        return Promise.resolve(new Response(JSON.stringify({ runs: runs, run: runs[0] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      if (u.includes('/api/')) return new Promise(() => {});
      return real(url, opts);
    };
  }, saves);
  await page.goto(`http://127.0.0.1:${PORT}/adventure.html?v=check`, { waitUntil: 'load' });
  await page.waitForSelector('#resumeSaves .resume-save', { timeout: 8000 });
  // Let the rise-in animation settle before measuring.
  await page.waitForTimeout(3500);
  return { page, errors };
}

const probe = () => {
  const host = document.getElementById('resumeSaves');
  const plates = Array.from(host.querySelectorAll('.resume-save'));
  const dock = document.querySelector('.resume-dock').getBoundingClientRect();
  const out = {
    screen: document.body.dataset.screen,
    text: host.textContent.replace(/\s+/g, ' '),
    scrolls: document.scrollingElement.scrollHeight > innerHeight + 1,
    empty: host.querySelectorAll('.resume-empty').length,
    plates: plates.map(p => {
      const box = p.getBoundingClientRect();
      const name = p.querySelector('.rs-name');
      const kids = Array.from(p.querySelectorAll('.resume-save-head, .party-strip, .resume-run-stats, .resume-meta, .resume-save-actions'))
        .filter(n => getComputedStyle(n).display !== 'none');
      return {
        cls: p.className,
        title: name ? name.textContent.trim() : '',
        titleLines: name ? Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)) : 0,
        kicker: !!p.querySelector('.rs-kicker'),
        sub: (p.querySelector('.rs-sub') || {}).textContent || '',
        stats: getComputedStyle(p.querySelector('.resume-run-stats')).display !== 'none'
          ? p.querySelector('.resume-run-stats').textContent.replace(/\s+/g, ' ').trim() : '',
        buttons: Array.from(p.querySelectorAll('.resume-save-actions button')).map(b => b.textContent.trim()),
        overflow: kids.filter(n => n.getBoundingClientRect().bottom > box.bottom + 1 || n.getBoundingClientRect().right > box.right + 1)
          .map(n => n.className),
        underDock: box.bottom > dock.top + 1,
        chips: Array.from(p.querySelectorAll('.party-chip')).map(c => {
          const n = c.querySelector('.pname');
          return { name: n.textContent.trim(), clipped: n.scrollWidth > n.clientWidth + 1,
                   hp: getComputedStyle(c.querySelector('.phptext')).display !== 'none' };
        })
      };
    })
  };
  return out;
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch({ executablePath: CHROMIUM });
  const failures = [];

  for (const vp of VIEWPORTS) {
    const check = (cond, msg) => { if (!cond) failures.push(`[${vp.name}] ${msg}`); };
    const portrait = vp.height > vp.width;

    // One Adventure save: the common case today.
    let { page, errors } = await openResume(browser, vp, [SIEGE]);
    let m = await page.evaluate(probe);
    await page.screenshot({ path: path.join(OUT, vp.name + '-resume-siege.png') });
    const p = m.plates[0] || {};
    console.log(`\n== ${vp.name}  plates=${m.plates.length} empty=${m.empty} title="${p.title}" lines=${p.titleLines}`);
    console.log(`   stats: ${p.stats}`);
    (p.chips || []).forEach(c => console.log(`   chip ${c.name.padEnd(26)} clipped=${c.clipped} hp=${c.hp}`));
    check(m.screen === 'resumeScreen', `not on the resume screen (${m.screen})`);
    check(m.empty === 0 && m.plates.length === 1, `expected one plate and no Start cards, got ${m.plates.length} plates, ${m.empty} empty`);
    check(!/Battlegrounds|Endless/.test(m.text), 'a Coming soon mode still has a card');
    check(/is-lone/.test(p.cls), 'the lone save is not marked is-lone');
    check(/^Resume Siege$/i.test(p.title), `title should read Resume Siege, got "${p.title}"`);
    check(!p.kicker && !/Run in progress|Adventure/i.test(m.text), 'the old Run in progress / Adventure labels are still shown');
    check(p.titleLines === 1, `Resume Siege wraps to ${p.titleLines} lines`);
    check(p.chips && p.chips.length === 5, `expected the knight and four Siegelings, got ${(p.chips || []).length}`);
    (p.chips || []).forEach(c => check(!c.clipped, `${c.name} is cut off`));
    if (vp.height >= 600) {
      check(/22 cards/.test(p.stats) && /5 stops cleared/.test(p.stats) && /11 foes beaten/.test(p.stats) && /2 items/.test(p.stats),
        `run stats missing: "${p.stats}"`);
      (p.chips || []).forEach(c => check(c.hp, `${c.name} hides its health`));
    }
    check(p.buttons.length === 1 && /Start Over/.test(p.buttons[0]), `expected just Start Over on the plate, got [${p.buttons}]`);
    check(p.overflow.length === 0, `content spills out of the plate: ${p.overflow.join(', ')}`);
    check(!p.underDock, 'the plate runs under the Main Menu / Continue dock');
    if (portrait) check(!m.scrolls, 'the page scrolls on a portrait phone');
    check(await page.locator('.resume-dock a', { hasText: 'Main Menu' }).count() === 1, 'Main Menu is missing');
    await page.click('#resumeContinueBtn');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => document.body.dataset.screen);
    check(after === 'mapScreen', `the dock's Continue did not resume the run (${after})`);
    check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
    await page.close();

    // Two saves: each keeps its plate; the closed mode's save still shows.
    ({ page, errors } = await openResume(browser, vp, [SIEGE, BG]));
    m = await page.evaluate(probe);
    await page.screenshot({ path: path.join(OUT, vp.name + '-two-saves.png') });
    console.log(`   two saves: ${m.plates.map(x => x.title + (x.stats ? ' +stats' : '')).join(' | ')}`);
    check(m.plates.length === 2 && m.empty === 0, `two saves should give two plates, got ${m.plates.length} (+${m.empty} empty)`);
    check(m.plates.every(x => !/is-lone/.test(x.cls) && !x.stats), 'two saves should keep the compact plates');
    check(/Resume Siege/i.test(m.plates[0].title) && /Battlegrounds/i.test(m.plates[1].title),
      `plates should read Resume Siege and Battlegrounds, got ${m.plates.map(x => x.title)}`);
    check(m.plates.every(x => x.buttons.some(b => /Continue/.test(b)) && x.buttons.some(b => /Start Over/.test(b))),
      'each of two saves needs Continue and Start Over');
    check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
    await page.close();
  }

  await browser.close();
  server.close();
  console.log('\nscreenshots in ' + OUT);
  if (failures.length) {
    failures.forEach(f => console.log('FAIL ' + f));
    console.log(`\n${failures.length} failure(s)`);
    process.exit(1);
  }
  console.log('all checks passed');
})();
