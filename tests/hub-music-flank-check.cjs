/*
 * Home wall music flank check.
 *
 * On Home the music tray docks between the Siege and Arena plates that flank
 * the S. While it is open, hub-music.js swapFlanks makes the left plate the
 * tray's Close Menu and the right one its Queue. This asserts, at phone
 * sizes, as a guest:
 *   1. tray closed: the plates read Siege and Arena;
 *   2. tray open: they read Close Menu and Queue, and the panel's own x and
 *      Queue pill are hidden;
 *   3. Queue flips the list to the queue view without leaving Home; Close
 *      Menu closes the tray without leaving Home, and Siege / Arena come back.
 * It saves closed/open/queue screenshots per viewport into the folder given.
 *
 *   node tests/hub-music-flank-check.cjs [baseUrl] [shotDir]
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
  const plates = () => Array.from(document.querySelectorAll('.sg-stage-mode')).map((el) => ({
    text: el.querySelector('strong').textContent.trim(), flank: el.getAttribute('data-music-flank'),
    on: el.classList.contains('is-on')
  }));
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
    await page.waitForSelector('.sg-stage-mode', { timeout: 20000 });
    await page.waitForTimeout(800);
    const url = page.url();

    const closed = await page.evaluate(plates);
    check(closed.map((p) => p.text).join(',') === 'Siege,Arena', 'closed: plates read Siege, Arena', JSON.stringify(closed));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + vp.name + '-closed.png' });

    await page.click('[data-music-open]');
    await page.waitForTimeout(900);
    const open = await page.evaluate(plates);
    check(open.map((p) => p.text).join(',') === 'Close Menu,Queue', 'open: plates read Close Menu, Queue', JSON.stringify(open));
    const hidden = await page.evaluate(() => {
      const tray = document.querySelector('.hm-panel.hm-tray');
      return tray && [tray.querySelector('.hm-close'), tray.querySelector('.hm-qbtn')].map((el) => getComputedStyle(el).display);
    });
    check(hidden && hidden.every((d) => d === 'none'), 'open: panel x and Queue pill hidden', JSON.stringify(hidden));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + vp.name + '-open.png' });

    await page.click('[data-music-flank="queue"]');
    await page.waitForTimeout(300);
    const queued = await page.evaluate(() => ({
      on: document.querySelector('[data-music-flank="queue"]').classList.contains('is-on'),
      list: /queue/i.test((document.querySelector('.hm-panel .hm-list h4') || {}).textContent || ''),
      tray: !!document.querySelector('.hm-panel.hm-tray:not(.is-closing)')
    }));
    check(queued.on && queued.list && queued.tray && page.url() === url, 'Queue shows the queue, stays on Home', JSON.stringify(queued));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + vp.name + '-queue.png' });

    await page.click('[data-music-flank="close"]');
    await page.waitForTimeout(800);
    const after = await page.evaluate(plates);
    const trayGone = await page.evaluate(() => !document.querySelector('.hm-panel.hm-tray'));
    check(trayGone && page.url() === url && after.map((p) => p.text).join(',') === 'Siege,Arena' && after.every((p) => !p.flank),
      'Close Menu closes the tray, stays on Home, Siege / Arena back', JSON.stringify(after));
    await context.close();
  }
  await browser.close();
  console.log(failures ? failures + ' failure(s)' : 'all checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
