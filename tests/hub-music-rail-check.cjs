/*
 * Home wall music rail check.
 *
 * On the Home wall the music tray rises over the right-hand shortcut rail
 * (Objectives, Hall, ...). While it covers that rail, hub-music.js placeRail
 * puts Queue and Close at the rail's top as round buttons. This asserts, at
 * phone sizes, as a guest:
 *   1. tray closed: no rail buttons, the shortcut rail is visible;
 *   2. tray open: Queue and Close stand where the rail starts, above the
 *      tray (no overlap), the rail is hidden, the panel's own pill and x are
 *      hidden;
 *   3. Queue flips the list to the queue view; Close closes the tray and the
 *      shortcut rail comes back.
 * It saves closed/open screenshots per viewport into the folder given.
 *
 *   node tests/hub-music-rail-check.cjs [baseUrl] [shotDir]
 * Serve the statics first, e.g.
 *   (cd src/main/resources/static && python3 -m http.server 8777)
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

const BASE = process.argv[2] || 'http://localhost:8777';
const SHOTS = process.argv[3] || '';
const VIEWPORTS = [
  { name: 'iphone-390x844', width: 390, height: 844 },
  { name: 'iphone-se-375x667', width: 375, height: 667 },
  { name: 'iphone-max-430x932', width: 430, height: 932 }
];

let failures = 0;
function check(ok, label, detail) {
  if (!ok) failures++;
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail ? ' -> ' + detail : ''));
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
  for (const vp of VIEWPORTS) {
    console.log(vp.name);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true
    });
    await context.route('**/api/auth/me*', (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: false })
    }));
    const page = await context.newPage();
    await page.goto(BASE + '/home-next.html', { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForSelector('.sg-stage-left', { timeout: 20000 });
    await page.waitForTimeout(800);

    const closed = await page.evaluate(() => ({
      rail: !!document.querySelector('[data-music-rail]'),
      vis: getComputedStyle(document.querySelector('.sg-stage-left')).visibility
    }));
    check(!closed.rail && closed.vis === 'visible', 'closed: shortcut rail shown, no music buttons', JSON.stringify(closed));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + vp.name + '-closed.png' });

    await page.click('[data-music-open]');
    await page.waitForTimeout(900);
    const open = await page.evaluate(() => {
      const rect = (el) => { const r = el && el.getBoundingClientRect(); return r && { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
      const tray = document.querySelector('.hm-panel.hm-tray');
      const rail = document.querySelector('[data-music-rail]');
      const shortcut = document.querySelector('.sg-stage-left');
      return {
        tray: rect(tray), rail: rect(rail), shortcut: rect(shortcut),
        railed: !!(tray && tray.classList.contains('hm-railed')),
        btns: rail ? Array.from(rail.querySelectorAll('button')).map((b) => b.textContent.trim()) : [],
        shortcutVis: getComputedStyle(shortcut).visibility,
        headActs: tray ? getComputedStyle(tray.querySelector('.hm-head-acts')).display : null
      };
    });
    check(open.railed && open.rail, 'open: Queue and Close moved to the rail', JSON.stringify(open.btns));
    check(open.btns.join(',') === 'Queue,Close', 'open: buttons read Queue then Close', open.btns.join(','));
    if (open.rail && open.tray) {
      check(open.rail.bottom <= open.tray.top, 'open: buttons sit above the tray', open.rail.bottom + ' <= ' + open.tray.top);
      check(Math.abs(open.rail.top - open.shortcut.top) < 1, 'open: buttons start where the rail starts');
    }
    check(open.shortcutVis === 'hidden', 'open: shortcut rail steps aside', open.shortcutVis);
    check(open.headActs === 'none', 'open: panel pill and x hidden', open.headActs);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + vp.name + '-open.png' });

    await page.click('[data-music-rail] [data-music-view]');
    await page.waitForTimeout(300);
    const queued = await page.evaluate(() => ({
      on: document.querySelector('[data-music-rail] [data-music-view]').classList.contains('is-on'),
      list: !!document.querySelector('.hm-panel .hm-list h4') &&
        /queue/i.test(document.querySelector('.hm-panel .hm-list h4').textContent)
    }));
    check(queued.on && queued.list, 'Queue shows the queue view', JSON.stringify(queued));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + vp.name + '-queue.png' });

    await page.click('[data-music-rail] [data-music-close]');
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => ({
      tray: !!document.querySelector('.hm-panel.hm-tray'),
      rail: !!document.querySelector('[data-music-rail]'),
      vis: getComputedStyle(document.querySelector('.sg-stage-left')).visibility
    }));
    check(!after.tray && !after.rail && after.vis === 'visible', 'Close closes the tray and brings the rail back', JSON.stringify(after));
    await context.close();
  }
  await browser.close();
  console.log(failures ? failures + ' failure(s)' : 'all checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
