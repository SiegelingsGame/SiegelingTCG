const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

const base = process.env.HUB_BASE_URL || 'http://127.0.0.1:8937';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [width, height] of [[320, 568], [390, 844], [667, 375], [844, 390], [1920, 1080]]) {
      const page = await browser.newPage({
        viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 1000
      });
      const errors = [];
      page.setDefaultTimeout(8000);
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => localStorage.setItem('siegelingsInstallGuideDismissed.v2', '1'));
      await page.route('**/api/**', route => route.fulfill({ status: 503, body: '{}' }));
      // Same hub entry file as Firebase Hosting, with real client routing and history.
      await page.route(/\/(settings|home|help)(?:\?|$)/, async route => {
        if (!route.request().isNavigationRequest()) return route.continue();
        return route.fulfill({ response: await route.fetch({ url: base + '/home-next.html' }) });
      });
      await page.goto(base + '/settings', { waitUntil: 'domcontentloaded' });
      const dock = page.getByRole('navigation', { name: 'Settings shortcuts' });
      const home = dock.getByRole('link', { name: 'Home', exact: true });
      const help = dock.getByRole('link', { name: 'Help & rules', exact: true });
      const shield = page.locator('.sn-fab');
      const workspace = page.locator('.sg-settings-workspace');
      await home.waitFor();
      await page.waitForFunction(() => document.documentElement.classList.contains('sn-settled'));
      const [left, right, center] = await Promise.all([home, help, shield].map(el => el.boundingBox()));
      assert(left.x >= 0 && right.x + right.width <= width, 'Flanks fit the viewport');
      assert(left.x + left.width / 2 < center.x && right.x + right.width / 2 > center.x + center.width, 'Flanks straddle shield');
      assert(Math.abs(left.y + left.height / 2 - center.y - center.height / 2) < 2);
      assert(Math.abs(right.y + right.height / 2 - center.y - center.height / 2) < 2);
      assert(left.height >= 44 && right.height >= 44, 'Touch target heights');
      assert.equal(await help.evaluate(el => getComputedStyle(el).color), "rgb(59, 35, 6)", "Gold flank uses dark label ink");
      const helpLabel = help.locator('span');
      assert(await helpLabel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Help & rules label fits');
      if (width < height) {
        await workspace.evaluate(el => { el.scrollTop = el.scrollHeight; });
        assert.deepEqual(await home.boundingBox(), left, 'Dock stays fixed after scrolling');
        const row = workspace.locator('a[data-screen=help]');
        const last = await row.boundingBox();
        assert(last.y + last.height <= left.y, 'The final settings row can scroll clear of the dock');
      } else {
        const lowest = await workspace.locator('.sg-settings-card').evaluateAll(cards =>
          Math.max(...cards.map(card => card.getBoundingClientRect().bottom)));
        assert(lowest <= left.y && lowest <= right.y, 'Wide settings cards clear the dock');
      }
      if (process.env.FAB_SHOTS) {
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.sg-settings-dock')).opacity === '1');
        await page.screenshot({path:path.join(process.env.FAB_SHOTS, 'settings-' + width + '.png')});
      }
      await shield.click();
      await page.waitForFunction(() => document.querySelector('.sn-root').dataset.state === 'open');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('.sn-root').dataset.state === 'closed');
      await (width < 1000 ? help.tap() : help.press('Enter'));
      await page.waitForURL('**/help');
      await page.locator('.sg-app[data-screen="help"]').waitFor();
      assert.equal(await dock.count(), 0);
      await page.getByRole('button', { name: 'Sections', exact: true }).click();
      await page.locator('[data-hpage="sections"]').waitFor();
      await page.goBack();
      await page.waitForURL('**/settings');
      await (width < 1000 ? home.tap() : home.press('Enter'));
      await page.waitForURL('**/home');
      await page.locator('.sg-app[data-screen="home"]').waitFor();
      assert.equal(await dock.count(), 0);
      assert.deepEqual(errors, []);
      console.log(width + '×' + height + ': flank layout, navigation, history, help and center shield passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
